package com.shadowlessstudios.passwordmanager;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean screenWasOff = false;
    private boolean receiverRegistered = false;

    private final BroadcastReceiver screenOffReceiver = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (Intent.ACTION_SCREEN_OFF.equals(intent.getAction())) {
                screenWasOff = true;
                notifyScreenOff();
            }
        }
    };

    private void notifyScreenOff() {
        if (getBridge() != null) {
            getBridge().triggerWindowJSEvent("parola-screen-off");
        }
    }

    @Override public void onCreate(Bundle savedInstanceState) {
        // Android 15+ enforces edge-to-edge for recent targets. Keep the entire
        // WebView inside system bars and cutouts, including its modal top layer.
        if (Build.VERSION.SDK_INT >= 35) {
            WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        }
        registerPlugin(ParolaVaultReplica.class);
        registerPlugin(ParolaWifiPlugin.class);
        registerPlugin(ParolaBillingPlugin.class);
        registerPlugin(ParolaRecommendPlugin.class);
        registerPlugin(ParolaDocumentExportPlugin.class);
        registerPlugin(ParolaExternalBackupPlugin.class);
        registerPlugin(ParolaPasswordSafeDbPlugin.class);
        registerPlugin(ParolaAutofillPlugin.class);
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 35) {
            View content = findViewById(android.R.id.content);
            content.setBackgroundColor(0xff0a1122);
            ViewCompat.setOnApplyWindowInsetsListener(content, (view, insets) -> {
                androidx.core.graphics.Insets bars = insets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets.inset(bars.left, bars.top, bars.right, bars.bottom);
            });
            ViewCompat.requestApplyInsets(content);
        }
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(0xff0a1122);
        }

        IntentFilter filter = new IntentFilter(Intent.ACTION_SCREEN_OFF);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(screenOffReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(screenOffReceiver, filter);
        }
        receiverRegistered = true;
    }

    @Override public void onResume() {
        super.onResume();
        if (screenWasOff) {
            screenWasOff = false;
            notifyScreenOff();
        }
    }

    @Override public void onDestroy() {
        if (receiverRegistered) {
            unregisterReceiver(screenOffReceiver);
            receiverRegistered = false;
        }
        super.onDestroy();
    }
}
