package com.shadowlessstudios.passwordmanager;

import android.os.Bundle;
import android.webkit.JavascriptInterface;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;

/** Debug-only loopback test transport. Never included in release builds. */
public class SignedOtaFixtureActivity extends MainActivity {
    private volatile boolean active;
    private String harness,config;
    private boolean started;
    private final android.os.Handler handler=new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable tick=new Runnable(){public void run(){
        if(!active)return;
        if(harness!=null && getBridge()!=null && getBridge().getWebView()!=null) {
            String code=harness+";";
            if(!started) {
                try {
                    if(new org.json.JSONObject(config).optString("mode").equals("good"))
                        code+="localStorage.removeItem('p016-qa-clear-hash');";
                }catch(Exception ignored){}
            }
            code+="window.parolaSignedCheck?.();";
            if(!started){started=true;if(!getIntent().getBooleanExtra("observeOnly",false))code+=";window.parolaSignedRun("+config+");";}
            getBridge().getWebView().evaluateJavascript(code,null);
        }
        handler.postDelayed(this,5000);
    }};
    private static String fetch(String url) throws Exception {
        HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();
        c.setConnectTimeout(10000);c.setReadTimeout(10000);c.setInstanceFollowRedirects(false);
        try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] b=new byte[8192];int n,total=0;
            while((n=in.read(b))!=-1){total+=n;if(total>2*1024*1024)throw new IOException();out.write(b,0,n);}
            return new String(out.toByteArray(),StandardCharsets.UTF_8);
        }finally{c.disconnect();}
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        String hardware=android.os.Build.HARDWARE.toLowerCase(java.util.Locale.ROOT);
        String base=getIntent().getStringExtra("base");
        if((!hardware.contains("ranchu") && !hardware.contains("goldfish")) || base==null ||
            !base.matches("http://10\\.0\\.2\\.2:[0-9]+")){finish();return;}
        getBridge().getWebView().addJavascriptInterface(new Object(){
            @JavascriptInterface public void report(String event) {
                if(event==null || !event.matches("(builtin|good[0-9]+|broken[0-9]+|signature|preservation)-(ok|failed)|install-failed|download-started|check-(missing|decrypt|content|count|storage)"))return;
                try {
                    File dir=new File(getFilesDir(),"p016-signed-qa");if(!dir.isDirectory())dir.mkdirs();
                    try(FileOutputStream out=new FileOutputStream(new File(dir,"events"),true)){
                        out.write((event+"\n").getBytes(StandardCharsets.UTF_8));
                    }
                }catch(Exception ignored){}
            }
        },"ParolaSignedQa");
        active=true;
        new Thread(()->{try {
            String script=fetch(base+"/harness.js"),data=fetch(base+"/config");
            runOnUiThread(()->{harness=script;config=data;handler.postDelayed(tick,3000);});
        }catch(Exception ignored){}}).start();
    }
    @Override public void onDestroy(){active=false;handler.removeCallbacksAndMessages(null);super.onDestroy();}
}
