package com.shadowlessstudios.passwordmanager;

import java.io.*;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.UUID;

/** Copies app-owned WebView files before the first regular launch of each APK installation. */
final class WebViewPreservation {
    interface CopyObserver { void copied(File destination) throws Exception; }
    interface DirectorySync { void sync(File directory) throws Exception; }
    private static String installationOf(File file) throws IOException {
        byte[] bytes=new byte[(int)file.length()];
        try(DataInputStream in=new DataInputStream(new FileInputStream(file))){in.readFully(bytes);}
        return new String(bytes,java.nio.charset.StandardCharsets.UTF_8);
    }
    private static byte[] digest(File file) throws Exception {
        MessageDigest hash=MessageDigest.getInstance("SHA-256");
        try(InputStream in=new FileInputStream(file)) {
            byte[] buffer=new byte[65536]; int n;
            while((n=in.read(buffer))!=-1)hash.update(buffer,0,n);
        }
        return hash.digest();
    }
    private static void copy(File source,File destination,CopyObserver observer,DirectorySync sync) throws Exception {
        if(!source.getAbsoluteFile().equals(source.getCanonicalFile()))throw new IOException();
        if(source.isDirectory()) {
            if(!destination.mkdir())throw new IOException();
            File[] children=source.listFiles(); if(children==null)throw new IOException();
            for(File child:children)copy(child,new File(destination,child.getName()),observer,sync);
            sync.sync(destination);
        } else if(source.isFile()) {
            long length=source.length(),modified=source.lastModified();
            if(!destination.createNewFile())throw new IOException();
            try(InputStream in=new FileInputStream(source);FileOutputStream out=new FileOutputStream(destination)) {
                byte[] buffer=new byte[65536];int n;
                while((n=in.read(buffer))!=-1)out.write(buffer,0,n);
                out.getFD().sync();
            }
            if(source.length()!=length || source.lastModified()!=modified || destination.length()!=length ||
                !Arrays.equals(digest(source),digest(destination)))throw new IOException();
            observer.copied(destination);
        } else throw new IOException();
    }
    static synchronized void preserve(File appData,File noBackup) throws Exception {
        preserve(appData,noBackup,"legacy",file -> {});
    }
    static synchronized void preserve(File appData,File noBackup,CopyObserver observer) throws Exception {
        preserve(appData,noBackup,"legacy",observer);
    }
    static synchronized void preserve(File appData,File noBackup,String installation,CopyObserver observer) throws Exception {
        preserve(appData,noBackup,installation,observer,DurableFiles::syncDirectory);
    }
    static synchronized void preserve(File appData,File noBackup,String installation,CopyObserver observer,DirectorySync sync) throws Exception {
        if(installation==null || installation.length()>100)throw new IOException();
        File base=new File(noBackup,"p016-webview-preservation");
        if(!base.isDirectory()) {
            if(!base.mkdirs())throw new IOException();
            sync.sync(noBackup);
        }
        File[] previous=base.listFiles();if(previous==null)throw new IOException();
        for(File entry:previous) {
            File version=new File(entry,"installation");
            if(entry.isDirectory() && new File(entry,"complete").isFile() && new File(entry,"complete").length()==1 &&
                version.isFile() && version.length()<=100 &&
                installation.equals(installationOf(version)))return;
        }
        File snapshot=new File(base,UUID.randomUUID().toString());
        if(!snapshot.mkdir())throw new IOException();
        File source=new File(appData.getCanonicalFile(),"app_webview");
        if(source.exists())copy(source,new File(snapshot,"app_webview"),observer,sync);
        try(FileOutputStream version=new FileOutputStream(new File(snapshot,"installation"))) {
            version.write(installation.getBytes(java.nio.charset.StandardCharsets.UTF_8));version.getFD().sync();
        }
        sync.sync(snapshot);
        sync.sync(base);
        try(FileOutputStream marker=new FileOutputStream(new File(snapshot,"complete"))) {
            marker.write(1);marker.getFD().sync();
        }
        sync.sync(snapshot);
    }
}
