package fr.gomoto.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.IBinder;
import android.os.Looper;

import org.json.JSONObject;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Scanner;

/** Envoie la position toutes les ~20 s pendant un trajet (amis + lien de suivi des proches). */
public class LiveService extends Service implements LocationListener {
    static final String CHANNEL = "direct";
    private LocationManager lm;
    private String db, key, uid, token, idToken, refresh;
    private long lastSent = 0, tokenAt = 0, lastNotif = 0, lastGpsAt = 0;
    private Location lastRec = null;
    static final String TRACK = "track.csv";
    static final int BATT_LOW = 10;
    private BroadcastReceiver battRx = null;

    /** Batterie à 10 % pendant un trajet : un seul SMS aux proches, avec la dernière position connue. */
    private void watchBattery() {
        if (battRx != null) return;
        battRx = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) {
                int level = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), scale = i.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                int st = i.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                boolean charging = st == BatteryManager.BATTERY_STATUS_CHARGING || st == BatteryManager.BATTERY_STATUS_FULL;
                if (level < 0 || scale <= 0 || charging) return;
                int pct = Math.round(level * 100f / scale);
                android.content.SharedPreferences sp = getSharedPreferences(Bridge.PREFS, MODE_PRIVATE);
                String phones = sp.getString("batt_phones", "");
                if (pct > BATT_LOW || phones.isEmpty() || !sp.getBoolean("trk_on", false) || sp.getBoolean("batt_sent", false)) return;
                sp.edit().putBoolean("batt_sent", true).apply();
                String name = sp.getString("batt_name", "");
                String txt = (name.isEmpty() ? "" : name + " : ") + "🔋 batterie de mon téléphone à " + pct
                        + " % pendant mon trajet. Si je ne réponds plus, c'est sûrement ça.";
                if (lastRec != null)
                    txt += "\nDernière position : https://maps.google.com/?q=" + String.format(java.util.Locale.US, "%.5f,%.5f", lastRec.getLatitude(), lastRec.getLongitude());
                Bridge.sendSmsStatic(LiveService.this, phones, txt);
            }
        };
        registerReceiver(battRx, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
    }

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && "nolive".equals(intent.getAction())) { db = null; }
        if (intent != null && intent.hasExtra("cfg")) {
            try {
                JSONObject c = new JSONObject(intent.getStringExtra("cfg"));
                db = c.getString("db");
                key = c.getString("key");
                uid = c.getString("uid");
                token = c.getString("token");
                idToken = c.getString("idToken");
                refresh = c.getString("refresh");
                tokenAt = System.currentTimeMillis();
            } catch (Exception e) {
                stopSelf();
                return START_NOT_STICKY;
            }
        }
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Trajet en direct", NotificationManager.IMPORTANCE_LOW));
        Notification n = buildNotif();
        if (Build.VERSION.SDK_INT >= 29) startForeground(6, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        else startForeground(6, n);
        if (lm == null) {
            lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                    || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                try {
                    if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER))
                        lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 3000L, 8f, this, Looper.getMainLooper());
                    if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER))
                        lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 20000L, 50f, this, Looper.getMainLooper());
                } catch (SecurityException ignored) { }
            }
        }
        watchBattery();
        return START_REDELIVER_INTENT;
    }

    @Override
    public void onLocationChanged(final Location l) {
        record(l);
        long now = System.currentTimeMillis();
        boolean gps = LocationManager.GPS_PROVIDER.equals(l.getProvider());
        if (gps) lastGpsAt = now;
        // position réseau (antennes) trop imprécise : ignorée si le GPS a répondu récemment
        if (!gps && now - lastGpsAt < 120000) return;
        if (l.hasAccuracy() && l.getAccuracy() > (gps ? 40 : 250)) return;
        if (now - lastSent < 20000 || db == null) return;
        lastSent = now;
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (System.currentTimeMillis() - tokenAt > 50 * 60 * 1000L) refreshToken();
                    JSONObject b = new JSONObject();
                    b.put("lat", l.getLatitude());
                    b.put("lon", l.getLongitude());
                    b.put("t", System.currentTimeMillis());
                    b.put("speed", l.hasSpeed() ? Math.round(l.getSpeed() * 3.6) : 0);
                    String body = b.toString();
                    if (patch("/live/" + uid, body) == 401) {
                        refreshToken();
                        patch("/live/" + uid, body);
                    }
                    patch("/trackers/" + token, body);
                    // tracé déjà parcouru, pour la page de suivi des proches
                    if (gps) try {
                        JSONObject pt = new JSONObject();
                        pt.put(String.valueOf(System.currentTimeMillis()), String.format(java.util.Locale.US, "%.5f,%.5f", l.getLatitude(), l.getLongitude()));
                        patch("/trackers/" + token + "/p", pt.toString());
                    } catch (Exception ignored) { }
                } catch (Exception ignored) { }
            }
        }).start();
    }

    private android.app.PendingIntent act(String what, int code) {
        Intent i = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (what != null) i.putExtra("do", what);
        return android.app.PendingIntent.getActivity(this, code, i, android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
    }

    /** Notification permanente pendant le trajet. */
    private Notification buildNotif() {
        android.content.SharedPreferences sp = getSharedPreferences(Bridge.PREFS, MODE_PRIVATE);
        boolean trk = sp.getBoolean("trk_on", false);
        String dest = sp.getString("trk_dest", "");
        float km = sp.getFloat("trk_km", 0f);
        String text = (dest.isEmpty() ? "" : dest + " · ") + (trk ? String.format(java.util.Locale.FRANCE, "%.1f km", km) : "position partagée");
        Notification.Builder nb = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                .setContentTitle(db != null ? "🏍️ En route · trajet publié" : "🏍️ En route")
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(true)
                .setWhen(sp.getLong("trk_start", System.currentTimeMillis())).setUsesChronometer(true)
                .setContentIntent(act(null, 30))
                .setColor(0xFF2BD47D);
        if (trk) {
            nb.addAction(new Notification.Action.Builder(null, "✓ Terminer", act("arrivee", 31)).build());
            nb.addAction(new Notification.Action.Builder(null, "Waze", act("waze", 32)).build());
        }
        return nb.build();
    }

    /** Enregistre le vrai parcours : points GPS, distance, vitesse max. */
    private void record(Location l) {
        android.content.SharedPreferences sp = getSharedPreferences(Bridge.PREFS, MODE_PRIVATE);
        if (!sp.getBoolean("trk_on", false)) return;
        if (!LocationManager.GPS_PROVIDER.equals(l.getProvider()) && lastRec != null) return;
        if (l.hasAccuracy() && l.getAccuracy() > 35) return;
        if (lastRec != null && lastRec.getTime() < sp.getLong("trk_start", 0) - 5000) lastRec = null;
        float km = sp.getFloat("trk_km", 0f), max = sp.getFloat("trk_max", 0f);
        float spd = l.hasSpeed() ? l.getSpeed() * 3.6f : 0f;
        if (lastRec != null) {
            float d = lastRec.distanceTo(l);
            long dt = Math.max(1, l.getTime() - lastRec.getTime());
            if (d < 8) return;
            if (d / (dt / 1000f) > 75) return; // saut GPS > 270 km/h : ignoré
            km += d / 1000f;
        }
        if (spd > max && spd < 260) max = spd;
        lastRec = l;
        sp.edit().putFloat("trk_km", km).putFloat("trk_max", max).putFloat("trk_spd", spd).putLong("trk_last", System.currentTimeMillis()).apply();
        try {
            java.io.FileOutputStream f = openFileOutput(TRACK, MODE_APPEND);
            f.write(String.format(java.util.Locale.US, "%.6f,%.6f,%d,%.0f\n", l.getLatitude(), l.getLongitude(), l.getTime(), spd).getBytes("UTF-8"));
            f.close();
        } catch (Exception ignored) { }
        long now = System.currentTimeMillis();
        if (now - lastNotif > 30000) {
            lastNotif = now;
            try {
                Notification n = buildNotif();
                ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).notify(6, n);
            } catch (Exception ignored) { }
        }
    }

    private int patch(String path, String body) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(db + path + ".json?auth=" + idToken).openConnection();
        c.setRequestMethod("POST");
        c.setRequestProperty("X-HTTP-Method-Override", "PATCH");
        c.setRequestProperty("Content-Type", "application/json");
        c.setConnectTimeout(10000);
        c.setReadTimeout(10000);
        c.setDoOutput(true);
        OutputStream o = c.getOutputStream();
        o.write(body.getBytes("UTF-8"));
        o.close();
        int code = c.getResponseCode();
        c.disconnect();
        return code;
    }

    private void refreshToken() throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL("https://securetoken.googleapis.com/v1/token?key=" + key).openConnection();
        c.setRequestMethod("POST");
        c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
        c.setDoOutput(true);
        OutputStream o = c.getOutputStream();
        o.write(("grant_type=refresh_token&refresh_token=" + java.net.URLEncoder.encode(refresh, "UTF-8")).getBytes("UTF-8"));
        o.close();
        InputStream in = c.getInputStream();
        Scanner sc = new Scanner(in, "UTF-8").useDelimiter("\\A");
        String res = sc.hasNext() ? sc.next() : "{}";
        in.close();
        JSONObject j = new JSONObject(res);
        idToken = j.getString("id_token");
        refresh = j.optString("refresh_token", refresh);
        tokenAt = System.currentTimeMillis();
    }

    @Override
    public void onStatusChanged(String p, int s, Bundle b) { }

    @Override
    public void onProviderEnabled(String p) { }

    @Override
    public void onProviderDisabled(String p) { }

    @Override
    public void onDestroy() {
        if (battRx != null) {
            try { unregisterReceiver(battRx); } catch (Exception ignored) { }
            battRx = null;
        }
        if (lm != null) {
            try { lm.removeUpdates(this); } catch (Exception ignored) { }
        }
        super.onDestroy();
    }
}
