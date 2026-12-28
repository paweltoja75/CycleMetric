package com.saz.cyclemetric.lock;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Limit prób PIN-u: 30 s po 5 błędach, potem 1, 5 i 15 minut. Restart niczego nie skraca. */
public class PinGuardTest {
    private static final class Mem implements PinGuard.Store, PinGuard.Clock {
        int fails, waitBoot, boot = 1, saves;
        long waitMs, waitFrom, now = 1_000;
        @Override public int fails() { return fails; }
        @Override public long waitMs() { return waitMs; }
        @Override public long waitFrom() { return waitFrom; }
        @Override public int waitBoot() { return waitBoot; }
        @Override public void save(int f, long w, long from, int b) { fails = f; waitMs = w; waitFrom = from; waitBoot = b; saves++; }
        @Override public long elapsed() { return now; }
        @Override public int boot() { return boot; }
    }

    private static final char[] GOOD = "135790".toCharArray(), BAD = "000000".toCharArray();
    private final Mem m = new Mem();
    private PinGuard g = new PinGuard(m, m);

    private boolean wrong() throws Exception { return g.attempt(BAD, (p) -> false); }

    private void afterWait() { m.now += g.remainingMs(); }

    @Test
    public void waitsGrow() throws Exception {
        for (int i = 0; i < 4; i++) { assertFalse(wrong()); assertEquals(0, g.remainingMs()); }
        for (long w : new long[] { 30_000, 60_000, 300_000, 900_000, 900_000 }) {
            assertFalse(wrong());
            assertEquals(w, g.remainingMs());
            afterWait();
        }
        assertTrue(g.attempt(GOOD, (p) -> true));
        assertEquals(0, m.fails);
    }

    @Test
    public void goodPinDoesNotHelpWhileWaiting() throws Exception {
        for (int i = 0; i < 5; i++) wrong();
        boolean[] asked = { false };
        assertFalse(g.attempt(GOOD, (p) -> { asked[0] = true; return true; }));
        assertFalse("PIN nie jest nawet sprawdzany", asked[0]);
        assertEquals(5, m.fails);
    }

    @Test
    public void restartKeepsCounterAndStartsWaitAgain() throws Exception {
        for (int i = 0; i < 5; i++) wrong();
        m.now += 20_000;
        assertEquals(10_000, g.remainingMs());
        m.boot++;
        m.now = 500;
        g = new PinGuard(m, m); // nowy proces, ta sama pamięć
        assertEquals(30_000, g.remainingMs());
        m.now += 30_000;
        assertEquals(0, g.remainingMs());
        assertFalse(wrong());
        assertEquals(60_000, g.remainingMs());
    }

    @Test
    public void errorIsCountedBeforeChecking() throws Exception {
        g.attempt(GOOD, (p) -> { assertEquals(1, m.fails); assertEquals(1, m.saves); return true; });
        try {
            g.attempt(GOOD, (p) -> { throw new IllegalStateException("brak klucza"); });
        } catch (IllegalStateException e) { /* zepsuty klucz też liczy się jako próba */ }
        assertEquals(1, m.fails);
    }

    @Test
    public void onlySixDigits() {
        assertTrue(PinGuard.valid(GOOD));
        for (String s : new String[] { "", "12345", "1234567", "12a456", "١٢٣٤٥٦" }) assertFalse(s, PinGuard.valid(s.toCharArray()));
    }
}
