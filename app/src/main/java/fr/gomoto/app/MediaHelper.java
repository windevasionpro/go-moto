package fr.gomoto.app;

import android.content.ComponentName;
import android.content.Context;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.provider.Settings;

import org.json.JSONObject;

import java.util.List;

final class MediaHelper {
    private MediaHelper() { }

    static boolean hasAccess(Context c) {
        String flat = Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners");
        return flat != null && flat.contains(c.getPackageName());
    }

    static MediaController pick(Context c) {
        if (!hasAccess(c)) return null;
        try {
            MediaSessionManager msm = (MediaSessionManager) c.getSystemService(Context.MEDIA_SESSION_SERVICE);
            List<MediaController> list = msm.getActiveSessions(new ComponentName(c, MediaListener.class));
            if (list == null || list.isEmpty()) return null;
            MediaController playing = null;
            for (MediaController m : list) {
                String p = m.getPackageName();
                if (p != null && p.contains("youtube.music")) return m;
                PlaybackState st = m.getPlaybackState();
                if (playing == null && st != null && st.getState() == PlaybackState.STATE_PLAYING) playing = m;
            }
            return playing != null ? playing : list.get(0);
        } catch (SecurityException e) {
            return null;
        }
    }

    static boolean isPlaying(MediaController m) {
        PlaybackState st = m.getPlaybackState();
        return st != null && st.getState() == PlaybackState.STATE_PLAYING;
    }

    static String title(MediaController m) {
        MediaMetadata md = m.getMetadata();
        return md == null ? null : md.getString(MediaMetadata.METADATA_KEY_TITLE);
    }

    static String artist(MediaController m) {
        MediaMetadata md = m.getMetadata();
        if (md == null) return null;
        String a = md.getString(MediaMetadata.METADATA_KEY_ARTIST);
        return a != null ? a : md.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST);
    }

    static String nowPlayingJson(Context c) {
        MediaController m = pick(c);
        if (m == null) return "null";
        try {
            JSONObject o = new JSONObject();
            o.put("title", title(m));
            o.put("artist", artist(m));
            o.put("playing", isPlaying(m));
            o.put("app", m.getPackageName());
            return o.toString();
        } catch (Exception e) {
            return "null";
        }
    }

    static void control(Context c, String action) {
        MediaController m = pick(c);
        if (m == null) return;
        MediaController.TransportControls t = m.getTransportControls();
        if ("toggle".equals(action)) {
            if (isPlaying(m)) t.pause();
            else t.play();
        } else if ("next".equals(action)) t.skipToNext();
        else if ("prev".equals(action)) t.skipToPrevious();
        else if ("play".equals(action)) t.play();
        else if ("pause".equals(action)) t.pause();
    }
}
