package com.vyaparpulse.app;

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(VigilPlugin.class);
        super.onCreate(savedInstanceState);
        if (android.os.Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null) {
                    moveTaskToBack(true);
                    return;
                }
                // The current sheet or route can consume Back. At the root keep
                // the shop in the background, including any in-memory edits.
                getBridge().getWebView().evaluateJavascript(
                    "window.dispatchEvent(new Event('vigilBack',{cancelable:true}))",
                    unhandled -> {
                        if (!"false".equals(unhandled) && !isFinishing()) moveTaskToBack(true);
                    });
            }
        });
    }
}
