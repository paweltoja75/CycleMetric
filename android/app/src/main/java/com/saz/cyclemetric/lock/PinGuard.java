package com.saz.cyclemetric.lock;

/**
 * Zasady PIN-u bez Androida, żeby dało się je sprawdzić zwykłym testem: 6 cyfr, limit prób, który przetrwa restart,
 * i licznik zapisywany przed sprawdzeniem (wyrwanie baterii nie daje darmowej próby). Błędne próby niczego nie kasują.
 */
public final class PinGuard {
    public static final int DIGITS = 6;

    /** Trwała pamięć licznika. `save` wraca dopiero po zapisie na dysk. */
    public interface Store {
        int fails();
        long waitMs();
        long waitFrom();
        int waitBoot();
        void save(int fails, long waitMs, long waitFrom, int waitBoot);
    }

    /** Czas od uruchomienia telefonu i numer uruchomienia: zmiana zegara w ustawieniach niczego nie skraca. */
    public interface Clock {
        long elapsed();
        int boot();
    }

    public interface Check { boolean ok(char[] pin) throws Exception; }

    private final Store store;
    private final Clock clock;

    public PinGuard(Store store, Clock clock) {
        this.store = store;
        this.clock = clock;
    }

    /** Czekanie po kolejnym błędzie: 5. błąd 30 s, 6. minuta, 7. pięć minut, od 8. piętnaście. */
    static long delayMs(int fails) {
        if (fails < 5) return 0;
        if (fails == 5) return 30_000;
        if (fails == 6) return 60_000;
        if (fails == 7) return 300_000;
        return 900_000;
    }

    /** Ile jeszcze czekać. Po restarcie telefonu czekanie zaczyna się od nowa. */
    public synchronized long remainingMs() {
        long wait = store.waitMs();
        if (wait <= 0) return 0;
        long now = clock.elapsed();
        if (store.waitBoot() != clock.boot() || now < store.waitFrom()) {
            store.save(store.fails(), wait, now, clock.boot());
            return wait;
        }
        return Math.max(0, store.waitFrom() + wait - now);
    }

    public synchronized boolean attempt(char[] pin, Check check) throws Exception {
        if (remainingMs() > 0) return false;
        int fails = store.fails() + 1;
        store.save(fails, delayMs(fails), clock.elapsed(), clock.boot());
        if (!valid(pin) || !check.ok(pin)) return false;
        reset();
        return true;
    }

    public synchronized void reset() { store.save(0, 0, 0, 0); }

    public static boolean valid(char[] pin) {
        if (pin == null || pin.length != DIGITS) return false;
        for (char c : pin) if (c < '0' || c > '9') return false;
        return true;
    }
}
