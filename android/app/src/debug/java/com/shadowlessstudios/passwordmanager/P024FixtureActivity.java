package com.shadowlessstudios.passwordmanager;

import android.os.Bundle;
import java.util.Locale;

/** Debug-only, isolated synthetic WebView test. */
public final class P024FixtureActivity extends MainActivity {
    @Override public void onCreate(Bundle state) {
        String hardware = android.os.Build.HARDWARE.toLowerCase(Locale.ROOT);
        if (!getPackageName().endsWith(".p024lab") ||
            (!hardware.contains("ranchu") && !hardware.contains("goldfish"))) {
            super.onCreate(null); finish(); return;
        }
        registerPlugin(P024LegacyExportPlugin.class);
        super.onCreate(state);
    }
}
