package com.shadowlessstudios.passwordmanager;

import org.junit.Test;
import org.junit.Rule;
import org.junit.rules.TemporaryFolder;
import java.io.*;
import java.nio.file.Files;
import java.util.Arrays;
import static org.junit.Assert.*;

public class WebViewPreservationTest {
    private static void preserve(File app,File backup,String installation,WebViewPreservation.CopyObserver observer) throws Exception {
        WebViewPreservation.preserve(app,backup,installation,observer,dir->{});
    }
    private static void preserve(File app,File backup,WebViewPreservation.CopyObserver observer) throws Exception {
        preserve(app,backup,"legacy",observer);
    }
    private static void preserve(File app,File backup) throws Exception {preserve(app,backup,file->{});}
    @Test public void failedDirectorySyncDoesNotActivateSnapshot() throws Exception {
        File app=temp.newFolder("sync-app").getCanonicalFile(),backup=temp.newFolder("sync-backup").getCanonicalFile();
        File web=new File(app,"app_webview");assertTrue(web.mkdir());
        Files.write(new File(web,"synthetic").toPath(),new byte[]{1});
        try {
            WebViewPreservation.preserve(app,backup,"39:1",f->{},dir->{
                if(dir.getName().equals("app_webview"))throw new IOException("sync failed");
            });
            fail("Expected sync failure");
        } catch(IOException expected) {}
        for(File snapshot:new File(backup,"p016-webview-preservation").listFiles())
            assertFalse(new File(snapshot,"complete").exists());
        assertTrue(new File(web,"synthetic").isFile());
    }
    @Rule public TemporaryFolder temp=new TemporaryFolder();
    @Test public void eachApkInstallationPreservesItsOwnPreStartState() throws Exception {
        File app=temp.newFolder("version-app").getCanonicalFile(),backup=temp.newFolder("version-backup").getCanonicalFile();
        File web=new File(app,"app_webview");assertTrue(web.mkdir());
        File data=new File(web,"synthetic.log");Files.write(data.toPath(),new byte[]{1});
        preserve(app,backup,"39:1",f->{});
        Files.write(data.toPath(),new byte[]{2});
        preserve(app,backup,"40:2",f->{});
        preserve(app,backup,"40:2",f->{});
        File[] snapshots=new File(backup,"p016-webview-preservation").listFiles();
        assertNotNull(snapshots);assertEquals(2,snapshots.length);
        boolean first=false,second=false;
        for(File snapshot:snapshots) {
            byte[] bytes=Files.readAllBytes(new File(snapshot,"app_webview/synthetic.log").toPath());
            first|=bytes[0]==1;second|=bytes[0]==2;
        }
        assertTrue(first && second);
    }
    @Test public void interruptedCopyNeverMarksCompleteAndCanRetry() throws Exception {
        File app=temp.newFolder("interrupted-app").getCanonicalFile(), backup=temp.newFolder("interrupted-backup").getCanonicalFile();
        File web=new File(app,"app_webview/Default");assertTrue(web.mkdirs());
        File data=new File(web,"000001.log");byte[] original={4,5,6};Files.write(data.toPath(),original);
        try {
            preserve(app,backup,file -> {throw new IOException("simulated full storage");});
            fail("Expected interruption");
        } catch(IOException expected) { }
        File base=new File(backup,"p016-webview-preservation");
        for(File partial:base.listFiles())assertFalse(new File(partial,"complete").exists());
        assertArrayEquals(original,Files.readAllBytes(data.toPath()));
        preserve(app,backup);
        int complete=0;
        for(File snapshot:base.listFiles())if(new File(snapshot,"complete").exists()) {
            complete++;assertArrayEquals(original,Files.readAllBytes(new File(snapshot,"app_webview/Default/000001.log").toPath()));
        }
        assertEquals(1,complete);
    }
    @Test public void preservesBeforeWebViewChangesAndDoesNotReplaceSnapshot() throws Exception {
        File app=temp.newFolder("app").getCanonicalFile(), backup=temp.newFolder("backup").getCanonicalFile();
        File db=new File(app,"app_webview/Default/IndexedDB/test.leveldb");assertTrue(db.mkdirs());
        File log=new File(db,"000001.log");byte[] original={1,2,3,4};Files.write(log.toPath(),original);
        preserve(app,backup);
        File[] snapshots=new File(backup,"p016-webview-preservation").listFiles();assertNotNull(snapshots);assertEquals(1,snapshots.length);
        File saved=new File(snapshots[0],"app_webview/Default/IndexedDB/test.leveldb/000001.log");
        assertArrayEquals(original,Files.readAllBytes(saved.toPath()));
        Files.write(log.toPath(),new byte[]{9});preserve(app,backup);
        assertArrayEquals(original,Files.readAllBytes(saved.toPath()));
        assertTrue(Arrays.equals(new byte[]{9},Files.readAllBytes(log.toPath())));
    }
}
