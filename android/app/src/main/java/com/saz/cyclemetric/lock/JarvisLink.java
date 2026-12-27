package com.saz.cyclemetric.lock;

import android.content.ContentProviderClient;
import android.content.Context;
import android.content.pm.ProviderInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

import com.saz.cyclemetric.jarvis.JarvisTrust;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/** Rozmowa z JARVISEM o tym, czy śpi. Wołać poza wątkiem ekranu. */
final class JarvisLink {
    static final String AUTHORITY = JarvisTrust.PKG + ".state";
    static final Uri STATUS = Uri.parse("content://" + AUTHORITY + "/status");
    private static final long TIMEOUT_MS = 2_000;
    private static final ExecutorService POOL = Executors.newCachedThreadPool((r) -> {
        Thread t = new Thread(r, "jarvis-state");
        t.setDaemon(true);
        return t;
    });

    private final Context c;

    JarvisLink(Context c) { this.c = c.getApplicationContext(); }

    JarvisGate.Seen status() { return ask("status", null); }

    JarvisGate.Seen sleep(boolean end) {
        Bundle b = new Bundle();
        b.putInt("seconds", 60);
        b.putBoolean("end", end);
        return ask("sleep", b);
    }

    void wake() { POOL.execute(() -> ask("wake", null)); }

    private JarvisGate.Seen ask(String method, Bundle extras) {
        if (!JarvisTrust.installed(c)) return new JarvisGate.Seen(false, true, false, false, null);
        boolean can = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P, signed = JarvisTrust.signed(c);
        ProviderInfo p = c.getPackageManager().resolveContentProvider(AUTHORITY, 0);
        boolean provider = p != null && JarvisTrust.PKG.equals(p.packageName);
        // Podpis i właściciel okienka są sprawdzone, zanim cokolwiek wyślemy.
        return new JarvisGate.Seen(true, can, provider, signed, can && signed && provider ? call(method, extras) : null);
    }

    private String call(String method, Bundle extras) {
        Future<String> f = POOL.submit(() -> {
            // Klient „unstable”: gdy JARVIS padnie w trakcie, CycleMetric nie pada razem z nim.
            ContentProviderClient k = c.getContentResolver().acquireUnstableContentProviderClient(AUTHORITY);
            if (k == null) return null;
            try {
                Bundle b = k.call(method, null, extras);
                return b == null ? null : b.getString("state");
            } finally {
                if (Build.VERSION.SDK_INT >= 24) k.close(); else k.release();
            }
        });
        try {
            return f.get(TIMEOUT_MS, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            f.cancel(true);
        }
        return null;
    }
}
