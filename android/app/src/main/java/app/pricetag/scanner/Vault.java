package app.pricetag.scanner;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Keeps the Claude key on the phone, locked with a key that never leaves Android's key store. */
final class Vault {
    private static final String STORE = "AndroidKeyStore", NAME = "claude", HOW = "AES/GCM/NoPadding";
    private final SharedPreferences kept;

    Vault(Context c) { kept = c.getSharedPreferences("vault", Context.MODE_PRIVATE); }

    String get() {
        String[] p = kept.getString("key", "").split(":");
        if (p.length != 2) return "";
        try {
            Cipher c = Cipher.getInstance(HOW);
            c.init(Cipher.DECRYPT_MODE, lock(), new GCMParameterSpec(128, Base64.decode(p[0], Base64.NO_WRAP)));
            return new String(c.doFinal(Base64.decode(p[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
        } catch (Exception e) { return ""; } // the phone's own lock changed: the person pastes the key again
    }

    /** False if the phone would not keep it. */
    boolean set(String key) {
        if (key.isEmpty()) return kept.edit().remove("key").commit();
        try {
            Cipher c = Cipher.getInstance(HOW);
            c.init(Cipher.ENCRYPT_MODE, lock());
            byte[] shut = c.doFinal(key.getBytes(StandardCharsets.UTF_8));
            return kept.edit().putString("key", Base64.encodeToString(c.getIV(), Base64.NO_WRAP) + ":" + Base64.encodeToString(shut, Base64.NO_WRAP)).commit() && key.equals(get());
        } catch (Exception e) { return false; }
    }

    private static SecretKey lock() throws Exception {
        KeyStore s = KeyStore.getInstance(STORE);
        s.load(null);
        SecretKey k = (SecretKey) s.getKey(NAME, null);
        if (k != null) return k;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        g.init(new KeyGenParameterSpec.Builder(NAME, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return g.generateKey();
    }
}
