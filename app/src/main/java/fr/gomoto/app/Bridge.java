package fr.gomoto.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import org.json.JSONObject;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.telephony.SmsManager;
import android.telephony.SubscriptionManager;
import android.view.autofill.AutofillManager;
import android.webkit.JavascriptInterface;

import java.util.ArrayList;
import java.util.List;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

public class Bridge {
    static final String PREFS = "gomoto";
    private final MainActivity act;
    private final SharedPreferences prefs;

    Bridge(MainActivity a) {
        act = a;
        prefs = a.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void askBasicPermissions(Activity a) {
        List<String> need = new ArrayList<>();
        String[] all = Build.VERSION.SDK_INT >= 33
                ? new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.POST_NOTIFICATIONS}
                : new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION};
        for (String p : all) if (a.checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) need.add(p);
        if (!need.isEmpty()) a.requestPermissions(need.toArray(new String[0]), MainActivity.REQ_PERMS);
    }

    /* ---------- stockage ---------- */
    @JavascriptInterface
    public String load() {
        return prefs.getString("state", null);
    }

    @JavascriptInterface
    public void save(String json) {
        prefs.edit().putString("state", json).apply();
    }

    @JavascriptInterface
    public String hash(String pw, String salt) {
        try {
            PBEKeySpec spec = new PBEKeySpec(pw.toCharArray(), salt.getBytes("UTF-8"), 120000, 256);
            byte[] h = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            StringBuilder sb = new StringBuilder();
            for (byte b : h) sb.append(String.format("%02x", b & 0xff));
            return sb.toString();
        } catch (Exception e) {
            return "err";
        }
    }

    /** Signale à Android que le formulaire est validé : Google propose alors d'enregistrer l'email et le mot de passe. */
    @JavascriptInterface
    public void commitAutofill() {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    AutofillManager am = act.getSystemService(AutofillManager.class);
                    if (am != null) am.commit();
                } catch (Exception ignored) { }
            }
        });
    }

    /** Ouvre l'annuaire du téléphone : la personne choisie revient avec son nom et son numéro (pas besoin d'accès à tous les contacts). */
    @JavascriptInterface
    public void pickContact(final int id) {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                act.contactCbId = id;
                try {
                    Intent i = new Intent(Intent.ACTION_PICK, android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_URI);
                    act.startActivityForResult(i, MainActivity.REQ_CONTACT);
                } catch (Exception e) {
                    act.js("window.onNativeContact&&onNativeContact(" + id + ",null,null)");
                }
            }
        });
    }

    /* ---------- trajet en direct ---------- */
    @JavascriptInterface
    public void startLive(String cfg) {
        try {
            Intent i = new Intent(act, LiveService.class).putExtra("cfg", cfg);
            act.startForegroundService(i);
        } catch (Exception ignored) { }
    }

    @JavascriptInterface
    public void stopLive() {
        if (prefs.getBoolean("trk_on", false)) {
            try { act.startService(new Intent(act, LiveService.class).setAction("nolive")); } catch (Exception ignored) { }
            return;
        }
        try { act.stopService(new Intent(act, LiveService.class)); } catch (Exception ignored) { }
    }

    /* ---------- bulle ---------- */
    @JavascriptInterface
    public boolean getBubbleAuto() {
        return prefs.getBoolean("bubble_auto", true);
    }

    @JavascriptInterface
    public void setBubbleAuto(boolean on) {
        prefs.edit().putBoolean("bubble_auto", on).apply();
    }

    /* ---------- enregistrement du trajet ---------- */
    @JavascriptInterface
    public void startTrack(String dest) {
        act.deleteFile(LiveService.TRACK);
        prefs.edit().putString("trk_dest", dest == null ? "" : dest).putBoolean("trk_on", true).putFloat("trk_km", 0f).putFloat("trk_max", 0f).putFloat("trk_spd", 0f).putLong("trk_start", System.currentTimeMillis()).apply();
        try {
            Intent i = new Intent(act, LiveService.class);
            if (Build.VERSION.SDK_INT >= 26) act.startForegroundService(i); else act.startService(i);
        } catch (Exception ignored) { }
    }

    @JavascriptInterface
    public String trackStatus() {
        try {
            JSONObject o = new JSONObject();
            o.put("on", prefs.getBoolean("trk_on", false));
            o.put("km", prefs.getFloat("trk_km", 0f));
            o.put("max", prefs.getFloat("trk_max", 0f));
            long last = prefs.getLong("trk_last", 0);
            o.put("spd", System.currentTimeMillis() - last < 15000 ? prefs.getFloat("trk_spd", 0f) : 0);
            o.put("start", prefs.getLong("trk_start", 0));
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }

    @JavascriptInterface
    public String stopTrack() {
        JSONObject o = new JSONObject();
        try {
            o.put("km", prefs.getFloat("trk_km", 0f));
            o.put("max", prefs.getFloat("trk_max", 0f));
            java.util.ArrayList<String> lines = new java.util.ArrayList<>();
            try {
                java.io.BufferedReader r = new java.io.BufferedReader(new java.io.InputStreamReader(act.openFileInput(LiveService.TRACK)));
                String ln;
                while ((ln = r.readLine()) != null) if (ln.length() > 5) lines.add(ln);
                r.close();
            } catch (Exception ignored) { }
            org.json.JSONArray pts = new org.json.JSONArray();
            int step = Math.max(1, (int) Math.ceil(lines.size() / 400.0));
            for (int i = 0; i < lines.size(); i += step) {
                String[] q = lines.get(i).split(",");
                org.json.JSONArray p = new org.json.JSONArray();
                p.put(Double.parseDouble(q[0])); p.put(Double.parseDouble(q[1])); p.put(Long.parseLong(q[2])); p.put(Double.parseDouble(q[3]));
                pts.put(p);
            }
            if (lines.size() > 1 && (lines.size() - 1) % step != 0) {
                String[] q = lines.get(lines.size() - 1).split(",");
                org.json.JSONArray p = new org.json.JSONArray();
                p.put(Double.parseDouble(q[0])); p.put(Double.parseDouble(q[1])); p.put(Long.parseLong(q[2])); p.put(Double.parseDouble(q[3]));
                pts.put(p);
            }
            o.put("pts", pts);
        } catch (Exception ignored) { }
        prefs.edit().putBoolean("trk_on", false).apply();
        try { act.stopService(new Intent(act, LiveService.class)); } catch (Exception ignored) { }
        return o.toString();
    }

    @JavascriptInterface
    public void setNav(boolean on) {
        prefs.edit().putLong("nav_at", on ? System.currentTimeMillis() : 0).apply();
        if (!on) act.runOnUiThread(new Runnable() { @Override public void run() { act.stopService(new Intent(act, OverlayService.class)); } });
    }

    @JavascriptInterface
    public void setBubbleConf(String json) {
        prefs.edit().putString("bubble_conf", json).apply();
    }

    @JavascriptInterface
    public String consumePendingGeo() {
        String v = prefs.getString("pending_geo", null);
        if (v != null) prefs.edit().remove("pending_geo").apply();
        return v;
    }

    @JavascriptInterface
    public String consumePendingDo() {
        String v = prefs.getString("pending_do", null);
        if (v != null) prefs.edit().remove("pending_do").apply();
        return v;
    }

    /* ---------- mises à jour ---------- */
    @JavascriptInterface
    public int getVersionCode() {
        try {
            android.content.pm.PackageInfo pi = act.getPackageManager().getPackageInfo(act.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? (int) pi.getLongVersionCode() : pi.versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    @JavascriptInterface
    public String getVersionName() {
        try {
            return act.getPackageManager().getPackageInfo(act.getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "";
        }
    }

    /** Seules les versions publiées sur notre dépôt GitHub peuvent être installées. */
    static boolean isTrustedUpdateUrl(String url) {
        try {
            Uri u = Uri.parse(url);
            String host = u.getHost();
            if (!"https".equals(u.getScheme()) || host == null) return false;
            if (host.equals("github.com")) return u.getPath() != null && u.getPath().startsWith("/windevasionpro/go-moto/releases/");
            return host.equals("objects.githubusercontent.com") || host.equals("release-assets.githubusercontent.com");
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public void installUpdate(final String url) {
        if (!isTrustedUpdateUrl(url) || !url.startsWith("https://github.com/")) {
            act.js("window.onUpdateProgress&&onUpdateProgress(-1)");
            return;
        }
        if (!act.getPackageManager().canRequestPackageInstalls()) {
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
            act.js("window.onUpdateProgress&&onUpdateProgress(-2)");
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                java.io.InputStream in = null;
                try {
                    String target = url;
                    java.net.HttpURLConnection con = null;
                    for (int hop = 0; hop < 6; hop++) {
                        con = (java.net.HttpURLConnection) new java.net.URL(target).openConnection();
                        con.setInstanceFollowRedirects(false);
                        con.setConnectTimeout(15000);
                        con.setReadTimeout(30000);
                        int code = con.getResponseCode();
                        if (code >= 300 && code < 400) {
                            target = con.getHeaderField("Location");
                            con.disconnect();
                            /* chaque redirection doit rester chez GitHub */
                            if (target == null || !isTrustedUpdateUrl(target)) throw new SecurityException("redirection refusée");
                            continue;
                        }
                        break;
                    }
                    long len = con.getContentLengthLong();
                    in = con.getInputStream();
                    android.content.pm.PackageInstaller pin = act.getPackageManager().getPackageInstaller();
                    android.content.pm.PackageInstaller.SessionParams params =
                            new android.content.pm.PackageInstaller.SessionParams(android.content.pm.PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                    /* Android refusera tout APK qui ne serait pas Go Ride */
                    params.setAppPackageName(act.getPackageName());
                    int sid = pin.createSession(params);
                    android.content.pm.PackageInstaller.Session session = pin.openSession(sid);
                    java.io.OutputStream out = session.openWrite("gomoto.apk", 0, len > 0 ? len : -1);
                    byte[] buf = new byte[65536];
                    long done = 0;
                    int n, last = -1;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        done += n;
                        if (len > 0) {
                            int pct = (int) (done * 100 / len);
                            if (pct != last) { last = pct; act.js("window.onUpdateProgress&&onUpdateProgress(" + pct + ")"); }
                        }
                    }
                    session.fsync(out);
                    out.close();
                    /* le statut revient à l'activité (au premier plan) : Android autorise alors l'écran de confirmation */
                    Intent i = new Intent(act, MainActivity.class);
                    i.setAction("fr.gomoto.app.INSTALL_STATUS");
                    i.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                    PendingIntent p = PendingIntent.getActivity(act, 7, i, flags);
                    session.commit(p.getIntentSender());
                    session.close();
                    act.js("window.onUpdateProgress&&onUpdateProgress(100)");
                } catch (Exception e) {
                    act.js("window.onUpdateProgress&&onUpdateProgress(-1)");
                } finally {
                    try { if (in != null) in.close(); } catch (Exception ignored) { }
                }
            }
        }).start();
    }


    @JavascriptInterface
    public void notify(String title, String text) {
        try {
            android.app.NotificationManager nm = (android.app.NotificationManager) act.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("goride_info") == null)
                nm.createNotificationChannel(new android.app.NotificationChannel("goride_info", "Prêts et amis", android.app.NotificationManager.IMPORTANCE_HIGH));
            Intent open = new Intent(act, MainActivity.class); open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
            android.app.PendingIntent pi = android.app.PendingIntent.getActivity(act, 7, open, android.app.PendingIntent.FLAG_IMMUTABLE | android.app.PendingIntent.FLAG_UPDATE_CURRENT);
            android.app.Notification n = new android.app.Notification.Builder(act, "goride_info").setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title).setContentText(text)
                .setStyle(new android.app.Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setContentIntent(pi).build();
            nm.notify((int) (System.currentTimeMillis() % 100000), n);
        } catch (Exception ignored) { }
    }

    @JavascriptInterface
    public void mark(String step) { act.log("étape " + step); }

    @JavascriptInterface
    public boolean isNight() {
        return (act.getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES;
    }

    @JavascriptInterface
    public void setTheme(final String theme) {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                act.applyTheme(theme);
            }
        });
    }

    @JavascriptInterface
    public void setAccent(String hex) {
        prefs.edit().putString("accent", hex).apply();
    }

    /* ---------- SMS ---------- */
    /** "sent" = envoyé tout seul, "opened" = appli Messages ouverte avec le texte, "fail" = rien n'a marché. */
    @JavascriptInterface
    public String sendSms(String to, String body) {
        if (sendSmsStatic(act, to, body)) return "sent";
        try {
            Intent i = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + to.replace(",", ";")));
            i.putExtra("sms_body", body);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
            return "opened";
        } catch (Exception e) {
            return "fail";
        }
    }

    @JavascriptInterface
    public boolean hasNotifPermission() {
        if (Build.VERSION.SDK_INT < 33) return true;
        return act.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    @JavascriptInterface
    public void requestSmsPermission() {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                act.requestPermissions(new String[]{Manifest.permission.SEND_SMS}, MainActivity.REQ_PERMS);
            }
        });
    }

    @JavascriptInterface
    public boolean hasSmsPermission() {
        return act.checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED;
    }

    @JavascriptInterface
    public void openAppSettings() {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + act.getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        act.startActivity(i);
    }

    static SmsManager smsManager(Context c) {
        SmsManager sms = null;
        try {
            int sub = SubscriptionManager.getDefaultSmsSubscriptionId();
            if (Build.VERSION.SDK_INT >= 31) {
                SmsManager base = c.getSystemService(SmsManager.class);
                sms = sub != SubscriptionManager.INVALID_SUBSCRIPTION_ID && base != null ? base.createForSubscriptionId(sub) : base;
            } else {
                sms = sub != SubscriptionManager.INVALID_SUBSCRIPTION_ID ? SmsManager.getSmsManagerForSubscriptionId(sub) : SmsManager.getDefault();
            }
        } catch (Exception ignored) { }
        if (sms == null) sms = SmsManager.getDefault();
        return sms;
    }

    static boolean sendSmsStatic(final Context c, String to, String body) {
        if (to == null || to.trim().isEmpty()) return false;
        if (c.checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) return false;
        try {
            SmsManager sms = smsManager(c);
            ArrayList<String> parts = sms.divideMessage(body);
            boolean any = false;
            for (String n : to.split(",")) {
                String num = n.trim();
                if (num.isEmpty()) continue;
                sms.sendMultipartTextMessage(num, null, parts, null, null);
                any = true;
            }
            return any;
        } catch (Exception e) {
            return false;
        }
    }

    /* ---------- position ---------- */
    @JavascriptInterface
    public void requestLocation(final int id) {
        new Handler(Looper.getMainLooper()).post(new Runnable() {
            @Override
            public void run() {
                locate(act, new LocCb() {
                    @Override
                    public void done(Location l) {
                        if (l == null) act.js("onNativeLocation(" + id + ",null,null)");
                        else act.js("onNativeLocation(" + id + "," + l.getLatitude() + "," + l.getLongitude() + ")");
                    }
                });
            }
        });
    }

    interface LocCb {
        void done(Location l);
    }

    static Location lastKnown(Context c) {
        try {
            LocationManager lm = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
            Location best = null;
            for (String p : lm.getProviders(true)) {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
            }
            return best;
        } catch (SecurityException e) {
            return null;
        }
    }

    static void locate(final Context c, final LocCb cb) {
        if (c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED
                && c.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            if (c instanceof Activity) askBasicPermissions((Activity) c);
            cb.done(null);
            return;
        }
        final Location last = lastKnown(c);
        if (last != null && System.currentTimeMillis() - last.getTime() < 120000) {
            cb.done(last);
            return;
        }
        final LocationManager lm = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
        String provider = lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ? LocationManager.GPS_PROVIDER
                : lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ? LocationManager.NETWORK_PROVIDER : null;
        if (provider == null) {
            cb.done(last);
            return;
        }
        final boolean[] fired = {false};
        final Handler h = new Handler(Looper.getMainLooper());
        final LocationListener ll = new LocationListener() {
            @Override
            public void onLocationChanged(Location l) {
                if (fired[0]) return;
                fired[0] = true;
                try { lm.removeUpdates(this); } catch (Exception ignored) { }
                cb.done(l);
            }

            @Override
            public void onStatusChanged(String p, int s, Bundle b) { }

            @Override
            public void onProviderEnabled(String p) { }

            @Override
            public void onProviderDisabled(String p) { }
        };
        try {
            lm.requestLocationUpdates(provider, 0L, 0f, ll, Looper.getMainLooper());
        } catch (SecurityException e) {
            cb.done(last);
            return;
        }
        h.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (fired[0]) return;
                fired[0] = true;
                try { lm.removeUpdates(ll); } catch (Exception ignored) { }
                cb.done(lastKnown(c));
            }
        }, 12000);
    }

    /* ---------- applis externes ---------- */
    @JavascriptInterface
    public void openUrl(String url) {
        act.openExternal(url);
    }

    @JavascriptInterface
    public void openWaze(String url) {
        prefs.edit().putLong("nav_at", System.currentTimeMillis()).apply();
        act.openExternal(url);
    }

    @JavascriptInterface
    public void openMaps(String lat, String lon, String label) {
        prefs.edit().putLong("nav_at", System.currentTimeMillis()).apply();
        String q = lat != null && !lat.isEmpty() ? lat + "," + lon : Uri.encode(label == null ? "" : label);
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=" + q));
            i.setPackage("com.google.android.apps.maps"); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
        } catch (Exception e) {
            act.openExternal("https://www.google.com/maps/dir/?api=1&destination=" + q + "&travelmode=driving");
        }
    }

    @JavascriptInterface
    public void openMusic(String kind) {
        String pkg = "spotify".equals(kind) ? "com.spotify.music" : "deezer".equals(kind) ? "deezer.android.app" : "ytm".equals(kind) ? "com.google.android.apps.youtube.music" : null;
        try {
            Intent i;
            if (pkg != null) {
                i = act.getPackageManager().getLaunchIntentForPackage(pkg);
                if (i == null) { act.openExternal("https://play.google.com/store/apps/details?id=" + pkg); return; }
            } else if ("local".equals(kind)) {
                i = Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MUSIC);
            } else {
                i = Intent.createChooser(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MUSIC), "Choisis ton appli de musique");
            }
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
        } catch (Exception e) {
            act.openExternal("https://music.youtube.com/");
        }
    }

    @JavascriptInterface
    public void launchAssistant() {
        try {
            Intent i = new Intent(Intent.ACTION_VOICE_COMMAND);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
        } catch (ActivityNotFoundException e) {
            act.openExternal("https://gemini.google.com/app");
        }
    }

    @JavascriptInterface
    public void shareText(String text, String name) {
        Intent i = new Intent(Intent.ACTION_SEND);
        i.setType("text/plain");
        i.putExtra(Intent.EXTRA_TEXT, text);
        i.putExtra(Intent.EXTRA_SUBJECT, name);
        act.startActivity(Intent.createChooser(i, "Sauvegarder Go Ride"));
    }

    /* ---------- autorisations ---------- */
    @JavascriptInterface
    public boolean hasOverlayPermission() {
        return Settings.canDrawOverlays(act);
    }

    @JavascriptInterface
    public void requestOverlayPermission() {
        Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + act.getPackageName()));
        act.startActivity(i);
    }

    @JavascriptInterface
    public boolean hasNotifAccess() {
        return MediaHelper.hasAccess(act);
    }

    @JavascriptInterface
    public void requestNotifAccess() {
        act.startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
    }

    /* ---------- GPS : petite fenêtre Google pour l'activer sans quitter l'appli ---------- */
    @JavascriptInterface
    public void enableGps() {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    com.google.android.gms.location.LocationRequest req = new com.google.android.gms.location.LocationRequest.Builder(com.google.android.gms.location.Priority.PRIORITY_HIGH_ACCURACY, 5000).build();
                    com.google.android.gms.location.LocationSettingsRequest lsr = new com.google.android.gms.location.LocationSettingsRequest.Builder().addLocationRequest(req).setAlwaysShow(true).build();
                    com.google.android.gms.location.LocationServices.getSettingsClient(act).checkLocationSettings(lsr)
                            .addOnFailureListener(act, new com.google.android.gms.tasks.OnFailureListener() {
                                @Override
                                public void onFailure(Exception e) {
                                    if (e instanceof com.google.android.gms.common.api.ResolvableApiException) {
                                        try { ((com.google.android.gms.common.api.ResolvableApiException) e).startResolutionForResult(act, MainActivity.REQ_GPS); return; } catch (Exception ignored) { }
                                    }
                                    openLocationSettings();
                                }
                            })
                            .addOnSuccessListener(act, new com.google.android.gms.tasks.OnSuccessListener<com.google.android.gms.location.LocationSettingsResponse>() {
                                @Override
                                public void onSuccess(com.google.android.gms.location.LocationSettingsResponse r) {
                                    act.js("window.onNativeResume&&window.onNativeResume()");
                                }
                            });
                } catch (Throwable t) { openLocationSettings(); }
            }
        });
    }

    /* ---------- voix : reconnaissance + synthèse (passe dans le Cardo) ---------- */
    private android.speech.tts.TextToSpeech tts;
    private boolean ttsReady = false;
    private String ttsPending = null;

    private void initTts() {
        if (tts != null) return;
        tts = new android.speech.tts.TextToSpeech(act, new android.speech.tts.TextToSpeech.OnInitListener() {
            @Override
            public void onInit(int st) {
                ttsReady = st == android.speech.tts.TextToSpeech.SUCCESS;
                if (ttsReady) {
                    tts.setLanguage(java.util.Locale.FRANCE);
                    tts.setAudioAttributes(new android.media.AudioAttributes.Builder()
                            .setUsage(android.media.AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                            .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SPEECH).build());
                    tts.setOnUtteranceProgressListener(new android.speech.tts.UtteranceProgressListener() {
                        @Override public void onStart(String id) { }
                        @Override public void onDone(String id) { act.js("window.onNativeSpoken&&onNativeSpoken()"); }
                        @Override public void onError(String id) { act.js("window.onNativeSpoken&&onNativeSpoken()"); }
                    });
                    if (ttsPending != null) { speak(ttsPending); ttsPending = null; }
                } else act.js("window.onNativeSpoken&&onNativeSpoken()");
            }
        });
    }

    @JavascriptInterface
    public void speak(String text) {
        initTts();
        if (!ttsReady) { ttsPending = text; return; }
        tts.speak(text, android.speech.tts.TextToSpeech.QUEUE_FLUSH, null, "gm" + System.currentTimeMillis());
    }

    @JavascriptInterface
    public void listen(final String prompt) {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    Intent i = new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    i.putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, "fr-FR");
                    i.putExtra(android.speech.RecognizerIntent.EXTRA_PROMPT, prompt == null ? "Je t'écoute" : prompt);
                    i.putExtra(android.speech.RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                    act.startActivityForResult(i, MainActivity.REQ_VOICE);
                } catch (Exception e) {
                    act.js("window.onNativeVoice&&onNativeVoice('')");
                }
            }
        });
    }

    /* ---------- Bluetooth : intercom connecté ? ---------- */
    private volatile String btNames = "";
    private volatile boolean btKnown = false;

    void refreshBt() {
        try {
            if (Build.VERSION.SDK_INT >= 31 && act.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) return;
            final android.bluetooth.BluetoothAdapter ad = ((android.bluetooth.BluetoothManager) act.getSystemService(Context.BLUETOOTH_SERVICE)).getAdapter();
            if (ad == null) return;
            if (!ad.isEnabled()) { btNames = ""; btKnown = true; return; }
            final java.util.LinkedHashSet<String> names = new java.util.LinkedHashSet<>();
            final int[] profiles = {android.bluetooth.BluetoothProfile.HEADSET, android.bluetooth.BluetoothProfile.A2DP};
            final int[] left = {profiles.length};
            for (final int pr : profiles) {
                ad.getProfileProxy(act, new android.bluetooth.BluetoothProfile.ServiceListener() {
                    @Override
                    public void onServiceConnected(int profile, android.bluetooth.BluetoothProfile proxy) {
                        try { for (android.bluetooth.BluetoothDevice d : proxy.getConnectedDevices()) { String n = d.getName(); if (n != null) names.add(n); } } catch (Exception ignored) { }
                        try { ad.closeProfileProxy(profile, proxy); } catch (Exception ignored) { }
                        synchronized (names) { left[0]--; if (left[0] <= 0) { btNames = android.text.TextUtils.join(", ", names); btKnown = true; } }
                    }
                    @Override public void onServiceDisconnected(int profile) { }
                }, pr);
            }
        } catch (Exception ignored) { }
    }

    @JavascriptInterface
    public String btState() {
        try {
            JSONObject o = new JSONObject();
            boolean perm = Build.VERSION.SDK_INT < 31 || act.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED;
            android.bluetooth.BluetoothAdapter ad = ((android.bluetooth.BluetoothManager) act.getSystemService(Context.BLUETOOTH_SERVICE)).getAdapter();
            o.put("perm", perm);
            o.put("on", ad != null && ad.isEnabled());
            o.put("known", btKnown);
            o.put("devices", btNames);
            refreshBt();
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }

    @JavascriptInterface
    public void requestBt() {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (Build.VERSION.SDK_INT >= 31) act.requestPermissions(new String[]{Manifest.permission.BLUETOOTH_CONNECT}, MainActivity.REQ_PERMS);
                else { try { act.startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) { } }
            }
        });
    }

    @JavascriptInterface
    public void openBtSettings() {
        try { act.startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) { }
    }

    /** "ok", "off" (localisation du téléphone coupée) ou "noperm" (autorisation refusée). */
    @JavascriptInterface
    public String locationState() {
        try {
            if (act.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED
                    && act.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) return "noperm";
            android.location.LocationManager lm = (android.location.LocationManager) act.getSystemService(android.content.Context.LOCATION_SERVICE);
            boolean on = Build.VERSION.SDK_INT >= 28 ? lm.isLocationEnabled() : (lm.isProviderEnabled(android.location.LocationManager.GPS_PROVIDER) || lm.isProviderEnabled(android.location.LocationManager.NETWORK_PROVIDER));
            return on ? "ok" : "off";
        } catch (Exception e) { return "ok"; }
    }

    @JavascriptInterface
    public void openLocationSettings() {
        try {
            Intent i = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            act.startActivity(i);
        } catch (Exception ignored) { }
    }

    @JavascriptInterface
    public void requestPermissions() {
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                askBasicPermissions(act);
            }
        });
    }

    /* ---------- musique ---------- */
    @JavascriptInterface
    public String getNowPlaying() {
        return MediaHelper.nowPlayingJson(act);
    }

    @JavascriptInterface
    public void mediaControl(String action) {
        MediaHelper.control(act, action);
    }

    /* ---------- alerte trajet ---------- */
    @JavascriptInterface
    public void startTripAlarm(double triggerAt, String phones, String name) {
        prefs.edit().putBoolean("trip_active", true).putString("trip_phones", phones).putString("trip_name", name)
                .putBoolean("arrived", false).apply();
        TripAlarmReceiver.schedule(act, (long) triggerAt, TripAlarmReceiver.ACTION_ASK);
    }

    @JavascriptInterface
    public void cancelTripAlarm() {
        TripAlarmReceiver.cancelAll(act);
    }

    @JavascriptInterface
    public boolean consumeArrived() {
        boolean a = prefs.getBoolean("arrived", false);
        if (a) prefs.edit().putBoolean("arrived", false).apply();
        return a;
    }
}
