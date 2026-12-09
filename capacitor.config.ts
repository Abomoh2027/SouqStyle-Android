import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.souqstyle.marketplace',
  appName: 'سوق ستايل',
  webDir: 'www',
  server: {
    url: 'https://souq-style.floot.app',
    cleartext: false,
    androidScheme: 'https'
  },
  android: {
    allowMixedContent: false
  }
};

export default config;
