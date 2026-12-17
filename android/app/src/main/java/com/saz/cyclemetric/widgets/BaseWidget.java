package com.saz.cyclemetric.widgets;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.widget.RemoteViews;

import com.saz.cyclemetric.MainActivity;

/** Wspólna logika: rysowanie z zapisanych danych, a w tle dociągnięcie świeżej ceny. */
public abstract class BaseWidget extends AppWidgetProvider {
    static final String EXTRA_NO_FETCH = "cm_no_fetch";
    public static final String EXTRA_OPEN = "cm_open";

    /** Co pokazać w aplikacji po stuknięciu widgetu (null = zwykłe otwarcie). */
    protected String openWhat() {
        return null;
    }

    protected abstract RemoteViews render(Context c, AppWidgetManager m, int id);

    private boolean noFetch;

    @Override
    public void onReceive(Context c, Intent intent) {
        noFetch = intent.getBooleanExtra(EXTRA_NO_FETCH, false);
        super.onReceive(c, intent);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) draw(c, m, id);
        if (noFetch || !WidgetData.liveIsStale(c)) return;
        final PendingResult pr = goAsync();
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                WidgetData.fetchLive(app);
                WidgetData.updateAll(app);
            } finally {
                pr.finish();
            }
        }).start();
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        draw(c, m, id);
    }

    private void draw(Context c, AppWidgetManager m, int id) {
        RemoteViews v;
        try {
            v = render(c, m, id);
        } catch (Exception e) {
            return;
        }
        Intent open = new Intent(c, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        String what = openWhat();
        if (what != null) {
            open.putExtra(EXTRA_OPEN, what);
            open.setAction("com.saz.cyclemetric.OPEN_" + what);
        }
        PendingIntent pi = PendingIntent.getActivity(c, what == null ? 0 : what.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(android.R.id.background, pi);
        m.updateAppWidget(id, v);
    }

    /** Szerokość widgetu w dp (do wyboru wariantu). */
    static int widthDp(AppWidgetManager m, int id) {
        Bundle o = m.getAppWidgetOptions(id);
        return o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
    }
}
