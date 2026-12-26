package fr.gomoto.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.location.Location;

/** Alerte « pas arrivé » : notification d'abord, puis SMS automatique 5 minutes plus tard sans réponse. */
public class TripAlarmReceiver extends BroadcastReceiver {
    static final String ACTION_ASK = "fr.gomoto.app.ASK";
    static final String ACTION_SEND = "fr.gomoto.app.SEND";
    static final String ACTION_OK = "fr.gomoto.app.OK";
    static final String CHANNEL = "alerte";
    static final int NOTIF_ID = 77;

    static PendingIntent pi(Context c, String action) {
        Intent i = new Intent(c, TripAlarmReceiver.class);
        i.setAction(action);
        int code = ACTION_ASK.equals(action) ? 1 : ACTION_SEND.equals(action) ? 2 : 3;
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void schedule(Context c, long at, String action) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi(c, action));
    }

    static void cancelAll(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        am.cancel(pi(c, ACTION_ASK));
        am.cancel(pi(c, ACTION_SEND));
        c.getSharedPreferences(Bridge.PREFS, Context.MODE_PRIVATE).edit().putBoolean("trip_active", false).apply();
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.cancel(NOTIF_ID);
    }

    static void channel(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Alerte sécurité", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Te demande si tu es bien " + arr(c));
        nm.createNotificationChannel(ch);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        SharedPreferences p = c.getSharedPreferences(Bridge.PREFS, Context.MODE_PRIVATE);
        String action = intent.getAction();
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        channel(c);
        if (ACTION_OK.equals(action)) {
            cancelAll(c);
            p.edit().putBoolean("arrived", true).apply();
            return;
        }
        if (!p.getBoolean("trip_active", false)) return;
        if (ACTION_ASK.equals(action)) {
            Intent open = new Intent(c, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent openPi = PendingIntent.getActivity(c, 4, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification n = new Notification.Builder(c, CHANNEL)
                    .setSmallIcon(android.R.drawable.ic_dialog_alert)
                    .setContentTitle("Tu es bien " + arr(c) + " ?")
                    .setContentText("Sans réponse dans 5 min, tes proches reçoivent une alerte avec ta position.")
                    .setStyle(new Notification.BigTextStyle().bigText("Sans réponse dans 5 min, tes proches reçoivent une alerte avec ta position."))
                    .setContentIntent(openPi)
                    .addAction(new Notification.Action.Builder(null, "Oui, bien " + arr(c), pi(c, ACTION_OK)).build())
                    .addAction(new Notification.Action.Builder(null, "Envoyer l'alerte", pi(c, ACTION_SEND)).build())
                    .setCategory(Notification.CATEGORY_ALARM)
                    .setAutoCancel(true)
                    .build();
            try { nm.notify(NOTIF_ID, n); } catch (SecurityException ignored) { }
            schedule(c, System.currentTimeMillis() + 5 * 60 * 1000L, ACTION_SEND);
            return;
        }
        if (ACTION_SEND.equals(action)) {
            String name = p.getString("trip_name", "");
            String txt = "ALERTE Go Ride : " + (name.isEmpty() ? "je" : name) + " n'a pas confirmé son arrivée.";
            Location l = Bridge.lastKnown(c);
            if (l != null) txt += " Dernière position : https://maps.google.com/?q=" + l.getLatitude() + "," + l.getLongitude();
            boolean ok = Bridge.sendSmsStatic(c, p.getString("trip_phones", ""), txt);
            p.edit().putBoolean("trip_active", false).apply();
            Notification n = new Notification.Builder(c, CHANNEL)
                    .setSmallIcon(android.R.drawable.ic_dialog_alert)
                    .setContentTitle(ok ? "Alerte envoyée à tes proches" : "L'alerte n'a pas pu partir")
                    .setContentText(ok ? "Appelle-les dès que possible." : "Vérifie l'autorisation SMS de Go Ride.")
                    .setAutoCancel(true)
                    .build();
            try { nm.notify(NOTIF_ID, n); } catch (SecurityException ignored) { }
        }
    }
    static String arr(android.content.Context c) {
        try {
            String g = new org.json.JSONObject(c.getSharedPreferences(Bridge.PREFS, android.content.Context.MODE_PRIVATE).getString("bubble_conf", "{}")).optString("genre", "h");
            return "f".equals(g) ? "arrivée" : "arrivé";
        } catch (Exception e) { return "arrivé"; }
    }
}
