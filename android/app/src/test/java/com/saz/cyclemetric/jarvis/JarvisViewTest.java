package com.saz.cyclemetric.jarvis;

import static org.junit.Assert.assertEquals;

import org.json.JSONObject;
import org.junit.Test;

public class JarvisViewTest {
    /** Ramka i wykres dostają położenie WebView na ekranie; daty i wartości się nie zmieniają. */
    @Test
    public void shiftMovesOnlyBoxes() throws Exception {
        String in = "{\"screen\":\"jv-ryzyko\",\"elements\":[{\"id\":\"jv-riskchart\",\"box\":[10.4,20,30,40]}],\"charts\":[{\"id\":\"jv-riskchart\",\"plot\":[1,2,3,4],\"min\":0,\"max\":1}],\"touch\":{\"id\":\"jv-riskchart\",\"x\":5,\"y\":6,\"value\":0.62}}";
        JSONObject o = new JSONObject(JarvisView.shift(new JSONObject(in), 100, 1000));
        assertEquals("[110,1020,130,1040]", o.getJSONArray("elements").getJSONObject(0).getJSONArray("box").toString());
        assertEquals("[101,1002,103,1004]", o.getJSONArray("charts").getJSONObject(0).getJSONArray("plot").toString());
        assertEquals(1, o.getJSONArray("charts").getJSONObject(0).getInt("max"));
        assertEquals(105, o.getJSONObject("touch").getInt("x"));
        assertEquals(1006, o.getJSONObject("touch").getInt("y"));
        assertEquals(0.62, o.getJSONObject("touch").getDouble("value"), 0);
    }

    @Test
    public void fingerprintBytes() {
        assertEquals(32, JarvisTrust.bytes("92614c37563827e0c47e0e5a6faa850a632fcfe40faca945b4c0970df8a5fc97").length);
        assertEquals((byte) 0x92, JarvisTrust.bytes("92")[0]);
    }
}
