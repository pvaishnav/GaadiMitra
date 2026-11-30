# Gaadi Mitra · गाड़ी मित्र

A voice-first assistant for truck, tempo and auto drivers and for independent mechanics in India, with parts ordering behind it. Hackathon prototype.

**Run it (one command):**

```bash
docker compose up --build
```

Then open **http://localhost:3000**. No `.env` file and no API keys are needed. The app has no npm dependencies.

Without Docker: `node server.js` (Node 18+), then open the same address.

## What works

**Driver** (Hindi or English, Hinglish accepted)
1. Tap the mic and describe the problem: *"Engine se khat-khat ki awaaz aa rahi hai."*
2. The app reads back what it heard and waits for a spoken "haan", a typed answer, or the ✓ / ✕ buttons.
3. It asks at most two follow-ups, one at a time: which vehicle, and whether the noise comes when hot or always.
4. It answers aloud and on screen: up to three likely causes, a traffic-light chip (green / amber / red), a rough cost range, and nearby garages (Raipur sample data).
5. Dangerous words (brake fail, dhuan / smoke, aag / fire, steam) skip all questions and say "stop the vehicle in a safe place" first.
6. **Order a part**: *"Tata Ace ke liye clutch plate, kal tak chahiye."* In Chhattisgarh the order is read back, confirmed, and saved with an order number. In any other state the app says ordering is coming soon and collects a phone number for a waitlist.

**Mechanic**
1. Say a job: *"Ramesh ki Tata Ace, clutch plate badli, do hazaar."*
2. It splits the sentence into owner, vehicle, work and amount, shows a card, reads it back, and asks for anything it could not hear.
3. On "haan" it saves the job, shows that vehicle's service history, and offers a 3-month reminder.

**Admin** (`/#admin`): waitlist sign-ups by state, orders, and jobs logged. Set `ADMIN_PIN` to protect it.

## Noise, accents, mixed languages, misheard input

- Live sound meter around the mic. Empty or low-confidence results get "आवाज़ साफ़ नहीं आई", and a different message if the voice was too quiet.
- After two failed tries, picture buttons appear, and typing is always available.
- Devanagari, romanised Hindi and English can be mixed in one sentence. Phonetic spellings are mapped (`kalach` → clutch, `brek` → brake, `silensar` → silencer), and spoken numbers work (`do hazaar`, `dhai sau`, `nau aath saat ...`).
- The app replies in the language the person mostly used, with the chosen language as default.
- Every transcript is read back, and amounts and phone numbers are confirmed. If the user says "nahi", earlier details are kept.
- Ambiguous part names (for example just "brake") show the closest matches as pictures to tap.

## Demo without a microphone

Voice recognition uses the browser's Web Speech API, so use **Chrome or Edge on localhost or https**. In any other browser the app shows a banner and works in **demo mode**: type the sentence into the box at the bottom instead of speaking. All flows are identical.

Try these in the typed box:
- `engine se khat-khat ki awaaz aa rahi hai` → `Tata Ace` → `garam hone par` → Order a part → `Tata Ace ke liye clutch plate, kal tak chahiye`
- `brake nahi lag raha` (danger path)
- Switch the state to Odisha to see the waitlist path.

## Layout

```
server.js            HTTP server + JSON API (no dependencies)
lib/kb.js            parts catalogue, symptom rules, sample garages (mock data)
lib/engine.js        diagnosis, part matching, order and job parsing
lib/store.js         JSON-file storage (volume mounted at /data)
public/shared/lang.js  normalising Hinglish, numbers, yes/no, vehicles (shared by server and browser)
public/app.js        voice layer, conversation flows, screens
test/                npm test (18 tests)
```

## Honest limits

- Prices, garages and the diagnosis rules are **sample data** written for this prototype. The diagnosis is a small rule set, not a mechanic. Real use would need vetted rules or a model, and a garage check is always recommended.
- Speech recognition and voice quality depend on the browser and the Hindi voice installed on the device.
- Ordering is limited to Chhattisgarh because it depends on the Raipur warehouse.
- Admin has no real login (optional PIN only).
- Orders are saved but there is no payment or dispatch.
