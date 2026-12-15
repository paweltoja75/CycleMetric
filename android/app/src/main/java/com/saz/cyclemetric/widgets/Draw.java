package com.saz.cyclemetric.widgets;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;

import org.json.JSONArray;

/** Małe grafiki do widgetów (RemoteViews nie rysują wykresów, więc rysujemy bitmapy). */
final class Draw {
    private Draw() {}

    static int px(Context c, float dp) {
        return Math.round(dp * c.getResources().getDisplayMetrics().density);
    }

    /** Linia ceny z wypełnieniem gradientem. */
    static Bitmap spark(Context c, JSONArray v, int wDp, int hDp, int color) {
        int w = px(c, wDp), h = px(c, hDp);
        Bitmap b = Bitmap.createBitmap(Math.max(1, w), Math.max(1, h), Bitmap.Config.ARGB_8888);
        if (v == null || v.length() < 2) return b;
        double lo = Double.MAX_VALUE, hi = -Double.MAX_VALUE;
        for (int i = 0; i < v.length(); i++) {
            double x = v.optDouble(i);
            lo = Math.min(lo, x);
            hi = Math.max(hi, x);
        }
        if (hi <= lo) hi = lo + 1;
        float pad = px(c, 2);
        Path line = new Path();
        for (int i = 0; i < v.length(); i++) {
            float x = (float) i / (v.length() - 1) * w;
            float y = pad + (float) ((hi - v.optDouble(i)) / (hi - lo)) * (h - 2 * pad);
            if (i == 0) line.moveTo(x, y);
            else line.lineTo(x, y);
        }
        Canvas cv = new Canvas(b);
        Path fill = new Path(line);
        fill.lineTo(w, h);
        fill.lineTo(0, h);
        fill.close();
        Paint pf = new Paint(Paint.ANTI_ALIAS_FLAG);
        pf.setShader(new LinearGradient(0, 0, 0, h, (color & 0x00FFFFFF) | 0x55000000, color & 0x00FFFFFF, Shader.TileMode.CLAMP));
        cv.drawPath(fill, pf);
        Paint pl = new Paint(Paint.ANTI_ALIAS_FLAG);
        pl.setStyle(Paint.Style.STROKE);
        pl.setStrokeWidth(px(c, 1.8f));
        pl.setColor(color);
        pl.setStrokeJoin(Paint.Join.ROUND);
        cv.drawPath(line, pl);
        return b;
    }

    /** Pasek ryzyka 0–1: gradient zielony → niebieski → pomarańczowy → czerwony, z kropką w miejscu wartości. */
    static Bitmap riskBar(Context c, double r, int wDp, int hDp) {
        int w = px(c, wDp), h = px(c, hDp);
        Bitmap b = Bitmap.createBitmap(Math.max(1, w), Math.max(1, h), Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        float th = px(c, 6);
        float top = (h - th) / 2f;
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setShader(new LinearGradient(0, 0, w, 0,
                new int[]{WidgetData.UP, WidgetData.BLUE, WidgetData.AMBER, WidgetData.DOWN},
                new float[]{0f, 0.4f, 0.65f, 1f}, Shader.TileMode.CLAMP));
        cv.drawRoundRect(new RectF(0, top, w, top + th), th / 2, th / 2, p);
        // strefa HOLD 0,45–0,55
        Paint hold = new Paint(Paint.ANTI_ALIAS_FLAG);
        hold.setColor(0x66FFFFFF);
        cv.drawRect(0.45f * w, top, 0.55f * w, top + th, hold);
        float x = (float) Math.max(0, Math.min(1, r)) * w;
        float rad = px(c, 6);
        x = Math.max(rad, Math.min(w - rad, x));
        Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG);
        dot.setColor(0xFFFFFFFF);
        cv.drawCircle(x, h / 2f, rad, dot);
        dot.setColor(WidgetData.riskColor(r));
        cv.drawCircle(x, h / 2f, rad - px(c, 2.5f), dot);
        return b;
    }

    /** Pierścień postępu cyklu (dzień od halvingu / ~1460 dni). */
    static Bitmap ring(Context c, double frac, int sizeDp, int color) {
        int s = px(c, sizeDp);
        Bitmap b = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        float st = px(c, 6);
        RectF r = new RectF(st, st, s - st, s - st);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(st);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setColor(0x33FFFFFF);
        cv.drawArc(r, 0, 360, false, p);
        p.setColor(color);
        cv.drawArc(r, -90, (float) (360 * Math.max(0, Math.min(1, frac))), false, p);
        // znaczniki lat cyklu
        Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
        t.setColor(0x88FFFFFF);
        for (int i = 0; i < 4; i++) {
            double a = Math.toRadians(-90 + i * 90);
            float cx = s / 2f + (float) Math.cos(a) * (s / 2f - st);
            float cy = s / 2f + (float) Math.sin(a) * (s / 2f - st);
            cv.drawCircle(cx, cy, px(c, 1.5f), t);
        }
        return b;
    }
}
