package com.saz.cyclemetric.lock;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.ContentObserver;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.saz.cyclemetric.jarvis.JarvisView;

import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.crypto.Cipher;

/**
 * Zamek Kuli Śnieżnej i kopii zapasowej. Kolejność wejścia: JARVIS śpi → PIN albo odcisk palca → JARVIS nadal śpi →
 * osłona ekranu → dopiero teraz strona dostaje „wolno rysować”. Kolejność wyjścia jest odwrotna: strona usuwa kwoty,
 * potwierdza to przez leave(), WebView rysuje pusty ekran i dopiero wtedy znika osłona.
 */
@CapacitorPlugin(name = "CmLock")
public class CmLockPlugin extends Plugin {
    private enum Phase { IDLE, GATE, OPEN, CLOSING }

    static final long IDLE_MS = 120_000;
    private static final long RENEW_MS = 20_000;
    private static final long CONFIRM_MS = 5_000;
    private static volatile long lastTouch;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService work = Executors.newCachedThreadPool();
    private JarvisLink link;
    private PinStore pins;
    private PinGuard guard;
    private Phase phase = Phase.IDLE;
    /** Zmienia się przy każdym przejściu: spóźnione odpowiedzi z tła trafiają w próżnię. */
    private int turn;
    private PluginCall waiting;
    private LockDialog dialog;
    private BiometricPrompt bio;
    private boolean asked;
    private boolean front;
    private boolean credential;
    private boolean confirmed;
    private View cover;
    private ContentObserver observer;
    private BroadcastReceiver screenOff;
    private ActivityResultLauncher<Intent> confirmPhone;

    /** Każde dotknięcie okna aplikacji (MainActivity.dispatchTouchEvent) odsuwa zamknięcie. */
    public static void touched() { lastTouch = SystemClock.elapsedRealtime(); }

    @Override
    public void load() {
        link = new JarvisLink(getContext());
        pins = new PinStore(getContext());
        guard = new PinGuard(pins, pins);
        confirmPhone = getBridge().registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), (r) -> {
            credential = false;
            if (phase != Phase.GATE) return;
            if (r.getResultCode() == Activity.RESULT_OK) askNewPin("Ustaw PIN: 6 cyfr");
            else askPin(null);
        });
    }

    // --- wejście ---

    @PluginMethod
    public void enter(PluginCall call) { ui.post(() -> enter(call, 25)); }

    private void enter(PluginCall call, int tries) {
        // Tuż po zamknięciu osłona jeszcze schodzi: czekamy na nią chwilę, zamiast zignorować dotknięcie.
        if (phase == Phase.CLOSING && tries > 0) { ui.postDelayed(() -> enter(call, tries - 1), 200); return; }
        if (phase == Phase.OPEN) { answer(call, true); return; }
        if (phase != Phase.IDLE || !front) { answer(call, false); return; }
        Txt.english = "en".equals(call.getString("lang", "pl"));
        phase = Phase.GATE;
        turn++;
        waiting = call;
        credential = false;
        touched();
        JarvisView.setShut(true);
        dialog = new LockDialog(getActivity(), "backup".equals(call.getString("what")) ? "Kopia zapasowa" : "Kula Śnieżna", this::cancel);
        dialog.page("Sprawdzam, czy JARVIS śpi…", null);
        dialog.action("Anuluj", false, this::cancel);
        dialog.show();
        watchScreen();
        ui.postDelayed(idle, IDLE_MS);
        if (Build.VERSION.SDK_INT < 23) refuse("Kula Śnieżna wymaga Androida 6 albo nowszego, bo starszy nie ma bezpiecznego miejsca na PIN.");
        else gate(false);
    }

    private static void answer(PluginCall call, boolean ok) { call.resolve(new JSObject().put("ok", ok)); }

    /** Pyta JARVISA i usypia go. `end` = użytkownik kazał zakończyć rozmowę. */
    private void gate(boolean end) {
        final int my = turn;
        work.execute(() -> {
            JarvisGate.Seen s = end ? link.sleep(true) : link.status();
            JarvisGate.Next n = JarvisGate.next(s);
            // Uśpionego też prosimy: odnawia to jego minutę snu.
            if (s.installed && (n == JarvisGate.Next.SLEEP || n == JarvisGate.Next.ENTER)) s = link.sleep(false);
            final JarvisGate.Seen last = s;
            ui.post(() -> {
                if (my != turn || phase != Phase.GATE) { if (last.installed) link.wake(); return; }
                switch (JarvisGate.next(last)) {
                    case ENTER:
                        asked = last.installed;
                        if (asked && !watchJarvis()) { refuse(JarvisGate.why(new JarvisGate.Seen(true, true, false, true, null))); return; }
                        askPin(null);
                        break;
                    case BUSY:
                        dialog.page(end ? "JARVIS nadal jest aktywny. Zakończ rozmowę w nim i spróbuj ponownie." : "JARVIS jest teraz aktywny.", null);
                        dialog.action("Zakończ rozmowę i wejdź", true, () -> {
                            dialog.page("Sprawdzam, czy JARVIS śpi…", null);
                            dialog.action("Anuluj", false, this::cancel);
                            gate(true);
                        });
                        dialog.action("Anuluj", false, this::cancel);
                        break;
                    default:
                        refuse(JarvisGate.why(last));
                }
            });
        });
    }

    /** Odmowa z powodem zostaje na ekranie, aż ktoś ją zamknie. */
    private void refuse(String why) {
        if (dialog == null) return;
        turn++;
        unwatch();
        stopBio();
        dialog.page(why, null);
        dialog.action("Zamknij", true, this::cancel);
    }

    @SuppressWarnings("NewApi") // enter() nie dochodzi tu poniżej API 23
    private void askPin(String note) {
        if (!pins.isSet()) {
            KeyguardManager k = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
            if (!k.isDeviceSecure()) { refuse("Telefon nie ma blokady ekranu, więc PIN-u nie dałoby się bezpiecznie odzyskać. Włącz blokadę ekranu w ustawieniach telefonu i wróć tutaj."); return; }
            askNewPin("Ustaw PIN: 6 cyfr");
            return;
        }
        dialog.page(note == null ? "Podaj PIN" : note, this::tryPin);
        boolean finger = canFinger();
        if (finger) dialog.action("Odcisk palca", true, this::askFinger);
        dialog.action("Nie pamiętam PIN-u", false, this::forgot);
        dialog.action("Anuluj", false, this::cancel);
        countDown(turn, dialog);
        if (finger && note == null) askFinger();
    }

    /** Pokazuje, ile jeszcze czekać, i blokuje klawiaturę na ten czas. */
    private void countDown(int my, LockDialog d) {
        if (my != turn || phase != Phase.GATE || d != dialog || d.pad.getVisibility() != View.VISIBLE) return;
        long left = guard.remainingMs();
        if (left <= 0) {
            if (!d.pad.isEnabled()) { d.pad.setEnabled(true); d.pad.enable(true); d.say(Txt.t("Podaj PIN")); }
            return;
        }
        d.pad.setEnabled(false);
        d.pad.enable(false);
        long s = (left + 999) / 1000;
        d.say(Txt.t("Za dużo błędów. Spróbuj za ") + (s >= 60 ? s / 60 + " min " + s % 60 + " s" : s + " s"));
        ui.postDelayed(() -> countDown(my, d), 500);
    }

    private void tryPin(char[] pin) {
        final int my = turn;
        dialog.pad.enable(false);
        dialog.say(Txt.t("Sprawdzam…"));
        work.execute(() -> {
            boolean ok = false, broken = false;
            try {
                ok = guard.attempt(pin, pins::matches);
            } catch (Exception e) {
                broken = true;
            }
            Arrays.fill(pin, '\0');
            final boolean good = ok, bad = broken;
            ui.post(() -> {
                if (my != turn || phase != Phase.GATE) return;
                if (good) open();
                else askPin(bad ? "PIN zapisany w telefonie nie działa. Użyj „Nie pamiętam PIN-u”. Dane zostają." : "Zły PIN.");
            });
        });
    }

    @SuppressWarnings("NewApi")
    private void askNewPin(String note) {
        dialog.page(note, (first) -> {
            dialog.page("Powtórz PIN", (second) -> {
                boolean same = Arrays.equals(first, second);
                Arrays.fill(first, '\0');
                if (!same) { Arrays.fill(second, '\0'); askNewPin("PIN-y się różnią. Ustaw jeszcze raz."); return; }
                final int my = turn;
                dialog.pad.enable(false);
                dialog.say(Txt.t("Sprawdzam…"));
                work.execute(() -> {
                    boolean ok = true;
                    try { pins.set(second); } catch (Exception e) { ok = false; }
                    Arrays.fill(second, '\0');
                    final boolean saved = ok;
                    ui.post(() -> {
                        if (my != turn || phase != Phase.GATE) return;
                        if (saved) open(); else askNewPin("Nie udało się zapisać PIN-u. Spróbuj ponownie.");
                    });
                });
            });
            dialog.action("Anuluj", false, this::cancel);
        });
        dialog.action("Anuluj", false, this::cancel);
    }

    /** Odzyskanie: blokada ekranu telefonu, potem nowy PIN. Niczego nie kasuje. */
    @SuppressWarnings({ "NewApi", "deprecation" })
    private void forgot() {
        stopBio();
        KeyguardManager k = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
        Intent i = k.isDeviceSecure() ? k.createConfirmDeviceCredentialIntent(Txt.t("Potwierdź, że to Ty"), Txt.t("Potem ustawisz nowy PIN. Dane zostają.")) : null;
        if (i == null) { refuse("Telefon nie ma blokady ekranu, więc PIN-u nie dałoby się bezpiecznie odzyskać. Włącz blokadę ekranu w ustawieniach telefonu i wróć tutaj."); return; }
        credential = true;
        confirmPhone.launch(i);
    }

    // --- odcisk palca ---

    @SuppressWarnings("NewApi")
    private boolean canFinger() {
        return BiometricManager.from(getContext()).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS && BioKey.cipher() != null;
    }

    @SuppressWarnings("NewApi")
    private void askFinger() {
        Cipher c = BioKey.cipher();
        if (c == null || !front) return;
        stopBio();
        final int my = turn;
        bio = new BiometricPrompt((FragmentActivity) getActivity(), ContextCompat.getMainExecutor(getContext()), new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult r) {
                if (my != turn || phase != Phase.GATE || r.getCryptoObject() == null || r.getCryptoObject().getCipher() == null) return;
                try {
                    r.getCryptoObject().getCipher().doFinal(new byte[] { 1 }); // działa tylko po prawdziwym odcisku
                } catch (Exception e) {
                    return;
                }
                guard.reset();
                open();
            }
        });
        bio.authenticate(new BiometricPrompt.PromptInfo.Builder().setTitle(Txt.t("Kula Śnieżna")).setNegativeButtonText(Txt.t("Użyj PIN-u"))
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG).build(), new BiometricPrompt.CryptoObject(c));
    }

    private void stopBio() {
        if (bio != null) bio.cancelAuthentication();
        bio = null;
    }

    // --- otwarcie ---

    @SuppressWarnings("NewApi")
    private void open() {
        final int my = turn;
        dialog.page("Sprawdzam, czy JARVIS śpi…", null);
        work.execute(() -> {
            BioKey.prepare();
            JarvisGate.Seen s = link.status();
            ui.post(() -> {
                if (my != turn || phase != Phase.GATE) return;
                if (JarvisGate.next(s) != JarvisGate.Next.ENTER) { refuse(JarvisGate.why(s)); return; }
                shield(true);
                phase = Phase.OPEN;
                touched();
                PluginCall call = waiting;
                waiting = null;
                // Okno musi już mieć osłonę, zanim strona cokolwiek narysuje.
                View root = getActivity().getWindow().getDecorView();
                root.postOnAnimation(() -> root.postOnAnimation(() -> ui.postDelayed(() -> {
                    if (my != turn || phase != Phase.OPEN) { if (call != null) answer(call, false); return; }
                    if (call != null) answer(call, true);
                    dismiss();
                }, 50)));
            });
        });
    }

    private void shield(boolean on) {
        LockDialog.shield(getActivity().getWindow(), on);
        WebView w = getBridge().getWebView();
        if (w instanceof ShieldedWebView) ((ShieldedWebView) w).shut(on);
    }

    private void dismiss() {
        stopBio();
        if (dialog != null) { dialog.setOnCancelListener(null); dialog.dismiss(); }
        dialog = null;
    }

    // --- pilnowanie ---

    private final Runnable idle = new Runnable() {
        @Override
        public void run() {
            if (phase != Phase.OPEN && phase != Phase.GATE) return;
            long left = lastTouch + IDLE_MS - SystemClock.elapsedRealtime();
            if (left > 0) ui.postDelayed(this, left);
            else shut("Kula Śnieżna zamknięta: 2 minuty bez dotyku.");
        }
    };

    private final Runnable renew = new Runnable() {
        @Override
        public void run() {
            ui.postDelayed(this, RENEW_MS);
            check(true);
        }
    };

    private void check(boolean sleep) {
        final int my = turn;
        work.execute(() -> {
            JarvisGate.Seen s = sleep ? link.sleep(false) : link.status();
            if (JarvisGate.next(s) == JarvisGate.Next.ENTER) return;
            ui.post(() -> {
                if (my != turn) return;
                shut(s.state != null ? "JARVIS się obudził, więc Kula Śnieżna jest zamknięta." : JarvisGate.why(s));
            });
        });
    }

    private boolean watchJarvis() {
        observer = new ContentObserver(ui) {
            @Override
            public void onChange(boolean self) { check(false); }
        };
        try {
            getContext().getContentResolver().registerContentObserver(JarvisLink.STATUS, true, observer);
        } catch (RuntimeException e) {
            observer = null;
            return false;
        }
        ui.postDelayed(renew, RENEW_MS);
        return true;
    }

    private void watchScreen() {
        screenOff = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) { shut(null); }
        };
        ContextCompat.registerReceiver(getContext(), screenOff, new IntentFilter(Intent.ACTION_SCREEN_OFF), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    private void unwatch() {
        ui.removeCallbacks(idle);
        ui.removeCallbacks(renew);
        if (observer != null) getContext().getContentResolver().unregisterContentObserver(observer);
        if (screenOff != null) getContext().unregisterReceiver(screenOff);
        observer = null;
        screenOff = null;
        if (asked) link.wake();
        asked = false;
    }

    // --- wyjście ---

    private void cancel() {
        if (phase != Phase.GATE) return;
        turn++;
        phase = Phase.IDLE;
        credential = false;
        unwatch();
        dismiss();
        JarvisView.setShut(false);
        if (waiting != null) answer(waiting, false);
        waiting = null;
    }

    /** Zamknięcie z zewnątrz: najpierw natywna zasłona, potem strona usuwa kwoty. */
    private void shut(String reason) {
        if (phase == Phase.GATE) {
            if (reason == null) cancel(); else refuse(reason);
            return;
        }
        if (phase != Phase.OPEN) return;
        phase = Phase.CLOSING;
        turn++;
        confirmed = false;
        cover();
        dismiss();
        unwatch();
        notifyListeners("lockClose", reason == null ? new JSObject() : new JSObject().put("reason", Txt.t(reason)));
        ui.postDelayed(notConfirmed, CONFIRM_MS);
    }

    /** Strona nie potwierdziła, że kwot już nie ma: wczytujemy ją od nowa, bez Kuli. */
    private final Runnable notConfirmed = new Runnable() {
        @Override
        public void run() {
            if (phase != Phase.CLOSING || confirmed) return;
            getBridge().getWebView().reload();
            ui.postDelayed(this, 4 * CONFIRM_MS);
        }
    };

    private void cover() {
        if (cover != null) return;
        cover = new View(getContext());
        cover.setBackgroundColor(0xFF0B1220);
        cover.setClickable(true);
        getActivity().addContentView(cover, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    @PluginMethod
    public void leave(PluginCall call) {
        ui.post(() -> {
            call.resolve();
            if (phase == Phase.OPEN) { phase = Phase.CLOSING; turn++; unwatch(); dismiss(); }
            else if (phase != Phase.CLOSING || confirmed) return;
            confirmed = true;
            ui.removeCallbacks(notConfirmed);
            final int my = turn;
            Runnable done = () -> { if (my == turn) unshield(); };
            // Dopiero gdy WebView naprawdę narysuje ekran bez kwot.
            if (Build.VERSION.SDK_INT >= 23) getBridge().getWebView().postVisualStateCallback(my, new WebView.VisualStateCallback() {
                @Override
                public void onComplete(long id) { getBridge().getWebView().postOnAnimation(() -> ui.postDelayed(done, 50)); }
            });
            if (front) ui.postDelayed(done, 3_000);
        });
    }

    private void unshield() {
        if (phase != Phase.CLOSING || !confirmed) return;
        phase = Phase.IDLE;
        turn++;
        confirmed = false;
        shield(false);
        if (cover != null && cover.getParent() != null) ((ViewGroup) cover.getParent()).removeView(cover);
        cover = null;
        JarvisView.setShut(false);
    }

    @PluginMethod
    public void touch(PluginCall call) {
        touched();
        call.resolve();
    }

    @Override
    protected void handleOnResume() {
        front = true;
        if (phase == Phase.CLOSING && confirmed) { final int my = turn; ui.postDelayed(() -> { if (my == turn) unshield(); }, 3_000); }
    }

    @Override
    protected void handleOnPause() {
        front = false;
        // Już przy zejściu z ekranu, a nie dopiero w onStop: przy szybkim powrocie Android w ogóle onStop nie woła.
        if (phase == Phase.OPEN) shut(null);
    }

    @Override
    protected void handleOnStop() {
        if (!credential) shut(null);
    }

    @Override
    protected void handleOnDestroy() {
        ui.removeCallbacksAndMessages(null);
        if (phase == Phase.GATE || phase == Phase.OPEN) unwatch();
        dismiss();
        phase = Phase.IDLE;
        turn++;
        JarvisView.setShut(false);
        work.shutdown();
    }
}
