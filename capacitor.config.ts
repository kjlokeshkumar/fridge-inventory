import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fridge.ai',
  appName: 'Sourashtra Chef',
  webDir: 'capacitor-web',
  backgroundColor: '#fffdf6',
  android: {
    path: 'android-capacitor',
  },
  server: {
    url: 'https://fridge-inventory-one.vercel.app',
    androidScheme: 'https',
    allowNavigation: ['fridge-inventory-one.vercel.app'],
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
      style: 'LIGHT',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
