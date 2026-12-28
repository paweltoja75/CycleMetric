package pl.jarvis.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Binder;
import android.os.Bundle;

/** Pilot testu: ustawia stan, włącza i wyłącza okienko stanu i pyta CycleMetric tak, jak zrobiłby to JARVIS. */
public final class ControlProvider extends Quiet {
    @Override
    public Bundle call(String method, String arg, Bundle extras) {
        Context c = getContext();
        long id = Binder.clearCallingIdentity();
        Bundle out = new Bundle();
        try {
            switch (method) {
                case "set": // po cichu
                case "notify": // i z powiadomieniem
                    StateProvider.state = arg;
                    if ("notify".equals(method)) c.getContentResolver().notifyChange(Uri.parse("content://pl.jarvis.app.state/status"), null);
                    break;
                case "log":
                    out.putString("log", StateProvider.LOG.toString().trim());
                    StateProvider.LOG.setLength(0);
                    break;
                case "provider":
                    c.getPackageManager().setComponentEnabledSetting(new ComponentName(c, StateProvider.class),
                        "on".equals(arg) ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
                    break;
                case "ask":
                    try {
                        Bundle b = c.getContentResolver().call(Uri.parse("content://com.saz.cyclemetric.jarvis"), arg, extras == null ? null : extras.getString("id"), null);
                        out.putString("json", b == null ? null : b.getString("json"));
                    } catch (RuntimeException e) {
                        out.putString("no", e.getClass().getSimpleName() + ": " + e.getMessage());
                    }
                    break;
                default: throw new IllegalArgumentException(method);
            }
        } finally {
            Binder.restoreCallingIdentity(id);
        }
        return out;
    }
}
