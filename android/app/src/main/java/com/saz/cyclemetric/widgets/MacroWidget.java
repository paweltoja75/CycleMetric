package com.saz.cyclemetric.widgets;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.widget.RemoteViews;

import com.saz.cyclemetric.R;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Najbliższe wydarzenia makro (Fed, CPI, NFP…) z odliczaniem, w czasie telefonu. */
public class MacroWidget extends BaseWidget {
    @Override
    protected RemoteViews render(Context c, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_macro);
        JSONObject snap = WidgetData.snapshot(c);
        JSONArray ev = snap != null ? snap.optJSONArray("events") : null;
        long now = System.currentTimeMillis();
        int[] rows = {R.id.w_ev1, R.id.w_ev2, R.id.w_ev3};
        int[] whens = {R.id.w_when1, R.id.w_when2, R.id.w_when3};
        int n = 0;
        SimpleDateFormat f = new SimpleDateFormat("EEE d MMM, HH:mm", new Locale("pl", "PL"));
        for (int i = 0; ev != null && i < ev.length() && n < 3; i++) {
            JSONObject e = ev.optJSONObject(i);
            long t = e.optLong("t");
            if (t < now - 3600_000L) continue;
            v.setTextViewText(rows[n], e.optString("title"));
            v.setTextViewText(whens[n], countdown(t - now) + " · " + f.format(new Date(t)));
            v.setTextColor(whens[n], n == 0 ? WidgetData.AMBER : WidgetData.TEXT2);
            n++;
        }
        if (n == 0) v.setTextViewText(R.id.w_ev1, "Otwórz aplikację, żeby wczytać kalendarz");
        for (int k = Math.max(n, 1); k < 3; k++) {
            v.setTextViewText(rows[k], "");
            v.setTextViewText(whens[k], "");
        }
        return v;
    }

    private static String countdown(long ms) {
        if (ms <= 0) return "teraz";
        long h = ms / 3_600_000L;
        if (h < 1) return "za " + Math.max(1, ms / 60_000L) + " min";
        if (h < 48) return "za " + h + " godz.";
        return "za " + (h / 24) + " dni";
    }
}
