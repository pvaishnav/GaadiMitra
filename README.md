# Gaadi Mitra · गाड़ी मित्र

A voice-first assistant for truck, tempo and auto drivers and for independent mechanics in India, with parts ordering behind it. Hackathon prototype.

## Run it

```bash
docker compose up --build
```

Open **http://localhost:3000**. No `.env` file and no API keys are needed. The app has no npm dependencies.

Without Docker: `node server.js` (Node 18+). On Vercel: see "Deploy on Vercel" below.

## What it does

**Driver**
1. Tap the mic and describe the problem, in Hindi, English or a mix: *"Engine se khat-khat ki awaaz aa rahi hai."*
2. The app reads back **what it understood** ("मैंने समझा: इंजन से खट-खट की आवाज़"), and you confirm by voice, typing or the tick/cross buttons.
3. It asks at most two follow-ups (which vehicle, and whether the noise comes when hot or always).
4. It answers on a road-sign style result: a **STOP / warning / OK** badge, numbered likely causes, a rough cost range and nearby garages (sample data).
5. Dangerous words (brake failure, smoke, fire, steam) skip every question and say "stop in a safe place" first.
6. **Order a part**: *"Tata Ace ke liye clutch plate, kal tak chahiye."* In Chhattisgarh the order is read back, confirmed and saved with an order number. In other states you join a waitlist.

**Mechanic**: say *"Ramesh ki Tata Ace, clutch plate badli, do hazaar."* The app splits owner, vehicle, work and amount, reads it back, saves it, shows the vehicle's service history and offers a 3-month reminder.

**Admin** (`/#admin`): waitlist by state, orders and jobs. Set `ADMIN_PIN` to protect it.

## Language

- The app always replies in the language picked in the header (**हिं / EN**). Screens, spoken replies, vehicle names, state names and results are all translated.
- The app never reads your raw transcript aloud. It reads back its own understanding in the chosen language, so mixed-script speech such as "Tata Ace ke liye clutch plate" is never spoken badly.
- Input can mix Devanagari, romanised Hindi and English. Phonetic spellings (`kalach` → clutch, `brek` → brake) and spoken numbers (`do hazaar`, `dhai sau`, `nau aath saat ...`) are understood. A few Chhattisgarhi forms are handled too.

## Voice

Out of the box the app uses the **best voice installed on the device**. Voices are ranked: neural or online voices (for example Microsoft "Natural" voices in Edge, Google Hindi in Chrome) beat old offline ones. Replies are spoken sentence by sentence with short pauses at a slightly slower pace, and symbols or emoji are never read out.

Open the sliders icon in the header to pick a different voice, change the speed or hear a sample.

**Studio voice (optional).** Browser voices vary a lot by phone. For a consistently natural voice set one of these before starting:

```bash
OPENAI_API_KEY=...                                  # OpenAI text-to-speech
# or
ELEVENLABS_API_KEY=... ELEVENLABS_VOICE_ID=...      # ElevenLabs
```

With a key set, a "studio voice" switch appears in settings. Audio is cached in the browser, requests are rate-limited, and if the service fails the app silently falls back to the browser voice. Without a key everything still works.

## Noise and misheard input

- A live waveform on the mic button. Empty or low-confidence speech gets a retry message, with a different message if the voice was too quiet.
- After two failed tries, picture choices appear. Typing is always available, and text typed while the app is still talking is kept, not lost.
- Every important detail is read back (understanding, amounts, phone numbers, orders). Saying "no" keeps earlier details.
- Ambiguous part names (just "brake") show the closest matches to tap.

## Demo without a microphone

Voice recognition uses the browser's Web Speech API, so use **Chrome or Edge on localhost or https**. Elsewhere the app shows a banner and works in **typed demo mode**, with identical flows. Try:
- `engine se khat-khat ki awaaz aa rahi hai` → `Tata Ace` → `garam hone par` → Order a part → `Tata Ace ke liye clutch plate, kal tak chahiye`
- `brake nahi lag raha` (danger path)
- Change the state to Odisha to see the waitlist path.

## Deploy on Vercel

The repo includes `api/[...path].js` and `vercel.json`. Import the GitHub repo at vercel.com/new, keep the "Other" preset and deploy. Vercel serves `public/` and runs the API as a function. On Vercel, saved orders and jobs live in temporary storage, so use a hosted database for data that must last. Add `OPENAI_API_KEY` (or the ElevenLabs pair) under Settings, Environment Variables to enable the studio voice. Vercel's https link also lets the microphone work on phones.

## Layout

```
server.js              HTTP server + JSON API (no dependencies), optional /api/tts
api/[...path].js       Vercel entry point
lib/kb.js              parts catalogue, symptom rules, sample garages (mock data)
lib/engine.js          diagnosis, part matching, order and job parsing
lib/store.js           JSON-file storage (volume at /data in Docker)
public/shared/lang.js  Hinglish / Devanagari normalising, numbers, yes-no, vehicles (shared by server and browser)
public/app.js          voice layer, conversation flows, screens
public/styles.css      design system (highway-signage look)
test/                  npm test (22 tests)
```

## Honest limits

- Prices, garages and diagnosis rules are **sample data**. The diagnosis is a small rule set, not a mechanic; a garage check is always recommended.
- Speech recognition quality and the free voice depend on the browser and the languages installed on the device.
- Hindi and English only. Other Indian languages need their own vocabulary and testing.
- Ordering is limited to Chhattisgarh because it depends on the Raipur warehouse. No payments or dispatch.
- Admin has no real login (optional PIN only).
