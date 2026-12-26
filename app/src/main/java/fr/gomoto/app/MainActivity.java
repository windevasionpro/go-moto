package fr.gomoto.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.database.Cursor;
import android.provider.ContactsContract;
import org.json.JSONObject;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import androidx.webkit.WebViewAssetLoader;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    static final int REQ_FILE = 41;
    static final int REQ_PERMS = 42;
    static final int REQ_CONTACT = 43;
    static final int REQ_GPS = 44;
    static final int REQ_VOICE = 45;
    int contactCbId = 0;
    WebView web;
    Bridge bridge;
    private ValueCallback<Uri[]> fileCb;

    private void takeDo(Intent i) {
        if (i == null) return;
        takeGeo(i);
        if (i.getComponent() != null && i.getComponent().getClassName().endsWith("VoiceAlias") && !i.getBooleanExtra("voice_done", false)) {
            i.putExtra("voice_done", true);
            getSharedPreferences(Bridge.PREFS, MODE_PRIVATE).edit().putString("pending_do", "voice").apply();
        }
        String d = i.getStringExtra("do");
        if (d != null) { getSharedPreferences(Bridge.PREFS, MODE_PRIVATE).edit().putString("pending_do", d).apply(); i.removeExtra("do"); }
    }


    /* ---------- adresse / point reçu d'une autre appli (Maps, SMS, contacts...) ---------- */
    private static final java.util.regex.Pattern P_AT = java.util.regex.Pattern.compile("@(-?\\d{1,2}\\.\\d+),(-?\\d{1,3}\\.\\d+)");
    private static final java.util.regex.Pattern P_34 = java.util.regex.Pattern.compile("!3d(-?\\d{1,2}\\.\\d+)!4d(-?\\d{1,3}\\.\\d+)");
    private static final java.util.regex.Pattern P_LL = java.util.regex.Pattern.compile("(?:^|[=:/,\\s])(-?\\d{1,2}\\.\\d+)\\s*,\\s*(-?\\d{1,3}\\.\\d+)");
    private static final java.util.regex.Pattern P_URL = java.util.regex.Pattern.compile("https?://\\S+");

    private void putGeo(double lat, double lon, String label, String q) {
        try {
            org.json.JSONObject o = new org.json.JSONObject();
            if (!Double.isNaN(lat) && !(lat == 0 && lon == 0)) { o.put("lat", lat); o.put("lon", lon); }
            if (label != null && !label.trim().isEmpty()) o.put("label", label.trim());
            if (q != null && !q.trim().isEmpty()) o.put("q", q.trim());
            if (o.length() == 0) return;
            getSharedPreferences(Bridge.PREFS, MODE_PRIVATE).edit().putString("pending_geo", o.toString()).apply();
            runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript("window.onNativeResume&&window.onNativeResume()", null); } });
        } catch (Exception ignored) { }
    }

    private static double[] coords(String s) {
        if (s == null) return null;
        try { s = java.net.URLDecoder.decode(s, "UTF-8"); } catch (Exception ignored) { }
        java.util.regex.Matcher m = P_34.matcher(s);
        if (m.find()) return new double[]{Double.parseDouble(m.group(1)), Double.parseDouble(m.group(2))};
        m = P_AT.matcher(s);
        if (m.find()) return new double[]{Double.parseDouble(m.group(1)), Double.parseDouble(m.group(2))};
        m = P_LL.matcher(s);
        if (m.find()) return new double[]{Double.parseDouble(m.group(1)), Double.parseDouble(m.group(2))};
        return null;
    }

    private static String placeName(String url) {
        try {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("/place/([^/@?]+)").matcher(url);
            if (m.find()) return java.net.URLDecoder.decode(m.group(1).replace('+', ' '), "UTF-8");
        } catch (Exception ignored) { }
        return null;
    }

    private void takeGeo(Intent i) {
        String a = i.getAction();
        if (i.getBooleanExtra("geo_done", false)) return;
        if (Intent.ACTION_VIEW.equals(a) && i.getData() != null) {
            i.putExtra("geo_done", true);
            Uri u = i.getData(); String sch = u.getScheme() == null ? "" : u.getScheme();
            if ("geo".equals(sch)) {
                String ssp = u.getSchemeSpecificPart(); // lat,lon?q=...
                String base = ssp.split("\\?")[0], q = null, label = null;
                int qi = ssp.indexOf("q=");
                if (qi >= 0) { q = ssp.substring(qi + 2); int amp = q.indexOf('&'); if (amp >= 0) q = q.substring(0, amp); try { q = java.net.URLDecoder.decode(q, "UTF-8"); } catch (Exception ignored) { } }
                if (q != null) { java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\(([^)]*)\\)").matcher(q); if (m.find()) { label = m.group(1); q = q.substring(0, m.start()).trim(); } }
                double[] c = coords(q); if (c == null) c = coords(base);
                if (c != null) putGeo(c[0], c[1], label != null ? label : (q != null && coords(q) == null ? q : null), null);
                else putGeo(Double.NaN, 0, label, q);
                return;
            }
            if ("google.navigation".equals(sch)) {
                String ssp = u.getSchemeSpecificPart(), q = ssp;
                int qi = ssp.indexOf("q="); if (qi >= 0) { q = ssp.substring(qi + 2); int amp = q.indexOf('&'); if (amp >= 0) q = q.substring(0, amp); }
                try { q = java.net.URLDecoder.decode(q, "UTF-8"); } catch (Exception ignored) { }
                double[] c = coords(q);
                if (c != null) putGeo(c[0], c[1], null, null); else putGeo(Double.NaN, 0, null, q);
                return;
            }
            fromUrl(u.toString(), null);
            return;
        }
        if (Intent.ACTION_SEND.equals(a)) {
            String t = i.getStringExtra(Intent.EXTRA_TEXT);
            if (t == null) return;
            i.putExtra("geo_done", true);
            java.util.regex.Matcher m = P_URL.matcher(t);
            String url = m.find() ? m.group() : null;
            String rest = (url != null ? t.replace(url, "") : t).replaceAll("\\s*\\n\\s*", ", ").replaceAll("^[,\\s]+|[,\\s]+$", "");
            String sub = i.getStringExtra(Intent.EXTRA_SUBJECT);
            if (rest.isEmpty() && sub != null) rest = sub;
            if (url != null) fromUrl(url, rest); else putGeo(Double.NaN, 0, null, rest);
        }
    }

    private void fromUrl(final String url, final String text) {
        double[] c = coords(url);
        String nm = placeName(url);
        if (c != null) { putGeo(c[0], c[1], text != null && !text.isEmpty() ? text : nm, null); return; }
        new Thread(new Runnable() { @Override public void run() {
            String u = url;
            try {
                for (int k = 0; k < 5; k++) {
                    java.net.HttpURLConnection h = (java.net.HttpURLConnection) new java.net.URL(u).openConnection();
                    h.setInstanceFollowRedirects(false); h.setConnectTimeout(6000); h.setReadTimeout(6000);
                    h.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14)");
                    int code = h.getResponseCode(); String loc = h.getHeaderField("Location"); h.disconnect();
                    if (code >= 300 && code < 400 && loc != null) { u = new java.net.URL(new java.net.URL(u), loc).toString(); if (coords(u) != null) break; } else break;
                }
            } catch (Exception ignored) { }
            double[] cc = coords(u); String n2 = placeName(u);
            String lab = text != null && !text.isEmpty() ? text : n2;
            if (cc != null) putGeo(cc[0], cc[1], lab, null);
            else putGeo(Double.NaN, 0, null, lab);
        } }).start();
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i != null && "fr.gomoto.app.INSTALL_STATUS".equals(i.getAction())) { installStatus(i); return; }
        setIntent(i);
        takeDo(i);
    }

    /* statut de la mise à jour : on affiche la confirmation Android, ou l'erreur exacte */
    private void installStatus(Intent i) {
        int st = i.getIntExtra(android.content.pm.PackageInstaller.EXTRA_STATUS, -999);
        String msg = i.getStringExtra(android.content.pm.PackageInstaller.EXTRA_STATUS_MESSAGE);
        log("install statut " + st + " " + msg);
        if (st == android.content.pm.PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) { try { startActivity(confirm); } catch (Exception e) { js("window.onUpdateProgress&&onUpdateProgress(-4)"); } }
        } else if (st != android.content.pm.PackageInstaller.STATUS_SUCCESS) {
            js("window.onUpdateProgress&&onUpdateProgress(-3," + org.json.JSONObject.quote(msg == null ? "code " + st : msg) + ")");
        }
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#3a3a44"));
        w.setNavigationBarColor(Color.parseColor("#2f2f37"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#3a3a44"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        /* l'appli est servie par WebViewAssetLoader : aucun accès direct aux fichiers n'est nécessaire */
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setGeolocationEnabled(false);

        bridge = new Bridge(this);
        web.addJavascriptInterface(bridge, "Native");
        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return loader.shouldInterceptRequest(req.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                String url = req.getUrl().toString();
                if ("appassets.androidplatform.net".equals(req.getUrl().getHost())) return false;
                openExternal(url);
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
                if (m.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR || m.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.WARNING)
                    log("JS " + m.messageLevel().name().charAt(0) + " " + m.message() + " (" + String.valueOf(m.sourceId()).replaceAll(".*/", "") + ":" + m.lineNumber() + ")");
                return super.onConsoleMessage(m);
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILE);
                } catch (ActivityNotFoundException e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });
        setContentView(web);
        log("démarrage · Android " + android.os.Build.VERSION.SDK_INT + " · WebView " + webViewVersion());
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html");
        Bridge.askBasicPermissions(this);
        watchdog(12000);
    }

    /* ---------- journal de démarrage + chien de garde (si l'appli reste figée, on montre pourquoi) ---------- */
    final java.util.ArrayList<String> logs = new java.util.ArrayList<>();
    private final long t0 = System.currentTimeMillis();
    synchronized void log(String s) { logs.add(((System.currentTimeMillis() - t0) / 100) / 10.0 + "s " + s); if (logs.size() > 60) logs.remove(0); }
    private String webViewVersion() { try { if (android.os.Build.VERSION.SDK_INT < 26) return "?"; android.content.pm.PackageInfo pi = WebView.getCurrentWebViewPackage(); return pi == null ? "?" : pi.versionName; } catch (Throwable e) { return "?"; } }
    private boolean dogShown = false;
    private void watchdog(long ms) {
        final android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());
        h.postDelayed(new Runnable() { @Override public void run() {
            if (web == null || dogShown) return;
            final boolean[] answered = {false};
            web.evaluateJavascript("(function(){var a=document.getElementById('app');return (a?a.innerHTML.length:-1)+'|'+(window.__step||'')})()", new ValueCallback<String>() {
                @Override public void onReceiveValue(String v) {
                    answered[0] = true;
                    String r = v == null ? "" : v.replace("\"", "");
                    int n = -1; try { n = Integer.parseInt(r.split("\\|")[0]); } catch (Exception ignored) { }
                    if (n < 50) showDog("L'appli ne s'est pas affichée (étape : " + (r.contains("|") ? r.substring(r.indexOf('|') + 1) : "?") + ")");
                }
            });
            h.postDelayed(new Runnable() { @Override public void run() { if (!answered[0]) showDog("L'appli est bloquée (le code ne répond plus)"); } }, 4000);
        } }, ms);
    }
    private void showDog(String why) {
        if (dogShown || isFinishing()) return; dogShown = true; log(why);
        final StringBuilder sb = new StringBuilder(); synchronized (this) { for (String l : logs) sb.append(l).append('\n'); }
        android.widget.TextView tv = new android.widget.TextView(this); tv.setText(sb.toString()); tv.setTextIsSelectable(true); tv.setTextSize(11); tv.setPadding(40, 20, 40, 20);
        android.widget.ScrollView sv = new android.widget.ScrollView(this); sv.addView(tv);
        new android.app.AlertDialog.Builder(this).setTitle("🛠️ " + why).setView(sv)
            .setPositiveButton("Réessayer", new android.content.DialogInterface.OnClickListener() { @Override public void onClick(android.content.DialogInterface d, int i) { dogShown = false; web.clearCache(true); web.reload(); watchdog(12000); } })
            .setNeutralButton("Copier", new android.content.DialogInterface.OnClickListener() { @Override public void onClick(android.content.DialogInterface d, int i) {
                android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE); if (cm != null) cm.setPrimaryClip(android.content.ClipData.newPlainText("Go Ride", sb.toString())); android.widget.Toast.makeText(MainActivity.this, "Copié : colle-le à Claude", android.widget.Toast.LENGTH_LONG).show(); dogShown = false; } })
            .setNegativeButton("Fermer", null).show();
    }

    void applyTheme(String theme) {
        String bg = "#1F1A14", nav = "#14110D";
        boolean light = false;
        if ("clair".equals(theme) || "beige".equals(theme)) { bg = "#F1E8D6"; nav = "#3A3125"; light = true; }
        else if ("sable".equals(theme)) { bg = "#3a3a44"; nav = "#2f2f37"; }
        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor(bg));
        w.setNavigationBarColor(Color.parseColor(nav));
        View d = w.getDecorView();
        int flags = d.getSystemUiVisibility();
        flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        if (light) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        else flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        d.setSystemUiVisibility(flags);
        if (web != null) web.setBackgroundColor(Color.parseColor(bg));
    }

    /** Schémas de liens que l'appli a le droit d'ouvrir dans une autre appli. */
    private static final java.util.Set<String> SAFE_SCHEMES = new java.util.HashSet<>(java.util.Arrays.asList(
            "http", "https", "tel", "sms", "smsto", "mailto", "geo", "google.navigation", "waze", "spotify", "market"));

    void openExternal(String url) {
        String scheme = url == null ? null : Uri.parse(url).getScheme();
        if (scheme == null || !SAFE_SCHEMES.contains(scheme.toLowerCase(java.util.Locale.ROOT))) {
            log("lien refusé : " + url);
            return;
        }
        try {
            Intent i;
            if (url.startsWith("tel:")) i = new Intent(Intent.ACTION_DIAL, Uri.parse(url));
            else i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (ActivityNotFoundException e) {
            js("typeof toast==='function'&&toast('Aucune appli pour ouvrir ce lien')");
        }
    }

    void js(final String code) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web != null) web.evaluateJavascript(code, null);
            }
        });
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_CONTACT) {
            String name = null, num = null;
            if (res == RESULT_OK && data != null && data.getData() != null) {
                Cursor c = null;
                try {
                    c = getContentResolver().query(data.getData(), new String[]{
                            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                            ContactsContract.CommonDataKinds.Phone.NUMBER}, null, null, null);
                    if (c != null && c.moveToFirst()) {
                        name = c.getString(0);
                        num = c.getString(1);
                    }
                } catch (Exception ignored) {
                } finally {
                    if (c != null) c.close();
                }
            }
            js("window.onNativeContact&&onNativeContact(" + contactCbId + "," + (name == null ? "null" : JSONObject.quote(name)) + "," + (num == null ? "null" : JSONObject.quote(num)) + ")");
            return;
        }
        if (req == REQ_GPS) {
            js("window.onNativeResume&&window.onNativeResume()");
            return;
        }
        if (req == REQ_VOICE) {
            String txt = "";
            if (res == RESULT_OK && data != null) {
                java.util.ArrayList<String> r = data.getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS);
                if (r != null && !r.isEmpty()) txt = r.get(0);
            }
            js("window.onNativeVoice&&onNativeVoice(" + JSONObject.quote(txt) + ")");
            return;
        }
        if (req == REQ_FILE && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCb = null;
        }
    }

    private void bubble(String action) {
        try {
            if (!android.provider.Settings.canDrawOverlays(this)) return;
            android.content.SharedPreferences sp = getSharedPreferences(Bridge.PREFS, MODE_PRIVATE);
            if (OverlayService.ACTION_SHOW.equals(action)) {
                if (!sp.getBoolean("bubble_auto", true)) return;
                // la bulle n'apparaît que si une navigation a été lancée depuis Go Ride (valable 4 h)
                long at = sp.getLong("nav_at", 0);
                if (at == 0 || System.currentTimeMillis() - at > 4L * 3600000L) return;
            }
            Intent i = new Intent(this, OverlayService.class).setAction(action);
            if (OverlayService.ACTION_SHOW.equals(action)) startForegroundService(i);
            else if (OverlayService.running) startService(i);
        } catch (Exception ignored) { }
    }

    @Override
    protected void onPause() {
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        takeDo(getIntent());
        try { if (OverlayService.running) stopService(new Intent(this, OverlayService.class)); } catch (Exception ignored) { }
        if (web != null) web.evaluateJavascript("window.onNativeResume&&window.onNativeResume()", null);
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        super.onRequestPermissionsResult(req, perms, res);
        if (bridge != null) bridge.refreshBt();
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override
            public void run() { js("window.onNativeResume&&window.onNativeResume()"); }
        }, 700);
    }

    @Override
    public void onBackPressed() {
        if (web == null) {
            super.onBackPressed();
            return;
        }
        web.evaluateJavascript("(window.goBack&&window.goBack())?'yes':'no'", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String v) {
                if (v == null || !v.contains("yes")) finish();
            }
        });
    }
}
