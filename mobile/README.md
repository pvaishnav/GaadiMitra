# Gaadi Mitra for Android and iOS

Two native apps from one codebase, built with **Capacitor 8**. They load the hosted Gaadi Mitra site, so every server update reaches all phones without a store release. They also add what a browser cannot do well:

| Feature | Android | iOS | How |
|---|---|---|---|
| **New-job and order alerts with the app closed** | ✓ | ✓ | Firebase Cloud Messaging (server: `lib/push.js`) |
| **Live location while the app is in the background** (mechanic driving, rider delivering, customer waiting) | ✓ (foreground-service notification) | ✓ (background location mode) | `@capacitor-community/background-geolocation` |
| **Voice in** | Wispr Flow through the server, else the phone's recogniser | same | `/api/stt`, `@capacitor-community/speech-recognition` |
| **Voice out** (Android WebView has no Web Speech voice) | phone voice | phone voice | `@capacitor-community/text-to-speech` |
| **UPI apps from Razorpay checkout** | ✓ (`upi:` queries) | ✓ (UPI app schemes) | set by `scripts/configure-native.mjs` |
| Back button, splash, status bar, haptics | ✓ | splash, status bar, haptics | official Capacitor plugins |
| Offline page if the server cannot be reached | ✓ | ✓ | `www/index.html` |

**Android first.** Mechanics, drivers and garages mostly use Android, often low-cost phones. The app adds almost nothing on top of the web app (a few MB), uses the system WebView, and does all heavy work on the server. **iOS** has the same features for the premium segment.

## 1. One-time setup

You need **Node 22+** and the platform tools:
- **Android:** Android Studio (with JDK 21 or the bundled JDK), plus an Android phone or emulator.
- **iOS:** a Mac with Xcode and CocoaPods, plus an Apple Developer account for push notifications and the App Store.

```bash
cd mobile
npm install                 # Capacitor 8 and official plugins
npm run plugins             # community plugins (push, background location, speech, voice) + cap doctor
export GM_SERVER_URL=https://your-domain.example   # the HTTPS address where the server runs
npm run add:android         # creates android/ and applies permissions and settings
npm run add:ios             # (on a Mac) creates ios/ and applies Info.plist entries
npm run assets              # app icons and splash screens from resources/
```

`npm run plugins` installs the community plugins with `@latest`, because their version numbers don't follow Capacitor's. Read the `cap doctor` output and make sure each one supports Capacitor 8 before you build.

## 2. Firebase (push for both platforms)

1. In the Firebase console, create a project and add an **Android app** (`in.gaadimitra.app`) and an **iOS app** (same bundle id).
2. Put `google-services.json` and `GoogleService-Info.plist` in `mobile/native-config/`, then run `npm run configure`. On iOS, also drag the plist into the App target in Xcode.
3. **iOS only:** upload an APNs key (Apple Developer → Keys) to Firebase → Project settings → Cloud Messaging. Then, in Xcode → Signing & Capabilities, add **Push Notifications** and **Background Modes** (Location updates, Remote notifications).
4. **Server:** Firebase → Project settings → Service accounts → Generate key. Put the JSON (raw or base64) in `FCM_SERVICE_ACCOUNT` on the server.

The server then sends pushes for:
- **Mechanics:** new nearby jobs.
- **Customers:** mechanic accepted, arrived or released; bill ready; part priced, dispatched and delivered.
- **Riders:** new deliveries.
- **Payees:** payment received.

Tapping a notification opens the right screen. Tokens of uninstalled apps are removed automatically.

## 3. Run and build

```bash
npm run android            # run on a connected phone or emulator
npm run open:android       # Android Studio > Build > Generate Signed App Bundle (.aab) for Play Store
npm run ios                # run on a simulator or phone
npm run open:ios           # Xcode > Product > Archive for App Store / TestFlight
```

Debug on Android with `GM_DEBUG=1 npx cap sync`, then open `chrome://inspect`. Release builds have WebView debugging off.

Capacitor 9 came out at the end of November 2026. Stay on 8 until every community plugin supports 9, then run `npx cap migrate`.

## 4. Store checklist

**Google Play**
- Target the API level Play currently requires (Capacitor 8 projects already target a recent one; check `android/variables.gradle`).
- Complete the **Foreground service: location** declaration in Play Console. Explain that live location is shared only while a repair job or delivery is open, with a visible notification. The app does not request `ACCESS_BACKGROUND_LOCATION`.
- **Data safety:** precise location (shared with the other party on a job), audio (sent for transcription, not stored), phone number, name, payment info (handled by Razorpay).
- Sign with your upload key and use Play App Signing. Test the **release** build on a cheap 2 to 3 GB Android 9+ phone over a 3G connection.

**App Store**
- The usage strings for location, microphone and speech are added by the script; edit them in `scripts/configure-native.mjs` if your wording differs.
- **Account deletion** is in the app (Profile → Delete my account), as Apple requires for apps with sign-up.
- In the review notes, explain the native features (push for job alerts, background location during a job, voice), plus a demo phone number. With `OTP_DEMO=1` on a review server, the code appears on screen.
- Payments are for real-world services and goods (repairs, parts), so Razorpay is allowed rather than in-app purchase.

## What was tested and what wasn't

- **Tested (no phones or SDKs in this environment):**
  - The web bridge (`public/native.js`), in a browser that pretends to be the Android app. A full voice diagnosis ran on the phone's recogniser and voice, push registration stored the token, and the background location watcher updated the job and stopped on leaving.
  - The configuration script, against sample generated projects, including a second run that must change nothing.
  - The server push code, against a simulated Firebase (signed login, language, deep link, removing dead tokens).
- **Not built or run here:** the actual Android and iOS projects (`npx cap add` needs the npm registry and the SDKs), and real push, background location and Razorpay UPI hand-off on devices. Do a full device test before release, especially:
  - background location on Xiaomi, Oppo and Vivo phones, whose battery savers can stop it (ask users to allow "no restrictions");
  - UPI app hand-off from Razorpay inside the WebView. If it doesn't open the UPI apps, switch to Razorpay's native SDK.
