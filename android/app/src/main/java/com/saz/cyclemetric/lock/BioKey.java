package com.saz.cyclemetric.lock;

import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

import androidx.annotation.RequiresApi;

import java.security.Key;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;

/**
 * Klucz otwierany tylko odciskiem palca. Dodanie nowego odcisku w telefonie unieważnia go, więc obcy palec
 * dopisany do telefonu nie otworzy Kuli: najpierw trzeba podać PIN.
 */
@RequiresApi(Build.VERSION_CODES.M)
final class BioKey {
    private static final String KEY = "cm_kula_bio";

    private BioKey() {}

    /** Wołane po dobrym PIN-ie. */
    static void prepare() {
        if (cipher() != null) return;
        try {
            KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_CBC).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_PKCS7).setUserAuthenticationRequired(true);
            if (Build.VERSION.SDK_INT >= 24) b.setInvalidatedByBiometricEnrollment(true);
            g.init(b.build());
            g.generateKey();
        } catch (Exception e) {
            // bez odcisku zostaje PIN
        }
    }

    /** null = odcisku nie wolno użyć (nie było jeszcze PIN-u albo zmieniły się odciski). */
    static Cipher cipher() {
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            Key k = ks.getKey(KEY, null);
            if (k == null) return null;
            Cipher c = Cipher.getInstance("AES/CBC/PKCS7Padding");
            c.init(Cipher.ENCRYPT_MODE, k);
            return c;
        } catch (Exception e) {
            return null;
        }
    }
}
