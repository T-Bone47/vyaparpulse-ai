package com.vyaparpulse.app;

import static org.junit.Assert.*;

import android.app.Activity;
import android.app.Notification;
import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import android.app.Instrumentation;
import android.content.IntentFilter;
import android.speech.RecognizerIntent;
import java.util.ArrayList;
import java.util.Collections;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.net.Uri;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.view.KeyEvent;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.filters.SdkSuppress;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.OutputStream;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Run on a disposable device. Uses the installed WebView and the real Capacitor bridge. */
@RunWith(AndroidJUnit4.class)
public class VigilDeviceTest {
    private static String evaluate(ActivityScenario<MainActivity> scenario, String script) throws Exception {
        ArrayBlockingQueue<String> result = new ArrayBlockingQueue<>(1);
        scenario.onActivity(a -> a.getBridge().getWebView().evaluateJavascript(script, result::offer));
        String value = result.poll(5, TimeUnit.SECONDS);
        assertNotNull("No WebView response", value);
        return value;
    }

    private static void waitFor(ActivityScenario<MainActivity> scenario, String condition) throws Exception {
        long deadline = SystemClock.elapsedRealtime() + 20000;
        do {
            if ("true".equals(evaluate(scenario, "Boolean(" + condition + ")"))) return;
            SystemClock.sleep(150);
        } while (SystemClock.elapsedRealtime() < deadline);
        fail("Missing " + condition + " on " + evaluate(scenario, "location.pathname"));
    }

    private static void see(ActivityScenario<MainActivity> scenario, String label) throws Exception {
        waitFor(scenario, "document.body?.innerText.includes(" + JSONObject.quote(label) + ")");
    }

    private static void tap(ActivityScenario<MainActivity> scenario, String label) throws Exception {
        String element = "Array.from(document.querySelectorAll('button,a')).find(el=>el.innerText.trim()==="
            + JSONObject.quote(label) + " && !el.disabled)";
        waitFor(scenario, element);
        evaluate(scenario, element + ".click()");
    }

    @Test public void samplePaymentMismatchMatchAndReplay() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            tap(s, "My shop");
            tap(s, "Open demo shop");
            see(s, "Sample shop");
            tap(s, "Verify");
            tap(s, "Wrong ref");
            String selectFirst = "(()=>{const b=document.querySelector('select');b.selectedIndex=1;"
                + "b.dispatchEvent(new Event('change',{bubbles:true}));})()";
            evaluate(s, selectFirst);
            tap(s, "Check credit alert");
            see(s, "No matching credit");
            tap(s, "Same ref");
            tap(s, "Check credit alert");
            see(s, "Credit alert matched");
            tap(s, "Check another bill");
            tap(s, "Same ref");
            evaluate(s, selectFirst);
            tap(s, "Check credit alert");
            see(s, "Already used");
            tap(s, "Exit demo");
            see(s, "My shop");
        }
    }

    @Test public void systemBackReturnsToShopAndDismissesSheet() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            tap(s, "Sell");
            see(s, "Enter manually");
            InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
            tap(s, "My shop");
            see(s, "Open demo shop");
            InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
            waitFor(s, "!document.querySelector('[role=dialog]')");
            see(s, "My shop");
        }
    }

    private static void fill(ActivityScenario<MainActivity> s, int index, String value) throws Exception {
        String input = "document.querySelectorAll('form input')[" + index + "]";
        waitFor(s, input);
        evaluate(s, "(()=>{const el=" + input + ";Object.getOwnPropertyDescriptor("
            + "HTMLInputElement.prototype,'value').set.call(el," + JSONObject.quote(value)
            + ");el.dispatchEvent(new Event('input',{bubbles:true}));})()");
    }

    private static void requireTestShop() {
        // This scenario writes a synthetic shop bill, so require an isolated emulator.
        org.junit.Assume.assumeTrue("true".equals(InstrumentationRegistry.getArguments().getString("disposable"))
            && (android.os.Build.FINGERPRINT.contains("generic") || android.os.Build.MODEL.contains("sdk")));
    }

    // Only the external recognizer is substituted. The Android intent, result
    // callback, Capacitor plugin, WebView, ledger and Saksham run as installed.
    private static void dictate(ActivityScenario<MainActivity> s, String label, String phrase, String expected)
            throws Exception {
        Instrumentation runner = InstrumentationRegistry.getInstrumentation();
        Intent data = new Intent().putStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS,
            new ArrayList<>(Collections.singletonList(phrase)));
        Instrumentation.ActivityMonitor monitor = runner.addMonitor(
            new IntentFilter(RecognizerIntent.ACTION_RECOGNIZE_SPEECH),
            new Instrumentation.ActivityResult(Activity.RESULT_OK, data), true);
        try {
            String selector = "document.querySelector('button[aria-label=\"" + label + "\"]')";
            waitFor(s, selector);
            evaluate(s, selector + ".click()");
            see(s, expected);
            assertEquals(1, monitor.getHits());
        } finally {
            runner.removeMonitor(monitor);
        }
    }

    @Test public void voiceBillAndSpokenSakshamQuestion() throws Exception {
        requireTestShop();
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            tap(s, "Sell");
            dictate(s, "Start speaking your sale", "Sold two teas to Anita at fifteen rupees each",
                "Confirm sale · ₹30");
            see(s, "2 × Tea");
            tap(s, "Confirm sale · ₹30");
            see(s, "Sale recorded");
            tap(s, "Home");
            tap(s, "Ask Saksham");
            dictate(s, "Start voice input", "What are today's sales?", "in sales today");
            tap(s, "Open ledger");
            see(s, "Anita");
        }
    }

    @Test public void interruptedSaleAndUdhaarCashReceipt() throws Exception {
        requireTestShop();
        String buyer = "QA " + System.currentTimeMillis();
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            tap(s, "Sell");
            tap(s, "Enter manually");
            fill(s, 0, buyer);
            fill(s, 1, "Tea");
            fill(s, 2, "0.5");
            fill(s, 3, "2.01");
            see(s, "Review bill · ₹1.01");
        }
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            tap(s, "Sell");
            see(s, buyer);
            tap(s, "Resume bill");
            tap(s, "Review bill · ₹1.01");
            evaluate(s, "Array.from(document.querySelectorAll('button')).find(b=>b.innerText.includes('Udhaar')).click()");
            tap(s, "Confirm sale · ₹1.01");
            see(s, "Sale recorded");
            tap(s, "Check payment");
            tap(s, "Record cash repayment");
            see(s, buyer);
            tap(s, "Confirm cash · ₹1.01");
            see(s, "Cash repayment recorded");
        }
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            tap(s, "Verify");
            tap(s, "History");
            see(s, buyer);
            see(s, "Cash repayment");
        }
    }

    @Test @SdkSuppress(minSdkVersion = 29)
    public void incomingImageRunsLocalOcrAtLaunchAndWhileOpen() throws Exception {
        Context ctx = InstrumentationRegistry.getInstrumentation().getTargetContext();
        withImage(ctx, "123456789012", send -> {
            // ActivityScenario adds CLEAR_TASK to its input. Keep the warm-share intent separate.
            try (ActivityScenario<MainActivity> s = ActivityScenario.launch(new Intent(send))) {
                see(s, "Ref ending · 9012");
                see(s, "₹2,500");
                tap(s, "Home");
                see(s, "My shop");
                ctx.startActivity(send);
                see(s, "Ref ending · 9012");
                see(s, "₹2,500");
            }
        });
    }

    @Test @SdkSuppress(minSdkVersion = 29)
    public void newShareRequiresExplicitBillAndDelayedCreditCanBeRetried() throws Exception {
        requireTestShop();
        Context ctx = InstrumentationRegistry.getInstrumentation().getTargetContext();
        org.junit.Assume.assumeTrue(CreditListener.enabled(ctx));
        String reference = Long.toString(System.currentTimeMillis()).substring(1);
        String customer = "Merchant QA " + reference;
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            tap(s, "Sell");
            tap(s, "Enter manually");
            fill(s, 0, customer);
            fill(s, 1, "Rice");
            fill(s, 3, "2500");
            tap(s, "Review bill · ₹2,500");
            tap(s, "Confirm sale · ₹2,500");
            tap(s, "Check payment");
            see(s, "Notification access on");
            waitFor(s, "document.querySelector('select')?.value");
            withImage(ctx, reference, send -> {
                ctx.startActivity(send);
                see(s, "Ref ending · " + reference.substring(8));
                assertEquals("Fresh share must not inherit the previously selected bill", "true",
                    evaluate(s, "document.querySelector('select').value===''"));
                evaluate(s, "(()=>{const el=document.querySelector('select');"
                    + "el.value=Array.from(el.options).find(o=>o.text.includes(" + JSONObject.quote(customer)
                    + ")).value;el.dispatchEvent(new Event('change',{bubbles:true}));})()");
                tap(s, "Check credit alert");
                see(s, "No matching credit");
                see(s, "dual-SIM");
                long now = System.currentTimeMillis();
                Notification note = sms(ctx, "tel:AD-SBIUPI-T", reference, now);
                assertTrue(CreditListener.extract(note, SMS, now, now, null));
                see(s, "A matching alert arrived");
                tap(s, "Check again");
                see(s, "Credit alert matched");
                see(s, "SBI SMS");
            });
        } finally {
            CreditListener.credits.clear();
        }
    }

    private static final String SMS = "com.google.android.apps.messaging";
    private static Notification sms(Context ctx, String uri, String ref, long now) {
        Person sender = new Person.Builder().setName("AD-SBIUPI-T").setUri(uri).build();
        Person me = new Person.Builder().setName("Merchant").build();
        Notification note = new NotificationCompat.Builder(ctx, "fixture")
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setStyle(new NotificationCompat.MessagingStyle(me).setGroupConversation(false)
                .addMessage("INR 2500 credited via UPI Ref " + ref, now, sender))
            .build();
        note.extras.putCharSequence(Notification.EXTRA_TITLE, "AD-SBIUPI-T");
        return note;
    }

    @Test public void displayNamesAndUnsupportedSourcesCannotSupplyCredit() {
        requireTestShop();
        Context ctx = InstrumentationRegistry.getInstrumentation().getTargetContext();
        long now = System.currentTimeMillis();
        String ref = "001234567890";
        CreditListener.credits.clear();
        try {
            Notification plain = new NotificationCompat.Builder(ctx, "fixture")
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle("AD-SBIUPI-T")
                .setContentText("INR 2500 credited via UPI Ref " + ref).build();
            assertFalse(CreditListener.extract(plain, SMS, now, now, null));
            assertFalse(CreditListener.extract(plain, ctx.getPackageName(), now, now, null));
            for (String uri : new String[]{null, "tel:9000000000", "tel:AD-HDFCBK-T", "content://contacts/5"})
                assertFalse(CreditListener.extract(sms(ctx, uri, ref, now), SMS, now, now, null));
            assertFalse(CreditListener.extract(sms(ctx, "tel:SBIUPI", ref, now-CreditWindow.TTL), SMS, now, now, null));
            assertTrue(CreditListener.credits.snapshot(now).isEmpty());
            assertTrue(CreditListener.extract(plain, "com.phonepe.app.business", now, now, null));
            assertTrue(CreditListener.extract(sms(ctx,"tel:SBIUPI",ref,now), SMS, now, now, null));
            assertEquals(1, CreditListener.credits.snapshot(now).size());
            plain.flags |= Notification.FLAG_GROUP_SUMMARY;
            assertFalse(CreditListener.extract(plain, "com.phonepe.app.business", now, now, null));
        } finally {
            CreditListener.credits.clear();
        }
    }

    @Test @SdkSuppress(minSdkVersion = 29)
    public void sharedPartnerBillAndObservationRequireIndependentReview() throws Exception {
        requireTestShop();
        Context ctx = InstrumentationRegistry.getInstrumentation().getTargetContext();
        org.junit.Assume.assumeTrue(CreditListener.enabled(ctx));
        String id = java.util.UUID.randomUUID().toString();
        String text = "VIGIL_BILL {\"version\":1,\"billId\":\""+id+"\",\"totalPaise\":250000,"
            + "\"items\":[{\"name\":\"Rice\",\"qty\":5,\"pricePaise\":50000}]}";
        Intent sendBill = new Intent(ctx,MainActivity.class).setAction(Intent.ACTION_SEND)
            .setType("text/plain").putExtra(Intent.EXTRA_TEXT,text).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try (ActivityScenario<MainActivity> s=ActivityScenario.launch(MainActivity.class)) {
            tap(s,"My shop");
            tap(s,"Shop pilot");
            tap(s,"Start observation");
            see(s,"Stop observation");
            ctx.startActivity(sendBill);
            see(s,"Unverified sender");
            tap(s,"Add pending UPI bill");
            see(s,"Observation mode");
            String ref=Long.toString(System.currentTimeMillis()).substring(1);
            withImage(ctx, ref, send->{
                ctx.startActivity(send);
                see(s,"Ref ending · "+ref.substring(8));
                evaluate(s,"(()=>{const el=document.querySelector('select');el.value="+JSONObject.quote(id)
                    +";el.dispatchEvent(new Event('change',{bubbles:true}));})()");
                long now=System.currentTimeMillis();
                assertTrue(CreditListener.extract(sms(ctx,"tel:SBIUPI",ref,now),SMS,now,now,null));
                tap(s,"Check credit alert");
                see(s,"The bill stays pending");
                tap(s,"Credit present");
                see(s,"Observation saved");
                waitFor(s,"document.querySelector('select')?.value==="+JSONObject.quote(id));
            });
            ctx.startActivity(sendBill);
            see(s,"This bill ID is already in your ledger");
            tap(s,"Home");
            tap(s,"My shop");
            tap(s,"Shop pilot · On");
            see(s,"Matched and present in bank");
            tap(s,"Stop observation");
            see(s,"Start observation");
            tap(s,"Clear results");
            tap(s,"Delete pilot counts");
            see(s,"No observations yet");
        } finally {
            CreditListener.credits.clear();
        }
    }

    private interface ShareTest { void run(Intent send) throws Exception; }

    private static void withImage(Context ctx, String reference, ShareTest test) throws Exception {
        ContentResolver resolver = ctx.getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, "vigil-test-" + System.nanoTime() + ".png");
        values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
        assertNotNull(uri);
        try {
            Bitmap image = Bitmap.createBitmap(1000, 400, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(image);
            canvas.drawColor(Color.WHITE);
            Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG);
            ink.setTextSize(58);
            canvas.drawText("INR 2,500.00", 40, 100, ink);
            canvas.drawText("UPI Ref " + reference, 40, 210, ink);
            canvas.drawText("Paid at " + new java.text.SimpleDateFormat("HH:mm", java.util.Locale.ROOT).format(new java.util.Date()), 40, 320, ink);
            try (OutputStream stream = resolver.openOutputStream(uri)) {
                assertTrue(image.compress(Bitmap.CompressFormat.PNG, 100, stream));
            }
            image.recycle();
            Intent send = new Intent(ctx, MainActivity.class).setAction(Intent.ACTION_SEND)
                .setType("image/png").putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            test.run(send);
        } finally {
            resolver.delete(uri, null, null);
        }
    }

    @Test public void sharedCollectMessageAndImpersonationCallStopBeforePayment() throws Exception {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        Intent message = new Intent(context, MainActivity.class).setAction(Intent.ACTION_SEND)
            .setType("text/plain").putExtra(Intent.EXTRA_TEXT,
                "Approve this collect request for INR 2,500 to receive your refund")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(message)) {
            see(s, "Stop. Do not pay.");
            see(s, "send money out instead");
            waitFor(s,"document.querySelector('textarea')?.value===''");
            tap(s, "Clear check");
            tap(s, "Bank caller");
            see(s, "Hang up");
            tap(s, "Clear check");
            see(s, "Try a sample");
        }
    }

    @Test public void warningIsOptInAndOpensReviewWithoutTheOriginalMessage() throws Exception {
        requireTestShop();
        Context ctx = InstrumentationRegistry.getInstrumentation().getTargetContext();
        org.junit.Assume.assumeTrue(CreditListener.enabled(ctx) && RequestWarning.allowed(ctx));
        android.app.NotificationManager manager = ctx.getSystemService(android.app.NotificationManager.class);
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            waitFor(s,"document.querySelector('a[href=\"/protect\"]')");
            evaluate(s,"document.querySelector('a[href=\"/protect\"]').click()");
            tap(s, "Enable warnings");
            see(s, "Turn off warnings");
            // Only the input is synthetic. Exercise the production parser, OS notification and tap.
            RequestWarning.inspect(ctx, "Payment request from TEST_PERSON for INR 8100");
            android.app.Notification posted = null;
            for (int i=0; i<30 && posted==null; i++) {
                for (android.service.notification.StatusBarNotification n : manager.getActiveNotifications()) {
                    if(n.getId()==RequestWarning.ID) posted=n.getNotification();
                }
                if(posted==null) SystemClock.sleep(100);
            }
            assertNotNull("Missing collect warning", posted);
            String body = posted.extras.getCharSequence(android.app.Notification.EXTRA_TEXT).toString();
            assertFalse(body.contains("TEST_PERSON") || body.contains("8100"));
            tap(s,"Home");
            see(s,"My shop");
            posted.contentIntent.send();
            see(s,"Payment app warning");
            see(s,"Pause and verify");
            tap(s,"Turn off warnings");
            see(s,"Enable warnings");
            assertFalse(RequestWarning.enabled(ctx));
        } finally {
            RequestWarning.setEnabled(ctx,false);
        }
    }
}
