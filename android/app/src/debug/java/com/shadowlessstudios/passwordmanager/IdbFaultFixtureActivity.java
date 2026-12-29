package com.shadowlessstudios.passwordmanager;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/** Debug-only WebView transaction interruption fixture for a dedicated emulator. */
public class IdbFaultFixtureActivity extends Activity {
    private WebView web;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        String hardware=android.os.Build.HARDWARE.toLowerCase(java.util.Locale.ROOT);
        if(!hardware.contains("ranchu") && !hardware.contains("goldfish")){finish();return;}
        String mode=getIntent().getStringExtra("mode");
        String run=getIntent().getStringExtra("run");
        if(run==null || !run.matches("[a-f0-9-]{36}")){finish();return;}
        if(!"before-write".equals(mode) && !"after-write".equals(mode) && !"migration".equals(mode) && !"verify".equals(mode)){finish();return;}
        web=new WebView(this);web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(true);
        web.addJavascriptInterface(new Object(){
            @JavascriptInterface public void report(String value) {
                if(value==null || !value.matches("before-write|after-write|migration|verified|failed"))return;
                try(FileOutputStream out=new FileOutputStream(new File(getFilesDir(),"p016-idb-status-"+run))) {
                    out.write(value.getBytes(StandardCharsets.UTF_8));out.getFD().sync();
                }catch(Exception ignored){}
            }
        },"IdbQa");
        setContentView(web);
        String js="const mode="+JSONObject.quote(mode)+";"+
            "const r=indexedDB.open('passmanager-vault-v1',1);r.onupgradeneeded=()=>r.transaction.abort();r.onerror=()=>IdbQa.report('failed');"+
            "r.onsuccess=()=>{try{const db=r.result;const tx=db.transaction('encrypted',mode==='verify'?'readonly':'readwrite'),s=tx.objectStore('encrypted');"+
            "const a=s.get('current'),b=s.get('snapshot:1234567890123'),m=s.get('qa-migration');"+
            "m.onsuccess=()=>{try{if(!a.result||!b.result||a.result.nonce===b.result.nonce||m.result!==undefined)throw Error();"+
            "if(mode==='verify'){IdbQa.report('verified');db.close();return;}"+
            "const hold=()=>{const q=s.get('current');q.onsuccess=hold;};"+
            "if(mode==='before-write'){IdbQa.report(mode);hold();return;}"+
            "if(mode==='migration')s.put(a.result,'qa-migration');"+
            "const w=s.put(b.result,'current');w.onsuccess=()=>{IdbQa.report(mode);hold();};"+
            "}catch(e){IdbQa.report('failed');tx.abort();}};tx.onerror=()=>IdbQa.report('failed');"+
            "}catch(e){IdbQa.report('failed');}};";
        web.loadDataWithBaseURL("https://localhost/","<html><script>"+js+"</script></html>","text/html","UTF-8",null);
    }
    @Override public void onDestroy(){if(web!=null)web.destroy();super.onDestroy();}
}
