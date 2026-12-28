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
    private File directory() throws IOException {
        File dir = new File(getContext().getNoBackupFilesDir(), "vault-replica");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Storage unavailable");
        return dir;
    }
    private File generation(String id) throws IOException {
        if (id == null || !id.matches("[0-9]{13}-[a-f0-9-]{36}")) throw new IOException("Invalid identifier");
        return new File(directory(), id + ".json");
    }
    @PluginMethod public void save(PluginCall call) {
        synchronized (ParolaVaultReplica.class) {
            AtomicFile atomic = null;
            FileOutputStream stream = null;
            try {
                String raw = call.getString("envelope");
                if (raw == null || raw.length() > 100000000) throw new IOException();
                JSONObject env = new JSONObject(raw);
                if (env.optInt("v") != 1 || env.optInt("iterations") != 600000 ||
                    env.optString("salt").length() != 24 || env.optString("nonce").length() != 16 ||
                    env.optString("ciphertext").length() < 20) throw new IOException();
                String id = String.format(Locale.US, "%013d", System.currentTimeMillis()) + "-" + UUID.randomUUID();
                atomic = new AtomicFile(generation(id));
                byte[] bytes = raw.getBytes(StandardCharsets.UTF_8);
                stream = atomic.startWrite();
                stream.write(bytes);
                atomic.finishWrite(stream);
                stream = null;
                if (!Arrays.equals(bytes, atomic.readFully())) throw new IOException();
                // Retain up to 30 generations per key. Unreadable files are
                // preserved for manual recovery rather than discarded.
                File[] files = directory().listFiles((dir, name) -> name.length() == 55 &&
                    name.endsWith(".json") && name.substring(0,50).matches("[0-9]{13}-[a-f0-9-]{36}"));
                if (files != null) {
                    Arrays.sort(files, (a,b) -> b.getName().compareTo(a.getName()));
                    int count = 0;
                    for (File file : files) {
                        try {
                            JSONObject saved = new JSONObject(new String(new AtomicFile(file).readFully(), StandardCharsets.UTF_8));
                            if (env.optString("salt").equals(saved.optString("salt")) && ++count > 30)
                                new AtomicFile(file).delete();
                        } catch (Exception ignored) { /* Preserve unreadable generations. */ }
                    }
                }
                JSObject result = new JSObject();
                result.put("id", id);
                call.resolve(result);
            } catch (Exception e) {
                if (atomic != null && stream != null) atomic.failWrite(stream);
                call.reject("Encrypted replica could not be saved or verified.");
            }
        }
    }
    @PluginMethod public void list(PluginCall call) {
        synchronized (ParolaVaultReplica.class) {
            try {
                String[] files = directory().list((dir, name) -> name.length() == 55 && name.endsWith(".json") && name.substring(0,50).matches("[0-9]{13}-[a-f0-9-]{36}"));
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
                byte[] bytes = new AtomicFile(generation(call.getString("id"))).readFully();
                JSObject result = new JSObject();
                result.put("envelope", new String(bytes, StandardCharsets.UTF_8));
                call.resolve(result);
            } catch (Exception e) { call.reject("Replica could not be read."); }
        }
    }

    // Called only for an explicit local erase or after a verified password rotation.
    @PluginMethod public void purge(PluginCall call) {
        synchronized (ParolaVaultReplica.class) {
            try {
                String keep = call.getString("keepSalt");
                File[] files = directory().listFiles((dir, name) -> name.length() == 55 && name.endsWith(".json") && name.substring(0,50).matches("[0-9]{13}-[a-f0-9-]{36}"));
                if (files == null) throw new IOException();
                for (File file : files) {
                    AtomicFile atomic = new AtomicFile(file);
                    if (keep != null) {
                        JSONObject env = new JSONObject(new String(atomic.readFully(), StandardCharsets.UTF_8));
                        if (keep.equals(env.optString("salt"))) continue;
                    }
                    atomic.delete();
                    if (file.exists()) throw new IOException();
                }
                call.resolve();
            } catch (Exception e) { call.reject("Replica cleanup incomplete."); }
        }
    }
}
