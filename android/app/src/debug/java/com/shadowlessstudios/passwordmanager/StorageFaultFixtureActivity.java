package com.shadowlessstudios.passwordmanager;

import android.app.Activity;
import android.os.Bundle;
import android.util.AtomicFile;
import android.widget.TextView;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Debug-only emulator fixture. Uses a separate directory and synthetic keys and data. */
public class StorageFaultFixtureActivity extends Activity {
    private File dir;
    private TextView label;
    private final byte[] key=new byte[32]; // Test fixture only.
    private void status(String value) throws Exception {
        Files.write(new File(dir,"status").toPath(),value.getBytes(StandardCharsets.UTF_8));
        runOnUiThread(()->label.setText(value));
    }
    private byte[] encrypt(String value,boolean pause) throws Exception {
        byte[] nonce=new byte[12];new SecureRandom().nextBytes(nonce);
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,nonce));
        byte[] first=cipher.update(value.getBytes(StandardCharsets.UTF_8));
        if(pause){status("encrypt");Thread.sleep(120000);}
        byte[] last=cipher.doFinal();
        ByteArrayOutputStream out=new ByteArrayOutputStream();out.write(nonce);
        if(first!=null)out.write(first);out.write(last);return out.toByteArray();
    }
    private String decrypt(byte[] bytes) throws Exception {
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,Arrays.copyOf(bytes,12)));
        return new String(cipher.doFinal(bytes,12,bytes.length-12),StandardCharsets.UTF_8);
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);label=new TextView(this);setContentView(label);
        String hardware=android.os.Build.HARDWARE.toLowerCase(java.util.Locale.ROOT);
        if(!hardware.contains("ranchu") && !hardware.contains("goldfish")){label.setText("Emulator only");return;}
        dir=new File(getFilesDir(),"p016-fault-test");
        if(!dir.isDirectory() && !dir.mkdirs()){label.setText("Fixture unavailable");return;}
        String mode=getIntent().getStringExtra("mode"), phase=getIntent().getStringExtra("phase"), run=getIntent().getStringExtra("run");
        new Thread(()->{
            File target=new File(dir,"committed.bin");
            try {
                if("init".equals(mode)) {
                    EncryptedReplicaWriter.write(target,encrypt("old",false),p->{});status("initialized");
                } else if("run".equals(mode)) {
                    byte[] next=encrypt("new","encrypt".equals(phase));
                    EncryptedReplicaWriter.write(target,next,p->{if(p.equals(phase)){status(p);Thread.sleep(120000);}});
                    status("completed");
                } else if("space".equals(mode)) {
                    try {EncryptedReplicaWriter.write(target,encrypt("new",false),p->{},0);status("FAIL");}
                    catch(IOException expected){status("space-rejected");}
                } else if("prune".equals(mode)) {
                    if(run==null || !run.matches("[a-f0-9-]{36}"))throw new IOException();
                    File test=new File(dir,"prune-"+run);
                    if(!test.mkdir())throw new IOException();
                    String salt="AAAAAAAAAAAAAAAAAAAAAAAA";
                    org.json.JSONArray keep=new org.json.JSONArray(),remove=new org.json.JSONArray();
                    for(int i=0;i<3;i++) {
                        String id="123456789012"+i+"-00000000-0000-0000-0000-00000000000"+i;
                        org.json.JSONObject env=new org.json.JSONObject();
                        env.put("salt",salt);env.put("nonce","nonce"+i);
                        Files.write(new File(test,id+".json").toPath(),env.toString().getBytes(StandardCharsets.UTF_8));
                        if(i<2)keep.put(id);else remove.put(id);
                    }
                    boolean rejected=false;
                    try {ParolaVaultReplica.pruneFiles(test,remove,keep,"BBBBBBBBBBBBBBBBBBBBBBBB");}
                    catch(IOException expected){rejected=true;}
                    if(!rejected || test.listFiles().length!=3)throw new IOException();
                    ParolaVaultReplica.pruneFiles(test,remove,keep,salt);
                    if(test.listFiles().length!=2)throw new IOException();
                    status("prune-verified");
                } else if("verify".equals(mode)) {
                    String value=decrypt(new AtomicFile(target).readFully());
                    status("old".equals(value)?"verified-old":"new".equals(value)?"verified-new":"FAIL");
                } else if("migrate".equals(mode)) {
                    if(run==null || !run.matches("[a-f0-9-]{36}"))throw new IOException();
                    File root=new File(dir,run),app=new File(root,"app"),source=new File(app,"app_webview/Default/synthetic.log");
                    if(!source.getParentFile().isDirectory())source.getParentFile().mkdirs();
                    if(!source.exists())Files.write(source.toPath(),new byte[]{1,2,3});
                    File backup=new File(root,"migration-backup");
                    WebViewPreservation.preserve(app,backup,f->{if("copy".equals(phase)){status("copy");Thread.sleep(120000);}});
                    status("migration-complete");
                } else if("verify-migration".equals(mode)) {
                    if(run==null || !run.matches("[a-f0-9-]{36}"))throw new IOException();
                    File root=new File(dir,run),source=new File(root,"app/app_webview/Default/synthetic.log");
                    if(!Arrays.equals(Files.readAllBytes(source.toPath()),new byte[]{1,2,3}))throw new IOException();
                    WebViewPreservation.preserve(new File(root,"app"),new File(root,"migration-backup"));
                    status("migration-verified");
                } else status("FAIL");
            } catch(Exception e){try{status("FAIL");}catch(Exception ignored){}}
        },"synthetic-fault-fixture").start();
    }
}
