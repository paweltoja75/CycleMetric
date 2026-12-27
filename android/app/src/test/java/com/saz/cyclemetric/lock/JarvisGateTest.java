package com.saz.cyclemetric.lock;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import com.saz.cyclemetric.BuildConfig;
import com.saz.cyclemetric.lock.JarvisGate.Next;
import com.saz.cyclemetric.lock.JarvisGate.Seen;

import org.junit.Test;

/** Każdy wiersz tabeli ze zlecenia: odpowiedź JARVISA → co robi CycleMetric. */
public class JarvisGateTest {
    private static Next next(String state) { return JarvisGate.next(new Seen(true, true, true, true, state)); }

    @Test
    public void table() {
        assertEquals(Next.ENTER, JarvisGate.next(new Seen(false, true, false, false, null)));
        assertEquals(Next.SLEEP, next("off"));
        assertEquals(Next.SLEEP, next("waiting"));
        assertEquals(Next.BUSY, next("active"));
        assertEquals(Next.ENTER, next("asleep"));
    }

    @Test
    public void everythingElseKeepsItShut() {
        for (String s : new String[] { null, "", "ASLEEP", "asleep ", "sleeping", "true" }) assertEquals(Next.REFUSE, next(s));
        Seen[] bad = {
            new Seen(true, true, false, true, null), // brak okienka
            new Seen(true, true, true, false, "asleep"), // zły podpis
            new Seen(true, false, true, true, "asleep"), // Android bez sprawdzania podpisu
        };
        for (Seen s : bad) { assertEquals(Next.REFUSE, JarvisGate.next(s)); assertTrue(JarvisGate.why(s).length() > 20); }
    }

    @Test
    public void everyReasonHasEnglish() {
        Txt.english = true;
        try {
            for (Seen s : new Seen[] { new Seen(true, false, true, true, null), new Seen(true, true, true, false, null), new Seen(true, true, false, true, null), new Seen(true, true, true, true, null), new Seen(true, true, true, true, "active"), new Seen(true, true, true, true, "off"), new Seen(true, true, true, true, "x") })
                assertTrue(JarvisGate.why(s), !Txt.t(JarvisGate.why(s)).equals(JarvisGate.why(s)));
        } finally {
            Txt.english = false;
        }
    }

    /** Zwykły build zna tylko prawdziwy odcisk JARVISA. */
    @Test
    public void realFingerprint() {
        if (System.getProperty("cmTestCert") == null) assertEquals("92614c37563827e0c47e0e5a6faa850a632fcfe40faca945b4c0970df8a5fc97", BuildConfig.JARVIS_CERT);
    }
}
