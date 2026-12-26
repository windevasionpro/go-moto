package fr.gomoto.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.media.session.MediaController;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.location.Location;
import android.location.LocationManager;
import android.os.BatteryManager;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Bulle musique affichée par-dessus Waze (et les autres applis). */
public class OverlayService extends Service {
    static final String CHANNEL = "bulle";
    static final String ACTION_STOP = "fr.gomoto.app.STOP_OVERLAY";
    static final String ACTION_SHOW = "fr.gomoto.app.SHOW_OVERLAY";
    static final String ACTION_HIDE = "fr.gomoto.app.HIDE_OVERLAY";
    static boolean running = false;
    private WindowManager wm;
    private LinearLayout bubble;
    private TextView title, info, meteo;
    private Icon playBtn;
    private boolean cMusic = true, cInfo = true, cMeteo = true, cQuick = true;
    private float k = 1f;
    private long wxAt = 0;
    private volatile String wxTxt = null;
    private double homeLat = Double.NaN, homeLon = Double.NaN;
    private final Handler h = new Handler(Looper.getMainLooper());
    private int accent = Color.parseColor("#FF7A1A");

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            refresh();
            h.postDelayed(this, 1500);
        }
    };

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }

    private int dp(float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(a)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (ACTION_HIDE.equals(a)) {
            hide();
            if (!running) stopSelf();
            return START_NOT_STICKY;
        }
        startAsForeground();
        running = true;
        if (bubble == null) show();
        return START_STICKY;
    }

    private void startAsForeground() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Bulle musique", NotificationManager.IMPORTANCE_LOW));
        Intent stop = new Intent(this, OverlayService.class).setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 9, stop, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle("Bulle musique Go Ride")
                .setContentText("Affichée par-dessus Waze")
                .addAction(new Notification.Action.Builder(null, "Fermer la bulle", stopPi).build())
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(5, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(5, n);
    }

    private void readConf() {
        try {
            android.content.SharedPreferences sp = getSharedPreferences(Bridge.PREFS, MODE_PRIVATE);
            accent = Color.parseColor(sp.getString("accent", "#FF7A1A"));
            JSONObject c = new JSONObject(sp.getString("bubble_conf", "{}"));
            cMusic = c.optBoolean("music", true);
            cInfo = c.optBoolean("info", true);
            cMeteo = c.optBoolean("meteo", true);
            cQuick = c.optBoolean("quick", true);
            String sz = c.optString("size", "m");
            k = "s".equals(sz) ? 0.8f : "l".equals(sz) ? 1.25f : 1f;
            homeLat = c.optDouble("lat", Double.NaN);
            homeLon = c.optDouble("lon", Double.NaN);
        } catch (Exception ignored) { }
    }

    private TextView line(float sp, int color) {
        TextView t = new TextView(this);
        t.setTextColor(color);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp * k);
        t.setSingleLine(true);
        t.setEllipsize(TextUtils.TruncateAt.END);
        return t;
    }

    private Icon quick(int kind, String label, final String what, int bgColor) {
        Icon b = new Icon(this, kind, Color.WHITE);
        b.setContentDescription(label);
        GradientDrawable d = new GradientDrawable();
        d.setShape(GradientDrawable.OVAL);
        d.setColor(bgColor);
        b.setBackground(d);
        b.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if ("gemini".equals(what)) {
                    try {
                        Intent i = new Intent(Intent.ACTION_VOICE_COMMAND);
                        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                    } catch (Exception e) { }
                    return;
                }
                getSharedPreferences(Bridge.PREFS, MODE_PRIVATE).edit().putString("pending_do", what).apply();
                Intent i = new Intent(OverlayService.this, MainActivity.class);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
                startActivity(i);
            }
        });
        return b;
    }

    private void show() {
        readConf();
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        bubble = new LinearLayout(this);
        bubble.setOrientation(LinearLayout.VERTICAL);
        bubble.setPadding(dp(10 * k), dp(8 * k), dp(10 * k), dp(10 * k));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#E6111214"));
        bg.setCornerRadius(dp(28 * k));
        bg.setStroke(dp(2), accent);
        bubble.setBackground(bg);

        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        final Icon handle = new Icon(this, cMusic ? Icon.NOTE : Icon.MOTO, Color.parseColor("#111214"));
        GradientDrawable hb = new GradientDrawable();
        hb.setShape(GradientDrawable.OVAL);
        hb.setColor(accent);
        handle.setBackground(hb);
        top.addView(handle, new LinearLayout.LayoutParams(dp(40 * k), dp(40 * k)));
        LinearLayout texts = new LinearLayout(this);
        texts.setOrientation(LinearLayout.VERTICAL);
        texts.setPadding(dp(10), 0, dp(6), 0);
        title = line(15, Color.WHITE);
        title.setMaxWidth(dp(190 * k));
        title.setText(cMusic ? "Musique" : "Go Ride");
        texts.addView(title);
        if (cInfo) { info = line(13, Color.parseColor("#C8C8C4")); texts.addView(info); } else info = null;
        if (cMeteo) { meteo = line(13, Color.parseColor("#C8C8C4")); meteo.setText("Météo…"); texts.addView(meteo); } else meteo = null;
        top.addView(texts, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        Icon close = new Icon(this, Icon.CLOSE, Color.parseColor("#A3A3A0"));
        top.addView(close, new LinearLayout.LayoutParams(dp(40 * k), dp(40 * k)));
        close.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                getSharedPreferences(Bridge.PREFS, MODE_PRIVATE).edit().putLong("nav_at", 0).apply();
                stopSelf();
            }
        });
        bubble.addView(top);

        if (cMusic) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER);
            row.setPadding(0, dp(6), 0, 0);
            Icon prev = bigButton(Icon.PREV, "prev", Color.parseColor("#2A2B2F"), Color.WHITE);
            playBtn = bigButton(Icon.PLAY, "toggle", accent, Color.parseColor("#111214"));
            Icon next = bigButton(Icon.NEXT, "next", Color.parseColor("#2A2B2F"), Color.WHITE);
            LinearLayout.LayoutParams lpS = new LinearLayout.LayoutParams(dp(68 * k), dp(68 * k));
            lpS.setMargins(dp(6), 0, dp(6), 0);
            LinearLayout.LayoutParams lpB = new LinearLayout.LayoutParams(dp(80 * k), dp(80 * k));
            lpB.setMargins(dp(6), 0, dp(6), 0);
            row.addView(prev, lpS);
            row.addView(playBtn, lpB);
            row.addView(next, lpS);
            bubble.addView(row);
        } else playBtn = null;

        if (cQuick) {
            LinearLayout q = new LinearLayout(this);
            q.setOrientation(LinearLayout.HORIZONTAL);
            q.setGravity(Gravity.CENTER);
            q.setPadding(0, dp(8), 0, 0);
            LinearLayout.LayoutParams lq = new LinearLayout.LayoutParams(dp(56 * k), dp(56 * k));
            lq.setMargins(dp(8), 0, dp(8), 0);
            q.addView(quick(Icon.CHECK, "Bien " + TripAlarmReceiver.arr(this), "arrivee", Color.parseColor("#2E7D4F")), lq);
            q.addView(quick(Icon.ALERT, "Alerte", "alerte", Color.parseColor("#C62828")), lq);
            q.addView(quick(Icon.SPARK, "Gemini", "gemini", Color.parseColor("#5B3FA8")), lq);
            bubble.addView(q);
        }

        final WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        lp.x = dp(8);
        lp.y = dp(140);

        handle.setOnTouchListener(new View.OnTouchListener() {
            float sx, sy;
            int ox, oy;
            boolean moved;

            @Override
            public boolean onTouch(View v, MotionEvent e) {
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        sx = e.getRawX(); sy = e.getRawY(); ox = lp.x; oy = lp.y; moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        int dx = (int) (e.getRawX() - sx), dy = (int) (e.getRawY() - sy);
                        if (Math.abs(dx) > dp(6) || Math.abs(dy) > dp(6)) moved = true;
                        lp.x = ox + dx; lp.y = oy + dy;
                        try { wm.updateViewLayout(bubble, lp); } catch (Exception ignored) { }
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!moved) {
                            Intent i = new Intent(OverlayService.this, MainActivity.class);
                            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
                            startActivity(i);
                        }
                        return true;
                }
                return false;
            }
        });

        try {
            wm.addView(bubble, lp);
        } catch (Exception e) {
            bubble = null;
            stopSelf();
            return;
        }
        h.post(tick);
    }

    private Icon bigButton(int kind, final String action, int bgColor, int fg) {
        Icon b = new Icon(this, kind, fg);
        GradientDrawable d = new GradientDrawable();
        d.setShape(GradientDrawable.OVAL);
        d.setColor(bgColor);
        b.setBackground(d);
        b.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                MediaHelper.control(OverlayService.this, action);
                h.postDelayed(new Runnable() { @Override public void run() { refresh(); } }, 500);
            }
        });
        return b;
    }

    private void refresh() {
        if (bubble == null) return;
        if (info != null) {
            String t = new SimpleDateFormat("HH:mm", Locale.FRANCE).format(new Date());
            try {
                int b = ((BatteryManager) getSystemService(BATTERY_SERVICE)).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
                if (b > 0) t += "   ·   Batterie " + b + " %";
            } catch (Exception ignored) { }
            info.setText(t);
        }
        if (meteo != null) {
            if (wxTxt != null) meteo.setText(wxTxt);
            if (System.currentTimeMillis() - wxAt > 15 * 60000) { wxAt = System.currentTimeMillis(); fetchWeather(); }
        }
        if (!cMusic) return;
        MediaController m = MediaHelper.pick(this);
        if (m == null) {
            title.setText(MediaHelper.hasAccess(this) ? "Aucune musique" : "Autorise la musique dans Go Ride");
            playBtn.setKind(Icon.PLAY);
            return;
        }
        String t = MediaHelper.title(m), a = MediaHelper.artist(m);
        title.setText(t == null ? "Musique" : (a == null ? t : t + " · " + a));
        playBtn.setKind(MediaHelper.isPlaying(m) ? Icon.PAUSE : Icon.PLAY);
    }

    private void fetchWeather() {
        double lat = homeLat, lon = homeLon;
        try {
            LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
            Location best = null;
            for (String pr : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER}) {
                Location l = lm.getLastKnownLocation(pr);
                if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
            }
            if (best != null) { lat = best.getLatitude(); lon = best.getLongitude(); }
        } catch (Exception ignored) { }
        if (Double.isNaN(lat)) { wxTxt = "Météo : position inconnue"; return; }
        final String u = String.format(Locale.US, "https://api.open-meteo.com/v1/forecast?latitude=%.3f&longitude=%.3f&current=temperature_2m&hourly=precipitation_probability&forecast_hours=3&timezone=auto", lat, lon);
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
                    c.setConnectTimeout(8000);
                    c.setReadTimeout(8000);
                    BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream()));
                    StringBuilder sb = new StringBuilder();
                    String ln;
                    while ((ln = r.readLine()) != null) sb.append(ln);
                    r.close();
                    JSONObject j = new JSONObject(sb.toString());
                    long temp = Math.round(j.getJSONObject("current").getDouble("temperature_2m"));
                    org.json.JSONArray pp = j.getJSONObject("hourly").getJSONArray("precipitation_probability");
                    int mx = 0;
                    for (int i = 0; i < pp.length(); i++) mx = Math.max(mx, pp.optInt(i, 0));
                    wxTxt = temp + "°   ·   " + (mx >= 30 ? "Pluie " + mx + " % d’ici 3 h" : "Pas de pluie d’ici 3 h");
                } catch (Exception e) {
                    wxAt = System.currentTimeMillis() - 13 * 60000;
                }
            }
        }).start();
    }

    private void hide() {
        h.removeCallbacksAndMessages(null);
        if (bubble != null && wm != null) {
            try { wm.removeView(bubble); } catch (Exception ignored) { }
        }
        bubble = null;
    }

    @Override
    public void onDestroy() {
        hide();
        running = false;
        super.onDestroy();
    }

    /** Petites icônes dessinées à la main (pas d'images à embarquer). */
    static class Icon extends View {
        static final int PLAY = 0, PAUSE = 1, NEXT = 2, CLOSE = 3, NOTE = 4, PREV = 5, CHECK = 6, ALERT = 7, SPARK = 8, MOTO = 9;
        private int kind;
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

        Icon(Context c, int kind, int color) {
            super(c);
            this.kind = kind;
            p.setColor(color);
            p.setStrokeWidth(c.getResources().getDisplayMetrics().density * 2.2f);
            p.setStrokeCap(Paint.Cap.ROUND);
            setClickable(true);
            setContentDescription(kind == PLAY ? "Lecture" : kind == PAUSE ? "Pause" : kind == NEXT ? "Suivant" : kind == PREV ? "Précédent" : kind == CLOSE ? "Fermer" : "Ouvrir Go Ride");
        }

        void setKind(int k) {
            if (k != kind) {
                kind = k;
                setContentDescription(k == PLAY ? "Lecture" : "Pause");
                invalidate();
            }
        }

        @Override
        protected void onDraw(Canvas c) {
            float w = getWidth(), hgt = getHeight(), cx = w / 2, cy = hgt / 2, s = Math.min(w, hgt) * 0.22f;
            Path path = new Path();
            switch (kind) {
                case PLAY:
                    p.setStyle(Paint.Style.FILL);
                    path.moveTo(cx - s * 0.8f, cy - s); path.lineTo(cx + s, cy); path.lineTo(cx - s * 0.8f, cy + s); path.close();
                    c.drawPath(path, p);
                    break;
                case PAUSE:
                    p.setStyle(Paint.Style.FILL);
                    c.drawRect(cx - s * 0.8f, cy - s, cx - s * 0.25f, cy + s, p);
                    c.drawRect(cx + s * 0.25f, cy - s, cx + s * 0.8f, cy + s, p);
                    break;
                case NEXT:
                    p.setStyle(Paint.Style.FILL);
                    path.moveTo(cx - s, cy - s); path.lineTo(cx + s * 0.4f, cy); path.lineTo(cx - s, cy + s); path.close();
                    c.drawPath(path, p);
                    c.drawRect(cx + s * 0.5f, cy - s, cx + s, cy + s, p);
                    break;
                case PREV:
                    p.setStyle(Paint.Style.FILL);
                    path.moveTo(cx + s, cy - s); path.lineTo(cx - s * 0.4f, cy); path.lineTo(cx + s, cy + s); path.close();
                    c.drawPath(path, p);
                    c.drawRect(cx - s, cy - s, cx - s * 0.5f, cy + s, p);
                    break;
                case CLOSE:
                    p.setStyle(Paint.Style.STROKE);
                    c.drawLine(cx - s * 0.7f, cy - s * 0.7f, cx + s * 0.7f, cy + s * 0.7f, p);
                    c.drawLine(cx + s * 0.7f, cy - s * 0.7f, cx - s * 0.7f, cy + s * 0.7f, p);
                    break;
                case CHECK:
                    p.setStyle(Paint.Style.STROKE);
                    path.moveTo(cx - s, cy); path.lineTo(cx - s * 0.25f, cy + s * 0.75f); path.lineTo(cx + s, cy - s * 0.7f);
                    c.drawPath(path, p);
                    break;
                case ALERT:
                    p.setStyle(Paint.Style.FILL);
                    c.drawRect(cx - s * 0.14f, cy - s, cx + s * 0.14f, cy + s * 0.35f, p);
                    c.drawCircle(cx, cy + s * 0.8f, s * 0.18f, p);
                    break;
                case SPARK:
                    p.setStyle(Paint.Style.FILL);
                    path.moveTo(cx, cy - s); path.quadTo(cx, cy, cx + s, cy); path.quadTo(cx, cy, cx, cy + s); path.quadTo(cx, cy, cx - s, cy); path.quadTo(cx, cy, cx, cy - s); path.close();
                    c.drawPath(path, p);
                    break;
                case MOTO:
                    p.setStyle(Paint.Style.STROKE);
                    c.drawCircle(cx - s * 0.65f, cy + s * 0.35f, s * 0.45f, p);
                    c.drawCircle(cx + s * 0.65f, cy + s * 0.35f, s * 0.45f, p);
                    path.moveTo(cx - s * 0.65f, cy + s * 0.35f); path.lineTo(cx - s * 0.1f, cy - s * 0.3f); path.lineTo(cx + s * 0.4f, cy - s * 0.3f); path.lineTo(cx + s * 0.65f, cy + s * 0.35f);
                    c.drawPath(path, p);
                    break;
                default:
                    p.setStyle(Paint.Style.FILL);
                    c.drawCircle(cx - s * 0.5f, cy + s * 0.6f, s * 0.45f, p);
                    c.drawRect(cx - s * 0.12f, cy - s, cx + s * 0.08f, cy + s * 0.6f, p);
                    path.moveTo(cx - s * 0.12f, cy - s); path.lineTo(cx + s, cy - s * 0.6f); path.lineTo(cx + s, cy - s * 0.2f); path.lineTo(cx - s * 0.12f, cy - s * 0.55f); path.close();
                    c.drawPath(path, p);
            }
        }
    }
}
