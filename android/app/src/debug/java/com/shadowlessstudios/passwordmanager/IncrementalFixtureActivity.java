package com.shadowlessstudios.passwordmanager;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.util.Locale;

/** Debug-only WebView for synthetic tests. Requires the separate lab application ID. */
public final class IncrementalFixtureActivity extends Activity {
    private WebView web;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        String hardware=android.os.Build.HARDWARE.toLowerCase(Locale.ROOT);
        if (!getPackageName().endsWith(".p017lab") || (!hardware.contains("ranchu") && !hardware.contains("goldfish"))) {
            finish(); return;
        }
        web=new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !"http".equals(request.getUrl().getScheme()) || !"127.0.0.1".equals(request.getUrl().getHost())
                    || request.getUrl().getPort()!=5179;
            }
        });
        setContentView(web);
        web.loadUrl("http://127.0.0.1:5179/p017-fixture");
    }
    @Override protected void onDestroy() {
        if (web!=null) { web.stopLoading(); web.destroy(); }
        super.onDestroy();
    }
}
