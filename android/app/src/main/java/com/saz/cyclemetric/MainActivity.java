package com.saz.cyclemetric;

import android.os.Bundle;
import android.view.MotionEvent;

import com.getcapacitor.BridgeActivity;
import com.saz.cyclemetric.jarvis.CmJarvisPlugin;
import com.saz.cyclemetric.lock.CmLockPlugin;
import com.saz.cyclemetric.widgets.CmWidgetsPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(CmWidgetsPlugin.class);
        registerPlugin(CmLockPlugin.class);
        registerPlugin(CmJarvisPlugin.class);
        super.onCreate(savedInstanceState);
    }

    /** Dotyk liczy się do 2 minut bezczynności, po których Kula się zamyka. */
    @Override
    public boolean dispatchTouchEvent(MotionEvent e) {
        CmLockPlugin.touched();
        return super.dispatchTouchEvent(e);
    }
}
