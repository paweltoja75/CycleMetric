import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.saz.cyclemetric',
  appName: 'CycleMetric by SAZ',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    // Zapytania przez natywny HTTP: źródła bez nagłówków CORS (np. FRED) działają w aplikacji.
    CapacitorHttp: { enabled: true },
  },
};

export default config;
