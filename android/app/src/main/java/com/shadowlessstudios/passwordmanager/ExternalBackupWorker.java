package com.shadowlessstudios.passwordmanager;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.DocumentsContract;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import org.json.*;
import java.io.*;
import java.security.MessageDigest;

/** Copies only authenticated, encrypted staged files. Provider readback is not cloud upload confirmation. */
public class ExternalBackupWorker extends Worker {
    public ExternalBackupWorker(@NonNull Context context,@NonNull WorkerParameters params){super(context,params);}
    static String digest(InputStream source,OutputStream destination) throws Exception {
        MessageDigest md=MessageDigest.getInstance("SHA-256");
        try(InputStream in=source){
            byte[] buffer=new byte[65536];int n;
            while((n=in.read(buffer))!=-1){md.update(buffer,0,n);if(destination!=null)destination.write(buffer,0,n);}
        }
        StringBuilder hex=new StringBuilder();
        for(byte b:md.digest())hex.append(String.format(java.util.Locale.US,"%02x",b&255));
        return hex.toString();
    }
    private String readDigest(Uri uri) throws Exception {
        InputStream in=getApplicationContext().getContentResolver().openInputStream(uri);
        if(in==null)throw new IOException();return digest(in,null);
    }
    @NonNull @Override public Result doWork(){
        Context c=getApplicationContext();SharedPreferences p=ParolaExternalBackupPlugin.prefs(c);
        String raw;
        synchronized(ParolaExternalBackupPlugin.LOCK){raw=p.getString("pending",null);}
        if(raw==null)return Result.success();
        try {
            JSONObject job=new JSONObject(raw);String tree=job.getString("tree");
            if(!tree.equals(p.getString("tree","")))return Result.success();
            String name=job.getString("file");
            if(!name.matches("[a-f0-9-]{36}\\.parola"))throw new IOException();
            File stage=new File(ParolaExternalBackupPlugin.dir(c),name);
            String expected=job.getString("digest");
            if(!expected.equals(digest(new FileInputStream(stage),null)))throw new IOException();
            Uri parent=DocumentsContract.buildDocumentUriUsingTree(Uri.parse(tree),
                DocumentsContract.getTreeDocumentId(Uri.parse(tree)));
            if(!raw.equals(p.getString("pending",null)) || !tree.equals(p.getString("tree","")))return Result.success();
            Uri target=DocumentsContract.createDocument(c.getContentResolver(),parent,"application/octet-stream",
                "Parola-"+System.currentTimeMillis()+"-"+java.util.UUID.randomUUID()+".parola");
            if(target==null)throw new IOException();
            try(OutputStream targetStream=c.getContentResolver().openOutputStream(target,"w")){
                if(targetStream==null)throw new IOException();
                OutputStream out=new FilterOutputStream(targetStream){
                    private void guard() throws IOException {
                        if(!raw.equals(p.getString("pending",null)) || !tree.equals(p.getString("tree","")))throw new IOException();
                    }
                    @Override public void write(byte[] b,int off,int len) throws IOException {guard();this.out.write(b,off,len);}
                };
                if(!expected.equals(digest(new FileInputStream(stage),out)))throw new IOException();
                out.flush();
            }
            if(!expected.equals(readDigest(target)))throw new IOException();
            synchronized(ParolaExternalBackupPlugin.LOCK){
                if(!tree.equals(p.getString("tree","")))return Result.success();
                JSONArray history=new JSONArray(p.getString("history","[]"));
                history.put(new JSONObject().put("uri",target.toString()).put("tree",tree)
                    .put("digest",expected).put("time",System.currentTimeMillis()));
                SharedPreferences.Editor edit=p.edit().putString("history",history.toString());
                if(raw.equals(p.getString("pending",null)) && tree.equals(p.getString("tree","")))
                    edit.remove("pending").putString("verifiedRevision",job.getString("revision")).putString("state","verified");
                if(!edit.commit())throw new IOException();
            }
            // Pruning is best effort. Re-read two protected documents before removing any
            // older document that this app created and verified in the same tree.
            prune(p,tree);
            if(!raw.equals(p.getString("pending",null)))stage.delete();
            return Result.success();
        } catch(Exception e){
            synchronized(ParolaExternalBackupPlugin.LOCK){
                if(!raw.equals(p.getString("pending",null)))return Result.success();
                if(raw.equals(p.getString("pending",null)))p.edit().putString("state","retry").commit();
            }
            return Result.retry();
        }
    }
    private void prune(SharedPreferences p,String tree){
        try{
                String original=p.getString("history","[]");
                JSONArray history=new JSONArray(original);
                int retain=Math.max(2,p.getInt("retention",3));
                java.util.ArrayList<JSONObject> current=new java.util.ArrayList<>();
                for(int i=0;i<history.length();i++)if(tree.equals(history.getJSONObject(i).getString("tree")))current.add(history.getJSONObject(i));
                if(current.size()<=retain)return;
                java.util.HashSet<String> protectedUris=new java.util.HashSet<>();
                for(int i=current.size()-2;i<current.size();i++){
                    JSONObject item=current.get(i);
                    protectedUris.add(item.getString("uri"));
                    if(!item.getString("digest").equals(readDigest(Uri.parse(item.getString("uri")))))return;
                }
                if(protectedUris.size()!=2)return;
                int remaining=current.size();
                JSONArray kept=new JSONArray();
                for(int i=0;i<history.length();i++){
                    JSONObject item=history.getJSONObject(i);
                    if(tree.equals(item.getString("tree")) && remaining>retain && !protectedUris.contains(item.getString("uri"))){
                        try{
                            if(!tree.equals(p.getString("tree","")) || !original.equals(p.getString("history","[]")))return;
                            Uri uri=Uri.parse(item.getString("uri"));
                            if(item.getString("digest").equals(readDigest(uri)) &&
                                DocumentsContract.deleteDocument(getApplicationContext().getContentResolver(),uri)){remaining--;continue;}
                        }catch(Exception ignored){}
                    }
                    kept.put(item);
                }
                synchronized(ParolaExternalBackupPlugin.LOCK){
                    if(tree.equals(p.getString("tree","")) && original.equals(p.getString("history","[]")))
                        p.edit().putString("history",kept.toString()).commit();
                }
        }catch(Exception ignored){/* Preserve all copies on any uncertainty. */}
    }
}
