package com.saz.cyclemetric.lock;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;

import java.util.Arrays;

/**
 * Klawiatura PIN-u narysowana jako jeden obraz: dla ułatwień dostępu i zrzutów układu nie ma tu ani cyfr, ani kropek.
 * Dotknięcia pod cudzą nakładką są ignorowane.
 */
final class PinPad extends View {
    interface Done { void pin(char[] pin); }

    private static final String KEYS = "123456789 0<";
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final char[] pin = new char[PinGuard.DIGITS];
    private final Done done;
    private int n;
    private int down = -1;
    private boolean on = true;

    PinPad(Context c, Done done) {
        super(c);
        this.done = done;
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        setFilterTouchesWhenObscured(true);
        setSaveEnabled(false);
        p.setTextAlign(Paint.Align.CENTER);
    }

    void clear() {
        Arrays.fill(pin, '\0');
        n = 0;
        invalidate();
    }

    void enable(boolean v) {
        on = v;
        setAlpha(v ? 1f : .35f);
    }

    private float dp(float v) { return v * getResources().getDisplayMetrics().density; }

    private float top() { return dp(48); }

    @Override
    protected void onMeasure(int w, int h) {
        int width = Math.min(MeasureSpec.getSize(w), (int) dp(320));
        setMeasuredDimension(width, (int) dp(48 + 4 * 68));
    }

    @Override
    protected void onDraw(Canvas c) {
        float w = getWidth(), cw = w / 3, ch = (getHeight() - top()) / 4;
        for (int i = 0; i < PinGuard.DIGITS; i++) {
            p.setStyle(i < n ? Paint.Style.FILL : Paint.Style.STROKE);
            p.setStrokeWidth(dp(1.5f));
            p.setColor(0xFF38BDF8);
            c.drawCircle(w / 2 + (i - 2.5f) * dp(28), dp(16), dp(7), p);
        }
        p.setStyle(Paint.Style.FILL);
        p.setTextSize(dp(26));
        for (int i = 0; i < 12; i++) {
            char k = KEYS.charAt(i);
            if (k == ' ') continue;
            float x = (i % 3 + .5f) * cw, y = top() + (i / 3 + .5f) * ch;
            p.setColor(i == down ? 0xFF24405F : 0xFF15233A);
            c.drawRoundRect(x - cw / 2 + dp(6), y - ch / 2 + dp(5), x + cw / 2 - dp(6), y + ch / 2 - dp(5), dp(16), dp(16), p);
            p.setColor(0xFFF2F5FA);
            c.drawText(k == '<' ? "⌫" : String.valueOf(k), x, y + dp(9), p);
        }
    }

    private int keyAt(float x, float y) {
        if (y < top() || x < 0 || x >= getWidth() || y >= getHeight()) return -1;
        int i = (int) ((y - top()) / ((getHeight() - top()) / 4)) * 3 + (int) (x / (getWidth() / 3f));
        return i >= 0 && i < 12 && KEYS.charAt(i) != ' ' ? i : -1;
    }

    @Override
    @android.annotation.SuppressLint("ClickableViewAccessibility") // celowo: ułatwienia dostępu nie dostają tej klawiatury
    public boolean onTouchEvent(MotionEvent e) {
        if (!on) return true;
        int k = keyAt(e.getX(), e.getY());
        if (e.getActionMasked() == MotionEvent.ACTION_DOWN) down = k;
        else if (e.getActionMasked() == MotionEvent.ACTION_UP) {
            if (k >= 0 && k == down) press(KEYS.charAt(k));
            down = -1;
        } else if (e.getActionMasked() == MotionEvent.ACTION_CANCEL) down = -1;
        invalidate();
        return true;
    }

    private void press(char k) {
        performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
        if (k == '<') { if (n > 0) pin[--n] = '\0'; return; }
        if (n >= PinGuard.DIGITS) return;
        pin[n++] = k;
        if (n < PinGuard.DIGITS) return;
        char[] out = pin.clone();
        // ostatnia kropka ma się narysować, zanim zniknie
        postDelayed(() -> { clear(); done.pin(out); }, 90);
    }
}
