package com.saz.cyclemetric.jarvis;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;

/** Mapa aplikacji z zasobów (plik robi `npm run mapa`). Tylko id z tej mapy da się otworzyć. */
final class JarvisMap {
    private static String json;
    private static Set<String> ids;

    private JarvisMap() {}

    static synchronized String json(Context c) throws IOException {
        if (json == null) {
            try (InputStream in = c.getAssets().open("public/jarvis-map.json")) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[16_384];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                json = new String(out.toByteArray(), StandardCharsets.UTF_8);
            }
        }
        return json;
    }

    static synchronized boolean has(Context c, String id) {
        try {
            if (ids == null) {
                Set<String> s = new HashSet<>();
                JSONArray screens = new JSONObject(json(c)).getJSONArray("screens");
                for (int i = 0; i < screens.length(); i++) {
                    JSONObject x = screens.getJSONObject(i);
                    s.add(x.getString("id"));
                    JSONArray e = x.getJSONArray("elements");
                    for (int j = 0; j < e.length(); j++) s.add(e.getJSONObject(j).getString("id"));
                }
                ids = s;
            }
            return ids.contains(id);
        } catch (IOException | JSONException e) {
            return false;
        }
    }
}
