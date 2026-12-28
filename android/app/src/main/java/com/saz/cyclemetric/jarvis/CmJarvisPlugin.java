package com.saz.cyclemetric.jarvis;

import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.util.HashSet;
import java.util.regex.Pattern;

/** Strona aplikacji: zapis danych dla JARVISA, zgody, widok na żywo i otwieranie miejsc z mapy. */
@CapacitorPlugin(name = "CmJarvis")
public class CmJarvisPlugin extends Plugin {
    private static final Pattern PLACE = Pattern.compile("jv-[a-z0-9-]{1,60}");
    private static final Pattern DAY = Pattern.compile("\\d{4}-\\d{2}-\\d{2}");

    private final Handler ui = new Handler(Looper.getMainLooper());
    private JSObject pending;
    private boolean watching;

    @Override
    public void load() {
        JarvisView.setWatcher((on) -> ui.post(this::startWatch));
        if (getActivity() != null) readOpen(getActivity().getIntent());
    }

    @Override
    protected void handleOnResume() { JarvisView.setFront(true); }

    @Override
    protected void handleOnPause() {
        JarvisView.setFront(false);
        stopWatch();
    }

    @Override
    protected void handleOnDestroy() {
        JarvisView.setFront(false);
        JarvisView.setWatcher(null);
        ui.removeCallbacksAndMessages(null);
    }

    // --- otwieranie miejsca ---

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        readOpen(intent);
        if (pending == null || !hasListeners("jvOpen")) return;
        JSObject o = pending;
        pending = null;
        notifyListeners("jvOpen", o);
    }

    /** Z intencji przechodzi tylko id z mapy i dwie daty. Bez zgody i przy otwartej Kuli nic. */
    private void readOpen(Intent i) {
        if (i == null || !i.hasExtra("jv_open")) return;
        String id = i.getStringExtra("jv_open"), from = i.getStringExtra("jv_from"), to = i.getStringExtra("jv_to");
        for (String k : new String[] { "jv_open", "jv_from", "jv_to" }) i.removeExtra(k);
        if ((i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        if (id == null || !PLACE.matcher(id).matches() || JarvisView.isShut()) return;
        if (!JarvisStore.of(getContext()).show() || !JarvisMap.has(getContext(), id)) return;
        pending = new JSObject().put("id", id);
        if (from != null && DAY.matcher(from).matches()) pending.put("from", from);
        if (to != null && DAY.matcher(to).matches()) pending.put("to", to);
    }

    @PluginMethod
    public void takeOpen(PluginCall call) {
        JSObject o = pending == null ? new JSObject() : pending;
        pending = null;
        call.resolve(o);
    }

    // --- widok na żywo ---

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (JarvisView.wanted()) ui.postDelayed(this, 1000);
            else stopWatch();
        }
    };

    private void startWatch() {
        if (watching || !JarvisView.wanted()) return;
        watching = true;
        notifyListeners("jvWatch", new JSObject().put("on", true));
        ui.postDelayed(tick, 1000);
    }

    private void stopWatch() {
        ui.removeCallbacks(tick);
        if (!watching) return;
        watching = false;
        JarvisView.clear();
        notifyListeners("jvWatch", new JSObject().put("on", false));
    }

    @PluginMethod
    public void putView(PluginCall call) {
        String s = call.getString("json");
        call.resolve();
        if (s == null || !JarvisView.wanted()) return;
        ui.post(() -> {
            WebView w = getBridge().getWebView();
            int[] at = new int[2];
            w.getLocationOnScreen(at);
            try {
                JarvisView.put(JarvisView.shift(new JSONObject(s), at[0], at[1]));
            } catch (JSONException e) {
                JarvisView.clear();
            }
        });
    }

    // --- zgody i dane ---

    private JSObject flagsNow() {
        JarvisStore s = JarvisStore.of(getContext());
        return new JSObject().put("read", s.read()).put("show", s.show());
    }

    @PluginMethod
    public void flags(PluginCall call) { call.resolve(flagsNow()); }

    @PluginMethod
    public void setFlag(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        String name = call.getString("name", "");
        JarvisStore s = JarvisStore.of(getContext());
        if ("read".equals(name)) s.setRead(on);
        else if ("show".equals(name)) { s.setShow(on); if (!on) { JarvisView.clear(); ui.post(this::stopWatch); } }
        else { call.reject("nieznana zgoda"); return; }
        call.resolve(flagsNow());
    }

    @PluginMethod
    public void putSnapshot(PluginCall call) {
        try {
            JarvisStore.of(getContext()).putSnapshot(call.getString("json"));
            call.resolve();
        } catch (JSONException | IllegalArgumentException e) {
            call.reject("migawka odrzucona");
        }
    }

    @PluginMethod
    public void putSeries(PluginCall call) {
        try {
            JarvisStore.of(getContext()).putSeries(call.getString("id"), call.getString("json"));
            call.resolve();
        } catch (JSONException | IOException | IllegalArgumentException e) {
            call.reject("seria odrzucona");
        }
    }

    @PluginMethod
    public void keepSeries(PluginCall call) {
        JSArray a = call.getArray("ids", new JSArray());
        try {
            JarvisStore.of(getContext()).keepSeries(new HashSet<>(a.<String>toList()));
            call.resolve();
        } catch (JSONException e) {
            call.reject("zła lista");
        }
    }
}
