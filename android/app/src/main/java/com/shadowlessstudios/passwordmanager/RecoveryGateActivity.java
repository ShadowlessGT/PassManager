package com.shadowlessstudios.passwordmanager;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.WindowManager;
import android.widget.*;
import java.io.File;

/** Native entry point. No WebView is created until preservation succeeds. */
public class RecoveryGateActivity extends Activity {
    private TextView status;
    private Button retry,forensic;
    private boolean running;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        LinearLayout layout=new LinearLayout(this);layout.setOrientation(LinearLayout.VERTICAL);
        int pad=(int)(20*getResources().getDisplayMetrics().density);layout.setPadding(pad,pad,pad,pad);
        status=new TextView(this);layout.addView(status);
        retry=new Button(this);retry.setText("Erneut prüfen");layout.addView(retry);
        forensic=new Button(this);forensic.setText("Nativer Notfallzugriff");layout.addView(forensic);
        retry.setOnClickListener(v->preserve());
        forensic.setOnClickListener(v->startActivity(new Intent(this,VaultForensicActivity.class)));
        setContentView(layout);preserve();
    }
    private void preserve() {
        if(running)return;running=true;retry.setEnabled(false);forensic.setEnabled(false);
        status.setText("Vorhandene WebView-Dateien werden vor dem Start gesichert und geprüft. Bitte warten.");
        File app=new File(getApplicationInfo().dataDir),backup=getNoBackupFilesDir();
        new Thread(()->{
            boolean ok;
            try{
                android.content.pm.PackageInfo info=getPackageManager().getPackageInfo(getPackageName(),0);
                long code=android.os.Build.VERSION.SDK_INT>=28?info.getLongVersionCode():info.versionCode;
                WebViewPreservation.preserve(app,backup,code+":"+info.lastUpdateTime,file -> {});ok=true;
            }catch(Exception e){ok=false;}
            final boolean success=ok;
            runOnUiThread(()->{
                if(isFinishing()||isDestroyed())return;
                running=false;
                if(success){startActivity(new Intent(this,MainActivity.class));finish();}
                else {status.setText("Sicherung nicht bestätigt. Parola wurde nicht gestartet. Bitte freien Speicher prüfen oder den nativen Notfallzugriff öffnen.");retry.setEnabled(true);forensic.setEnabled(true);}
            });
        },"vault-preservation").start();
    }
}
