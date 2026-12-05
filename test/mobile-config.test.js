'use strict';
// The native configuration script, run against the files `npx cap add android/ios` generates.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const MANIFEST = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name">
        <activity android:name=".MainActivity" android:exported="true" />
    </application>

    <!-- Permissions -->

    <uses-permission android:name="android.permission.INTERNET" />
</manifest>
`;
const PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleDisplayName</key>
	<string>Gaadi Mitra</string>
</dict>
</plist>
`;

test('configure-native adds permissions, UPI queries and iOS usage strings once, and is safe to rerun', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-mobile-'));
  fs.mkdirSync(path.join(dir, 'android/app/src/main'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'ios/App/App'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'native-config'));
  fs.writeFileSync(path.join(dir, 'android/app/src/main/AndroidManifest.xml'), MANIFEST);
  fs.writeFileSync(path.join(dir, 'ios/App/App/Info.plist'), PLIST);
  fs.writeFileSync(path.join(dir, 'native-config/google-services.json'), '{"project_info":{}}');
  const script = path.join(__dirname, '..', 'mobile/scripts/configure-native.mjs');
  execFileSync(process.execPath, [script, dir]);
  const xml = fs.readFileSync(path.join(dir, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  for (const p of ['ACCESS_FINE_LOCATION', 'FOREGROUND_SERVICE_LOCATION', 'POST_NOTIFICATIONS', 'RECORD_AUDIO']) assert.ok(xml.includes('android.permission.' + p), p);
  assert.strictEqual(xml.match(/android\.permission\.INTERNET/g).length, 1, 'existing permission not duplicated');
  assert.match(xml, /<data android:scheme="upi" \/>/);
  assert.match(xml, /android\.speech\.RecognitionService/);
  assert.ok(xml.indexOf('<queries>') < xml.indexOf('<application'), 'queries sit before <application>');
  assert.ok(fs.existsSync(path.join(dir, 'android/app/google-services.json')));
  const plist = fs.readFileSync(path.join(dir, 'ios/App/App/Info.plist'), 'utf8');
  for (const k of ['NSLocationWhenInUseUsageDescription', 'NSLocationAlwaysAndWhenInUseUsageDescription', 'NSMicrophoneUsageDescription', 'NSSpeechRecognitionUsageDescription', 'UIBackgroundModes', 'LSApplicationQueriesSchemes', 'ITSAppUsesNonExemptEncryption']) assert.ok(plist.includes(`<key>${k}</key>`), k);
  assert.ok(plist.trim().endsWith('</dict>\n</plist>'.trim()), 'plist still well-formed at the end');
  assert.match(fs.readFileSync(path.join(dir, 'ios/App/App/App.entitlements'), 'utf8'), /aps-environment/);
  // second run changes nothing
  const out = execFileSync(process.execPath, [script, dir]).toString();
  assert.match(out, /already configured/);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'android/app/src/main/AndroidManifest.xml'), 'utf8'), xml);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'ios/App/App/Info.plist'), 'utf8'), plist);
});
