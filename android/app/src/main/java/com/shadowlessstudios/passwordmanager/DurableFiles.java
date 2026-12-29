package com.shadowlessstudios.passwordmanager;

import android.system.Os;
import android.system.OsConstants;
import java.io.File;
import java.io.IOException;
import java.io.FileDescriptor;

/** Persist directory entries after a rename or creation. Fail closed if unsupported. */
final class DurableFiles {
    static void syncDirectory(File directory) throws IOException {
        FileDescriptor fd=null;
        try {
            if(!directory.isDirectory())throw new IOException("Not a directory");
            fd=Os.open(directory.getAbsolutePath(),OsConstants.O_RDONLY,0);
            Os.fsync(fd);
        } catch(Exception e) {
            throw new IOException("Directory sync failed",e);
        } finally {
            if(fd!=null)try{Os.close(fd);}catch(Exception ignored){}
        }
    }
}
