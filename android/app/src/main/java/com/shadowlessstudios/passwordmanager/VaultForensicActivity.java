package com.shadowlessstudios.passwordmanager;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.util.JsonReader;
import android.util.JsonToken;
import android.view.WindowManager;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONObject;

/**
 * Separate process, without a WebView or database engine. All source files
 * are opened read-only. Only an explicit system document export writes data.
 */
public class VaultForensicActivity extends Activity {
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final List<Found> found=new ArrayList<>();
    private LinearLayout content;
    private TextView status, preview;
    private Spinner sources;
    private EditText password;
    private Button unlock, export;
    private byte[] exportBytes;
    private Found authenticated;
    private int epoch;
    private boolean paused;
    private volatile boolean closed;
    private int skipped;
    private static final class Found {
        final String label; final byte[] envelope;
        Found(String label,byte[] envelope){this.label=label;this.envelope=envelope;}
        @Override public String toString(){return label;}
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        ScrollView scroll=new ScrollView(this);
        content=new LinearLayout(this);content.setOrientation(LinearLayout.VERTICAL);
        int pad=(int)(20*getResources().getDisplayMetrics().density);
        content.setPadding(pad,pad,pad,pad);scroll.addView(content);setContentView(scroll);
        TextView title=new TextView(this);title.setText("Parola · Forensischer Notfallzugriff");title.setTextSize(22);content.addView(title);
        status=new TextView(this);status.setText("Quellen werden ausschließlich gelesen.");content.addView(status);
        sources=new Spinner(this);content.addView(sources);
        password=new EditText(this);password.setSingleLine(true);
        password.setSaveEnabled(false);
        password.setInputType(129);password.setHint("Ursprüngliches Master-Passwort");content.addView(password);
        unlock=new Button(this);unlock.setText("Integrität prüfen und öffnen");unlock.setEnabled(false);content.addView(unlock);
        export=new Button(this);export.setText("Verschlüsselt exportieren");export.setEnabled(false);content.addView(export);
        preview=new TextView(this);preview.setSaveEnabled(false);content.addView(preview);
        sources.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener(){
            public void onItemSelected(AdapterView<?> parent,android.view.View view,int position,long id){resetPreview();}
            public void onNothingSelected(AdapterView<?> parent){resetPreview();}
        });
        unlock.setOnClickListener(v->openSelected());
        export.setOnClickListener(v->{
            Found item=(Found)sources.getSelectedItem();
            if(item==null || item.envelope==null || authenticated!=item)return;
            try {
                org.json.JSONObject wrapper=new org.json.JSONObject();
                wrapper.put("format","parola-encrypted-v1");
                wrapper.put("exportedAt",new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSSXXX",Locale.US).format(new Date()));
                wrapper.put("vault",new org.json.JSONObject(new String(item.envelope,StandardCharsets.UTF_8)));
                exportBytes=wrapper.toString().getBytes(StandardCharsets.UTF_8);
            } catch(Exception e) { return; }
            Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/x-parola")
                .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,"Parola-Recovery-"+UUID.randomUUID()+".parola");
            startActivityForResult(intent,41);
        });
        worker.execute(this::scan);
    }
    private void resetPreview() {
        if(authenticated!=null && status!=null)status.setText("Vorschau gesperrt. Kandidat erneut prüfen.");
        epoch++;authenticated=null;
        if(preview!=null)preview.setText("");
        if(export!=null)export.setEnabled(false);
    }
    @Override public void onResume() {super.onResume();paused=false;}
    @Override public void onPause() {
        if(authenticated!=null)status.setText("Vorschau gesperrt. Kandidat erneut prüfen.");
        paused=true;resetPreview();
        if(password!=null)password.setText("");
        super.onPause();
    }
    private void add(Map<String,Object> fields,String origin) {
        try { add(new JSONObject(fields),origin); } catch(Exception ignored) {}
    }
    private void add(JSONObject obj,String origin) {
        try {
            if(obj.getInt("v")!=1 || obj.getInt("iterations")!=600000)return;
            byte[] salt=Base64.decode(obj.getString("salt"),Base64.DEFAULT);
            byte[] nonce=Base64.decode(obj.getString("nonce"),Base64.DEFAULT);
            byte[] ciphertext=Base64.decode(obj.getString("ciphertext"),Base64.DEFAULT);
            if(salt.length!=16 || nonce.length!=12 || ciphertext.length<16)return;
            JSONObject clean=new JSONObject();
            clean.put("v",1);clean.put("iterations",600000);
            clean.put("salt",obj.getString("salt"));clean.put("nonce",obj.getString("nonce"));
            clean.put("ciphertext",obj.getString("ciphertext"));clean.put("updatedAt",obj.optLong("updatedAt",0));
            byte[] bytes=clean.toString().getBytes(StandardCharsets.UTF_8);
            long date=clean.optLong("updatedAt",0);
            String label=(date>0?new Date(date).toString():"Datum unbekannt")+" · "+origin+" · AES-GCM v1";
            for(Found existing:found) if(existing.label.equals(label) && Arrays.equals(existing.envelope,bytes))return;
            found.add(new Found(label,bytes));
        } catch(Exception ignored) { /* Invalid candidates are never opened. */ }
    }
    private void scan() {
        try {
            VaultForensicReader reader=new VaultForensicReader(this::add);
            File app=new File(getApplicationInfo().dataDir);
            walk(new File(app,"app_webview"),reader,0);
            File preservation=new File(app,"no_backup/p016-webview-preservation");
            File[] preserved=preservation.listFiles();
            if(preserved!=null) for(File snapshot:preserved) {
                if(closed)break;
                if(snapshot.isDirectory() && new File(snapshot,"complete").length()==1)
                    walk(new File(snapshot,"app_webview"),new VaultForensicReader((obj,origin)->add(obj,"Gesicherter WebView "+origin)),0);
            }
            File replicas=new File(app,"no_backup/vault-replica");
            File[] files=replicas.listFiles();
            if(files!=null) for(File f:files) {
                if(closed)break;
                if(!f.getName().matches("[0-9]{13}-[a-f0-9-]{36}\\.json") || !safeFile(replicas,f))continue;
                try {
                    byte[] bytes=readOnly(f);
                    add(new JSONObject(new String(bytes,StandardCharsets.UTF_8)),"Native Kopie "+f.getName());
                } catch(Exception e){skipped++;}
            }
        } catch(Exception e){skipped++;}
        runOnUiThread(()->{
            if(closed)return;
            List<Found> choices=new ArrayList<>();
            choices.add(new Found("Kandidat auswählen",null));choices.addAll(found);
            sources.setAdapter(new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,choices));
            unlock.setEnabled(!found.isEmpty());export.setEnabled(false);
            status.setText(found.size()+" Format-Kandidaten. "+skipped+
                " Quellen nicht lesbar. AES-GCM-Integrität noch ungeprüft. Format AES-256-GCM / PBKDF2-SHA256.");
        });
    }
    private boolean safeFile(File parent,File child) {
        try{return child.isFile() && child.getCanonicalFile().getParentFile().equals(parent.getCanonicalFile());}
        catch(Exception e){return false;}
    }
    private void walk(File dir,VaultForensicReader reader,int depth) {
        if(closed || depth>12 || !dir.isDirectory())return;
        File[] files=dir.listFiles();
        if(files==null){skipped++;return;}
        for(File f:files) {
            if(closed)break;
            try {
                if(!f.getCanonicalFile().getParentFile().equals(dir.getCanonicalFile()))continue;
                if(f.isDirectory())walk(f,reader,depth+1);
                else if(dir.getName().endsWith("leveldb") &&
                    (f.getName().endsWith(".log") || f.getName().endsWith(".ldb") || f.getName().endsWith(".sst")))
                    reader.read(f);
            } catch(Exception e){skipped++;}
        }
    }
    private byte[] readOnly(File f) throws IOException {
        if(f.length()>64*1024*1024)throw new IOException();
        try(DataInputStream in=new DataInputStream(new FileInputStream(f))) {
            byte[] bytes=new byte[(int)f.length()];in.readFully(bytes);return bytes;
        }
    }
    private void openSelected() {
        Found item=(Found)sources.getSelectedItem();
        if(item==null || item.envelope==null){status.setText("Bitte einen Kandidaten auswählen.");return;}
        resetPreview();
        final int attempt=epoch;
        status.setText("Lokale Integritätsprüfung läuft.");
        char[] secret=password.getText().toString().toCharArray();
        password.setText("");unlock.setEnabled(false);
        worker.execute(()->{
            byte[] clear=null,key=null;
            PBEKeySpec spec=null;
            int count=0,categoryCount=0;boolean valid=false;
            StringBuilder titles=new StringBuilder();
            Set<String> entryCategories=new HashSet<>();
            try {
                JSONObject e=new JSONObject(new String(item.envelope,StandardCharsets.UTF_8));
                spec=new PBEKeySpec(secret,Base64.decode(e.getString("salt"),Base64.DEFAULT),600000,256);
                key=SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
                Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE,new SecretKeySpec(key,"AES"),
                    new GCMParameterSpec(128,Base64.decode(e.getString("nonce"),Base64.DEFAULT)));
                clear=cipher.doFinal(Base64.decode(e.getString("ciphertext"),Base64.DEFAULT));
                try(JsonReader json=new JsonReader(new InputStreamReader(new ByteArrayInputStream(clear),StandardCharsets.UTF_8))) {
                    json.beginObject();boolean entries=false,version=false;
                    while(json.hasNext()) {
                        String name=json.nextName();
                        if(name.equals("entries") && json.peek()==JsonToken.BEGIN_ARRAY) {
                            json.beginArray();
                            while(json.hasNext()){
                                count++;
                                if(json.peek()!=JsonToken.BEGIN_OBJECT){json.skipValue();continue;}
                                String title="";
                                json.beginObject();
                                while(json.hasNext()){
                                    String field=json.nextName();
                                    if(field.equals("title") && json.peek()==JsonToken.STRING)title=json.nextString();
                                    else if(field.equals("categories") && json.peek()==JsonToken.BEGIN_ARRAY){
                                        json.beginArray();while(json.hasNext()){
                                            if(json.peek()==JsonToken.STRING)entryCategories.add(json.nextString());else json.skipValue();
                                        }json.endArray();
                                    } else json.skipValue();
                                }
                                json.endObject();titles.append(title).append('\n');
                            }
                            json.endArray();entries=true;
                        } else if(name.equals("categories") && json.peek()==JsonToken.BEGIN_ARRAY) {
                            json.beginArray();while(json.hasNext()){json.skipValue();categoryCount++;}json.endArray();
                        } else if(name.equals("version") && json.peek()==JsonToken.NUMBER)version=json.nextInt()==1;
                        else json.skipValue();
                    }
                    json.endObject();valid=entries && version && json.peek()==JsonToken.END_DOCUMENT;
                }
            } catch(Exception ignored) { valid=false; }
            finally {
                Arrays.fill(secret,'\0');if(spec!=null)spec.clearPassword();
                if(key!=null)Arrays.fill(key,(byte)0);if(clear!=null)Arrays.fill(clear,(byte)0);
            }
            final int n=count,categories=categoryCount>0?categoryCount:entryCategories.size();
            final boolean ok=valid;
            runOnUiThread(()->{
                if(closed)return;
                unlock.setEnabled(true);
                if(paused || epoch!=attempt || sources.getSelectedItem()!=item)return;
                if(ok){authenticated=item;export.setEnabled(true);preview.setText(titles.toString());}
                status.setText(ok?"AES-GCM bestätigt. "+n+" Einträge, "+categories+" Kategorien. Schreibgeschützt.":
                    "Keine Bestätigung. Passwort falsch, Format nicht unterstützt oder Daten beschädigt.");
            });
        });
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        byte[] bytes=exportBytes;exportBytes=null;
        if(request!=41 || result!=RESULT_OK || data==null || bytes==null)return;
        Uri uri=data.getData();
        try {
            if(uri==null)throw new IOException();
            try(android.content.res.AssetFileDescriptor fd=getContentResolver().openAssetFileDescriptor(uri,"r")){
                if(fd==null || fd.getLength()!=0)throw new IOException("Document is not confirmed empty");
            }
            try(OutputStream out=getContentResolver().openOutputStream(uri,"w")) {
            if(out==null)throw new IOException();
            out.write(bytes);status.setText("Verschlüsselter Export erstellt.");
            }
        } catch(Exception e){status.setText("Export fehlgeschlagen.");}
    }
    @Override public void onDestroy() {
        closed=true;worker.shutdownNow();found.clear();exportBytes=null;super.onDestroy();
    }
}
