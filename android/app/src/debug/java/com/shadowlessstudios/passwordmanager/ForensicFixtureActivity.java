package com.shadowlessstudios.passwordmanager;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.TextView;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import javax.crypto.*;
import javax.crypto.spec.*;
import java.security.SecureRandom;
import org.json.JSONObject;

/** Debug-only synthetic fixture. Never reads or exports any existing vault. */
public class ForensicFixtureActivity extends Activity {
    private WebView web;
    private TextView label;
    private String envelope(String content,byte[] salt,byte[] key) throws Exception {
        byte[] nonce=new byte[12];new SecureRandom().nextBytes(nonce);
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,new javax.crypto.spec.SecretKeySpec(key,"AES"),new GCMParameterSpec(128,nonce));
        JSONObject e=new JSONObject();
        e.put("v",1);e.put("iterations",600000);
        e.put("salt",Base64.encodeToString(salt,Base64.NO_WRAP));
        e.put("nonce",Base64.encodeToString(nonce,Base64.NO_WRAP));
        e.put("ciphertext",Base64.encodeToString(cipher.doFinal(content.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP));
        e.put("updatedAt",System.currentTimeMillis());
        return e.toString();
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        label=new TextView(this);label.setText("Synthetic fixture running");setContentView(label);
        String hardware=android.os.Build.HARDWARE.toLowerCase(java.util.Locale.ROOT);
        if(!hardware.contains("ranchu") && !hardware.contains("goldfish")) {
            label.setText("Fixture restricted to Android emulator");return;
        }
        try {
            byte[] salt=new byte[16];new SecureRandom().nextBytes(salt);
            PBEKeySpec spec=new PBEKeySpec("synthetic original password".toCharArray(),salt,600000,256);
            byte[] key=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            spec.clearPassword();
            String full=envelope("{\"version\":1,\"entries\":[{\"title\":\"Synthetic fixture\"}]}",salt,key);
            String empty=envelope("{\"version\":1,\"entries\":[]}",salt,key);
            java.util.Arrays.fill(key,(byte)0);
            String script="const full="+full+", empty="+empty+";"+
                "const r=indexedDB.open('passmanager-vault-v1',1);"+
                "r.onupgradeneeded=()=>r.result.createObjectStore('encrypted');"+
                "r.onerror=()=>Fixture.done(false);r.onsuccess=()=>{const db=r.result;"+
                "let t=db.transaction('encrypted','readwrite');let s=t.objectStore('encrypted');"+
                "s.put(full,'current');s.put(full,'snapshot:1234567890123');"+
                (getIntent().getBooleanExtra("keepFilled",false)
                  ? "t.oncomplete=()=>{db.close();Fixture.done(true);};t.onerror=()=>Fixture.done(false);};"
                  : "t.oncomplete=()=>{const failure=()=>Promise.reject(Error('synthetic storage failure'));"+
                "failure().catch(()=>{let u=db.transaction('encrypted','readwrite');"+
                "u.objectStore('encrypted').put(empty,'current');"+
                "u.oncomplete=()=>{db.close();Fixture.done(true)};u.onerror=()=>Fixture.done(false);});};"+
                "t.onerror=()=>Fixture.done(false);};");
            web=new WebView(this);web.getSettings().setJavaScriptEnabled(true);
            web.addJavascriptInterface(new Object(){
                @JavascriptInterface public void done(boolean ok){runOnUiThread(()->{
                    label.setText(ok?"SYNTHETIC_FIXTURE_READY":"SYNTHETIC_FIXTURE_FAILED");
                    if(web!=null){web.destroy();web=null;}
                });}
            },"Fixture");
            web.loadDataWithBaseURL("https://localhost/","<html><script>"+script+"</script></html>","text/html","UTF-8",null);
        } catch(Exception e){label.setText("SYNTHETIC_FIXTURE_FAILED");}
    }
    @Override public void onDestroy(){if(web!=null)web.destroy();super.onDestroy();}
}
