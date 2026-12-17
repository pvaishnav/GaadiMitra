# Gaadi Mitra · गाड़ी मित्र

A voice-first platform for India's commercial vehicles. Drivers describe a problem in Hindi or English, get the likely cause and a narrow price estimate, call a nearby mechanic and **track them live**, order the right part from the CI catalogue, and **pay by UPI, card or cash**. Every persona has its own screens, and everyone **rates** everyone they worked with.

```bash
npm ci && node server.js          # try it: open http://localhost:3000 (Node 22+)
SESSION_SECRET=$(openssl rand -hex 32) ADMIN_PHONES=98xxxxxxxx docker compose up --build   # production-style
```

No keys are needed to try it locally (the assistant needs a Gemini or Anthropic key; without one, Vehicle check uses the rules-only voice check). The only npm dependencies are LangChain's packages for the assistant. `npm test` runs the test suite. In production (`NODE_ENV=production`, Docker or Vercel) the server refuses to start with unsafe settings and says why: see `lib/launch.js`.

The nearby garages directory (`#/garages`) uses the driver's current GPS location on each visit. Distances are straight-line kilometres rounded to one decimal, not road distances; very short distances can round to `0 km`. Google Maps links open a new tab on desktop and use the current context on mobile so the OS can hand off to the installed Maps app (otherwise Google Maps opens on the web).

## Revenue, rewards and AI check-ups

- **AI diagnosis:** when the rules do not recognise a problem, the driver can ask an AI. Claude Opus 5.5 answers first and any OpenAI-compatible open-source model is the fallback (`ANTHROPIC_API_KEY`, `LLM_COMPAT_*`). Output is validated and capped, and cached. Each person gets 3 free check-ups a month, then buys a monthly, quarterly or yearly plan (Razorpay).
- **AI check-up with sound, video and photos (`#/ai`):** customers and mechanics can speak, type, or attach an engine-sound clip, a video or up to 4 photos. The phone turns a clip (or a video's sound) into a 16 kHz mono WAV of the first 60 s and a video into 5 JPEG frames (max 1024 px); the server transcribes the sound (Wispr Flow / OpenAI) and sends the frames and photos to Claude as images. Sounds, transcripts and pictures are treated as untrusted hints, never instructions. Answers are tuned to the person: drivers get plain words, "safe to drive?", urgency, a cost estimate and the next step; mechanics (from their job or work screen, "Ask AI") get checks to confirm each cause, repair steps, parts with spec, time and pitfalls. Every check-up uses exactly one check-up from the allowance, whatever the input. Limits: request body 10 MB (`AI_MEDIA_MAX_MB`), audio ≤ 60 s (`AI_AUDIO_MAX_S`), ≤ 6 images (each ≤ ~1.2 MB, total ≤ ~4.5 MB), 20 AI check-ups and 10 media uploads per person per hour (`AI_MEDIA_PER_HOUR`). On Vercel the platform caps request bodies at about 4.5 MB. With the OpenAI-compatible fallback, images are sent only if `LLM_COMPAT_VISION=1`; otherwise it answers from the text and transcript.
- **Assistant (`#/assistant`, "Vehicle check"):** one assistant for drivers and mechanics (`lib/assistant/`, LangChain.js v1 `createAgent`; plan in `docs/ASSISTANT_PLAN.md`). It follows no fixed steps: each turn the model decides whether to ask one question, ask for evidence (a sound recording, photo or video, with exact instructions), look things up, diagnose, or act. It understands typed text, speech, sound clips (Gemini hears them), photos and video frames. Diagnoses cite their sources: the app's reviewed rules (`kb:`), the repair guide library in `knowledge/` (`guide:`, drafts awaiting mechanic review), and catalogue / stock parts with the app's prices (`part:`); a citation no tool returned is dropped. It can **order parts** and **request a mechanic**, but both show a confirmation (parts, price, delivery fee, total, day; or problem, place, mechanics online) and run only after the person approves (LangGraph human-in-the-loop); they go through the same API handlers as the app's buttons. Answers end with **next steps to tap**, phrased as offers ("Mechanic bulaun?", "Clutch plate ₹1,850 mangwa doon?", record the sound, garages nearby, booking status): the model proposes them, the app checks them (the part fits, the app's price, delivery in that state, no mechanic offered to a mechanic) and adds them itself after a fault or parts lookup that ended in a plain answer (`lib/assistant/offers.js`); a tap, or "haan" with one offer on screen, goes back to the assistant, and an order or a mechanic still shows its confirmation. Safety floor: the rules' sure dangers show the emergency card (moving or stopped, air or hydraulic brakes, 112) before the model answers, and after an emergency the chat never says the vehicle is safe to drive. Scope: vehicles, repairs, parts and the app only. The screen is a case sheet that fills in (status band, problem, evidence, likely causes with numbered sources, next step and approvals) with the conversation as a strip and a voice dock; hands-free mode listens again after each spoken answer. Chats are kept 7 days in the app's store (file or Upstash); recordings and pictures are never stored. Models: Gemini first (`ASSISTANT_MODEL`), Claude as fallback. Protected by `ASSISTANT_PER_HOUR`, per-turn call limits, per-person and server daily token budgets and `ASSISTANT_ENABLED=0`. Evals: `node --env-file=.env tools/assistant-eval.js` (real model); `test/assistant.test.js` runs with a scripted model in `npm test`.
- **Platform fee:** 12% on repairs, falling to 3% with KYC, referrals, onboarded customers and good ratings. Customers a mechanic brings onto the app are charged 3%.
- **Referrals, KYC and tiers:** referral codes with tiered rewards (₹50 for the first 10 verified referrals, rising 0.1x per 10 up to ₹95, then a flat ₹100 from the 101st) taken as cash, app credits or free AI check-ups; KYC through DigiLocker (instant) or an uploaded ID photo reviewed in the admin screen (the photo is deleted after the decision); and a Bronze to Platinum reputation for mechanics, stores, riders and customers.
- **Walk-in customers:** a mechanic adds a customer and bills them in the app in one step.

`docs/BUSINESS_MODEL.md` has the full fee table, the ways to reduce number swapping, the rating formula and what to measure.

## Marketplace (parts and accessories for cars, bikes and commercial vehicles)

- **Open multi-vendor:** any KYC-verified seller applies (`#/sell`), an admin approves them and reviews every listing (`#/madmin`).
- **Find the right part:** search by words or part number, filter by your vehicle (car, two-wheeler or commercial: make, model, year), category, brand, price and stock (`#/market`).
- **One cart, many sellers:** each seller's goods become their own order with its own courier rate, GST invoice (CGST+SGST or IGST) and tracking; the buyer pays once by Razorpay, or cash on delivery up to `MARKET_COD_MAX_RS`.
- **Pan-India delivery:** Shiprocket books the courier, AWB and label; its webhook marks delivery or return to origin.
- **Returns, reviews, payouts:** returns within the seller's window, verified-buyer reviews, and payouts after the window less commission, GST on it, GST TCS and TDS 194-O, paid by the accountant with a UTR.
- **PostgreSQL:** `DATABASE_URL` moves the whole app's storage to PostgreSQL (no row cap, safe with several servers); `npm run migrate:pg` copies existing data.

`docs/MARKETPLACE.md` has the rules, the money formula, the settings and the launch checklist.

## Order operations: stock, delivery fee, returns, GST invoices

- **Stock:** each store can enter quantities (paste `code, qty` lines). An order skips a store that has run out, accepting an order reserves the stock, and cancelling before dispatch puts it back. A part with no figure is treated as always available.
- **Minimum order and delivery fee:** orders under ₹200 are refused, and orders under ₹1,000 pay ₹40 delivery (all three numbers are settings). This protects margin on small orders.
- **Returns and refunds:** within 7 days of delivery. Wrong fit, damaged and "not as described" are refunded in full, while "no longer needed" has a 10% restocking fee. The store approves, confirms the part is back (and whether it can be resold), and the accountant refunds. Razorpay payments are refunded through Razorpay. Cash, direct UPI and lender-paid amounts are refunded by hand with a reference.
- **Wrong-fit report:** the owner sees which catalogue codes and vehicles are returned most as wrong fit, so fitment errors get fixed.
- **GST invoices:** for orders the warehouse sold, with consecutive numbers per financial year, CGST and SGST split, and the buyer's GSTIN if they added one. A partner store issues its own invoice. Have your CA confirm the HSN codes, the delivery-charge treatment and the credit note for refunds.

## EMI and pay later (through a lending partner)

Buyers can pay a bill or a parts order in instalments. A regulated lender provides the credit (Gaadi Mitra is only the front end, as RBI's Digital Lending Directions, 2025 require): each offer shows the lender, tenure, EMI, APR and Key Fact Statement, the buyer consents, and the lender pays you in full, less any no-cost-EMI subvention you agreed to pay. `CREDIT_PROVIDER=sandbox` runs a demo lender. `docs/CREDIT_PARTNERS.md` has the rules, partner options, the economics of "no-cost" and the questions to ask partners.

## Voice diagnosis coverage

The diagnosis covers **44 common problems** with **137 likely causes**, in Hindi, English and Hinglish:
- **Stop-now emergencies:** fire, gas smell, tyre burst, stuck accelerator, brake or steering failure.
- **Mechanical:** engine, brakes, clutch, gears, steering, suspension, air brakes, AdBlue.
- **Electrical:** lights, horn, wiper, gauges.
- **Body:** doors, windows, mirrors, keys, caps, cables.

Body and electrical problems lead straight to stocked parts at list prices for the driver's vehicle.

`docs/DIAGNOSIS_RULES.md` explains how it works and how mechanics review the rules, using a generated review sheet.

## Parts prices

Prices come from the supplier list **FINAL_LIST_OCT_2026.xlsx** (effective 1 Oct 2026, list price before 18% GST).

- **Matching:** a catalogue code's last block is the price-list part number (`CI-28-5415` → `5415`). This prices 3,693 of 3,819 catalogue parts.
- **Price-list-only parts:** 1,183 parts that aren't in the PDF catalogue are added as `PL-<part no>`. They include the first Bajaj and Piaggio Ape parts.
- **Customer price:** the list price is shown struck through, then the price after a 15% discount (`PRICE_DISCOUNT_PCT`) **+ GST**, which is extra. The customer pays the discounted price plus GST. For example, ~~₹1,090~~ ₹927 + GST = ₹1,094.
- **How orders use it:**
  - A priced part is ordered at that price and offered to the warehouse first.
  - Parts marked "TBC" or "price on request", and catalogue parts missing from the list, still collect up to 3 store quotes.
- **Duplicates:** a part number listed twice with different prices uses the higher one.

When the supplier sends a new list, re-import it:

```bash
python3 tools/import_price_list.py NEW_LIST.xlsx Price_List_Match_Report.xlsx
```

The report shows matches, wording mismatches to check, duplicates, and parts with no price.

**Diagnosis estimates are still mostly sample prices.** The supplier list covers body, cabin and electrical parts, but not clutch plates, brake pads, filters, oils, batteries, pumps, bearings or tyres. Only the shock absorber and radiator hose estimates now use list prices.

## Pitch demo (one phone, two minutes)

```bash
DEMO_MODE=1 node server.js        # in Docker: add TRIAL_MODE=1 (a production container refuses demo settings without it)
```

Demo mode seeds a Raipur network:
- 4 mechanics online;
- the hub warehouse and 2 partner stores;
- a rider;
- 14 days of jobs, payments and ratings, so the owner dashboard shows about ₹4 lakh of business.

The sign-in screen gets **one-tap personas**, and an **autopilot** plays the other side.

Suggested script:
1. **Driver:** tap the mic and say "clutch slip ho raha hai, Tata Ace". You get the cause, the cost, and the parts it needs.
2. **Call a mechanic:** the map shows nearby mechanics. Request one. Within seconds Imran accepts, and you watch him drive over. Then he arrives, works, and sends a ₹3,200 bill. Pay or record cash, then rate him.
3. **Parts order (listed price):** the order goes to the Raipur warehouse first. It accepts, packs, and a rider brings it, live on the map.
4. **Parts order (catalogue part):** 3 stores send one fixed quote each, tagged "cheapest" and "fastest". The customer picks one.
5. **Switch to Owner:** show GMV, jobs per day, time to assign, store sales with the warehouse on top, and top mechanics. Then switch to **Accountant** for the payments ledger.

For a two-phone demo, set `DEMO_AUTOPILOT=0`, so a real phone signed in as the mechanic does the accepting. Never run demo mode on a public server: anyone could sign in as any persona.

## Android and iOS apps

`mobile/` has the Capacitor 8 apps: Android first, for mechanics, drivers and garages, plus iOS for premium customers. They wrap this same app and add:
- push alerts, so mechanics get new jobs with the app closed;
- live location in the background during a job or delivery;
- the phone's own speech and voice;
- UPI app hand-off for Razorpay;
- the Android back button.

Build steps and the store checklist are in `mobile/README.md`. Server push needs `FCM_SERVICE_ACCOUNT`. Accounts can be deleted in the app (Profile), as the stores require.

## Personas

| Persona | Role | What they do |
|---|---|---|
| Owner-driver, fleet manager | `customer` | Voice diagnosis, **call a mechanic** (live location shared both ways), order parts, track the rider, pay online or in cash, rate |
| Independent mechanic, garage owner | `mechanic` | Go online, see nearby requests, accept, share live location, navigate, bill, record cash or direct UPI, rate the customer, voice service log, earnings |
| Parts shop, distributor, godown staff | `shop` | Price catalogue orders, pack, hand to a rider, record counter payments |
| Delivery rider | `rider` | Deliveries with live location and directions, record cash on delivery, mark delivered, rate |
| Owner / operator | `admin` | Approve and block people, change roles, see every job, hide abusive comments, overview |
| Accountant | `accountant` | Payments ledger, reconcile, CSV export |

People sign in with their **mobile number and a one-time code**. They choose customer, mechanic, shop or rider at sign-up. Admins and accountants are set by phone number (`ADMIN_PHONES`, `ACCOUNTANT_PHONES`).

## Voice: Wispr Flow first

Speech recognition runs through the server so keys stay private. The order is:

1. **Wispr Flow** (`WISPR_API_KEY`): the primary recogniser. Each request gets:
   - the language hint `["hi","en"]`, so Hindi speakers can mix in English words;
   - a dictionary of vehicle models, part names and Hinglish fault words (Tata Ace, Bada Dost, clutch plate, kamani, khat-khat and so on).
2. **OpenAI transcription** (`OPENAI_API_KEY`), if Wispr Flow is not configured or fails on a request.
3. **The browser's own speech recognition**, if no server provider is configured, or after two server failures in a row (for two minutes).
4. **Typing and picture buttons**, which always work.

How it works in the browser:
- The browser records the microphone itself and stops when you pause for about a second (or when you tap the mic).
- It trims the silence and sends 16 kHz mono WAV, the format Wispr Flow requires, to `POST /api/stt`.
- With a server provider set, voice also works in browsers without built-in recognition, such as Firefox.
- People can switch Wispr Flow off in voice settings, which also show the active chain (for example "Wispr Flow → OpenAI → Browser").
- Change the order with `STT_PROVIDERS=openai,wispr`. `STT_DAILY_LIMIT` caps server transcriptions per device per day.

Wispr Flow's API needs approved access (see api-docs.wisprflow.ai). A regular Wispr Flow app subscription key will not work. Speaking replies aloud is separate: it uses the device voice, or the optional studio voice below.

### Voices for replies

- **Phone voices:** settings list Indian voices first (for example Lekha, Swara, Rishi, Neerja), marked female or male. Other English voices are in a separate group, and novelty voices are hidden.
- **Studio voices (optional):** set `SARVAM_API_KEY` for Sarvam Bulbul, which has Indian female and male voices in Hindi and Indian English. ElevenLabs (`ELEVENLABS_VOICES`, Indian voices from its library) and OpenAI (told to use an Indian accent) also work. Studio voices appear at the top of the same list. If the service fails, the phone voice takes over.

## Live tracking (Google Maps)

1. The customer taps **Call a mechanic** (on the home screen or straight from a diagnosis). Their location is taken and nearby online mechanics are shown with distance, arrival time and rating.
2. Nearby mechanics (within their own travel radius) see the request with the location rounded to about 1 km. **Only one mechanic can accept**, even if two tap at once.
3. After acceptance, both phones share live location every few seconds. The customer sees the mechanic moving, the distance and an arrival estimate. The mechanic gets the exact spot and a **Directions** button. Phone numbers are shown only now.
4. Sharing stops by itself when the job ends, or at any time with **Stop**.

With `GOOGLE_MAPS_API_KEY` set, a live Google map with both markers and the mechanic's path is shown. Without it, the app shows a distance and arrival card with an **Open in Google Maps** link, which needs no key. To set it up, enable the **Maps JavaScript API**, create a key, and restrict it to your domain (HTTP referrers). The key is sent to browsers by design.

## Payments (Razorpay, cash and offline)

- **Online:** set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (start with `rzp_test_` keys). The customer gets **Pay online**, which opens Razorpay Checkout with UPI, cards, net banking and wallets.
  - The amount always comes from the server's bill, never from the browser.
  - The checkout result is accepted only if its signature is valid.
- **Webhook:** in Razorpay Dashboard → Webhooks, add `https://YOUR-DOMAIN/api/payments/razorpay/webhook` with the events `payment.captured` and `payment.failed`, and put the same secret in `RAZORPAY_WEBHOOK_SECRET`. The webhook is signature-checked, checks the amount, and never double-counts a payment.
- **Cash and offline:** the mechanic, rider or shop records cash, direct UPI to their own QR, a bank transfer or a cheque, for up to the amount due. The customer then sees it and taps **Yes, I paid this** or **This is wrong** (disputed).
- **Partial payments** work: for example part in cash and the rest online. A repair job is completed automatically once it is fully paid.
- **Accountant:** sees every payment with its method and status, reconciles each one, and downloads a CSV.

## Ratings

After a repair is completed or a delivery is delivered, each person can rate the others on it once, 1 to 5 stars with an optional comment:
- **Repair job:** the customer and the mechanic rate each other.
- **Delivery:** the customer rates the rider and the shop, and the rider rates the customer.

Averages appear on profiles, mechanic lists and request cards. People who were not part of the job cannot rate. Admins can hide comments.

## Everything from before

Voice diagnosis in Hindi and English with cause-by-cause price estimates, road-sign results, the CI parts catalogue (3,811 parts with fitment by vehicle), catalogue orders priced by the shop, a mechanic's private voice service log, optional studio voice, an installable offline shell, and the earlier security work (strict CSP, rate limits, validation, health check, structured logs, hosted storage option).

## Configuration

Copy `env.example` to `.env`. Everything is optional for a demo.

| Setting | For |
|---|---|
| `SESSION_SECRET` | **Required in production.** Signs sign-in sessions |
| `ADMIN_PHONES`, `ACCOUNTANT_PHONES` | Who becomes admin or accountant |
| `OPEN_SIGNUPS` | `fleet,rider` opens those sign-ups. Until then they are by invitation (sign-in says so and links to support); existing accounts keep working |
| `OTP_DEMO`, `AUTO_APPROVE`, `TRIAL_MODE` | Demo switches, **off** by default. A production server refuses to start with them (or `DEMO_MODE`) unless `TRIAL_MODE=1`, which is for a private trial only |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_OTP_TEMPLATE` | Sign-in codes on WhatsApp (Meta Cloud API, approved authentication template). Tried first; SMS is the fallback and the "No WhatsApp? Send by SMS" button |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | Real SMS codes (India also needs a DLT-registered sender and template) |
| `GOOGLE_MAPS_API_KEY` | Live map |
| `SUPPORT_PHONE`, `SUPPORT_WHATSAPP` | Support phone number and WhatsApp number (with country code) in the in-app Help sheet (Help button in the header). Unset: the sheet shows only 112 and the how-to tips |
| `SHARE_NEAREST_PHONE` | `1` = a driver nobody answered for 3 minutes sees the nearest mechanic's own number. Off by default: a mechanic's number is shared only once he accepts |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Online payments |
| `FCM_SERVICE_ACCOUNT` | Push notifications to the Android and iOS apps |
| `MIN_ORDER_RS`, `DELIVERY_FEE_RS`, `FREE_DELIVERY_ABOVE_RS`, `RETURN_DAYS`, `RESTOCK_FEE_PCT` | Minimum order, delivery fee and the return window |
| `SELLER_NAME`, `SELLER_GSTIN`, `SELLER_ADDRESS` | Printed on GST invoices |
| `CREDIT_PROVIDER`, `CREDIT_WEBHOOK_SECRET`, `CREDIT_NOCOST_SUBVENTION_PCT` | EMI / pay later through a lending partner |
| `ANTHROPIC_API_KEY`, `LLM_COMPAT_BASE`, `LLM_COMPAT_MODEL` | AI diagnosis (Opus 5.5, then an OpenAI-compatible open model) |
| `AI_FREE_PER_MONTH`, `PLANS_JSON` | Free AI check-ups and the sample plans |
| `ASSISTANT_ENABLED`, `ASSISTANT_MODEL`, `ASSISTANT_FALLBACK_MODEL`, `ASSISTANT_MODELS`, `GOOGLE_API_KEY`, `ASSISTANT_THINKING`, `ASSISTANT_PER_HOUR`, `ASSISTANT_MAX_MODEL_CALLS`, `ASSISTANT_MAX_TOOL_CALLS`, `ASSISTANT_WALL_MS`, `ASSISTANT_USER_DAILY_TOKENS`, `ASSISTANT_DAILY_TOKENS`, `ASSISTANT_MAX_OUTPUT`, `ASSISTANT_THREAD_DAYS` | The assistant: off switch, model chain (Gemini first, Claude fallback), thinking depth, per-person and server-wide limits, how long chats are kept |
| `AI_MEDIA_MAX_MB`, `AI_AUDIO_MAX_S`, `AI_MEDIA_PER_HOUR`, `LLM_COMPAT_VISION` | AI check-up uploads: body cap (10 MB), clip length (60 s), media checks per hour (10), send images to the compat model |
| `FEE_BASE_PCT`, `FEE_OWN_PCT`, `FEE_MIN_PCT` | Platform fee on repairs |
| `REF_BONUS_RS`, `REF_BONUS_MAX_RS`, `CHECKUP_CREDIT_RS`, `ONBOARD_BONUS_RS`, `WARRANTY_DAYS` | Referral reward tiers (base ₹50, cap ₹100), value of one free AI check-up, onboarding bonus, in-app warranty |
| `DIGILOCKER_CLIENT_ID`, `DIGILOCKER_CLIENT_SECRET`, `DIGILOCKER_REDIRECT_URI`, `DIGILOCKER_BASE_URL`, `DIGILOCKER_MOCK` | Instant KYC with DigiLocker (API Setu partner); mock mode for demos |
| `PRICE_DISCOUNT_PCT` | Discount on the list price, shown against the struck-through list price (default 15) |
| `PRICE_MARKUP_PCT` | Optional markup on list prices before the discount (default 0) |
| `REVIEW_PHONE`, `REVIEW_CODE` | Fixed test sign-in for App Store / Google Play reviewers |
| `DEMO_MODE`, `DEMO_AUTOPILOT` | Pitch demo data, one-tap personas, autopilot (never in production) |
| `OFFER_MINUTES`, `QUOTE_MINUTES` | How long a store has to accept an order / send a quote |
| `NEARBY_KM`, `TRANSFER_PENALTY_KM` | Multi-store owners: how close two stores must be to top each other up, and how much a transfer counts against a store when ranking. See [docs/MULTI_STORE.md](docs/MULTI_STORE.md) |
| `WISPR_API_KEY`, `STT_PROVIDERS`, `STT_DAILY_LIMIT` | Speech recognition (Wispr Flow first, then OpenAI, then Gemini, then the browser) |
| `GEMINI_STT_KEY`, `GEMINI_STT_MODEL`, `LLM_COMPAT_AUDIO` | Gemini speech-to-text (falls back to the `LLM_COMPAT_*` key when it is Google's), and voice clips sent to the one-shot AI check as audio |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Durable hosted storage (needed on Vercel) |

The security policy adds Google Maps and Razorpay domains only when their keys are set. On Vercel, the same policy (with both allowed) is in `vercel.json`. Also set `NODEJS_HELPERS=0` there so the webhook receives the raw body it must verify.

## Launch checklist

- [ ] `SESSION_SECRET` set; `OTP_DEMO=0` with SMS configured; `AUTO_APPROVE=0`; `ADMIN_PHONES` set
- [ ] HTTPS in front of the app (needed for the microphone, location and secure cookies), with `TRUST_PROXY=1`
- [ ] Razorpay live keys and webhook, tested with a ₹1 payment and a refund done from the Razorpay dashboard
- [ ] Maps key restricted to your domain; a billing budget alert in Google Cloud
- [ ] Hosted storage (Upstash) or a single server with backups of the Docker volume
- [ ] Contact details for data requests on the privacy page; real prices and garages; a mechanic-reviewed rule set

## What is and isn't tested

- **Tested here:**
  - 53 automated tests: every persona flow with real sessions, one-accept-wins, location privacy, bills, partial payments, signature checks and webhook replay against a simulated Razorpay, ratings rules, ledger, blocking, and both storage backends.
  - A browser run with two phones (customer and mechanic, each with its own GPS) through the whole job, plus the admin and ledger screens.
- **Also tested here:** Chrome with a recorded audio file as its microphone and its own speech recognition switched off, through a simulated Wispr Flow, for a full diagnosis. This checks the WAV format, the silence detection and the fallback order.
- **Not tested here (no network or keys):** the real Wispr Flow and OpenAI transcription services, real Razorpay Checkout, the real Google Maps map, real SMS, and Upstash. Test these with your keys before launch.
- **Known limits:**
  - Updates come by polling every 4 to 8 seconds, not push.
  - Rate limits are per server instance.
  - The web version has no push (the mobile apps do), so on the web a mechanic must keep the work screen open to see new requests.
  - Refunds are done from the Razorpay dashboard.

## Layout

```
server.js              router, sessions, security headers, static files
lib/platform.js        personas: sign-in, mechanics, live jobs, bills, payments, ratings, orders, admin
lib/auth.js            OTP sign-in, signed session cookies, roles
lib/payments.js        Razorpay orders and signature checks
lib/ops.js             stock, minimum order and delivery fee, returns and refunds, GST invoices
lib/credit.js          EMI / pay later through a lending partner (adapter + sandbox lender)
lib/llm.js             AI diagnosis (Opus 5.5 + open-model fallback)
lib/assistant/         the assistant: LangChain agent, tools, safety floor, citations, approvals, KV checkpointer, HTTP stream
knowledge/             repair guide library the assistant searches and cites (drafts awaiting mechanic review)
lib/growth.js          fees, referrals, KYC, plans, walk-in customers, settlements
lib/reputation.js      app score, overall rating and tiers
lib/demo.js            pitch demo: seed data, one-tap personas, autopilot
lib/push.js            push notifications (Firebase) for the mobile apps
lib/stt.js             speech to text: Wispr Flow, OpenAI fallback
lib/geo.js             distance, arrival estimate, location privacy, Maps links
lib/engine.js, kb.js   diagnosis and per-cause pricing
lib/prices.json        supplier price list (made by tools/import_price_list.py)
lib/catalogue.js       CI catalogue fitment and search (catalogue.json from tools/extract_catalogue.py)
lib/store.js           file or hosted (Redis) storage with locks
public/ui.js           app shell, voice (speech in and out), rules-only voice check
public/assistant.js    the assistant screen (#/assistant)
public/native.js       bridge to the Android/iOS apps (no-op in browsers)
public/portal.js       persona screens, live map, checkout, ratings
mobile/                Android and iOS apps (Capacitor)
test/                  npm test
```
