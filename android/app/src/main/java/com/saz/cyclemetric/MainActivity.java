package com.saz.cyclemetric;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.saz.cyclemetric.widgets.CmWidgetsPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(CmWidgetsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
