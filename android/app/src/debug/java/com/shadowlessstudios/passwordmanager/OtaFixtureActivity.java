package com.shadowlessstudios.passwordmanager;

import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/** Debug-only, emulator-only OTA integration fixture. Never included in release builds. */
public class OtaFixtureActivity extends BridgeActivity {
    private final Handler handler=new Handler(Looper.getMainLooper());
    private String script;
    private boolean active;
    private final Runnable check=new Runnable() {
        public void run() {
            if(!active || getBridge()==null || getBridge().getWebView()==null)return;
            getBridge().getWebView().evaluateJavascript(script,null);
            handler.postDelayed(this,3000);
        }
    };
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        String hardware=android.os.Build.HARDWARE.toLowerCase(java.util.Locale.ROOT);
        if(!hardware.contains("ranchu") && !hardware.contains("goldfish")){finish();return;}
        String url=getIntent().getStringExtra("url"),sha=getIntent().getStringExtra("sha"),version=getIntent().getStringExtra("version");
        if(url==null || !url.matches("http://10\\.0\\.2\\.2:[0-9]+/[a-z]+\\.zip") ||
            sha==null || !sha.matches("[a-f0-9]{64}") || version==null || !version.matches("0\\.7\\.[0-9]+")){finish();return;}
        getBridge().getWebView().addJavascriptInterface(new Object(){
            @JavascriptInterface public void report(String event) {
                if(event==null || !event.matches("(builtin|good[0-9]+|broken[0-9]+)-(ok|failed)|download-(started|failed)|set-failed"))return;
                try {
                    File dir=new File(getFilesDir(),"p016-ota-qa");if(!dir.isDirectory())dir.mkdirs();
                    try(FileOutputStream out=new FileOutputStream(new File(dir,"events"),true)) {
                        out.write((event+"\n").getBytes(StandardCharsets.UTF_8));
                    }
                }catch(Exception ignored){}
            }
        },"ParolaOtaQa");
        // Verify an existing synthetic IndexedDB snapshot without opening or writing a missing database.
        script="(async()=>{if(window.__qaChecking)return;window.__qaChecking=true;try{"+
            "const kind=window.parolaQaBundle||((document.getElementById('root'))?'builtin':null);if(!kind)return;"+
            "const db=await new Promise((res,rej)=>{const r=indexedDB.open('passmanager-vault-v1',1);r.onupgradeneeded=()=>r.transaction.abort();r.onsuccess=()=>res(r.result);r.onerror=()=>rej();});"+
            "const env=await new Promise((res,rej)=>{const t=db.transaction('encrypted','readonly'),r=t.objectStore('encrypted').get('snapshot:1234567890123');r.onsuccess=()=>res(r.result);r.onerror=()=>rej();});db.close();"+
            "const dec=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));"+
            "const base=await crypto.subtle.importKey('raw',new TextEncoder().encode('synthetic original password'),'PBKDF2',false,['deriveKey']);"+
            "const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:dec(env.salt),iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt']);"+
            "const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:dec(env.nonce)},key,dec(env.ciphertext));"+
            "const valid=JSON.parse(new TextDecoder().decode(clear)).entries.length===1;ParolaOtaQa.report(kind+(valid?'-ok':'-failed'));"+
            "}catch(e){const kind=window.parolaQaBundle||'builtin';ParolaOtaQa.report(kind+'-failed');}finally{window.__qaChecking=false;}})()";
        String install="(async()=>{try{ParolaOtaQa.report('download-started');"+
            "const b=await Capacitor.nativePromise('CapacitorUpdater','download',{url:"+JSONObject.quote(url)+
            ",checksum:"+JSONObject.quote(sha)+",version:"+JSONObject.quote(version)+"});"+
            "await Capacitor.nativePromise('CapacitorUpdater','set',{id:b.id});"+
            "}catch(e){ParolaOtaQa.report('download-failed');}})()";
        active=true;handler.postDelayed(check,3000);
        handler.postDelayed(()->{if(active)getBridge().getWebView().evaluateJavascript(install,null);},9000);
    }
    @Override public void onDestroy(){active=false;handler.removeCallbacksAndMessages(null);super.onDestroy();}
}
