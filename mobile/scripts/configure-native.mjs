#!/usr/bin/env node
/*
 * Applies Gaadi Mitra's native settings to the generated Android and iOS projects.
 * Safe to run again (it only adds what is missing). Run after `npx cap add` and after `npx cap sync`.
 *   node scripts/configure-native.mjs [projectRoot]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const done = [];

// ------------------------------------------------------------------ Android --
const manifest = path.join(root, 'android/app/src/main/AndroidManifest.xml');
if (fs.existsSync(manifest)) {
  let xml = fs.readFileSync(manifest, 'utf8');
  const perms = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.FOREGROUND_SERVICE',            // background location while on a job or delivery
    'android.permission.FOREGROUND_SERVICE_LOCATION',   // (shown to the user as a notification)
    'android.permission.POST_NOTIFICATIONS',            // push, Android 13+
    'android.permission.RECORD_AUDIO',                  // voice
    'android.permission.MODIFY_AUDIO_SETTINGS',
    'android.permission.VIBRATE',
  ];
  const missing = perms.filter((p) => !xml.includes(`android:name="${p}"`));
  if (missing.length) {
    xml = xml.replace(/(\s*)<application/, (m, sp) => missing.map((p) => `${sp}<uses-permission android:name="${p}" />`).join('') + `${sp}<application`);
    done.push('Android permissions: ' + missing.map((p) => p.split('.').pop()).join(', '));
  }
  // Android 11+ package visibility: open UPI apps (Razorpay), and reach the phone's speech and voice services
  if (!xml.includes('<queries>')) {
    const q = `
    <queries>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="upi" /></intent>
        <intent><action android:name="android.speech.RecognitionService" /></intent>
        <intent><action android:name="android.intent.action.TTS_SERVICE" /></intent>
        <intent><action android:name="android.intent.action.DIAL" /><data android:scheme="tel" /></intent>
    </queries>`;
    xml = xml.replace(/\s*<application/, `${q}\n\n    <application`);
    done.push('Android <queries> for UPI apps, speech, voice and phone calls');
  }
  fs.writeFileSync(manifest, xml);
  const gs = path.join(root, 'native-config/google-services.json');
  const gsDest = path.join(root, 'android/app/google-services.json');
  if (fs.existsSync(gs) && !fs.existsSync(gsDest)) { fs.copyFileSync(gs, gsDest); done.push('copied google-services.json'); }
  if (!fs.existsSync(gsDest)) done.push('NOTE: put Firebase google-services.json in native-config/ for Android push');
}

// ---------------------------------------------------------------------- iOS --
const plist = path.join(root, 'ios/App/App/Info.plist');
if (fs.existsSync(plist)) {
  let x = fs.readFileSync(plist, 'utf8');
  const keys = {
    NSLocationWhenInUseUsageDescription: 'Your location is shared with the mechanic or rider on your job so they can reach you.',
    NSLocationAlwaysAndWhenInUseUsageDescription: 'While a job or delivery is open, your location keeps updating even if you switch apps, so the other person can find you.',
    NSMicrophoneUsageDescription: 'Speak your vehicle problem in Hindi or English instead of typing.',
    NSSpeechRecognitionUsageDescription: 'Turn your spoken answers into text.',
  };
  const add = [];
  for (const [k, v] of Object.entries(keys)) if (!x.includes(`<key>${k}</key>`)) add.push(`\t<key>${k}</key>\n\t<string>${v}</string>`);
  // only standard HTTPS encryption: answers App Store Connect's export-compliance question for every build
  if (!x.includes('<key>ITSAppUsesNonExemptEncryption</key>')) add.push('\t<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>');
  if (!x.includes('<key>UIBackgroundModes</key>')) add.push('\t<key>UIBackgroundModes</key>\n\t<array>\n\t\t<string>location</string>\n\t\t<string>remote-notification</string>\n\t</array>');
  // UPI apps Razorpay can hand off to
  if (!x.includes('<key>LSApplicationQueriesSchemes</key>')) add.push('\t<key>LSApplicationQueriesSchemes</key>\n\t<array>\n\t\t<string>tez</string>\n\t\t<string>phonepe</string>\n\t\t<string>paytmmp</string>\n\t\t<string>bhim</string>\n\t\t<string>credpay</string>\n\t</array>');
  if (add.length) {
    const i = x.lastIndexOf('</dict>');
    x = x.slice(0, i) + add.join('\n') + '\n' + x.slice(i);
    fs.writeFileSync(plist, x);
    done.push('iOS Info.plist: ' + add.length + ' entries (permissions, background modes, UPI apps)');
  }
  const gi = path.join(root, 'native-config/GoogleService-Info.plist');
  const giDest = path.join(root, 'ios/App/App/GoogleService-Info.plist');
  if (fs.existsSync(gi) && !fs.existsSync(giDest)) { fs.copyFileSync(gi, giDest); done.push('copied GoogleService-Info.plist (also add it to the App target in Xcode)'); }
  const ent = path.join(root, 'ios/App/App/App.entitlements');
  if (!fs.existsSync(ent)) {
    fs.writeFileSync(ent, '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n\t<key>aps-environment</key>\n\t<string>production</string>\n</dict>\n</plist>\n');
    done.push('created App.entitlements (turn on Push Notifications in Xcode > Signing & Capabilities to link it)');
  }
}

if (!fs.existsSync(manifest) && !fs.existsSync(plist)) console.log('No android/ or ios/ project yet. Run `npx cap add android` / `npx cap add ios` first.');
else console.log(done.length ? 'Configured:\n - ' + done.join('\n - ') : 'Native projects already configured.');
