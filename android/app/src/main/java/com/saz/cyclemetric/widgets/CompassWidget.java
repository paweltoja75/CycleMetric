package com.saz.cyclemetric.widgets;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.widget.RemoteViews;

import com.saz.cyclemetric.R;

import org.json.JSONObject;

/** Kompas cyklu: dzień i rok cyklu halvingowego, ryzyko Power Law, F&G, BMSB, odległość od ATH. */
public class CompassWidget extends BaseWidget {
    private static final long HALVING_4 = 1713571200000L; // 2024-04-20 UTC
    private static final long HALVING_5 = 1839628800000L; // ok. 2028-04-15 UTC (szacunek)

    @Override
    protected RemoteViews render(Context c, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_compass);
        JSONObject snap = WidgetData.snapshot(c);
        JSONObject live = WidgetData.live(c);
        long now = System.currentTimeMillis();
        long day = (now - HALVING_4) / 86_400_000L;
        int year = (int) Math.min(4, day / 365 + 1);
        long toHalving = Math.max(0, (HALVING_5 - now) / 86_400_000L);
        v.setImageViewBitmap(R.id.w_ring, Draw.ring(c, day / 1460.0, 64, WidgetData.AMBER));
        v.setTextViewText(R.id.w_day, String.valueOf(day));
        v.setTextViewText(R.id.w_year, "rok " + year + "/4");

        double price = live != null ? live.optDouble("price", 0) : 0;
        double chg = live != null ? live.optDouble("chg", 0) : 0;
        if (price <= 0 && snap != null) {
            price = snap.optDouble("price", 0);
            chg = snap.optDouble("chg", 0);
        }
        v.setTextViewText(R.id.w_price, price > 0 ? WidgetData.usd(price) : "—");
        v.setTextViewText(R.id.w_chg, price > 0 ? WidgetData.pct(chg, 1) : "");
        v.setTextColor(R.id.w_chg, chg >= 0 ? WidgetData.UP : WidgetData.DOWN);

        if (snap != null && snap.has("risk")) {
            double r = snap.optDouble("risk", 0.5);
            v.setImageViewBitmap(R.id.w_riskbar, Draw.riskBar(c, r, 150, 16));
            v.setTextViewText(R.id.w_risk, "Ryzyko " + WidgetData.dec(r, 2) + " · " + snap.optString("regime", ""));
            v.setTextColor(R.id.w_risk, WidgetData.riskColor(r));
            double ath = snap.optDouble("ath", 0);
            String athTxt = ath > 0 && price > 0 ? WidgetData.pct((price / ath - 1) * 100, 0) + " od ATH" : "";
            v.setTextViewText(R.id.w_ath, athTxt);
            String b = snap.optString("bmsb", "");
            v.setTextViewText(R.id.w_bmsb, b.isEmpty() ? "" : "BMSB: " + b);
            v.setTextColor(R.id.w_bmsb, b.startsWith("nad") ? WidgetData.UP : b.startsWith("pod") ? WidgetData.DOWN : WidgetData.TEXT2);
        } else {
            v.setTextViewText(R.id.w_risk, "Otwórz aplikację, żeby policzyć ryzyko");
        }
        if (live != null && live.has("fng")) {
            int f = live.optInt("fng");
            v.setTextViewText(R.id.w_fng, "F&G " + f + " · " + WidgetData.fngLabel(f));
            v.setTextColor(R.id.w_fng, f < 45 ? WidgetData.UP : f > 55 ? WidgetData.DOWN : WidgetData.TEXT2);
        }
        v.setTextViewText(R.id.w_halving, "Halving za ~" + toHalving + " dni");
        long at = snap != null ? snap.optLong("at", 0) : 0;
        v.setTextViewText(R.id.w_time, at > 0 ? "model: " + WidgetData.ago(at) : "");
        return v;
    }
}
