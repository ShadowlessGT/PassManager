package com.shadowlessstudios.passwordmanager;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Best-effort, read-only reader for LevelDB logs and SSTables. Never opens
 * LevelDB itself: opening a database can create files or compact its contents.
 * A candidate is not authenticated until AES-GCM decryption succeeds.
 */
public final class VaultForensicReader {
    private static final int MAX_BLOCK = 64 * 1024 * 1024;
    private static final long TABLE_MAGIC = 0xdb4775248b80fb57L;
    private static final int[] CRC = new int[256];
    static {
        for (int i=0;i<256;i++) {
            int c=i;
            for(int j=0;j<8;j++) c=(c>>>1)^((c&1)!=0?0x82f63b78:0);
            CRC[i]=c;
        }
    }
    public static int maskedCrc(byte[] bytes, int start, int length) {
        int c=-1;
        for(int i=start;i<start+length;i++) c=CRC[(c^bytes[i])&255]^(c>>>8);
        c=~c;
        return Integer.rotateRight(c,15)+0xa282ead8;
    }
    private static long number(byte[] b,int p,int n) throws IOException {
        if(p<0 || n<0 || p+n>b.length) throw new IOException();
        long v=0;
        for(int i=0;i<n;i++) v|=(long)(b[p+i]&255)<<(8*i);
        return v;
    }
    private static final class Cursor {
        final byte[] b; int p;
        Cursor(byte[] b,int p){this.b=b;this.p=p;}
        long varint() throws IOException {
            long v=0;
            for(int shift=0;shift<64;shift+=7) {
                if(p>=b.length) throw new IOException();
                int x=b[p++]&255;
                if(shift==63 && (x&254)!=0) throw new IOException();
                v|=(long)(x&127)<<shift;
                if((x&128)==0)return v;
            }
            throw new IOException();
        }
        int size() throws IOException {
            long n=varint();
            if(n<0 || n>MAX_BLOCK) throw new IOException();
            return (int)n;
        }
        byte[] take(int n) throws IOException {
            if(n<0 || n>b.length-p) throw new IOException();
            byte[] out=Arrays.copyOfRange(b,p,p+n);p+=n;return out;
        }
    }
    public interface Sink { void candidate(Map<String,Object> envelope, String location); }
    private final Sink sink;
    public VaultForensicReader(Sink sink){this.sink=sink;}

    public void read(File file) throws IOException {
        String name=file.getName().toLowerCase(Locale.ROOT);
        if(name.endsWith(".log")) readLog(file);
        else if(name.endsWith(".ldb") || name.endsWith(".sst")) readTable(file);
    }
    private void readLog(File file) throws IOException {
        try(RandomAccessFile in=new RandomAccessFile(file,"r")) {
            ByteArrayOutputStream fragments=null;
            long offset=0;
            while(offset<in.length()) {
                int remaining=32768-(int)(offset%32768);
                if(remaining<7 || in.length()-offset<7){offset+=remaining;continue;}
                in.seek(offset);
                byte[] header=new byte[7];in.readFully(header);
                int size=(int)number(header,4,2), type=header[6]&255;
                if(size==0 && type==0){offset+=remaining;fragments=null;continue;}
                if(size>remaining-7 || size>in.length()-offset-7) throw new IOException();
                byte[] body=new byte[size];in.readFully(body);
                byte[] checksum=new byte[size+1];checksum[0]=(byte)type;
                System.arraycopy(body,0,checksum,1,size);
                if(maskedCrc(checksum,0,checksum.length)!=(int)number(header,0,4)) {
                    fragments=null;offset+=7+size;continue;
                }
                if(type==1){scan(body,file.getPath()+":"+offset);fragments=null;}
                else if(type==2){fragments=new ByteArrayOutputStream();fragments.write(body);}
                else if((type==3 || type==4) && fragments!=null) {
                    if(fragments.size()+size>MAX_BLOCK) {fragments=null;}
                    else {
                        fragments.write(body);
                        if(type==4){scan(fragments.toByteArray(),file.getPath()+":"+offset);fragments=null;}
                    }
                } else fragments=null;
                offset+=7+size;
            }
        }
    }
    private byte[] block(RandomAccessFile in,long offset,long length) throws IOException {
        if(offset<0 || length<0 || length>MAX_BLOCK || offset>in.length()-length-5) throw new IOException();
        in.seek(offset);
        byte[] bytes=new byte[(int)length+5];in.readFully(bytes);
        int type=bytes[(int)length]&255;
        if(maskedCrc(bytes,0,(int)length+1)!=(int)number(bytes,(int)length+1,4)) throw new IOException();
        byte[] data=Arrays.copyOf(bytes,(int)length);
        if(type==0)return data;
        if(type==1)return snappy(data);
        throw new IOException();
    }
    private void readTable(File file) throws IOException {
        try(RandomAccessFile in=new RandomAccessFile(file,"r")) {
            if(in.length()<48)throw new IOException();
            in.seek(in.length()-48);
            byte[] footer=new byte[48];in.readFully(footer);
            if(number(footer,40,8)!=TABLE_MAGIC)throw new IOException();
            Cursor handles=new Cursor(footer,0);
            handles.varint();handles.varint();
            long indexOffset=handles.varint(), indexLength=handles.varint();
            byte[] index=block(in,indexOffset,indexLength);
            for(byte[] handle:values(index)) {
                Cursor h=new Cursor(handle,0);
                long offset=h.varint(), size=h.varint();
                byte[] data=block(in,offset,size);
                for(byte[] value:values(data)) scan(value,file.getPath()+":"+offset);
            }
        }
    }
    // LevelDB block entries use prefix-compressed keys and a restart table.
    private static List<byte[]> values(byte[] b) throws IOException {
        if(b.length<4)throw new IOException();
        long restarts=number(b,b.length-4,4);
        long end=b.length-4-4*restarts;
        if(end<0 || end>Integer.MAX_VALUE)throw new IOException();
        Cursor c=new Cursor(b,0);int keyLength=0;
        List<byte[]> values=new ArrayList<>();
        while(c.p<end) {
            int shared=c.size(), extra=c.size(), length=c.size();
            if(shared>keyLength || c.p+(long)extra+length>end)throw new IOException();
            keyLength=shared+extra;c.p+=extra;
            values.add(c.take(length));
        }
        return values;
    }
    // Raw Snappy block format used by LevelDB tables.
    public static byte[] snappy(byte[] input) throws IOException {
        Cursor c=new Cursor(input,0);int length=c.size(), p=0;
        byte[] out=new byte[length];
        while(c.p<input.length && p<length) {
            int tag=input[c.p++]&255, kind=tag&3, n, distance;
            if(kind==0) {
                int x=tag>>>2;
                if(x<60)n=x+1;
                else {
                    int count=x-59;
                    long raw=number(input,c.p,count);c.p+=count;
                    if(raw>=MAX_BLOCK)throw new IOException();
                    n=(int)raw+1;
                }
                if(n>length-p || n>input.length-c.p)throw new IOException();
                System.arraycopy(input,c.p,out,p,n);c.p+=n;p+=n;
            } else {
                if(kind==1) {
                    n=4+((tag>>>2)&7);
                    distance=((tag&0xe0)<<3)|(int)number(input,c.p,1);c.p++;
                } else {
                    n=1+(tag>>>2);int count=kind==2?2:4;
                    long d=number(input,c.p,count);c.p+=count;
                    if(d>Integer.MAX_VALUE)throw new IOException();
                    distance=(int)d;
                }
                if(distance<=0 || distance>p || n>length-p)throw new IOException();
                for(int i=0;i<n;i++){out[p]=out[p-distance];p++;}
            }
        }
        if(p!=length || c.p!=input.length)throw new IOException();
        return out;
    }
    private static final Set<String> FIELDS=new HashSet<>(Arrays.asList(
        "v","iterations","salt","nonce","ciphertext","updatedAt"));
    private static final Pattern JSON_FIELD=Pattern.compile(
        "\"(v|iterations|salt|nonce|ciphertext|updatedAt)\"\\s*:\\s*(?:\"([A-Za-z0-9+/=]*)\"|([0-9]+))");
    private void scanJson(byte[] bytes,String location) {
        // Some historical stores may contain JSON strings instead of clone
        // objects. Only decode a value if the ciphertext field marker exists.
        for(java.nio.charset.Charset charset: new java.nio.charset.Charset[]{
                StandardCharsets.UTF_8,StandardCharsets.UTF_16LE,StandardCharsets.UTF_16BE}) {
            byte[] marker="\"ciphertext\"".getBytes(charset);
            boolean present=false;
            outer: for(int i=0;i<=bytes.length-marker.length;i++) {
                if(bytes[i]!=marker[0])continue;
                for(int j=1;j<marker.length;j++)if(bytes[i+j]!=marker[j])continue outer;
                present=true;break;
            }
            if(!present)continue;
            String text=new String(bytes,charset);
            int end=0;
            while((end=text.indexOf("\"ciphertext\"",end))>=0) {
                int start=text.lastIndexOf('{',end);
                int close=text.indexOf('}',end);
                if(start<0 || close<0 || end-start>4096) {end+=12;continue;}
                Matcher match=JSON_FIELD.matcher(text.substring(start,close+1));
                Map<String,Object> fields=new LinkedHashMap<>();
                while(match.find()) {
                    try {
                        fields.put(match.group(1),match.group(2)!=null?match.group(2):Long.parseLong(match.group(3)));
                    } catch(NumberFormatException ignored) {}
                }
                if(fields.keySet().containsAll(FIELDS))sink.candidate(fields,location);
                end=close+1;
            }
        }
    }
    private static Object v8Value(Cursor c) throws IOException {
        while(c.p<c.b.length && c.b[c.p]==0)c.p++;
        if(c.p>=c.b.length)throw new IOException();
        int tag=c.b[c.p++]&255;
        if(tag=='"' || tag=='S' || tag=='c') {
            int n=c.size();
            if(tag=='c' && (n&1)!=0)throw new IOException();
            return new String(c.take(n),tag=='c'?StandardCharsets.UTF_16LE:
                tag=='"'?StandardCharsets.ISO_8859_1:StandardCharsets.UTF_8);
        }
        if(tag=='I') {long n=c.varint();return (n>>>1)^-(n&1);}
        if(tag=='U')return c.varint();
        if(tag=='N') {long bits=number(c.b,c.p,8);c.p+=8;return (long)Double.longBitsToDouble(bits);}
        throw new IOException();
    }
    // Chromium structured-clone strings are not JSON. Recognize only the
    // six known envelope properties. Authentication is still required.
    private void scan(byte[] bytes,String location) {
        scanJson(bytes,location);
        Map<String,Object> fields=new LinkedHashMap<>();
        for(int i=0;i<bytes.length;i++) {
            int tag=bytes[i]&255;
            if(tag!='"' && tag!='S' && tag!='c')continue;
            try {
                Cursor c=new Cursor(bytes,i);
                Object key=v8Value(c);
                if(!(key instanceof String) || !FIELDS.contains(key))continue;
                Object value=v8Value(c);
                if(key.equals("v") || fields.containsKey(key))fields.clear();
                fields.put((String)key,value);
                if(fields.keySet().containsAll(FIELDS)) {
                    sink.candidate(new LinkedHashMap<>(fields),location);
                    fields.clear();
                }
                i=c.p-1;
            } catch(IOException | RuntimeException ignored) { /* Unknown clone encoding. */ }
        }
    }
}
