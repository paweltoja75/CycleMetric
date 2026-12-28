import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.saz.cyclemetric',
  appName: 'CycleMetric by SAZ',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  // Bez zapisu wywołań wtyczek do dziennika systemu: przechodzi przez nie kopia zapasowa i dane dla JARVISA.
  loggingBehavior: 'none',
  plugins: {
    // Zapytania przez natywny HTTP: źródła bez nagłówków CORS (np. FRED) działają w aplikacji.
    CapacitorHttp: { enabled: true },
  },
};

export default config;
