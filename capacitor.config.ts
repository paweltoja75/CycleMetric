import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.saz.cyclemetric',
  appName: 'CycleMetric by SAZ',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
