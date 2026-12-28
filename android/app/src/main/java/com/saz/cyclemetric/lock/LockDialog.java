package com.saz.cyclemetric.lock;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Pełnoekranowe okno zamka: pytanie o JARVISA, PIN i powody odmowy. Zrzut tego okna jest czarny. */
final class LockDialog extends Dialog {
    private final LinearLayout box;
    private final TextView title;
    private final TextView text;
    private final LinearLayout actions;
    final PinPad pad;
    private PinPad.Done onPin;

    LockDialog(Activity a, String name, Runnable cancel) {
        super(a, android.R.style.Theme_Black_NoTitleBar);
        box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        int pad24 = dp(24);
        box.setPadding(pad24, pad24, pad24, pad24);
        title = label(24, 0xFFF2F5FA);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setText(Txt.t(name));
        text = label(16, 0xFFCBD5E1);
        text.setPadding(0, dp(12), 0, dp(20));
        pad = new PinPad(a, (p) -> { if (onPin != null) onPin.pin(p); });
        actions = new LinearLayout(a);
        actions.setOrientation(LinearLayout.VERTICAL);
        actions.setPadding(0, dp(12), 0, 0);
        box.addView(title);
        box.addView(text);
        box.addView(pad, new LinearLayout.LayoutParams(dp(300), ViewGroup.LayoutParams.WRAP_CONTENT));
        box.addView(actions, new LinearLayout.LayoutParams(dp(300), ViewGroup.LayoutParams.WRAP_CONTENT));
        ScrollView s = new ScrollView(a);
        s.setFillViewport(true);
        s.addView(box);
        setContentView(s);
        setCanceledOnTouchOutside(false);
        setOnCancelListener((d) -> cancel.run());
        Window w = getWindow();
        if (w == null) return;
        w.setBackgroundDrawable(new ColorDrawable(0xFF0B1220));
        w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        shield(w, true);
    }

    /** Czarny zrzut, brak nakładek innych aplikacji (Android 12+). */
    static void shield(Window w, boolean on) {
        if (on) w.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else w.clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) w.setHideOverlayWindows(on);
    }

    private int dp(float v) { return Math.round(v * getContext().getResources().getDisplayMetrics().density); }

    private TextView label(float sp, int color) {
        TextView t = new TextView(getContext());
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        return t;
    }

    /** Podmienia treść okna. `pin` = null chowa klawiaturę. */
    void page(String message, PinPad.Done pin) {
        text.setText(Txt.t(message));
        onPin = pin;
        pad.clear();
        pad.enable(true);
        pad.setVisibility(pin == null ? View.GONE : View.VISIBLE);
        actions.removeAllViews();
    }

    void say(String message) { text.setText(message); }

    void action(String name, boolean main, Runnable r) {
        Button b = new Button(getContext());
        b.setText(Txt.t(name));
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTextColor(main ? Color.BLACK : 0xFFF2F5FA);
        b.setFilterTouchesWhenObscured(true);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(14));
        g.setColor(main ? 0xFF38BDF8 : 0xFF15233A);
        b.setBackground(g);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52));
        p.topMargin = dp(8);
        b.setOnClickListener((v) -> r.run());
        actions.addView(b, p);
    }
}
