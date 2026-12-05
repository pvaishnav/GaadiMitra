# Diagnosis rules: what they cover and how mechanics review them

The voice diagnosis knows **44 common problems** with **137 likely causes** and **94 parts**. The rules are in `lib/kb.js`. They are grouped by system:

| Group | Problems |
|---|---|
| Stop now | fire, CNG gas smell, smoke from the engine bay, tyre burst, stuck accelerator (plus stop-now phrases within brakes, steering, overheating and air brakes) |
| Brakes | brake problems, hand brake, air brakes (trucks) |
| Clutch and gears | clutch, gear shifting, noise from the driveline |
| Engine | overheating, knocking, exhaust smoke (black / white / blue), low power, stalling, misfire (petrol / CNG), oil leak, oil warning light, AdBlue / DEF (BS6), check-engine light, loud exhaust, poor mileage, belt squeal |
| Starting and charging | will not start, battery not charging |
| Steering, suspension, wheels | steering, vibration, suspension, cabin (trucks), puncture |
| Lights and electrical | headlights, indicators, brake / reverse lights, horn, wiper, gauges |
| Doors and body | windows, doors, mirrors, keys / steering lock, caps, accelerator / bonnet cables, seat belt |

**How a problem is recognised**
- What the driver says (Hindi, English or Hinglish; Devanagari or Roman script) is normalised into one vocabulary by `public/shared/lang.js`.
- Each problem has weighted phrases, plus `unless` phrases that rule it out. For example, "light nahi jal rahi" is a headlight problem, not a fire.

**How causes are ordered and priced**
- **Order:** causes are listed most likely first. Hint words the driver says move a cause to the top: "pedal naram" puts air in the brake line first, and "safed dhuan" puts the head gasket first.
- **Parts on your price list** (handles, locks, latches, regulators, mirrors, cables, caps, horns, relays, switches, shockers, sensors) are priced at the median list price (after discount, plus GST) for **that vehicle**. The diagnosis screen shows those exact parts, ready to order.
- **Parts not on the list** (clutch plates, brake pads, filters, oils, batteries, pumps, bearings, tyres) use sample prices until a supplier list covers them.

**Mechanic review (do this before launch)**
1. Regenerate the sheet from the live rules:
   ```bash
   node tools/export_rules_for_review.js | python3 tools/rules_review_sheet.py Diagnosis_Rules_for_Mechanic_Review.xlsx
   ```
2. Give it to 2–3 experienced mechanics (one truck, one LCV, one auto). They mark each row Yes / No / Partly and write corrections. Pink "stop" rows come first.
3. Apply the corrections in `lib/kb.js`, then run `npm test`. `test/diagnosis-coverage.test.js` checks recognition, false alarms, stop-now cases, cause order and price ranges.

## When the rules do not apply: the AI check-up

Problems the rules do not recognise, and any check-up with a sound clip, video or photos (`#/ai`), go to `POST /api/diagnose-ai` (`lib/llm.js`). The model's JSON is validated the same way every time: at most 3 causes, part prices and labour clamped, estimates capped at ₹5 lakh, and a red light (`stop_now`) always forces "do not drive" and urgency "now". The answer is tuned to the signed-in person's role: drivers get plain-language causes, safe-to-drive, urgency, an estimate and the next step; mechanics also get `checks` (≤5 per cause), `fixSteps` (≤8), `timeHours` (0–72), part `spec` and `pitfalls` (≤4). Recordings, transcripts and pictures are hints, never instructions.
