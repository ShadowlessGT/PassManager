package com.shadowlessstudios.passwordmanager;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.PluginMethod;
import java.io.OutputStream;
import java.io.InputStream;
import java.util.UUID;
import java.nio.charset.StandardCharsets;

/**
 * Android Storage Access Framework: user picks the final destination.
 * No intermediary plaintext CSV files, no broad storage permissions.
 */
@CapacitorPlugin(name = "ParolaDocumentExport")
public class ParolaDocumentExportPlugin extends Plugin {
    private OutputStream stream;
    private InputStream input;
    private Uri createdUri;
    private String session;
    private static final int CHUNK = 262144;

    private boolean validName(String name) {
        return name != null && !name.contains("/") && !name.contains("\\") && !name.contains("..");
    }

    // Document providers may be remote or expose pipes. Only use filesystem
    // capacity when the returned descriptor is a regular file.
    private long availableBytes(Uri uri) {
        try (android.os.ParcelFileDescriptor fd = getContext().getContentResolver().openFileDescriptor(uri, "r")) {
            if (fd == null || !android.system.OsConstants.S_ISREG(android.system.Os.fstat(fd.getFileDescriptor()).st_mode)) return -1;
            android.system.StructStatVfs stat = android.system.Os.fstatvfs(fd.getFileDescriptor());
            return stat.f_bavail * stat.f_frsize;
        } catch (Exception ignored) { return -1; }
    }

    @PluginMethod
    public void beginStream(PluginCall call) {
        String name = call.getString("filename");
        if (!validName(name)) { call.reject("Ungültiger Dateiname."); return; }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/octet-stream");
        intent.putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(call, intent, "streamSelected");
    }

    @ActivityCallback
    private synchronized void streamSelected(PluginCall call, ActivityResult result) {
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.reject("Speichern abgebrochen."); return;
        }
        if (stream != null || input != null) { call.reject("Dateizugriff bereits aktiv."); return; }
        try {
            Uri selected = result.getData().getData();
            // A provider may return an existing document. Never truncate it.
            try (android.database.Cursor cursor = getContext().getContentResolver().query(
                    selected, new String[]{android.provider.OpenableColumns.SIZE}, null, null, null)) {
                if (cursor == null || !cursor.moveToFirst() || cursor.isNull(0) || cursor.getLong(0) != 0) {
                    call.reject("Vorhandene Datei wird nicht überschrieben."); return;
                }
            }
            Long expected = call.getLong("expectedBytes");
            long available = availableBytes(selected);
            if (expected != null && expected > 0 && available >= 0 && expected > available) {
                call.reject("Nicht genügend Speicherplatz am gewählten Ziel."); return;
            }
            createdUri = selected;
            stream = getContext().getContentResolver().openOutputStream(createdUri, "w");
            if (stream == null) throw new java.io.IOException();
            session = UUID.randomUUID().toString();
            JSObject reply = new JSObject(); reply.put("session", session); call.resolve(reply);
        } catch (Exception ex) { closeStreams(true); call.reject("Datei kann nicht geöffnet werden."); }
    }

    @PluginMethod
    public synchronized void appendStream(PluginCall call) {
        String data = call.getString("data");
        if (stream == null || !java.util.Objects.equals(session, call.getString("session")) ||
            data == null || data.length() > ((CHUNK + 2) / 3) * 4) {
            call.reject("Ungültiges Dateisegment."); return;
        }
        try {
            byte[] bytes = Base64.decode(data, Base64.NO_WRAP);
            if (bytes.length > CHUNK) throw new java.io.IOException();
            stream.write(bytes); call.resolve();
        } catch (Exception ex) { closeStreams(true); call.reject("Dateisegment konnte nicht gespeichert werden."); }
    }

    @PluginMethod
    public synchronized void finishStream(PluginCall call) {
        if (stream == null || !java.util.Objects.equals(session, call.getString("session"))) {
            call.reject("Dateizugriff ungültig."); return;
        }
        try {
            stream.flush(); stream.close(); stream = null; session = null;
            JSObject reply = new JSObject(); reply.put("uri", createdUri.toString()); call.resolve(reply);
        } catch (Exception ex) { closeStreams(true); call.reject("Datei konnte nicht abgeschlossen werden."); }
    }

    // Reopen only the document just created by this plugin, never an arbitrary URI.
    @PluginMethod
    public synchronized void reopenStream(PluginCall call) {
        if (createdUri == null || stream != null || input != null) { call.reject("Datei nicht verfügbar."); return; }
        try {
            input = getContext().getContentResolver().openInputStream(createdUri);
            if (input == null) throw new java.io.IOException();
            session = UUID.randomUUID().toString();
            JSObject reply = new JSObject(); reply.put("session", session); call.resolve(reply);
        } catch (Exception ex) { closeStreams(false); call.reject("Gespeicherte Datei kann nicht erneut gelesen werden."); }
    }

    @PluginMethod
    public synchronized void readStream(PluginCall call) {
        if (input == null || !java.util.Objects.equals(session, call.getString("session"))) {
            call.reject("Dateizugriff ungültig."); return;
        }
        try {
            byte[] bytes = new byte[CHUNK]; int count = input.read(bytes);
            JSObject reply = new JSObject();
            reply.put("data", count < 0 ? "" : Base64.encodeToString(bytes, 0, count, Base64.NO_WRAP));
            reply.put("done", count < 0); call.resolve(reply);
        } catch (Exception ex) { closeStreams(false); call.reject("Datei konnte nicht gelesen werden."); }
    }

    @PluginMethod
    public synchronized void closeStream(PluginCall call) {
        boolean abort = Boolean.TRUE.equals(call.getBoolean("abort", false));
        if (session != null && !java.util.Objects.equals(session, call.getString("session"))) {
            call.reject("Dateizugriff ungültig."); return;
        }
        closeStreams(abort); call.resolve();
    }

    private void closeStreams(boolean abort) {
        try { if (stream != null) stream.close(); } catch (Exception ignored) {}
        try { if (input != null) input.close(); } catch (Exception ignored) {}
        stream = null; input = null; session = null;
        // Providers may return an existing URI. Leave any partial new document
        // for the user to remove rather than deleting a possibly existing one.
        createdUri = null;
    }

    @Override protected void handleOnDestroy() { closeStreams(false); super.handleOnDestroy(); }
    @PluginMethod
    public void saveDocument(PluginCall call) {
        String filename = call.getString("filename", "Parola-Export");
        String mime = call.getString("mimeType", "application/octet-stream");
        String contents = call.getString("contents");
        if (contents == null) {
            call.reject("Exportinhalt fehlt.");
            return;
        }
        if (filename.contains("/") || filename.contains("\\") || filename.contains("..")) {
            call.reject("Ungültiger Dateiname.");
            return;
        }
        String encoding = call.getString("encoding", "utf8");
        if (!"utf8".equals(encoding) && !"base64".equals(encoding)) {
            call.reject("Exportformat unbekannt.");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mime);
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        startActivityForResult(call, intent, "documentSelected");
    }

    @ActivityCallback
    private void documentSelected(PluginCall call, ActivityResult result) {
        if (result.getResultCode() != Activity.RESULT_OK ||
            result.getData() == null || result.getData().getData() == null) {
            call.reject("Speichern abgebrochen.");
            return;
        }
        Uri uri = result.getData().getData();
        String content = call.getString("contents");
        if (content == null) {
            call.reject("Exportinhalt fehlt.");
            return;
        }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "rwt")) {
            if (out == null) {
                call.reject("Datei kann nicht geöffnet werden.");
                return;
            }
            if ("base64".equals(call.getString("encoding", "utf8"))) {
                out.write(Base64.decode(content, Base64.DEFAULT));
            } else {
                out.write(content.getBytes(StandardCharsets.UTF_8));
            }
            out.flush();
            JSObject response = new JSObject();
            response.put("uri", uri.toString());
            call.resolve(response);
        } catch (Exception ex) {
            // Never log sensitive data or file contents in error messages.
            call.reject("Export konnte nicht gespeichert werden.");
        }
    }
}
