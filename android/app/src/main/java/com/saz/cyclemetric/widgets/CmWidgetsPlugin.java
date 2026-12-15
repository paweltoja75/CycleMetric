package com.saz.cyclemetric.widgets;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Most aplikacja → widgety: zapisuje migawkę danych i odświeża widgety. */
@CapacitorPlugin(name = "CmWidgets")
public class CmWidgetsPlugin extends Plugin {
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
}
