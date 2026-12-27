package com.saz.cyclemetric.lock;

import android.content.Context;
import android.os.Build;
import android.util.AttributeSet;
import android.view.View;
import android.view.ViewStructure;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityNodeProvider;

import com.getcapacitor.CapacitorWebView;

/**
 * WebView aplikacji. Gdy otwarta jest Kula, nie oddaje żadnego tekstu ułatwieniom dostępu, zrzutom układu,
 * autouzupełnianiu ani asystentowi systemu. To druga warstwa obok aria-hidden na stronie.
 */
public class ShieldedWebView extends CapacitorWebView {
    private boolean shut;

    public ShieldedWebView(Context c, AttributeSet a) { super(c, a); }

    void shut(boolean on) {
        shut = on;
        setImportantForAccessibility(on ? View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS : View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
        if (Build.VERSION.SDK_INT >= 26) setImportantForAutofill(on ? View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS : View.IMPORTANT_FOR_AUTOFILL_AUTO);
        if (Build.VERSION.SDK_INT >= 30) setImportantForContentCapture(on ? View.IMPORTANT_FOR_CONTENT_CAPTURE_NO_EXCLUDE_DESCENDANTS : View.IMPORTANT_FOR_CONTENT_CAPTURE_AUTO);
    }

    @Override
    public AccessibilityNodeProvider getAccessibilityNodeProvider() { return shut ? EMPTY : super.getAccessibilityNodeProvider(); }

    @Override
    public void onProvideVirtualStructure(ViewStructure s) { if (!shut) super.onProvideVirtualStructure(s); }

    @Override
    public void onProvideAutofillVirtualStructure(ViewStructure s, int flags) { if (!shut) super.onProvideAutofillVirtualStructure(s, flags); }

    private final AccessibilityNodeProvider EMPTY = new AccessibilityNodeProvider() {
        @Override
        public AccessibilityNodeInfo createAccessibilityNodeInfo(int id) {
            if (id != View.NO_ID) return null;
            AccessibilityNodeInfo n = AccessibilityNodeInfo.obtain(ShieldedWebView.this);
            n.setPackageName(getContext().getPackageName());
            n.setClassName("android.view.View");
            return n;
        }
    };
}
