package com.vyaparpulse.app;

import android.content.Intent;
import android.Manifest;
import android.os.Build;
import android.net.Uri;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import android.app.Activity;
import android.speech.RecognizerIntent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import java.util.ArrayList;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.provider.Settings;
import android.util.Base64;
import androidx.core.content.IntentCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import com.vyaparpulse.app.CreditParser.Credit;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;

@CapacitorPlugin(name = "Vigil", permissions = {
    @Permission(alias = "warnings", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public final class VigilPlugin extends Plugin {
    private static final int MAX_BYTES = 12 * 1024 * 1024;
    private static final String READ_ERROR = "Could not read this image. Try a clear screenshot under 12 MB.";
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final AtomicReference<JSObject> pending = new AtomicReference<>();
    private volatile int shareId;
    private final android.os.Handler expiry = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable discard = () -> pending.set(null);

    private void publishShare(JSObject result) {
        expiry.removeCallbacks(discard);
        pending.set(result);
        // Bound the lifetime even if the WebView never completes startup.
        expiry.postDelayed(discard, 30000);
        notifyListeners("shareReady", new JSObject(), true);
    }

    @PluginMethod
    public void dictate(PluginCall call) {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-IN")
            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
        try {
            startActivityForResult(call, intent, "onSpeech");
        } catch (RuntimeException unavailable) {
            call.reject("Speech input unavailable.");
        }
    }

    @ActivityCallback
    private void onSpeech(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        ArrayList<String> words = data == null ? null : data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (result.getResultCode() != Activity.RESULT_OK || words == null || words.isEmpty()) {
            call.reject("No speech received.");
            return;
        }
        call.resolve(new JSObject().put("text", words.get(0)));
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        boolean enabled = CreditListener.enabled(getContext());
        if (!enabled) CreditListener.credits.clear();
        call.resolve(new JSObject().put("enabled", enabled)
            .put("alerts", RequestWarning.enabled(getContext()))
            .put("allowed", RequestWarning.allowed(getContext())));
    }

    @PluginMethod
    public void setAlerts(PluginCall call) {
        boolean enable = Boolean.TRUE.equals(call.getBoolean("enabled"));
        RequestWarning.setEnabled(getContext(), enable);
        if (enable && Build.VERSION.SDK_INT >= 33 && !RequestWarning.allowed(getContext())) {
            requestPermissionForAlias("warnings", call, "onWarningPermission");
        } else getStatus(call);
    }

    @PermissionCallback
    private void onWarningPermission(PluginCall call) {
        getStatus(call);
    }

    @PluginMethod
    public void openAlerts(PluginCall call) {
        try {
            Intent settings = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getContext().getPackageName()));
            getActivity().startActivity(settings);
            call.resolve();
        } catch (RuntimeException unsupported) {
            call.reject("Open notification settings for Vigil.");
        }
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            getActivity().startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
            call.resolve();
        } catch (RuntimeException unavailable) {
            call.reject("Open Notification access in Android settings and select Vigil.");
        }
    }

    @PluginMethod
    public void getCredits(PluginCall call) {
        String requested = call.getString("reference", "");
        if (!requested.matches("[0-9]{12}")) {
            call.reject("A full UPI reference is required.");
            return;
        }
        JSArray result = new JSArray();
        if (!CreditListener.enabled(getContext())) CreditListener.credits.clear();
        else for (Credit c : CreditListener.credits.snapshot(System.currentTimeMillis())) {
            if (!requested.equals(c.reference)) continue;
            result.put(new JSObject().put("reference", c.reference).put("paise", c.paise)
                .put("time", c.time).put("source", c.source));
        }
        call.resolve(new JSObject().put("credits", result));
    }

    @PluginMethod
    public void takeShare(PluginCall call) {
        JSObject share = pending.getAndSet(null);
        call.resolve(share == null ? new JSObject() : share);
    }

    // BridgeActivity forwards both the startup intent and subsequent singleTask intents here.
    @Override
    protected void handleOnNewIntent(Intent intent) {
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        boolean alert = RequestWarning.ACTION.equals(intent.getAction());
        boolean message = Intent.ACTION_SEND.equals(intent.getAction()) && "text/plain".equals(intent.getType());
        if (alert || message) {
            if (message && !intent.hasExtra(Intent.EXTRA_TEXT)) return;
            ++shareId;
            if (getActivity().getIntent() == intent) getActivity().setIntent(intent.cloneFilter());
            JSObject result = new JSObject().put("message", true).put("alert", alert);
            try {
                CharSequence value = alert ? "Payment request" : intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
                if (value == null || value.length() == 0 || value.length() > 8192) {
                    result.put("error", "Share a shorter payment request or paste it here.");
                } else result.put("text", value.toString());
            } catch (RuntimeException malformed) {
                result.put("error", "Could not read the shared request.");
            }
            publishShare(result);
            return;
        }
        if (!Intent.ACTION_SEND.equals(intent.getAction()) || intent.getType() == null
            || !intent.getType().startsWith("image/")) return;
        // A recreated Activity keeps the routing information but has no payload to replay.
        if (!intent.hasExtra(Intent.EXTRA_STREAM) && intent.getClipData() == null) return;
        int id = ++shareId;
        pending.set(null);
        // A warm share is transient. Preserve the original launch identity.
        if (getActivity().getIntent() == intent) getActivity().setIntent(intent.cloneFilter());
        Uri stream;
        try {
            stream = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            if (stream == null && intent.getClipData() != null && intent.getClipData().getItemCount() == 1)
                stream = intent.getClipData().getItemAt(0).getUri();
        } catch (RuntimeException malformed) {
            stream = null;
        }
        Uri uri = stream;
        worker.execute(() -> {
            if (id != shareId) return;
            JSObject result = new JSObject();
            try {
                result.put("text", readText(readShare(uri)));
            } catch (Exception unreadable) {
                result.put("error", READ_ERROR);
            }
            getActivity().runOnUiThread(() -> {
                if (id != shareId) return;
                publishShare(result);
            });
        });
    }

    private byte[] readShare(Uri uri) throws IOException {
        if (uri == null || !"content".equals(uri.getScheme())
            || (getContext().getPackageName() + ".fileprovider").equals(uri.getAuthority()))
            throw new IOException();
        try (InputStream input = getContext().getContentResolver().openInputStream(uri)) {
            if (input == null) throw new IOException();
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[16384];
            int count;
            while ((count = input.read(buffer)) > 0) {
                if (output.size() + count > MAX_BYTES) throw new IOException();
                output.write(buffer, 0, count);
            }
            return output.toByteArray();
        }
    }

    @PluginMethod
    public void recognize(PluginCall call) {
        String url = call.getString("dataUrl", "");
        int separator = url.indexOf(',');
        if (!url.startsWith("data:image/") || separator < 0
            || !url.substring(0, separator).endsWith(";base64")
            || url.length() - separator - 1 > MAX_BYTES * 4 / 3) {
            call.reject(READ_ERROR);
            return;
        }
        worker.execute(() -> {
            try {
                String text = readText(Base64.decode(url.substring(separator + 1), Base64.DEFAULT));
                call.resolve(new JSObject().put("text", text));
            } catch (Exception unreadable) {
                call.reject(READ_ERROR);
            }
        });
    }

    private static String readText(byte[] bytes) throws Exception {
        try {
            return recognizeBytes(bytes);
        } finally {
            java.util.Arrays.fill(bytes, (byte) 0);
        }
    }

    private static String recognizeBytes(byte[] bytes) throws Exception {
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
        if (options.outWidth <= 0 || options.outHeight <= 0) throw new IOException();
        options.inJustDecodeBounds = false;
        options.inSampleSize = 1;
        while (Math.max(options.outWidth, options.outHeight) / options.inSampleSize > 3072)
            options.inSampleSize *= 2;
        Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
        if (bitmap == null) throw new IOException();
        try (TextRecognizer reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)) {
            return Tasks.await(reader.process(InputImage.fromBitmap(bitmap, 0))).getText();
        } finally {
            bitmap.recycle();
        }
    }

    @Override
    protected void handleOnDestroy() {
        shareId++;
        pending.set(null);
        expiry.removeCallbacks(discard);
        worker.shutdownNow();
    }
}
