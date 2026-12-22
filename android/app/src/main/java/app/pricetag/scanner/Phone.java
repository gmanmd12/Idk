package app.pricetag.scanner;

import android.Manifest;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/** Everything the page may ask of the phone. Only the app's own page can reach it: nothing else is ever loaded. */
final class Phone {
    private final MainActivity a;
    private final Vault vault;
    volatile String edges = "0,0";

    Phone(MainActivity a) { this.a = a; vault = new Vault(a); }

    @JavascriptInterface public String key() { return vault.get(); }
    @JavascriptInterface public String setKey(String key) { return vault.set(key == null ? "" : key) ? "" : "not kept"; }

    /** The space under the clock and above the gesture bar, in page pixels: "top,bottom". */
    @JavascriptInterface public String edges() { return edges; }

    @JavascriptInterface public void awake(boolean on) {
        a.runOnUiThread(() -> { if (on) a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else a.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); });
    }

    @JavascriptInterface public boolean copy(String text) {
        try { clipboard().setPrimaryClip(ClipData.newPlainText("", text)); return true; } catch (RuntimeException e) { return false; }
    }

    /** Only ever called when the person presses "Paste my key". */
    @JavascriptInterface public String paste() {
        try {
            ClipData c = clipboard().getPrimaryClip();
            CharSequence t = c == null || c.getItemCount() == 0 ? null : c.getItemAt(0).coerceToText(a);
            return t == null ? "" : t.toString();
        } catch (RuntimeException e) { return ""; }
    }
    private ClipboardManager clipboard() { return (ClipboardManager) a.getSystemService(Context.CLIPBOARD_SERVICE); }

    @JavascriptInterface public void settings() {
        a.runOnUiThread(() -> a.open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", a.getPackageName(), null))));
    }

    /** Pictures go to the gallery, so the selling apps can pick them. Anything else goes to Downloads. Answers "" when saved. */
    @JavascriptInterface public String save(String name, String type, String base64) {
        boolean pic = type.startsWith("image/");
        name = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "-");
        String folder = pic ? Environment.DIRECTORY_PICTURES + "/" + a.getString(R.string.app_name) : Environment.DIRECTORY_DOWNLOADS;
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= 29) {
                ContentResolver r = a.getContentResolver();
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                v.put(MediaStore.MediaColumns.MIME_TYPE, type);
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, folder);
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                Uri u = r.insert(pic ? MediaStore.Images.Media.EXTERNAL_CONTENT_URI : MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) return "not saved";
                try (OutputStream o = r.openOutputStream(u)) { o.write(data); } catch (Exception e) { r.delete(u, null, null); throw e; }
                v.clear();
                v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                r.update(u, v, null, null);
                return "";
            }
            if (a.checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                a.runOnUiThread(() -> a.requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, MainActivity.ASK_SAVE));
                return "ask";
            }
            File dir = new File(Environment.getExternalStorageDirectory(), folder);
            if (!dir.isDirectory() && !dir.mkdirs()) return "not saved";
            File f = new File(dir, name);
            for (int n = 1; f.exists(); n++) f = new File(dir, name.replaceFirst("(\\.[^.]*)?$", "-" + n + "$1"));
            try (OutputStream o = new FileOutputStream(f)) { o.write(data); }
            MediaScannerConnection.scanFile(a, new String[]{f.getPath()}, new String[]{type}, null);
            return "";
        } catch (Exception e) { return "not saved"; }
    }
}
