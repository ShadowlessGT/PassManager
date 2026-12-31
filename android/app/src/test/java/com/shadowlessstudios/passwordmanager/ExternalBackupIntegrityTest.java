package com.shadowlessstudios.passwordmanager;

import org.junit.Test;
import java.io.*;
import java.util.Arrays;
import static org.junit.Assert.*;

public class ExternalBackupIntegrityTest {
    @Test public void verifiesCompleteEncryptedCopy() throws Exception {
        byte[] bytes=new byte[1024*1024];new java.util.Random(42).nextBytes(bytes);
        ByteArrayOutputStream copy=new ByteArrayOutputStream();
        String hash=ExternalBackupWorker.digest(new ByteArrayInputStream(bytes),copy);
        assertArrayEquals(bytes,copy.toByteArray());
        assertEquals(hash,ExternalBackupWorker.digest(new ByteArrayInputStream(copy.toByteArray()),null));
        byte[] damaged=Arrays.copyOf(bytes,bytes.length-1);
        assertNotEquals(hash,ExternalBackupWorker.digest(new ByteArrayInputStream(damaged),null));
    }
    @Test public void interruptedCopyNeverReportsSuccess() throws Exception {
        OutputStream failing=new OutputStream(){
            public void write(int b) throws IOException {throw new IOException("synthetic interruption");}
        };
        try {
            ExternalBackupWorker.digest(new ByteArrayInputStream(new byte[100000]),failing);
            fail("Interrupted copy must fail");
        } catch(IOException expected) {assertEquals("synthetic interruption",expected.getMessage());}
    }
}
