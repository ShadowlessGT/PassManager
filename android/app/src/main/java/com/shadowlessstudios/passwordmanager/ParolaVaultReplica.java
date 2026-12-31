package com.shadowlessstudios.passwordmanager;

import android.util.AtomicFile;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.JSONObject;

/** App-private encrypted envelopes only. Each generation is immutable. */
@CapacitorPlugin(name = "ParolaVaultReplica")
public class ParolaVaultReplica extends Plugin {
    /** Only fixed diagnostic codes may reach logcat, including in release builds. */
    @PluginMethod public void syncDiagnostic(PluginCall call) {
        String step=call.getString("step"), code=call.getString("code");
        if (step != null && code != null &&
            step.matches("operation|connection|marker|legacy|key|local-state|sync|upload|verify|activate|confirmation") &&
            code.matches("[A-Z_]{3,64}|permission-denied|unauthenticated|unavailable|deadline-exceeded|resource-exhausted|failed-precondition")) {
            android.util.Log.w("ParolaSync", "step=" + step + " code=" + code);
        }
        call.resolve();
    }
    @PluginMethod public void cloudNetwork(PluginCall call) {
        try {
            android.net.ConnectivityManager manager=(android.net.ConnectivityManager)getContext().getSystemService(android.content.Context.CONNECTIVITY_SERVICE);
            android.net.Network network=manager==null?null:manager.getActiveNetwork();
            android.net.NetworkCapabilities caps=network==null?null:manager.getNetworkCapabilities(network);
            JSObject result=new JSObject();
            result.put("wifi",caps!=null && caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) && caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET));
            call.resolve(result);
        } catch(Exception e) {call.reject("Network status unavailable.");}
    }
    private File directory(boolean create) throws IOException {
        File dir = new File(getContext().getNoBackupFilesDir(), "vault-replica");
        if (create && !dir.isDirectory()) {
            if(!dir.mkdirs())throw new IOException("Storage unavailable");
            DurableFiles.syncDirectory(getContext().getNoBackupFilesDir());
        }
        return dir;
    }
    private File generation(String id,boolean create) throws IOException {
        if (id == null || !id.matches("[0-9]{13}-[a-f0-9-]{36}")) throw new IOException("Invalid identifier");
        return new File(directory(create), id + ".json");
    }
    private static byte[] readImmutable(File file) throws IOException {
        if(!file.isFile() || file.length()>Integer.MAX_VALUE)throw new IOException();
        // Legacy native replica API returns a byte array. Its array address
        // space is a platform constraint, not a configured vault-size limit.
        byte[] bytes=new byte[(int)file.length()];
        try(DataInputStream in=new DataInputStream(new FileInputStream(file))) {
            in.readFully(bytes);
            if(in.read()!=-1)throw new IOException();
        }
        return bytes;
    }
    @PluginMethod public void openForensic(PluginCall call) {
        try {
            android.content.Intent intent=new android.content.Intent(getContext(),VaultForensicActivity.class);
            intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch(Exception e) { call.reject("Notfallzugriff konnte nicht geöffnet werden."); }
    }
    @PluginMethod public void save(PluginCall call) {
        synchronized (ParolaVaultReplica.class) {
            try {
                String raw = call.getString("envelope");
                if (raw == null) throw new IOException();
                JSONObject env = new JSONObject(raw);
                if (env.optInt("v") != 1 || env.optInt("iterations") != 600000 ||
                    env.optString("salt").length() != 24 || env.optString("nonce").length() != 16 ||
                    env.optString("ciphertext").length() < 20) throw new IOException();
                String id = String.format(Locale.US, "%013d", System.currentTimeMillis()) + "-" + UUID.randomUUID();
                byte[] bytes = raw.getBytes(StandardCharsets.UTF_8);
                EncryptedReplicaWriter.write(generation(id,true),bytes,phase -> {});
                // Never prune during a save. A later retention pass must preserve
                // independently verified recovery generations.
                JSObject result = new JSObject();
                result.put("id", id);
                call.resolve(result);
            } catch (Exception e) {
                call.reject("Encrypted replica could not be saved or verified.");
            }
        }
    }
    @PluginMethod public void list(PluginCall call) {
        synchronized (ParolaVaultReplica.class) {
            try {
                File dir=directory(false);
                String[] files = dir.exists()?dir.list((d, name) -> name.length() == 55 && name.endsWith(".json") && name.substring(0,50).matches("[0-9]{13}-[a-f0-9-]{36}")):new String[0];
                if (files == null) throw new IOException();
                Arrays.sort(files, Collections.reverseOrder());
                JSObject result = new JSObject();
                org.json.JSONArray ids = new org.json.JSONArray();
                for (String name : files) ids.put(name.substring(0, name.length()-5));
                result.put("ids", ids);
                call.resolve(result);
            } catch (Exception e) { call.reject("Replica listing failed."); }
        }
    }
    @PluginMethod public void read(PluginCall call) {
        synchronized (ParolaVaultReplica.class) {
            try {
                byte[] bytes = readImmutable(generation(call.getString("id"),false));
                JSObject result = new JSObject();
                result.put("envelope", new String(bytes, StandardCharsets.UTF_8));
                call.resolve(result);
            } catch (Exception e) { call.reject("Replica could not be read."); }
        }
    }
    /** The caller must authenticate every candidate and both protected copies with the vault key. */
    @PluginMethod public void prune(PluginCall call) {
        synchronized (ParolaVaultReplica.class) {
            try {
                org.json.JSONArray ids=call.getArray("ids"), keep=call.getArray("protectedIds");
                String salt=call.getString("salt");
                pruneFiles(directory(false),ids,keep,salt);
                call.resolve();
            } catch(Exception e) {call.reject("Retention could not be safely completed.");}
        }
    }
    static void pruneFiles(File directory,org.json.JSONArray ids,org.json.JSONArray keep,String salt) throws Exception {
                if(ids==null || keep==null || ids.length()>256 || keep.length()!=2 || salt==null || salt.length()!=24 ||
                    keep.getString(0).equals(keep.getString(1))) throw new IOException();
                Set<String> protectedIds=new HashSet<>();
                Set<String> protectedNonces=new HashSet<>();
                for(int i=0;i<keep.length();i++) {
                    String id=keep.getString(i);
                    if(!id.matches("[0-9]{13}-[a-f0-9-]{36}"))throw new IOException();
                    JSONObject env=new JSONObject(new String(readImmutable(new File(directory,id+".json")),StandardCharsets.UTF_8));
                    if(!salt.equals(env.optString("salt")))throw new IOException();
                    protectedIds.add(id);
                    protectedNonces.add(env.optString("nonce"));
                }
                if(protectedNonces.size()!=2 || protectedNonces.contains(""))throw new IOException();
                List<AtomicFile> candidates=new ArrayList<>();
                for(int i=0;i<ids.length();i++) {
                    String id=ids.getString(i);
                    if(protectedIds.contains(id) || !id.matches("[0-9]{13}-[a-f0-9-]{36}"))throw new IOException();
                    AtomicFile file=new AtomicFile(new File(directory,id+".json"));
                    JSONObject env=new JSONObject(new String(readImmutable(file.getBaseFile()),StandardCharsets.UTF_8));
                    if(!salt.equals(env.optString("salt")))throw new IOException();
                    candidates.add(file);
                }
                for(AtomicFile file:candidates) {
                    file.delete();
                    if(file.getBaseFile().exists())throw new IOException();
                }
                if(!candidates.isEmpty())DurableFiles.syncDirectory(directory);
    }
}
