package com.saz.cyclemetric.lock;

/** Tabela decyzji: co zrobić z odpowiedzią JARVISA. Bez Androida, więc każdy wiersz ma zwykły test. */
public final class JarvisGate {
    public enum Next { ENTER, SLEEP, BUSY, REFUSE }

    /** Co wiemy o JARVISIE. `state` = null, gdy nie odpowiedział w 2 sekundy albo odpowiedział błędem. */
    public static final class Seen {
        final boolean installed, checkable, signed, provider;
        final String state;

        public Seen(boolean installed, boolean checkable, boolean provider, boolean signed, String state) {
            this.installed = installed;
            this.checkable = checkable;
            this.provider = provider;
            this.signed = signed;
            this.state = state;
        }
    }

    private JarvisGate() {}

    public static Next next(Seen s) {
        if (!s.installed) return Next.ENTER;
        if (!s.checkable || !s.signed || !s.provider || s.state == null) return Next.REFUSE;
        switch (s.state) {
            case "asleep": return Next.ENTER;
            case "off":
            case "waiting": return Next.SLEEP;
            case "active": return Next.BUSY;
            default: return Next.REFUSE;
        }
    }

    /** Dlaczego Kula zostaje zamknięta, prostym językiem. */
    public static String why(Seen s) {
        if (!s.checkable) return "Na tym Androidzie nie da się sprawdzić podpisu JARVISA, więc Kula zostaje zamknięta.";
        if (!s.signed) return "JARVIS na tym telefonie ma inny podpis niż Twój, więc Kula zostaje zamknięta.";
        if (!s.provider) return "Ta wersja JARVISA nie podaje, czy śpi. Zaktualizuj JARVISA.";
        if (s.state == null) return "JARVIS nie odpowiedział w 2 sekundy, więc Kula zostaje zamknięta. Spróbuj ponownie.";
        if ("active".equals(s.state)) return "JARVIS jest teraz aktywny.";
        if ("off".equals(s.state) || "waiting".equals(s.state)) return "JARVIS nie zasnął, więc Kula zostaje zamknięta. Spróbuj ponownie.";
        return "JARVIS odpowiedział coś nieznanego, więc Kula zostaje zamknięta.";
    }
}
