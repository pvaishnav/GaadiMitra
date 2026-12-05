import type { CapacitorConfig } from '@capacitor/cli';

/*
 * The apps load the hosted Gaadi Mitra site (same code as the web app), so a fix on the server
 * reaches every phone without a store release. Native features come from the plugins below.
 * Set GM_SERVER_URL to your HTTPS domain before `npx cap sync`.
 */
const url = process.env.GM_SERVER_URL || 'https://app.gaadimitra.in';
const host = new URL(url).hostname;

const config: CapacitorConfig = {
  appId: 'in.gaadimitra.app',
  appName: 'Gaadi Mitra',
  webDir: 'www', // offline page shown if the server cannot be reached
  server: {
    url,
    cleartext: false,
    errorPath: 'index.html',
    allowNavigation: [host, 'checkout.razorpay.com', 'api.razorpay.com'],
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: process.env.GM_DEBUG === '1',
  },
  ios: {
    contentInset: 'never',
    scheme: 'Gaadi Mitra',
  },
  plugins: {
    SplashScreen: { launchShowDuration: 2000, launchAutoHide: false, backgroundColor: '#0a3d2b', showSpinner: false, androidScaleType: 'CENTER_CROP' },
    StatusBar: { style: 'LIGHT', backgroundColor: '#ffffff', overlaysWebView: false },
    FirebaseMessaging: { presentationOptions: ['alert', 'badge', 'sound'] },
  },
};

export default config;
