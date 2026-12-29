package com.shadowlessstudios.passwordmanager;

import android.app.Activity;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.widget.TextView;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.SecureRandom;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;

/** Test variant only. Refuses physical devices and existing replicas. */
public class SyntheticRecoveryFixtureActivity extends Activity {
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        TextView status=new TextView(this);setContentView(status);
        try {
            if(!Build.FINGERPRINT.contains("sdk_gphone") || !Build.PRODUCT.contains("sdk_gphone"))
                throw new IllegalStateException();
            File dir=new File(getNoBackupFilesDir(),"vault-replica");
            // Android may recreate the activity after the fixture was written.
            // Never rewrite the existing encrypted fixture on recreation.
            if(state!=null && dir.isDirectory() && dir.list()!=null && dir.list().length==1) {
                status.setText("SYNTHETIC_FIXTURE_READY");
                return;
            }
            if(!dir.isDirectory() && !dir.mkdirs())throw new IllegalStateException();
            if(dir.list()==null || dir.list().length!=0)throw new IllegalStateException();
            SecureRandom random=new SecureRandom();
            byte[] salt=new byte[16],nonce=new byte[12];random.nextBytes(salt);random.nextBytes(nonce);
            PBEKeySpec spec=new PBEKeySpec("synthetic-update-password".toCharArray(),salt,600000,256);
            byte[] key=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            spec.clearPassword();
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,nonce));
            byte[] encrypted=cipher.doFinal("{\"version\":1,\"entries\":[{\"title\":\"Synthetic\"}]}".getBytes(StandardCharsets.UTF_8));
            java.util.Arrays.fill(key,(byte)0);
            JSONObject env=new JSONObject();
            env.put("v",1);env.put("iterations",600000);
            env.put("salt",Base64.encodeToString(salt,Base64.NO_WRAP));
            env.put("nonce",Base64.encodeToString(nonce,Base64.NO_WRAP));
            env.put("ciphertext",Base64.encodeToString(encrypted,Base64.NO_WRAP));
            env.put("updatedAt",System.currentTimeMillis());
            File file=new File(dir,String.format(java.util.Locale.US,"%013d-%s.json",System.currentTimeMillis(),UUID.randomUUID()));
            Files.write(file.toPath(),env.toString().getBytes(StandardCharsets.UTF_8));
            status.setText("SYNTHETIC_FIXTURE_READY");
        } catch(Exception e) { status.setText("SYNTHETIC_FIXTURE_FAILED"); }
    }
}
