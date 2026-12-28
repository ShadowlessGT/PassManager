package com.shadowlessstudios.passwordmanager;

import org.junit.Test;
import static org.junit.Assert.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public class VaultForensicReaderTest {
    private static void var(ByteArrayOutputStream out,long n) {
        while(n>=128){out.write((int)(n&127)|128);n>>>=7;}out.write((int)n);
    }
    private static void str(ByteArrayOutputStream out,String s) throws IOException {
        byte[] bytes=s.getBytes(StandardCharsets.ISO_8859_1);
        out.write('"');var(out,bytes.length);out.write(bytes);
    }
    private static void field(ByteArrayOutputStream out,String name,long value) throws IOException {
        str(out,name);out.write('I');var(out,value*2);
    }
    private static byte[] envelope() throws IOException {
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        field(out,"v",1);field(out,"iterations",600000);
        str(out,"salt");str(out,"A".repeat(24));
        str(out,"nonce");str(out,"B".repeat(16));
        str(out,"ciphertext");str(out,"C".repeat(32));
        field(out,"updatedAt",1234);return out.toByteArray();
    }
    private static void le(ByteArrayOutputStream out,long value,int n) {
        for(int i=0;i<n;i++)out.write((int)(value>>>(8*i))&255);
    }
    private static byte[] log(byte[] body,boolean corrupt) throws IOException {
        ByteArrayOutputStream crcInput=new ByteArrayOutputStream();crcInput.write(1);crcInput.write(body);
        byte[] data=crcInput.toByteArray();
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        le(out,VaultForensicReader.maskedCrc(data,0,data.length)^(corrupt?1:0),4);
        le(out,body.length,2);out.write(1);out.write(body);return out.toByteArray();
    }
    @Test public void readsOnlyValidLogRecordsWithoutChangingFile() throws Exception {
        File file=File.createTempFile("synthetic-leveldb-",".log");
        try {
            byte[] bytes=log(envelope(),false);
            try(FileOutputStream out=new FileOutputStream(file)){out.write(bytes);}
            List<Map<String,Object>> results=new ArrayList<>();
            new VaultForensicReader((env,location)->results.add(env)).read(file);
            assertEquals(1,results.size());assertEquals(600000L,results.get(0).get("iterations"));
            byte[] after=new byte[(int)file.length()];
            try(DataInputStream in=new DataInputStream(new FileInputStream(file))){in.readFully(after);}
            assertArrayEquals(bytes,after);
            try(FileOutputStream out=new FileOutputStream(file)){out.write(log(envelope(),true));}
            results.clear();new VaultForensicReader((env,location)->results.add(env)).read(file);
            assertTrue(results.isEmpty());
        } finally {file.delete();}
    }
    @Test public void snappyLiteralAndOverlappingCopy() throws Exception {
        // Five output bytes, literal 'a', then a four-byte copy at distance one.
        assertArrayEquals("aaaaa".getBytes(StandardCharsets.US_ASCII),
            VaultForensicReader.snappy(new byte[]{5,0,'a',1,1}));
        try {VaultForensicReader.snappy(new byte[]{4,1,0});fail();}
        catch(IOException expected) {}
    }
    private static byte[] entry(byte[] value) throws IOException {
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        var(out,0);var(out,1);var(out,value.length);out.write('k');out.write(value);
        le(out,0,4);le(out,1,4);return out.toByteArray();
    }
    private static void tableBlock(ByteArrayOutputStream out,byte[] data,int type) throws IOException {
        ByteArrayOutputStream crc=new ByteArrayOutputStream();crc.write(data);crc.write(type);
        byte[] checked=crc.toByteArray();out.write(checked);
        le(out,VaultForensicReader.maskedCrc(checked,0,checked.length),4);
    }
    @Test public void readsCompressedTableWithoutOpeningLevelDb() throws Exception {
        byte[] data=entry(envelope());
        ByteArrayOutputStream compressed=new ByteArrayOutputStream();
        var(compressed,data.length);compressed.write(60<<2);compressed.write(data.length-1);compressed.write(data);
        ByteArrayOutputStream fileBytes=new ByteArrayOutputStream();
        tableBlock(fileBytes,compressed.toByteArray(),1);
        int indexOffset=fileBytes.size();
        ByteArrayOutputStream handle=new ByteArrayOutputStream();var(handle,0);var(handle,compressed.size());
        byte[] index=entry(handle.toByteArray());tableBlock(fileBytes,index,0);
        ByteArrayOutputStream footer=new ByteArrayOutputStream();
        var(footer,0);var(footer,0);var(footer,indexOffset);var(footer,index.length);
        while(footer.size()<40)footer.write(0);
        le(footer,0xdb4775248b80fb57L,8);fileBytes.write(footer.toByteArray());
        File file=File.createTempFile("synthetic-table-",".ldb");
        try {
            try(FileOutputStream out=new FileOutputStream(file)){out.write(fileBytes.toByteArray());}
            List<Map<String,Object>> results=new ArrayList<>();
            new VaultForensicReader((env,location)->results.add(env)).read(file);
            assertEquals(1,results.size());assertEquals(1L,results.get(0).get("v"));
        } finally {file.delete();}
    }
    @Test public void recognizesUtf16JsonEnvelope() throws Exception {
        String json="{\"v\":1,\"iterations\":600000,\"salt\":\"AAAAAAAAAAAAAAAAAAAAAAAA\","+
            "\"nonce\":\"BBBBBBBBBBBBBBBB\",\"ciphertext\":\"CCCCCCCCCCCCCCCCCCCCCCCC\",\"updatedAt\":1234}";
        File file=File.createTempFile("synthetic-json-",".log");
        try {
            try(FileOutputStream out=new FileOutputStream(file)){out.write(log(json.getBytes(StandardCharsets.UTF_16LE),false));}
            List<Map<String,Object>> results=new ArrayList<>();
            new VaultForensicReader((env,location)->results.add(env)).read(file);
            assertEquals(1,results.size());assertEquals(600000L,results.get(0).get("iterations"));
        } finally {file.delete();}
    }
}
