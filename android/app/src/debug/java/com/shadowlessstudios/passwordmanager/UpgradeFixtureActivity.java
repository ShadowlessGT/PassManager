package com.shadowlessstudios.passwordmanager;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.TextView;
import android.util.Base64;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Locale;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import org.json.JSONObject;

/** Debug-only, emulator-only synthetic update fixture. Never use on a real vault. */
public class UpgradeFixtureActivity extends Activity {
    private WebView web;
    private TextView label;
    private static String hex(byte[] bytes) {
        StringBuilder s=new StringBuilder();
        for(byte b:bytes)s.append(String.format(Locale.US,"%02x",b&255));
        return s.toString();
    }
    private static String sha(byte[] bytes) throws Exception {
        return hex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        label=new TextView(this);label.setText("RUNNING");setContentView(label);
        String hardware=android.os.Build.HARDWARE.toLowerCase(Locale.ROOT);
        if(!hardware.contains("ranchu")&&!hardware.contains("goldfish")){label.setText("FIXTURE_DENIED");return;}
        try {
            if("forensic".equals(getIntent().getStringExtra("mode"))) {
                startActivity(new android.content.Intent(this,VaultForensicActivity.class));
                finish();return;
            }
            boolean seed="seed".equals(getIntent().getStringExtra("mode"));
            File replica=new File(getNoBackupFilesDir(),"vault-replica/1234567890123-00000000-0000-4000-8000-000000000001.json");
            String script;
            if(seed) {
                String png="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aX8AAAAASUVORK5CYII=";
                String clear="{\"version\":1,\"entries\":[{\"id\":\"fixture-entry\",\"title\":\"Synthetic upgrade\",\"username\":\"test\",\"email\":\"test@example.invalid\",\"password\":\"synthetic-value\",\"website\":\"\",\"description\":\"\",\"notes\":\"synthetic attachment text\",\"categories\":[\"fixture-category\"],\"person\":\"\",\"images\":["+JSONObject.quote(png)+"],\"favorite\":true,\"createdAt\":1234567890123,\"updatedAt\":1234567890123,\"fields\":[{\"id\":\"fixture-field\",\"label\":\"Attachment text\",\"kind\":\"multiline\",\"value\":\"synthetic attachment text\",\"createdAt\":1234567890123,\"updatedAt\":1234567890123}]}],\"categories\":[{\"id\":\"fixture-category\",\"name\":\"Synthetic category\",\"icon\":\"folder\",\"color\":\"blue\"}]}";
                byte[] salt=new byte[16];new SecureRandom().nextBytes(salt);
                PBEKeySpec spec=new PBEKeySpec("synthetic original password".toCharArray(),salt,600000,256);
                byte[] key=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
                spec.clearPassword();
                String envelope=ForensicFixtureActivity.envelope(clear,salt,key);
                java.util.Arrays.fill(key,(byte)0);
                if(!replica.getParentFile().mkdirs()&&!replica.getParentFile().isDirectory())throw new Exception();
                EncryptedReplicaWriter.write(replica,envelope.getBytes(StandardCharsets.UTF_8),phase->{});
                getSharedPreferences("synthetic-upgrade",0).edit()
                    .putString("clearHash",sha(clear.getBytes(StandardCharsets.UTF_8)))
                    .putString("replicaHash",sha(Files.readAllBytes(replica.toPath()))).commit();
                script="const e="+envelope+";localStorage.setItem('passmanager.ui-preferences-v1',JSON.stringify({appearance:'dark',language:'de'}));"
                    +"const r=indexedDB.open('passmanager-vault-v1',1);"
                    +"r.onupgradeneeded=()=>r.result.createObjectStore('encrypted');r.onerror=()=>Fixture.done(false);"
                    +"r.onsuccess=()=>{const d=r.result,t=d.transaction('encrypted','readwrite'),s=t.objectStore('encrypted');"
                    +"s.put(e,'current');s.put(e,'snapshot:1234567890123');t.oncomplete=()=>{d.close();Fixture.done(true)};t.onerror=()=>Fixture.done(false);};";
            } else if("verify".equals(getIntent().getStringExtra("mode"))) {
                String expected=getSharedPreferences("synthetic-upgrade",0).getString("clearHash","");
                String expectedReplica=getSharedPreferences("synthetic-upgrade",0).getString("replicaHash","");
                if(expected.isEmpty()||!replica.isFile()||!expectedReplica.equals(sha(Files.readAllBytes(replica.toPath())))){label.setText("FIXTURE_FAIL_REPLICA");return;}
                script="(async()=>{let phase='open';try{const r=indexedDB.open('passmanager-vault-v1',1);"
                    +"r.onupgradeneeded=()=>r.transaction.abort();r.onerror=()=>Fixture.done(false);"
                    +"r.onsuccess=()=>{const d=r.result,t=d.transaction('encrypted','readonly'),s=t.objectStore('encrypted');"
                    +"const a=s.get('current'),b=s.get('snapshot:1234567890123');t.oncomplete=async()=>{try{"
                    +"const dec=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0));"
                    +"phase='decrypt';for(const e of [a.result,b.result]){const base=await crypto.subtle.importKey('raw',new TextEncoder().encode('synthetic original password'),'PBKDF2',false,['deriveKey']);"
                    +"const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:dec(e.salt),iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt']);"
                    +"const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:dec(e.nonce)},key,dec(e.ciphertext));"
                    +"const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',clear)),b=>b.toString(16).padStart(2,'0')).join('');"
                    +"if(digest!=='"+expected+"')throw Error();}phase='preferences';const p=JSON.parse(localStorage.getItem('passmanager.ui-preferences-v1'));"
                    +"if(p?.appearance!=='dark'||p?.language!=='de')throw Error();d.close();Fixture.done(true);}catch{Fixture.reason(phase);}};t.onerror=()=>Fixture.reason('transaction');};}catch{Fixture.reason('open');}})();";
            } else throw new Exception();
            web=new WebView(this);web.getSettings().setJavaScriptEnabled(true);web.getSettings().setDomStorageEnabled(true);
            web.addJavascriptInterface(new Object(){
                @JavascriptInterface public void done(boolean ok){runOnUiThread(()->label.setText(ok?(seed?"SEED_PASS":"VERIFY_PASS"):"FIXTURE_FAIL"));}
                @JavascriptInterface public void reason(String phase){runOnUiThread(()->label.setText("FIXTURE_FAIL_"+phase));}
            },"Fixture");
            web.loadDataWithBaseURL("https://localhost/","<html><script>"+script+"</script></html>","text/html","UTF-8",null);
        } catch(Exception e){label.setText("FIXTURE_FAIL");}
    }
    @Override public void onDestroy(){if(web!=null)web.destroy();super.onDestroy();}
}
