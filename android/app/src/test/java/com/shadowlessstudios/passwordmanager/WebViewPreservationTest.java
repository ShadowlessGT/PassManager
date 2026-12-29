package com.shadowlessstudios.passwordmanager;

import org.junit.Test;
import org.junit.Rule;
import org.junit.rules.TemporaryFolder;
import java.io.*;
import java.nio.file.Files;
import java.util.Arrays;
import static org.junit.Assert.*;

public class WebViewPreservationTest {
    @Rule public TemporaryFolder temp=new TemporaryFolder();
    @Test public void preservesBeforeWebViewChangesAndDoesNotReplaceSnapshot() throws Exception {
        File app=temp.newFolder("app").getCanonicalFile(), backup=temp.newFolder("backup").getCanonicalFile();
        File db=new File(app,"app_webview/Default/IndexedDB/test.leveldb");assertTrue(db.mkdirs());
        File log=new File(db,"000001.log");byte[] original={1,2,3,4};Files.write(log.toPath(),original);
        WebViewPreservation.preserve(app,backup);
        File[] snapshots=new File(backup,"p016-webview-preservation").listFiles();assertNotNull(snapshots);assertEquals(1,snapshots.length);
        File saved=new File(snapshots[0],"app_webview/Default/IndexedDB/test.leveldb/000001.log");
        assertArrayEquals(original,Files.readAllBytes(saved.toPath()));
        Files.write(log.toPath(),new byte[]{9});WebViewPreservation.preserve(app,backup);
        assertArrayEquals(original,Files.readAllBytes(saved.toPath()));
        assertTrue(Arrays.equals(new byte[]{9},Files.readAllBytes(log.toPath())));
    }
}
