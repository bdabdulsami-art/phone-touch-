import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lamsa.app',
  appName: 'لمسة',
  webDir: 'public',
  server: {
    url: 'https://phone-touch.vercel.app',
    cleartext: false,
  },
};

export default config;
