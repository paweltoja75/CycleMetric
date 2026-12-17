package com.saz.cyclemetric.widgets;

import android.content.Intent;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Locale;

/**
 * Most aplikacja ↔ Android: migawka danych dla widgetów, czytanie na głos (TextToSpeech)
 * i informacja, z jakiego widgetu otwarto aplikację (np. „Rano w 30 s”).
 */
@CapacitorPlugin(name = "CmWidgets")
public class CmWidgetsPlugin extends Plugin {
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private String pendingText;
    private String pendingLang;
    private float pendingRate = 1f;
    private String pendingOpen;

    @Override
    public void load() {
        Intent i = getActivity() != null ? getActivity().getIntent() : null;
        readOpen(i);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        readOpen(intent);
        if (pendingOpen != null) {
            JSObject o = new JSObject();
            o.put("open", pendingOpen);
            pendingOpen = null;
            notifyListeners("open", o);
        }
    }

    private void readOpen(Intent i) {
        if (i == null) return;
        String w = i.getStringExtra(BaseWidget.EXTRA_OPEN);
        if (w != null) {
            pendingOpen = w;
            i.removeExtra(BaseWidget.EXTRA_OPEN);
        }
    }

    @PluginMethod
    public void update(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("brak danych");
            return;
        }
        WidgetData.saveSnapshot(getContext(), json);
        WidgetData.updateAll(getContext());
        call.resolve(new JSObject());
    }

    @PluginMethod
    public void takeOpen(PluginCall call) {
        JSObject o = new JSObject();
        if (pendingOpen != null) o.put("open", pendingOpen);
        pendingOpen = null;
        call.resolve(o);
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text");
        if (text == null || text.isEmpty()) {
            call.reject("brak tekstu");
            return;
        }
        pendingText = text;
        pendingLang = call.getString("lang", "pl-PL");
        Float r = call.getFloat("rate", 1f);
        pendingRate = r == null ? 1f : r;
        if (tts == null) {
            tts = new TextToSpeech(getContext(), status -> {
                ttsReady = status == TextToSpeech.SUCCESS;
                if (ttsReady) {
                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String id) {}

                        @Override
                        public void onDone(String id) {
                            notifyListeners("ttsDone", new JSObject());
                        }

                        @Override
                        public void onError(String id) {
                            notifyListeners("ttsDone", new JSObject());
                        }
                    });
                    sayPending();
                } else {
                    notifyListeners("ttsDone", new JSObject());
                }
            });
        } else if (ttsReady) {
            sayPending();
        }
        call.resolve(new JSObject());
    }

    private void sayPending() {
        if (tts == null || pendingText == null) return;
        Locale loc = Locale.forLanguageTag(pendingLang == null ? "pl-PL" : pendingLang);
        int res = tts.setLanguage(loc);
        if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) tts.setLanguage(Locale.getDefault());
        tts.setSpeechRate(pendingRate);
        Bundle b = new Bundle();
        tts.speak(pendingText, TextToSpeech.QUEUE_FLUSH, b, "cm-morning");
        pendingText = null;
    }

    @PluginMethod
    public void stopSpeak(PluginCall call) {
        if (tts != null) tts.stop();
        call.resolve(new JSObject());
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            tts.shutdown();
            tts = null;
        }
        super.handleOnDestroy();
    }
}
