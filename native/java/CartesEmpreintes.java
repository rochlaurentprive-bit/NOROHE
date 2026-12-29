package com.carnetdebord.app;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Contrôle des cartes NOROHE téléchargées : taille et empreinte SHA-256 attendues, lues dans la liste publiée sur norohe.com
 * (un autre serveur que celui des cartes). Aucune dépendance Android : la classe s'essaie seule (test/cartes-empreinte.js).
 */
final class CartesEmpreintes {
    static final String LISTE = "https://norohe.com/cartes-empreintes.json";
    static final String INDISPONIBLE = "contrôle de la carte indisponible, réessaie plus tard";
    static final String REFUSEE = "carte refusée : elle ne correspond pas à l'original, réessaie plus tard";

    final long taille;
    final String sha256;

    private CartesEmpreintes(long taille, String sha256) {
        this.taille = taille;
        this.sha256 = sha256;
    }

    /** Ce que la liste annonce pour ce fichier, ou null s'il n'y figure pas exactement une fois. */
    static CartesEmpreintes lire(String json, String nom) {
        Matcher m = Pattern.compile("\"" + Pattern.quote(nom) + "\"\\s*:\\s*\\[\\s*(\\d{1,12})\\s*,\\s*\"([0-9a-f]{64})\"\\s*\\]").matcher(json);
        if (!m.find()) return null;
        CartesEmpreintes e = new CartesEmpreintes(Long.parseLong(m.group(1)), m.group(2));
        return m.find() ? null : e;
    }

    boolean conforme(File f) throws IOException {
        if (f.length() != taille) return false;
        try (InputStream in = new FileInputStream(f)) {
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            byte[] b = new byte[1 << 17];
            for (int n; (n = in.read(b)) > 0; ) d.update(b, 0, n);
            StringBuilder s = new StringBuilder(64);
            for (byte x : d.digest()) s.append(Character.forDigit((x >> 4) & 15, 16)).append(Character.forDigit(x & 15, 16));
            return s.toString().equals(sha256);
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
    }
}
