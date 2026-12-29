package com.shadowlessstudios.passwordmanager;

import android.util.AtomicFile;
import java.io.*;
import java.util.Arrays;

/** Writes an encrypted envelope without changing the previous committed file on failure. */
final class EncryptedReplicaWriter {
    interface Phase { void reached(String phase) throws Exception; }
    static void write(File target,byte[] bytes,Phase phase) throws Exception {
        write(target,bytes,phase,target.getParentFile()==null?0:target.getParentFile().getUsableSpace());
    }
    static void write(File target,byte[] bytes,Phase phase,long available) throws Exception {
        if(target.getParentFile()==null || available<bytes.length+5L*1024*1024)
            throw new IOException("Insufficient storage");
        AtomicFile atomic=new AtomicFile(target);
        FileOutputStream stream=null;
        try {
            phase.reached("before-open");
            stream=atomic.startWrite();
            phase.reached("after-open");
            stream.write(bytes);
            phase.reached("after-write");
            stream.getFD().sync();
            phase.reached("after-sync");
            atomic.finishWrite(stream);
            stream=null;
            DurableFiles.syncDirectory(target.getParentFile());
            phase.reached("after-finish");
            if(!Arrays.equals(bytes,atomic.readFully()))throw new IOException("Verification failed");
            phase.reached("after-verify");
        } catch(Exception e) {
            if(stream!=null)atomic.failWrite(stream);
            throw e;
        }
    }
}
