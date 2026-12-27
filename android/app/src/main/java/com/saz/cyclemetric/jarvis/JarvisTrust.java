package com.saz.cyclemetric.jarvis;

import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;

import com.saz.cyclemetric.BuildConfig;

/** Czy to na pewno prywatny asystent Saz: nazwa pakietu i odcisk podpisu. */
public final class JarvisTrust {
    public static final String PKG = "pl.jarvis.app";

    private JarvisTrust() {}

    public static boolean installed(Context c) {
        try {
            c.getPackageManager().getPackageInfo(PKG, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    /** Poniżej API 28 odcisku nie da się pewnie sprawdzić, więc odpowiedź zawsze brzmi „nie”. */
    public static boolean signed(Context c) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return false;
        return c.getPackageManager().hasSigningCertificate(PKG, bytes(BuildConfig.JARVIS_CERT), PackageManager.CERT_INPUT_SHA256);
    }

    static byte[] bytes(String hex) {
        byte[] out = new byte[hex.length() / 2];
        for (int i = 0; i < out.length; i++) out[i] = (byte) Integer.parseInt(hex.substring(2 * i, 2 * i + 2), 16);
        return out;
    }
}
