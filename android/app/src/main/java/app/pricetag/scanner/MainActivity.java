package app.pricetag.scanner;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/** One full-screen page, served from inside the app. The camera, files, links and the back button are wired up here. */
public final class MainActivity extends Activity {
    static final int ASK_CAMERA = 1, ASK_SAVE = 2, PICK = 3;
    private static final String HOME = "https://appassets.androidplatform.net/"; // set aside by Google for pages that live inside an app
    private static final int OLDEST = 111; // the page's styles need at least this version

    private static long lastCrash; // kept while the app is, across a restart of this screen
    private WebView web;
    private Phone phone;
    private PermissionRequest waiting;
    private ValueCallback<Uri[]> picking;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        if (Build.VERSION.SDK_INT >= 30) { getWindow().getDecorView(); getWindow().getInsetsController().setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS); } // white icons on the dark ground
        if (version() < OLDEST) { say(R.string.old_webview, R.string.update, v -> open(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.webview")))); return; }
        phone = new Phone(this);
        start();
    }

    private static int version() {
        try { PackageInfo p = WebView.getCurrentWebViewPackage(); return p == null ? 0 : Integer.parseInt(p.versionName.split("\\.")[0]); } catch (RuntimeException e) { return 0; }
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void start() {
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.ground));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true); // the photos the person picked
        s.setSupportZoom(false);
        s.setTextZoom(Math.round(getResources().getConfiguration().fontScale * 100)); // follow the phone's text size
        web.addJavascriptInterface(phone, "Phone");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Asks());

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.ground));
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener((v, in) -> {
            int top, bottom, keys;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                top = bars.top; bottom = bars.bottom; keys = in.getInsets(WindowInsets.Type.ime()).bottom;
            } else {
                top = in.getSystemWindowInsetTop(); bottom = in.getStableInsetBottom(); keys = in.getSystemWindowInsetBottom() > bottom ? in.getSystemWindowInsetBottom() : 0;
            }
            v.setPadding(0, 0, 0, keys); // the page ends above the keyboard
            edges(top, keys > 0 ? 0 : bottom);
            return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : in.consumeSystemWindowInsets();
        });
        setContentView(root);
        root.requestApplyInsets();
        root.post(() -> { if (web != null) web.loadUrl(HOME); }); // after the edges are known, so nothing jumps
    }

    private void edges(int top, int bottom) {
        float d = getResources().getDisplayMetrics().density;
        String e = Math.round(top / d) + "," + Math.round(bottom / d);
        if (e.equals(phone.edges)) return;
        phone.edges = e;
        web.evaluateJavascript("window.phoneEdges&&phoneEdges(" + e + ")", null);
    }

    /** The two things that can go wrong before there is a page to say so. */
    private void say(int words, int button, View.OnClickListener press) {
        float d = getResources().getDisplayMetrics().density;
        int m = Math.round(24 * d);
        TextView t = new TextView(this); t.setText(words); t.setTextSize(18); t.setLineSpacing(0, 1.25f); t.setTextColor(getColor(R.color.light));
        Button go = new Button(this); go.setText(button); go.setAllCaps(false); go.setTextSize(17); go.setTypeface(Typeface.DEFAULT_BOLD); go.setTextColor(getColor(R.color.ground));
        GradientDrawable shape = new GradientDrawable(); shape.setColor(getColor(R.color.now)); shape.setCornerRadius(12 * d);
        go.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33000000), shape, null)); go.setStateListAnimator(null); go.setMinHeight(Math.round(56 * d));
        go.setOnClickListener(press);
        LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setGravity(Gravity.CENTER); l.setPadding(m, m, m, m); l.setBackgroundColor(getColor(R.color.ground));
        l.addView(t); LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT); p.topMargin = m; l.addView(go, p);
        setContentView(l);
    }

    /** Hand something to another app. */
    void open(Intent i) {
        try { startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (ActivityNotFoundException | SecurityException e) { Toast.makeText(this, R.string.no_app, Toast.LENGTH_LONG).show(); }
    }

    // ------------------------------------------------------------------ the page's files, and links out of it

    private static final Map<String, String> TYPES = Map.of("html", "text/html", "js", "text/javascript", "css", "text/css", "webp", "image/webp", "png", "image/png", "woff2", "font/woff2", "txt", "text/plain");

    private final class Pages extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
            Uri u = q.getUrl();
            if (!HOME.equals(u.getScheme() + "://" + u.getAuthority() + "/")) return null;
            String path = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath(), type = TYPES.get(path.substring(path.lastIndexOf('.') + 1));
            try {
                if (type == null || path.contains("..")) throw new IOException(path);
                return new WebResourceResponse(type, type.startsWith("text/") ? "utf-8" : null, 200, "OK", Collections.singletonMap("Cache-Control", "no-cache"), getAssets().open("www" + path));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        }

        /** Every link leaves the app: to the selling app if it is installed, otherwise to the browser. */
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) {
            Uri u = q.getUrl();
            if (u.toString().startsWith(HOME)) return false;
            if ("https".equals(u.getScheme())) open(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
            return true;
        }

        /** Android can close the page's process to free memory. Start it again instead of closing the app, but not for ever. */
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            ((ViewGroup) v.getParent()).removeView(v); v.destroy(); web = null;
            long now = SystemClock.elapsedRealtime();
            boolean again = d.didCrash() && lastCrash > 0 && now - lastCrash < 5 * 60_000;
            if (d.didCrash()) lastCrash = now;
            if (again) say(R.string.stopped, R.string.again, x -> recreate()); else recreate();
            return true;
        }
    }

    // ------------------------------------------------------------------ the camera, and picking photos

    private final class Asks extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest q) {
            boolean ours = HOME.startsWith(q.getOrigin().toString()) && Arrays.asList(q.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE);
            if (!ours) { q.deny(); return; }
            if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) { allow(q); return; }
            waiting = q;
            requestPermissions(new String[]{Manifest.permission.CAMERA}, ASK_CAMERA);
        }

        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
            if (picking != null) picking.onReceiveValue(null);
            picking = done;
            if (Build.VERSION.SDK_INT >= 33) try {
                startActivityForResult(new Intent(MediaStore.ACTION_PICK_IMAGES).putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, Math.min(30, MediaStore.getPickImagesMaxLimit())), PICK);
                return true;
            } catch (ActivityNotFoundException e) { /* a phone without the photo picker: use the file picker */ }
            try {
                startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "video/*"}).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), PICK);
                return true;
            } catch (ActivityNotFoundException e) { picking = null; return false; }
        }
    }
    private static void allow(PermissionRequest q) { q.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}); }

    @Override public void onRequestPermissionsResult(int code, String[] names, int[] got) {
        if (code != ASK_CAMERA || waiting == null) return;
        if (got.length > 0 && got[0] == PackageManager.PERMISSION_GRANTED) allow(waiting); else waiting.deny();
        waiting = null;
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code != PICK || picking == null) return;
        List<Uri> l = new ArrayList<>();
        if (result == RESULT_OK && data != null) {
            ClipData c = data.getClipData();
            if (c != null) for (int n = 0; n < c.getItemCount(); n++) l.add(c.getItemAt(n).getUri());
            else if (data.getData() != null) l.add(data.getData());
        }
        picking.onReceiveValue(l.isEmpty() ? null : l.toArray(new Uri[0]));
        picking = null;
    }

    // ------------------------------------------------------------------ back, and coming and going

    @SuppressLint("GestureBackNavigation")
    @Override public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("!!(window.phoneBack&&phoneBack())", more -> { if (!"true".equals(more)) moveTaskToBack(true); });
    }
    @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onDestroy() {
        if (web != null) { ((ViewGroup) web.getParent()).removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }
}
