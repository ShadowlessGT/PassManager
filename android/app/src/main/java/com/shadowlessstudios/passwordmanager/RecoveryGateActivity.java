package com.shadowlessstudios.passwordmanager;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.WindowManager;
import android.view.Gravity;
import android.view.View;
import android.graphics.Color;
import android.content.res.ColorStateList;
import android.widget.*;
import java.io.File;

/** Native entry point. No WebView is created until preservation succeeds. */
public class RecoveryGateActivity extends Activity {
    private TextView status;
    private Button retry,forensic;
    private boolean running;
    private LinearLayout splash;
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        getWindow().setStatusBarColor(0xff0a1122);
        getWindow().setNavigationBarColor(0xff0a1122);
        splash=new LinearLayout(this);
        splash.setOrientation(LinearLayout.VERTICAL);
        splash.setGravity(Gravity.CENTER);
        splash.setBackgroundColor(0xff0a1122);
        splash.setOnApplyWindowInsetsListener((view,insets)->{
            view.setPadding(dp(24)+insets.getSystemWindowInsetLeft(),dp(24)+insets.getSystemWindowInsetTop(),
                dp(24)+insets.getSystemWindowInsetRight(),dp(24)+insets.getSystemWindowInsetBottom());
            return insets;
        });
        ImageView logo=new ImageView(this);
        logo.setImageResource(R.mipmap.ic_launcher_foreground);
        logo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        logo.setContentDescription("Parola");
        splash.addView(logo,dp(176),dp(176));
        ProgressBar loading=new ProgressBar(this);
        loading.setIndeterminate(true);
        loading.setIndeterminateTintList(ColorStateList.valueOf(0xff62b8ff));
        LinearLayout.LayoutParams spin=new LinearLayout.LayoutParams(dp(28),dp(28));
        spin.topMargin=dp(8);splash.addView(loading,spin);
        setContentView(splash);
        preserve();
    }
    private void showRecovery() {
        splash.removeAllViews();
        status=new TextView(this);status.setTextColor(Color.WHITE);status.setGravity(Gravity.CENTER);
        status.setText("Sicherung nicht bestätigt. Parola wurde nicht gestartet. Bitte freien Speicher prüfen oder den nativen Notfallzugriff öffnen.");
        splash.addView(status);
        retry=new Button(this);retry.setText("Erneut prüfen");splash.addView(retry);
        forensic=new Button(this);forensic.setText("Nativer Notfallzugriff");splash.addView(forensic);
        retry.setOnClickListener(v->showLoading());
        forensic.setOnClickListener(v->startActivity(new Intent(this,VaultForensicActivity.class)));
    }
    private void showLoading() {
        // Recreate the same splash without restarting the security check twice.
        recreate();
    }
    private void preserve() {
        if(running)return;running=true;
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
                else showRecovery();
            });
        },"vault-preservation").start();
    }
}
