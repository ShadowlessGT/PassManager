package com.shadowlessstudios.passwordmanager;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.AtomicFile;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.work.*;
import com.getcapacitor.*;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.*;
import java.io.*;
import java.security.MessageDigest;
import java.util.*;

/** SAF grants and encrypted staging only. No master key is available to the worker. */
@CapacitorPlugin(name="ParolaExternalBackup")
public class ParolaExternalBackupPlugin extends Plugin {
    static final Object LOCK=new Object();
    private FileOutputStream output;
    private File part;
    private String session,revision;
    private MessageDigest received;
    static SharedPreferences prefs(Context c){return c.getSharedPreferences("parola-external-backup",Context.MODE_PRIVATE);}
    static File dir(Context c) throws IOException {
        File d=new File(c.getNoBackupFilesDir(),"external-backup-staging");
        if(!d.isDirectory() && !d.mkdirs())throw new IOException();
        return d;
    }
    static void schedule(Context c) {
        OneTimeWorkRequest work=new OneTimeWorkRequest.Builder(ExternalBackupWorker.class)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL,30,java.util.concurrent.TimeUnit.SECONDS).build();
        WorkManager.getInstance(c).enqueueUniqueWork("parola-external-backup",ExistingWorkPolicy.APPEND_OR_REPLACE,work);
    }
    @Override public void load() {
        super.load();
        // Recover a committed staging job if the process stopped before enqueue.
        if(prefs(getContext()).contains("pending"))schedule(getContext());
    }
    @PluginMethod public void status(PluginCall call) {
        SharedPreferences p=prefs(getContext());JSObject out=new JSObject();
        out.put("enabled",p.contains("tree"));out.put("revision",p.getString("verifiedRevision",""));
        out.put("pending",p.contains("pending"));out.put("state",p.getString("state","disabled"));
        try {out.put("pendingRevision",new JSONObject(p.getString("pending","{}")).optString("revision",""));}
        catch(Exception ignored){out.put("pendingRevision","");}
        out.put("retention",p.getInt("retention",3));call.resolve(out);
    }
    @PluginMethod public void chooseFolder(PluginCall call) {
        Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION|
            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION|Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        startActivityForResult(call,intent,"folderSelected");
    }
    @ActivityCallback private void folderSelected(PluginCall call,ActivityResult result) {
        Intent data=result.getData();Uri tree=data==null?null:data.getData();
        if(result.getResultCode()!=Activity.RESULT_OK || tree==null){call.reject("Ordnerauswahl abgebrochen.");return;}
        try {
            int flags=data.getFlags() & (Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            if(flags!=(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION))throw new IOException();
            getContext().getContentResolver().takePersistableUriPermission(tree,flags);
            synchronized(LOCK){
                SharedPreferences p=prefs(getContext());
                SharedPreferences.Editor edit=p.edit().putString("tree",tree.toString()).remove("verifiedRevision")
                    .putString("state","waiting");
                if(!tree.toString().equals(p.getString("tree","")))edit.remove("pending");
                if(!edit.commit())throw new IOException();
            }
            schedule(getContext());call.resolve();
        }catch(Exception e){call.reject("Dauerhafte Ordnerrechte fehlen.");}
    }
    @PluginMethod public void configure(PluginCall call) {
        synchronized(LOCK){
            int retention=call.getInt("retention",3);
            if(retention<2 || retention>20){call.reject("Ungültige Aufbewahrung.");return;}
            prefs(getContext()).edit().putInt("retention",retention).commit();call.resolve();
        }
    }
    @PluginMethod public void disable(PluginCall call) {
        synchronized(LOCK){
            // Do not delete any external files or revoke grants held by other operations.
            prefs(getContext()).edit().remove("tree").remove("verifiedRevision").remove("pending")
                .putString("state","disabled").commit();call.resolve();
        }
    }
    @PluginMethod public synchronized void begin(PluginCall call) {
        String rev=call.getString("revision");
        if(output!=null || rev==null || !rev.matches("[a-f0-9]{64}") || !prefs(getContext()).contains("tree")){
            call.reject("Sicherung nicht bereit.");return;
        }
        try {
            session=UUID.randomUUID().toString();revision=rev;
            part=new File(dir(getContext()),session+".part");
            if(!part.createNewFile())throw new IOException();
            output=new FileOutputStream(part);
            received=MessageDigest.getInstance("SHA-256");
            JSObject result=new JSObject();result.put("session",session);call.resolve(result);
        }catch(Exception e){abortStage();call.reject("Lokaler Sicherungsspeicher nicht verfügbar.");}
    }
    @PluginMethod public synchronized void append(PluginCall call) {
        String data=call.getString("data");
        if(output==null || !Objects.equals(session,call.getString("session")) || data==null || data.length()>350000){
            call.reject("Ungültiges Segment.");return;
        }
        try {byte[] bytes=Base64.decode(data,Base64.NO_WRAP);output.write(bytes);received.update(bytes);call.resolve();}
        catch(Exception e){abortStage();call.reject("Sicherung konnte nicht geschrieben werden.");}
    }
    @PluginMethod public synchronized void finish(PluginCall call) {
        if(output==null || !Objects.equals(session,call.getString("session"))){call.reject("Sitzung ungültig.");return;}
        try {
            output.getFD().sync();output.close();output=null;
            File ready=new File(dir(getContext()),session+".parola");
            if(!part.renameTo(ready))throw new IOException();
            DurableFiles.syncDirectory(dir(getContext()));
            String digest=ExternalBackupWorker.digest(new FileInputStream(ready),null);
            StringBuilder expected=new StringBuilder();
            for(byte b:received.digest())expected.append(String.format(Locale.US,"%02x",b&255));
            if(!digest.equals(expected.toString()))throw new IOException();
            JSONObject job=new JSONObject().put("file",ready.getName()).put("revision",revision)
                .put("digest",digest).put("tree",prefs(getContext()).getString("tree",""));
            synchronized(LOCK){
                if(!prefs(getContext()).contains("tree") ||
                    !prefs(getContext()).edit().putString("pending",job.toString()).putString("state","pending").commit())
                    throw new IOException();
            }
            part=null;session=null;revision=null;schedule(getContext());call.resolve();
        }catch(Exception e){abortStage();call.reject("Sicherung konnte nicht abgeschlossen werden.");}
    }
    @PluginMethod public synchronized void abort(PluginCall call){
        if(Objects.equals(session,call.getString("session")))abortStage();call.resolve();
    }
    private void abortStage(){
        try{if(output!=null)output.close();}catch(Exception ignored){}
        if(part!=null && part.getName().endsWith(".part"))part.delete();
        output=null;part=null;session=null;revision=null;received=null;
    }
    @Override protected synchronized void handleOnDestroy(){abortStage();super.handleOnDestroy();}
}
