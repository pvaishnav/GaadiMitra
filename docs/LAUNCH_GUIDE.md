# Launching Gaadi Mitra on Google Play and the App Store

A step-by-step guide, from "the code works" to "people can install it". It is written for a small Indian team launching Android first and iOS soon after.

*Store rules as of December 2026. Google and Apple change them often, so check each console's current wording when you reach that step.*

---

## The timeline at a glance

| Week | Android (Google Play) | iOS (App Store) | Backend and business |
|---|---|---|---|
| **-6 to -4** | Decide the account type (organisation recommended); get a D-U-N-S number | Enrol in the Apple Developer Program as an organisation | Register the company, domain and support email; start SMS DLT registration; activate Razorpay KYC |
| **-4 to -3** | Create the Play Console account; verify identity | Enrolment approved; set up certificates | Production server live on HTTPS; Firebase project; Maps key restricted |
| **-3 to -2** | First signed build to **internal testing** | First build to **TestFlight** (internal) | Real SMS working; ₹1 live Razorpay test; push tested on real phones |
| **-2 to 0** | **Closed testing** (12+ testers for 14 days if personal account); store listing; declarations | External TestFlight with 10–20 garages; listing; privacy labels | Pilot garages onboarded in Raipur; support phone staffed |
| **0** | Apply for production; **staged rollout** in India | **Submit for review**; release after approval (phased over 7 days) | Launch with 10–15 pilot garages |

With an **organisation** account and everything ready, Android can go live in about a week. With a new **personal** account, plan on about three weeks, because of the compulsory 14-day closed test.

---

## Part 1: Before you touch either store

### 1.1 Decide who publishes the app

Publish as your **company** (Pvt Ltd or LLP), not as an individual:

- **Google Play:** new personal accounts must run a 12-tester, 14-day closed test before production. Organisation accounts are not subject to this rule.
- **Trust:** the store shows the company name, which reads as more trustworthy to garages and investors.
- **Apple:** organisation enrolment requires the same D-U-N-S number.
- **What you need:**
  - a registered entity;
  - a **D-U-N-S number** (free from Dun & Bradstreet, but it can take up to about 30 days, so apply first);
  - a company website on your own domain;
  - an email address on that domain (for example `support@gaadimitra.in`).

### 1.2 Costs to budget

| Item | Cost |
|---|---|
| Google Play developer account | US$25, one time |
| Apple Developer Program | US$99 per year |
| Domain, hosting (Docker on a small VM, or Vercel plus Upstash) | Low monthly |
| SMS for sign-in codes | Per message, after DLT registration |
| Razorpay | Per-transaction fee |
| Google Maps (optional; the app has a drawn-map fallback) | Pay as you go; set a budget alert |
| Wispr Flow / OpenAI speech (optional) | Per use; `STT_DAILY_LIMIT` caps it |

### 1.3 India-specific groundwork (start early, these take the longest)

1. **SMS DLT registration (TRAI).**
   - Register your company as a principal entity on a DLT portal (Jio, Airtel, Vodafone Idea or BSNL).
   - Then register a sender ID (header), for example `GMITRA`, and your OTP template, for example *"Gaadi Mitra code: {#var#}. Valid for 5 minutes. Do not share it."*
   - Indian operators reject unregistered messages. Plan for 1–2 weeks.
2. **Razorpay live mode.**
   - Complete KYC (PAN, GST if registered, bank account, website with policies).
   - Razorpay will ask for terms, refund, privacy and contact pages on your website.
3. **Privacy and data protection.**
   - The in-app privacy page (`public/privacy.html`) covers accounts, location, voice transcription, payments, ratings and account deletion.
   - Add a named grievance contact (email and phone), and have a lawyer check it against India's Digital Personal Data Protection Act and its rules.
4. **DigiLocker KYC.** Register as an authorized partner on the DigiLocker partners portal (API Setu), set the redirect URI to `https://YOUR-DOMAIN/api/kyc/digilocker/callback`, and put the client ID and secret in `DIGILOCKER_*`. Approval can take a few weeks; until then KYC runs on uploaded ID photos with manual review. Never leave `DIGILOCKER_MOCK=1` on a public server.
5. **GST and invoices.** Parts sales through your warehouse need GST invoices. The app records payments, but your accounting system issues the invoices.

### 1.4 Make the production server launch-ready

Run through this on the production server before any store submission:

```
NODE_ENV=production
SESSION_SECRET=<long random string>
DEMO_MODE=0                      # never 1 in production
OTP_DEMO=0                       # codes only by WhatsApp or SMS
AUTO_APPROVE=0                   # you approve mechanics, shops and riders
ADMIN_PHONES=<your number>
WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID   (sign-in codes on WhatsApp, see below)
TWILIO_* (or your DLT-registered SMS provider; fallback for people without WhatsApp)
RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET / RAZORPAY_WEBHOOK_SECRET   (live keys)
FCM_SERVICE_ACCOUNT=<Firebase service-account JSON>
GOOGLE_MAPS_API_KEY=<restricted to your domain and the app>
UPSTASH_REDIS_REST_URL / _TOKEN  (or a server with a persistent /data volume)
REVIEW_PHONE / REVIEW_CODE       (fixed sign-in for store reviewers, see 1.5)
WISPR_API_KEY (optional), STT_PROVIDERS=wispr,openai
```

**Sign-in codes on WhatsApp** (cheaper than SMS, no DLT needed):

1. In [Meta for Developers](https://developers.facebook.com/) create a Business app and add the WhatsApp product. Verify your business in Meta Business Manager.
2. Add a phone number that is not already on the WhatsApp app (or use Meta's free test number while trying it). Copy its **Phone number ID** into `WHATSAPP_PHONE_NUMBER_ID`.
3. Create a **System user** in Business settings, give it the WhatsApp account, and generate a permanent token with `whatsapp_business_messaging`. Put it in `WHATSAPP_TOKEN`. (The 24-hour token on the app's getting-started page works for a quick test.)
4. In WhatsApp Manager create a message template: category **Authentication**, name `gaadi_mitra_code` (or set `WHATSAPP_OTP_TEMPLATE`), code delivery **Copy code**, language English; add Hindi (`hi`) too if you want Hindi speakers to get it in Hindi. Meta writes the text; approval is usually quick.
5. Restart the server. Sign-in now sends to WhatsApp first. If Meta refuses the message, the server falls back to SMS when `TWILIO_*` is set; people without WhatsApp can tap "No WhatsApp? Send by SMS".

Meta bills authentication messages per message (check the current India rate on Meta's pricing page); it is usually lower than SMS. Test numbers you add in the app's dashboard receive messages free while you build.

Then check by hand on real phones:

- [ ] Sign in with a real SMS code on Jio and Airtel numbers.
- [ ] A ₹1 live Razorpay payment by UPI, and a refund from the Razorpay dashboard. Check that the webhook marks the payment as captured.
- [ ] A push notification reaches an Android phone and an iPhone with the app closed.
- [ ] Background location keeps updating with the screen off, on a Xiaomi or Redmi phone (strict battery saving) and on an iPhone.
- [ ] `https://your-domain/privacy.html` loads, and account deletion works (Profile → Delete my account).

### 1.5 Prepare the reviewer sign-in

Store reviewers can't receive your SMS. Set `REVIEW_PHONE` (any 10-digit number you control) and `REVIEW_CODE` (6 digits). Only that number accepts that code.

In both stores' "app access" sections, write something like:

> Sign in with phone number **98xxxxxxxx** and code **123456**. Choose "Driver / vehicle owner". Tap "Call a mechanic" to see live tracking; a test mechanic account is available on request.

---

## Part 2: Build the release apps

The apps are in `mobile/` (Capacitor 8). `mobile/README.md` has the setup commands; the release-specific steps are below.

### 2.1 Android release build

1. **Generate the project:**
   ```bash
   cd mobile
   npm install && npm run plugins
   export GM_SERVER_URL=https://your-domain
   npm run add:android && npm run assets
   ```
2. **Check the target API level.** Since 31 August 2026, new Play apps must target **Android 16 (API level 36)**. Open `android/variables.gradle` and confirm `targetSdkVersion = 36` (or higher) and `compileSdkVersion` to match.
3. **Set the version** in `android/app/build.gradle`: `versionCode 1`, `versionName "1.0.0"`. Every Play upload needs a higher `versionCode`.
4. **Create your upload key, once:**
   ```bash
   keytool -genkey -v -keystore gaadi-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
   ```
   Keep the `.jks` file and its passwords in a password manager **and** an offline backup. Never commit it.
5. **Build the bundle:** in Android Studio, use **Build → Generate Signed App Bundle → Android App Bundle**, choose the upload key, and select the **release** variant. You get `app-release.aab`.
6. **Test the release build** on a cheap phone (2–3 GB RAM, Android 9+) over mobile data:
   - sign-in;
   - voice;
   - call a mechanic, with the mechanic phone receiving the push;
   - live tracking with the app in the background;
   - Razorpay UPI hand-off to Google Pay or PhonePe;
   - the back button;
   - the offline page (airplane mode).
   Release builds shrink code (R8), which sometimes breaks plugins that work in debug.

### 2.2 iOS release build (needs a Mac)

1. **Install Xcode 26 or later.** Since 28 April 2026, App Store uploads must be built with Xcode 26 and the iOS 26 SDK.
2. **Generate the project:**
   ```bash
   cd mobile
   npm install && npm run plugins
   export GM_SERVER_URL=https://your-domain
   npm run add:ios && npm run assets
   npx cap open ios
   ```
3. **In Xcode → App target → Signing & Capabilities:**
   - choose your team (organisation) and keep **Automatically manage signing** on;
   - check the bundle id is `in.gaadimitra.app`;
   - add **Push Notifications**;
   - add **Background Modes**, ticking **Location updates** and **Remote notifications**;
   - confirm `App.entitlements` is linked (created by `npm run configure`).
4. **Set iPhone only** (General → Supported Destinations: remove iPad). Otherwise App Store Connect demands iPad screenshots and Apple reviews the iPad layout.
5. **Firebase setup for push:** drag `GoogleService-Info.plist` into the App target. In the Apple Developer portal, create an **APNs Auth Key** (Keys → +), then upload it to Firebase → Project settings → Cloud Messaging.
6. **Set the version:** General → Version `1.0.0`, Build `1`. Each upload needs a higher build number.
7. **Archive and upload:** choose **Product → Archive**, then in **Distribute App → App Store Connect → Upload**.
   - The script already sets `ITSAppUsesNonExemptEncryption = NO`, because the app uses only standard HTTPS. That answers the export-compliance question for every build.
8. **Test on a real iPhone** through TestFlight: the same checks as Android, plus allowing location "Always" and checking that tracking continues when you switch apps.

---

## Part 3: Google Play, step by step

### 3.1 Create the developer account
1. Go to **play.google.com/console** and sign in with a company Google account (not a personal Gmail you'll lose access to).
2. Choose **Organisation**, then enter the D-U-N-S number, legal name, address, website and a contact phone number.
3. Pay the US$25 fee and complete identity verification. Google verifies the organisation and a contact person; this can take a few days.

### 3.2 Create the app
**Play Console → Create app:**
- App name: `Gaadi Mitra – Truck & Auto Repair`, at most 30 characters (check before saving).
- Default language: **Hindi (hi-IN)**, with English (en-IN) added as a translation.
- Type: App. Price: Free.
- Accept the declarations.

### 3.3 Set up the store listing
**Grow → Store presence → Main store listing**, filled in Hindi and English:

| Field | Limit | Suggestion |
|---|---|---|
| App name | 30 characters | Gaadi Mitra – Truck & Auto Repair |
| Short description | 80 characters | Speak the problem, get the cause, cost and a mechanic nearby. Hindi and English. |
| Full description | 4,000 characters | Problem → voice diagnosis → nearby mechanic with live tracking → bill and UPI payment → parts from the Raipur warehouse and nearby stores → ratings |
| App icon | 512 × 512 PNG | From `mobile/resources/icon-only.png` |
| Feature graphic | 1024 × 500 | Brand green, the logo, and "बोलिए, गाड़ी ठीक कराइए" |
| Phone screenshots | 2–8 | Take them from the pitch demo: home, voice diagnosis result, live tracking, bill, quotes, mechanic dashboard |
| Category | — | Auto & Vehicles |
| Contact | — | Support email, phone, website |

Write the Hindi listing yourself, in the words drivers actually use, rather than translating the English one. Most of your users will search in Hindi or Hinglish.

### 3.4 App content declarations
**Policy → App content.** Go through every item:

1. **Privacy policy:** `https://your-domain/privacy.html`.
2. **App access:** "All or some functionality is restricted", plus the reviewer number and code from section 1.5.
3. **Ads:** No ads.
4. **Content rating:** complete the questionnaire (utility; no violence, gambling or user-to-user chat). Expect a low rating.
5. **Target audience:** 18+ only (drivers and businesses).
6. **Data safety.** Declare honestly, based on what the app does:

   | Data | Collected | Shared | Purpose |
   |---|---|---|---|
   | Name, phone number | Yes | With the other party on a job or order | Account, app functionality |
   | Precise location | Yes | With the mechanic or rider during an open job or delivery | App functionality |
   | Audio | Yes (sent for transcription, not stored) | With the speech provider (Wispr Flow / OpenAI) as a processor | App functionality |
   | Purchase history | Yes | No | Payments, ledger |
   | Payment info | Handled by Razorpay; the app doesn't collect card or UPI details | — | — |
   | Ratings and comments | Yes | Shown to other users | App functionality |

   Also declare: data is encrypted in transit (HTTPS), and users can delete their account in the app.
7. **Financial features:** the app takes payments for repair services and parts through Razorpay. It is not a lender, wallet or bank, so answer the questionnaire that way.
8. **Foreground service permissions:**
   - Declare `FOREGROUND_SERVICE_LOCATION` with the reason: *"While a repair job or parts delivery is open, the mechanic's or rider's location is shared with the customer so they can see the vehicle arriving. A notification is shown the whole time and sharing stops when the job ends."*
   - Play asks for a short screen recording showing this. Record one from the pitch demo.
   - The app does not request `ACCESS_BACKGROUND_LOCATION`, which keeps this simpler.
9. **Government app / news / health:** No.

### 3.5 Testing tracks
1. **Internal testing** (up to 100 people, available within minutes):
   - **Testing → Internal testing → Create release** → upload the `.aab`.
   - Accept **Play App Signing** (Google keeps the app signing key; you keep the upload key).
   - Add your team's emails and share the opt-in link.
2. **Closed testing:**
   - Create a closed track and a Google Group, for example `gaadi-mitra-testers@googlegroups.com`.
   - Recruit **15–20 real testers** (pilot garage owners, mechanics, drivers, friends) so you stay above 12 if some drop out.
   - **If you publish from a new personal account**, at least **12 testers must stay opted in for 14 days in a row** before you can apply for production. Internal and open testing don't count toward this. Ship at least one update during those 14 days and collect feedback; the production application asks about it.
3. Use **Pre-launch report** (it runs automatically on test-track uploads) and fix any crashes or accessibility warnings.

### 3.6 Go to production
1. **Production → Countries:** **India only** at first (parts ordering is for Chhattisgarh only).
2. **Create release:** promote the tested build from closed testing, and write release notes in Hindi and English.
3. **Staged rollout:** start at **10%**, watch **Android vitals** (crashes, ANRs) for 2–3 days, then go to 50% and 100%.
4. **Review:** the first review usually takes a few days and can take longer. Policy emails go to the developer account; reply quickly.

---

## Part 4: App Store, step by step

### 4.1 Enrol in the Apple Developer Program
1. **developer.apple.com/programs/enroll**: enrol as an **Organisation**. You need:
   - the D-U-N-S number;
   - a website on your domain;
   - the authority to bind the company legally.
2. Pay US$99 per year. Approval usually takes a few days; Apple may phone to verify.
3. In **App Store Connect → Business**, accept the agreements and add tax and banking details. You need these even for a free app.

### 4.2 Create the app record
**App Store Connect → Apps → + New App:**
- Platform iOS; name `Gaadi Mitra`, at most 30 characters.
- Primary language **Hindi**, then add English (India) as a localisation.
- Bundle id `in.gaadimitra.app`; SKU `gaadimitra-ios-001`.

### 4.3 Fill in the app information

| Field | Limit | Suggestion |
|---|---|---|
| Name | 30 characters | Gaadi Mitra |
| Subtitle | 30 characters | Truck & auto repair, by voice |
| Promotional text | 170 characters | Can be changed without a new build; use it for pilot-city news |
| Description | 4,000 characters | Same story as Play; emphasise fleets and premium owners for iOS |
| Keywords | 100 characters | truck repair,mechanic,tata ace,auto parts,raipur,garage,clutch,brake,hindi |
| Support URL / Marketing URL | — | Your site |
| Category | — | Primary: Utilities. Secondary: Business |
| Screenshots | — | **6.9-inch iPhone** set (App Store Connect lists the accepted pixel sizes); 3–6 screens from the pitch demo |
| Age rating | — | Answer the updated age-rating questionnaire |

### 4.4 App Privacy ("nutrition labels")
**App Privacy → Get started.** Declare the same data as on Play:
- **Linked to the user:** contact info (name, phone), precise location, user content (ratings, problem text), purchases.
- **Audio:** sent for transcription.
- **Tracking:** No (no ads or cross-app tracking).
- Add the privacy policy URL.

### 4.5 TestFlight
1. After you upload from Xcode, the build appears under **TestFlight** after processing, which takes minutes to an hour.
2. **Internal testers:** your team, up to 100, with no review.
3. **External testers:**
   - Create a group of 10–20 fleet owners and premium customers and add the review notes.
   - The first external build gets a short beta review.
   - Share the public link.

### 4.6 Submit for review
1. Under **App Store → iOS App → 1.0**, select the build, then fill in the screenshots, description and keywords.
2. **App Review Information:**
   - **Sign-in:** the reviewer number and code from section 1.5.
   - **Notes**, explaining the parts reviewers sometimes question:
     - *Background location:* used only while a repair job or delivery is open, so the customer can see the mechanic or rider arriving; it stops when the job ends.
     - *Payments:* customers pay for real-world repair services and physical parts, so Razorpay (UPI and cards) is used, not in-app purchase. This is allowed for physical goods and services used outside the app.
     - *Native features:* push alerts for jobs, background location, and voice in Hindi and English. This addresses the "minimum functionality" rule for apps built on web technology.
     - *Account deletion:* Profile → Delete my account.
3. **Version release:** choose **Manually release**, so you control launch day. After approval, use **Phased release** (7 days).
4. **Common rejection reasons and fixes:**
   - **Guideline 2.1 (app completeness):** the reviewer couldn't sign in, or hit a crash. Test the review number again on the production server just before you submit.
   - **5.1.1 (data collection):** the location or microphone purpose strings are unclear. Edit them in `scripts/configure-native.mjs`.
   - **4.2 (minimum functionality):** the reviewer thinks it's "just a website". Point to push, background tracking and voice in the notes, and make sure they work in the build.
   - **5.1.5 (location):** background location without a clear user benefit. The notes above explain the benefit.

---

## Part 5: After launch

1. **Monitoring:**
   - Play Console → Android vitals, and App Store Connect → crashes and TestFlight feedback.
   - Server: the `/api/health` check plus your host's uptime alerts.
   - Consider adding a crash reporter (Sentry or Firebase Crashlytics) before scaling.
2. **Updating:**
   - **Most changes need no store release.** The apps load the hosted site, so server and web updates reach all phones at once.
   - **Rebuild and resubmit only when** you change plugins, permissions, icons, or the native configuration. Raise `versionCode` and the iOS build number each time.
   - Keep up with the yearly target-API (Android) and SDK (Xcode) requirements. Diary late summer for Android and spring for iOS.
3. **Reviews and ratings:**
   - Reply to every review in Hindi or English within 24 hours.
   - Ask happy users for a store rating right after a completed job with 4–5 stars. Both stores' rating prompts are allowed if they're not shown too often.
4. **What to watch in the first 4 weeks:**
   - median time to assign a mechanic (target under 10 minutes);
   - share of jobs completed;
   - repeat use within 30 days;
   - share of parts orders the Raipur warehouse fulfils;
   - quote-to-order conversion.
   All but repeat use are on the owner dashboard.

---

## Checklist you can print

**Accounts and legal:** [ ] company entity · [ ] D-U-N-S · [ ] domain and email · [ ] SMS DLT header and template · [ ] Razorpay live KYC · [ ] privacy policy with grievance contact · [ ] GST invoicing

**Server:** [ ] HTTPS · [ ] `DEMO_MODE=0`, `OTP_DEMO=0`, `AUTO_APPROVE=0` · [ ] `SESSION_SECRET` · [ ] live Razorpay and webhook · [ ] FCM · [ ] persistent storage · [ ] reviewer number

**Android:** [ ] target API 36 or higher · [ ] upload key backed up · [ ] signed `.aab` · [ ] release build tested on a cheap phone · [ ] listing in Hindi and English · [ ] data safety · [ ] foreground-service declaration and video · [ ] closed test (12 × 14 days if personal account) · [ ] staged rollout

**iOS:** [ ] Xcode 26 or later · [ ] organisation enrolment · [ ] agreements, tax, bank · [ ] push and background-modes capabilities · [ ] APNs key in Firebase · [ ] iPhone-only · [ ] privacy labels · [ ] TestFlight with real fleets · [ ] review notes and demo sign-in · [ ] manual plus phased release
