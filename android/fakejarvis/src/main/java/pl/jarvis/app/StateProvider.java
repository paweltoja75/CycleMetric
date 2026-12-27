package pl.jarvis.app;

import android.os.Bundle;
import android.os.SystemClock;

/** Podaje stan ustawiony przez test: off, waiting, active, asleep, stubborn (nie zasypia), weird, hang i error. */
public final class StateProvider extends Quiet {
    static volatile String state = "asleep";
    static final StringBuffer LOG = new StringBuffer();

    @Override
    public Bundle call(String method, String arg, Bundle extras) {
        LOG.append(method);
        if (extras != null) LOG.append(':').append(extras.getInt("seconds")).append(':').append(extras.getBoolean("end"));
        LOG.append(' ');
        if ("hang".equals(state)) SystemClock.sleep(6_000);
        if ("error".equals(state)) throw new IllegalStateException("awaria");
        if ("sleep".equals(method) && ("off".equals(state) || "waiting".equals(state) || "active".equals(state) && extras.getBoolean("end"))) state = "asleep";
        Bundle b = new Bundle();
        b.putString("state", "stubborn".equals(state) ? "waiting" : state);
        return b;
    }
}
