package com.saz.cyclemetric.lock;

import java.util.HashMap;
import java.util.Map;

/** Teksty zamka: polski jest wzorem, angielski tłumaczeniem (język bierze się z ustawień aplikacji). */
final class Txt {
    private static final Map<String, String> EN = new HashMap<>();
    static boolean english;

    private Txt() {}

    static String t(String pl) {
        if (!english) return pl;
        String s = EN.get(pl);
        return s == null ? pl : s;
    }

    private static void put(String pl, String en) { EN.put(pl, en); }

    static {
        put("Kula Śnieżna", "Snowball");
        put("Kopia zapasowa", "Backup");
        put("Sprawdzam, czy JARVIS śpi…", "Checking whether JARVIS is asleep…");
        put("Podaj PIN", "Enter PIN");
        put("Ustaw PIN: 6 cyfr", "Set a PIN: 6 digits");
        put("Powtórz PIN", "Repeat the PIN");
        put("PIN-y się różnią. Ustaw jeszcze raz.", "The PINs differ. Set it again.");
        put("Zły PIN.", "Wrong PIN.");
        put("Sprawdzam…", "Checking…");
        put("Za dużo błędów. Spróbuj za ", "Too many errors. Try again in ");
        put("PIN zapisany w telefonie nie działa. Użyj „Nie pamiętam PIN-u”. Dane zostają.", "The PIN stored on this phone does not work. Use “I forgot my PIN”. Your data stays.");
        put("Nie udało się zapisać PIN-u. Spróbuj ponownie.", "The PIN could not be saved. Try again.");
        put("Odcisk palca", "Fingerprint");
        put("Użyj PIN-u", "Use PIN");
        put("Nie pamiętam PIN-u", "I forgot my PIN");
        put("Potwierdź, że to Ty", "Confirm it is you");
        put("Potem ustawisz nowy PIN. Dane zostają.", "Then you will set a new PIN. Your data stays.");
        put("Anuluj", "Cancel");
        put("Zamknij", "Close");
        put("Zakończ rozmowę i wejdź", "End the conversation and enter");
        put("JARVIS jest teraz aktywny.", "JARVIS is active right now.");
        put("JARVIS nadal jest aktywny. Zakończ rozmowę w nim i spróbuj ponownie.", "JARVIS is still active. End the conversation there and try again.");
        put("Telefon nie ma blokady ekranu, więc PIN-u nie dałoby się bezpiecznie odzyskać. Włącz blokadę ekranu w ustawieniach telefonu i wróć tutaj.", "This phone has no screen lock, so the PIN could not be recovered safely. Turn on a screen lock in the phone settings and come back.");
        put("Kula Śnieżna wymaga Androida 6 albo nowszego, bo starszy nie ma bezpiecznego miejsca na PIN.", "Snowball needs Android 6 or newer, because older versions have no safe place for the PIN.");
        put("Kula Śnieżna zamknięta: 2 minuty bez dotyku.", "Snowball closed: 2 minutes without a touch.");
        put("JARVIS się obudził, więc Kula Śnieżna jest zamknięta.", "JARVIS woke up, so Snowball is closed.");
        put("Na tym Androidzie nie da się sprawdzić podpisu JARVISA, więc Kula zostaje zamknięta.", "This Android version cannot verify the JARVIS signature, so Snowball stays closed.");
        put("JARVIS na tym telefonie ma inny podpis niż Twój, więc Kula zostaje zamknięta.", "JARVIS on this phone has a different signature than yours, so Snowball stays closed.");
        put("Ta wersja JARVISA nie podaje, czy śpi. Zaktualizuj JARVISA.", "This JARVIS version does not say whether it is asleep. Update JARVIS.");
        put("JARVIS nie odpowiedział w 2 sekundy, więc Kula zostaje zamknięta. Spróbuj ponownie.", "JARVIS did not answer within 2 seconds, so Snowball stays closed. Try again.");
        put("JARVIS nie zasnął, więc Kula zostaje zamknięta. Spróbuj ponownie.", "JARVIS did not fall asleep, so Snowball stays closed. Try again.");
        put("JARVIS odpowiedział coś nieznanego, więc Kula zostaje zamknięta.", "JARVIS answered something unknown, so Snowball stays closed.");
    }
}
