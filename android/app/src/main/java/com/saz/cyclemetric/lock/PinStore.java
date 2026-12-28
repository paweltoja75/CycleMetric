package com.saz.cyclemetric.lock;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import androidx.annotation.RequiresApi;

import java.security.Key;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;

import javax.crypto.KeyGenerator;
import javax.crypto.Mac;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/**
 * PIN Kuli. Zapisany jest tylko podpis HMAC wyniku PBKDF2 z losową solą. Klucz HMAC mieszka w Android Keystore
 * i nie da się go wyeksportować, więc skopiowany plik jest bezużyteczny. Plik nie wchodzi do kopii zapasowej Androida.
 */
@SuppressLint("ApplySharedPref") // licznik prób musi trafić na dysk, zanim sprawdzimy PIN
final class PinStore implements PinGuard.Store, PinGuard.Clock {
    static final String FILE = "cm_lock";
    private static final String KEY = "cm_kula_pin";
    private static final int ROUNDS = 210_000;

    private final Context c;
    private final SharedPreferences p;

    PinStore(Context c) {
        this.c = c.getApplicationContext();
        p = this.c.getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    boolean isSet() { return p.contains("mac") && p.contains("salt"); }

    @RequiresApi(Build.VERSION_CODES.M)
    void set(char[] pin) throws Exception {
        if (!PinGuard.valid(pin)) throw new IllegalArgumentException("PIN ma 6 cyfr");
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_HMAC_SHA256, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_SIGN).build());
        g.generateKey();
        byte[] salt = new byte[32];
        new SecureRandom().nextBytes(salt);
        String alg = Build.VERSION.SDK_INT >= 26 ? "PBKDF2WithHmacSHA256" : "PBKDF2WithHmacSHA1";
        byte[] mac = mac(pin, salt, alg, ROUNDS);
        boolean ok = p.edit().putString("salt", b64(salt)).putString("mac", b64(mac)).putString("alg", alg).putInt("rounds", ROUNDS)
            .putInt("fails", 0).putLong("waitMs", 0).putLong("waitFrom", 0).putInt("waitBoot", 0).commit();
        if (!ok) throw new IllegalStateException("nie zapisano");
    }

    boolean matches(char[] pin) throws Exception {
        byte[] salt = Base64.decode(p.getString("salt", ""), Base64.NO_WRAP), want = Base64.decode(p.getString("mac", ""), Base64.NO_WRAP);
        return want.length == 32 && MessageDigest.isEqual(want, mac(pin, salt, p.getString("alg", ""), p.getInt("rounds", ROUNDS)));
    }

    private static byte[] mac(char[] pin, byte[] salt, String alg, int rounds) throws Exception {
        PBEKeySpec spec = new PBEKeySpec(pin, salt, rounds, 256);
        byte[] dk = SecretKeyFactory.getInstance(alg).generateSecret(spec).getEncoded();
        spec.clearPassword();
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            Key k = ks.getKey(KEY, null);
            if (k == null) throw new IllegalStateException("brak klucza");
            Mac m = Mac.getInstance("HmacSHA256");
            m.init(k);
            return m.doFinal(dk);
        } finally {
            Arrays.fill(dk, (byte) 0);
        }
    }

    private static String b64(byte[] b) { return Base64.encodeToString(b, Base64.NO_WRAP); }

    @Override public int fails() { return p.getInt("fails", 0); }
    @Override public long waitMs() { return p.getLong("waitMs", 0); }
    @Override public long waitFrom() { return p.getLong("waitFrom", 0); }
    @Override public int waitBoot() { return p.getInt("waitBoot", 0); }
    @Override public void save(int fails, long waitMs, long waitFrom, int waitBoot) {
        if (!p.edit().putInt("fails", fails).putLong("waitMs", waitMs).putLong("waitFrom", waitFrom).putInt("waitBoot", waitBoot).commit())
            throw new IllegalStateException("nie zapisano licznika prób");
    }

    @Override public long elapsed() { return SystemClock.elapsedRealtime(); }
    @Override public int boot() { return Build.VERSION.SDK_INT >= 24 ? Settings.Global.getInt(c.getContentResolver(), Settings.Global.BOOT_COUNT, 0) : 0; }
}
