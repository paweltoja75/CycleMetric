package com.saz.cyclemetric.widgets;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.widget.RemoteViews;

import com.saz.cyclemetric.R;

import org.json.JSONArray;
import org.json.JSONObject;

/** „Rano w 30 s”: kilka zdań o rynku. Stuknięcie otwiera aplikację i czyta skrót na głos. */
public class MorningWidget extends BaseWidget {
    @Override
    protected String openWhat() {
        return "morning";
    }

    @Override
    protected RemoteViews render(Context c, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_morning);
        JSONObject snap = WidgetData.snapshot(c);
        JSONObject live = WidgetData.live(c);
        JSONArray lines = snap != null ? snap.optJSONArray("morning") : null;
        StringBuilder sb = new StringBuilder();
        int from = 0;
        long at = snap != null ? snap.optLong("at", 0) : 0;
        if (live != null && live.has("price") && live.optLong("at", 0) > at) {
            // świeższa cena z samego widgetu zamiast zdania o cenie z migawki aplikacji
            sb.append("Bitcoin ").append(WidgetData.usd(live.optDouble("price"))).append(", ")
                    .append(WidgetData.pct(live.optDouble("chg"), 1)).append(" w dobę.");
            if (lines != null && lines.length() > 0 && lines.optString(0).startsWith("Bitcoin")) from = 1;
        }
        for (int i = from; lines != null && i < lines.length() && i < from + 4; i++) {
            if (sb.length() > 0) sb.append("\n");
            sb.append("• ").append(lines.optString(i));
        }
        if (sb.length() == 0) sb.append("Otwórz aplikację, żeby przygotować skrót.");
        v.setTextViewText(R.id.w_lines, sb.toString());
        v.setTextViewText(R.id.w_at, at > 0 ? "skrót " + WidgetData.ago(at) : "");
        return v;
    }
}
