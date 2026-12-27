package com.saz.cyclemetric.jarvis;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;

import org.json.JSONException;

import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Okienko tylko do odczytu dla jednej aplikacji: JARVISA. Każde wywołanie sprawdza pakiet i podpis pytającego.
 * Zna pięć metod: snapshot, charts, chart, map i view. Wszystko inne odmawia.
 */
public final class JarvisProvider extends ContentProvider {
    @Override
    public boolean onCreate() { return true; }

    @Override
    public Bundle call(String method, String arg, Bundle extras) {
        Context c = getContext();
        if (c == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.P || !JarvisTrust.PKG.equals(getCallingPackage()) || !JarvisTrust.signed(c)) throw no("To okienko nie jest dla tej aplikacji.");
        JarvisStore s = JarvisStore.of(c);
        try {
            switch (method == null ? "" : method) {
                case "snapshot": need(s.read()); return json(s.snapshot(), "Migawki jeszcze nie ma.");
                case "charts": need(s.read()); return json(s.charts(now()), null);
                case "chart": need(s.read()); return json(s.chart(arg), "Nie ma takiej serii.");
                case "map": need(s.read() || s.show()); return json(JarvisMap.json(c), null);
                case "view": need(s.show()); return json(JarvisView.answer(), null);
                default: throw no("Nieznana metoda.");
            }
        } catch (IOException | JSONException e) {
            throw new IllegalStateException("Nie udało się odczytać danych.");
        }
    }

    private static void need(boolean consent) {
        if (!consent) throw no("Zgoda w ustawieniach CycleMetric jest wyłączona.");
    }

    private static Bundle json(String text, String missing) {
        if (text == null) throw new IllegalArgumentException(missing);
        Bundle b = new Bundle();
        b.putString("json", text);
        return b;
    }

    private static SecurityException no(String why) { return new SecurityException(why); }

    private static String now() {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date());
    }

    @Override
    public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override
    public String getType(Uri u) { return null; }
    @Override
    public Uri insert(Uri u, ContentValues v) { throw no("Tylko odczyt."); }
    @Override
    public int delete(Uri u, String s, String[] a) { throw no("Tylko odczyt."); }
    @Override
    public int update(Uri u, ContentValues v, String s, String[] a) { throw no("Tylko odczyt."); }
    @Override
    public ParcelFileDescriptor openFile(Uri u, String mode) { throw no("Tylko odczyt."); }
}
