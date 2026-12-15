package com.saz.cyclemetric.widgets;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;

import com.saz.cyclemetric.R;

import org.json.JSONObject;

/** BTC Puls: cena, zmiana 24h i wykres 7 dni. */
public class PulseWidget extends BaseWidget {
    @Override
    protected RemoteViews render(Context c, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_pulse);
        JSONObject live = WidgetData.live(c);
        JSONObject snap = WidgetData.snapshot(c);
        double price = live != null ? live.optDouble("price", 0) : 0;
        double chg = live != null ? live.optDouble("chg", 0) : 0;
        long at = live != null ? live.optLong("at", 0) : 0;
        if (price <= 0 && snap != null) {
            price = snap.optDouble("price", 0);
            chg = snap.optDouble("chg", 0);
            at = snap.optLong("at", 0);
        }
        v.setTextViewText(R.id.w_price, price > 0 ? WidgetData.usd(price) : "—");
        v.setTextViewText(R.id.w_chg, price > 0 ? WidgetData.pct(chg, 2) + " 24h" : "otwórz aplikację");
        v.setTextColor(R.id.w_chg, chg >= 0 ? WidgetData.UP : WidgetData.DOWN);
        v.setTextViewText(R.id.w_time, at > 0 ? "7 dni · " + WidgetData.ago(at) : "");
        int w = widthDp(m, id);
        if (w >= 180 && live != null && live.optJSONArray("spark") != null) {
            int sw = Math.max(80, w - 150);
            int color = live.optJSONArray("spark").optDouble(live.optJSONArray("spark").length() - 1) >= live.optJSONArray("spark").optDouble(0) ? WidgetData.UP : WidgetData.DOWN;
            v.setImageViewBitmap(R.id.w_spark, Draw.spark(c, live.optJSONArray("spark"), sw, 44, color));
            v.setViewVisibility(R.id.w_spark, View.VISIBLE);
        } else v.setViewVisibility(R.id.w_spark, View.GONE);
        return v;
    }
}
