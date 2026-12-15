package com.saz.cyclemetric.widgets;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.widget.RemoteViews;

import com.saz.cyclemetric.R;

import org.json.JSONObject;

/** Sygnał Dynamic DCA na dziś: kupuj / trzymaj / sprzedaj i kwota, z Twoich ustawień w aplikacji. */
public class DcaWidget extends BaseWidget {
    @Override
    protected RemoteViews render(Context c, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_dca);
        JSONObject snap = WidgetData.snapshot(c);
        if (snap == null || !snap.has("dca")) {
            v.setTextViewText(R.id.w_action, "—");
            v.setTextViewText(R.id.w_amount, "Otwórz aplikację");
            return v;
        }
        JSONObject d = snap.optJSONObject("dca");
        int band = d.optInt("band", 0);
        double usd = d.optDouble("usd", 0);
        double r = snap.optDouble("risk", 0.5);
        String action = band > 0 ? "KUPUJ" : band < 0 ? "SPRZEDAJ" : "TRZYMAJ";
        int color = band > 0 ? WidgetData.UP : band < 0 ? WidgetData.DOWN : WidgetData.BLUE;
        v.setTextViewText(R.id.w_action, action);
        v.setTextColor(R.id.w_action, color);
        v.setTextViewText(R.id.w_amount, band == 0 ? "nic nie rób" : Math.abs(band) + "× · " + WidgetData.usd(usd));
        v.setImageViewBitmap(R.id.w_riskbar, Draw.riskBar(c, r, 130, 16));
        v.setTextViewText(R.id.w_risk, "ryzyko " + WidgetData.dec(r, 2) + " · " + WidgetData.ago(snap.optLong("at", 0)));
        return v;
    }
}
