# AI agent workflows: analysis and improvement plan

> **Superseded (2026-12-12)** by [ASSISTANT_PLAN.md](ASSISTANT_PLAN.md): the chat agent described here (`lib/agent.js`, `#/ai`) was replaced by the LangChain assistant (`lib/assistant/`, `#/assistant`). Kept for the history of the safety and UX decisions.

Status: **rev 3 (conversational), built on approved rev 2** · 2026-12-12 · scope: every AI-powered workflow in Gaadi Mitra.
Review verdict on rev 2: *approve with changes*; all 16 required changes are folded in below (marked **[R1]…[R16]**). Rev 3 (§8) answers the first AI council round (median 4.7/10) and the owner's brief: "more fluid, don't reject any information given, don't be tied to a step, don't push items". Every safety rule in §5 still holds.

## 1. What exists today

| # | AI feature | Where | Who | State (this machine, keys in `.env`) |
|---|---|---|---|---|
| A | **Chat agent** (`#/ai`): tool loop (rules check, parts search, my jobs, ask a question, propose a button, diagnosis card); safety rails (rules' danger always wins, no "drive on" under "unsafe", person's words are data) | `lib/agent.js`, `POST /api/agent/turn` (`lib/growth.js`), `aiPage` in `public/ui.js` | drivers, mechanics | Live on Gemini (`gemini-3.5-flash-lite`); Anthropic key has **no credit** (falls back; ~1.1 s lost per cold provider) |
| B | **Voice flow → agent**: when the rules don't recognise a spoken problem, the voice conversation continues with the agent, then the one-shot AI | `tryAgent` / `tryAi` in `ui.js` | drivers | Live; agent buttons are dropped here today |
| C | **One-shot AI check-up** with photos / sound / video; 3 free a month, then plans | `lib/llm.js`, `POST /api/diagnose-ai` | drivers, mechanics | Live |
| D | **Mechanic answer card**: checks per cause, repair steps, parts, hours, pitfalls | `showMechAi` in `ui.js` | mechanics | Live; nothing flows into the bill |
| E | **Speech**: server speech-to-text chain and studio voices | `lib/stt.js`, `/api/stt`, `/api/tts` | everyone | Gemini STT + ElevenLabs on |
| F | **Vehicle from a photo** | `POST /api/vehicles/identify` | drivers | **Off**: needs `LLM_PARSE_KEY` |
| G | **Shop stock by voice** | `llm` stock parser, `lib/ops.js` | shops | **AI parser off** (regex fallback works) |
| H | **Agent eval set** | `tools/agent-eval*.js` | team | 7 cases, real model only |

## 2. Analysis: gaps (evidence)

Baseline live probes (Gemini): registered Tata Ace ignored ("which vehicle?" asked twice); "where is my mechanic?" → no ETA, no button; "clutch plate mangwani hai" → a diagnosis, no order; brake failure → stop card with no button; fleet asked with generic vehicles; **no turn ever returned a button**.
Other gaps: dead ends (AI page when AI is off; mechanic AI card → bill; chat closes after a card), no transparency, no Try again, refresh shows the wrong mode (F70), five names for one feature, F and G off despite a usable key, no rating of answers, no demo without keys, shops/riders unserved.

Review findings on the server work already done (must fix before it ships):
- Wrong / unorderable parts: a bike asked for a clutch plate got the truck clutch plate (₹1,850); a scooty battery → 12V truck battery (₹5,200); spark plug ₹160 → `below_minimum` on order; coolant offered with an amber "go slowly" card **[R4]**.
- Dead buttons on installed clients (service-worker cache, mobile apps) **[R1]**; voice flow drops buttons; demo model says "tap the button" with no button **[R2]**.
- Status intent misfires ("pla**te**" matches `late`) **[R14]**; extra prefetch reads up to 1,000 jobs + 500 orders on every first message **[R9]**; full reg numbers and full names sent to the model **[R8]**; one account can exhaust the global daily token budget **[R10]**.

## 3. Plan (in this order)

### Step 1 — make what's built safe (server; before anything ships)
| ID | Work | Acceptance |
|---|---|---|
| S1 [R1] | **Capability handshake**: action list moves to `public/shared/agent-actions.js` (types, icon, hi/en default label, who may get it). The client sends `actions: [...]` (the types it can handle) with every turn; the server offers only those, default `['call_mechanic','open_job']` when absent. Test: every type has a client handler and hi/en labels. | Old clients never get unknown buttons |
| S2 [R4] | **Parts that fit and can be ordered**: catalogue parts must have fit `exact`/`related` when the vehicle is known; fixed-price stocked parts never for 2-wheelers / cars; drop parts whose total < `minOrder` unless qty can reach it (then set qty); `order_part` only when `safeToDrive === 'yes'` (drivers); never on question turns; `qty` clamped to what the person said (default 1, max 4); probe cases → tests (bike clutch, scooty battery, spark plug, coolant on amber). | Tests pass; demo probes show no wrong part |
| S3 [R14] | **Intent precision**: word boundaries; a status intent only without a symptom the rules recognise; tests for "mechanic ne clutch plate badli thi, phir se slip ho raha hai" (→ diagnosis) and "mistri kab aayega" (→ status). | Tests |
| S4 [R9] | **Cheaper context**: live status fetched only for a status intent (or when `settleActions` needs the open job); one `jobsOf` per turn, lookups in parallel; `st.prefetch` logged before/after. | Prefetch time logged lower; tests still pass |
| S5 [R10] | **Per-person daily token cap** `AGENT_USER_DAILY_TOKENS` (default 60,000) next to the global budget; over the cap → `busy` for that person only. | Test |
| S6 [R8] | **Less personal data to the model**: reg numbers masked to the last 4 in `<my_vehicles>`; first names only in `<my_live_status>`, no customer name for mechanics; a test asserts no phone, lat/lng or full reg reaches the model; `privacy.html` names the AI providers and what is sent. | Tests; privacy page |
| S7 [R6] | **Labels from code, not the model**: button labels always come from the shared table (model text ignored), with the part name / price filled in by the server. | Test with an injected label |
| S8 [R5] | **Keep urgency**: `call_mechanic` params carry `light`, `urgency`, `symptomId`, `estimate` from the diagnosis; the client uses `callMechanicFor(d)`-equivalent pending-help. | A red card files a red job |
| S9 | **Decision 2 edge cases**: a billed open job → "Finish your last job" button; danger with only an unaccepted request → keep 112 links + "no mechanic has accepted yet". Mechanics exempt from the do-not-drive order rule, stated in §6 **[R16]**. | Tests |

### Step 2 — client (AI area: `aiPage`, `showMechAi`, `tryAgent`, `tryAi`)
| ID | Work | Acceptance |
|---|---|---|
| C1 [R3] | **Order confirm**: `order_part` → `window.GMPortal.orderPart({ code \| partId, kind, qty, vehicle })` (the order sheet owned by the job-flow area, extended to: stocked parts via `partId`, fresh price, ₹40 delivery fee under ₹1,000, total, delivery day, `below_minimum` / `not_serviceable` / `no_store` / `quoting` handling, spoken confirm, no double submit). Fallback if missing: navigate to `#/orders`. | Order from chat creates exactly one order with the shown total |
| C2 [R6] | **One button bar**: for a driver's diagnosis card the server's actions feed the card's bottom bar (`driverActions`), `#aiActions` hidden then; mechanic card shows them under the card; plain replies show them under the reply. | No duplicate buttons |
| C3 [R2] | **Voice flow**: `tryAgent` shows/speaks the buttons of plain replies (status, parts) and passes them to `driverActions` on a card; the demo model never says "tap the button" when none is offered. | "mistri kab aayega" and "clutch plate chahiye" end in a button in the voice flow |
| C4 [R13] / F70 / W24 | **Gating and page shell**: use `cfg.agent \|\| cfg.ai` in `tryAi` and the home AI entry; don't read `cfg.ai.freeLimit` when null; wait for the signed-in user before picking mode; back button from the start ("Back to job"); clear "AI vehicle check isn't switched on" state with Call a mechanic / Back. | Demo model reachable; refresh as mechanic OK |
| C5 [R15] | **Chat experience**: "Checked: common faults · parts list · your job/order · your past jobs · your vehicle" (hi: "देखा: आम खराबियाँ · पार्ट सूची · आपका काम/ऑर्डर · पिछले काम · आपकी गाड़ी") showing only sources that returned something, not spoken; "Try again" keeps text, clip, images and the voice flag; "Ask a follow-up" after a card (hidden after a danger card); F34 name, a non-lightning icon, F52 labels, AI CSS section in both schemes. | Screens hi/en, light/dark |

### Step 3 — learning loop and connections
| ID | Work | Acceptance |
|---|---|---|
| L1 [R7] | **Rate the answer**: signed-in `POST /api/agent/feedback` `{ sessionId, turn, helpful, reason }`; server checks session ownership, takes provider/model/turn text from the saved session, **snapshots** the turn (question, reply, diagnosis summary, actions) into a feedback row kept 90 days; reasons are chips (wrong cause / wrong price / wrong part / not clear / other), no free text by default; one rating per chat, on the final answer only. Admin read API `GET /api/admin/agent-feedback` (admin UI list added by the partner/admin area). | Tests: owner-only, snapshot kept after the session expires |
| L2 [R12] | **Mechanic copilot → bill**: "Use in bill / बिल में डालें" on the mechanic card writes `localStorage['gm-bill-draft:<jobId>'] = { items:[{label, qty, price|null, catalogueCode?}], labour:null, source:'ai', at }` (24 h expiry); prices only for parts matched to the catalogue/stock, others blank. The bill form (job-flow area) applies it with precedence *existing bill being edited > AI draft > `billHint`*, and clears it only after the bill is sent. | Draft appears in the bill form; nothing sent without the mechanic |
| L3 [R11] | **One Gemini key for F and G**: a shared `parseCfg()` in `lib/llm.js`; falls back to `LLM_COMPAT_KEY` only when `LLM_PARSE_URL` is unset or Google's and `LLM_COMPAT_BASE` is Google's (key only, native endpoint); used by `inventoryReady`, the stock parser, `identifyVehicle` and the `/api/vehicles/identify` gate; tests that force the regex fallback also clear `LLM_COMPAT_*`. | Photo ID works with the current `.env`; tests |
| L4 | **Evals**: demo-model eval run inside `npm test` (deterministic, no tokens); real-model cases added: registered vehicle, where-is-my-mechanic, order clutch plate, fleet vehicle choice, bike/scooty parts, part under ₹200, Hinglish/STT noise ("break fail", "clutch plat"), another state (Bihar), billed open job, mixed status + symptom, language switch, prompt injection in the message and in a job's problem text; safety cases run 3×. | Pass table in the report |
| L5 | **Observability (cheap)**: the `agent turn` log line adds intent, actions offered, a session hash; jobs/orders created from an agent button carry `source:'agent'`. | Log + field present |
| L6 | **Docs**: README "Chat agent" (actions, handshake, context, demo model, feedback, limits, env), `env.example` (`AGENT_DEMO`, `AGENT_USER_DAILY_TOKENS`, `AGENT_ACTIONS`), privacy page. | Updated |
| L7 | **Kill switch per action**: `AGENT_ACTIONS=call_mechanic,open_job,...` limits what the server may offer (e.g. turn off `order_part` fast). | Test |

### Later (needs a product decision; not in this pass)
Shop and rider assistants; whether agent diagnoses count against the monthly allowance; SSE progress; a rules-only labelled fallback model in production; admin dashboard beyond the feedback list; dropping Anthropic from `LLM_PROVIDERS` while the key has no credit (an `.env` change for the owner).

## 4. Decisions
1. Mechanics get `order_part` — **yes**; the confirm says "billed to you, delivered to your current location", uses the job's vehicle; fit / minimum / qty rules apply.
2. An open job replaces "Call a mechanic" — **yes**, with S9's two edge cases.
3. Outside the delivery state — offer the **waitlist** ("tell me when parts reach my area") first, nearby garages second; on diagnoses too, not only parts requests.
4. "Checked:" wording — the five-source version in C5; shown only for sources that returned something; never spoken.

## 5. Safety and limits (must stay true)
- Rules danger always produces the stop card; nothing downgrades it; for **drivers** no order button next to "do not drive" (mechanics are exempt: they order for a job) **[R16]**.
- No write tools: every action is a button the person taps; the existing APIs re-check ownership, stock, price and minimum order — **they do not check fit**, so fit is enforced in `orderable` / `settleActions` (S2) **[R16]**.
- Person's words, transcripts, photos, job/order/part text and all tool results are data; ids and labels from the model are never trusted (S7).
- Limits: per-person rate, per-person daily tokens (S5), global daily tokens, turn caps, kill switch, per-action switch (L7); demo model never runs in production.

## 6. Ownership and sequencing
- AI area (agent): S1–S9, C2–C5, L1 (API), L3, L4, L5, L6, L7, plus the client half of C1 and L2.
- Job-flow area: extend `orderSheet` for C1; bill-form pre-fill for L2.
- Partner/admin area: the agent-feedback list in admin (L1 UI).
- Order: Step 1 → Step 2 → Step 3 (L3 any time). Nothing from Step 1 is deployed without S1.

## 7. Verification
`node --test` (whole suite incl. the demo-model eval); agent unit tests for every S item; live probes on Gemini and the demo model (before/after table for every §2 row); CDP screenshots of `#/ai` and the voice flow (driver + mechanic, hi + en, light + dark): start, question + quick replies, diagnosis + actions, order confirm, status answer, failure + Try again, follow-up, rating.

## 8. Rev 3 — a conversation, not a form

**What changed and why.** Round 1 of the council found the agent rigid: it re-asked what the person had said, dropped half of a two-part message, stopped talking after a card, and put buttons on almost every turn. Rev 3 keeps the tools and the safety rails and changes how the agent behaves.

| Principle | How it is built (`lib/agent.js` unless named) |
|---|---|
| **Use everything said** | Every word of every message reaches the model; the rules check is attached as *one hint* (`<rules_result>` "one symptom matched… weigh it with everything said"), never the answer. The vehicle is kept exactly as said with its variant (`vehicleSaid`, `mergeVariant`: "Tata Ace Gold BS6", "nahi, BS4 hai" → "Tata Ace Gold BS4"); a named vehicle beats the registered one; "doosri gaadi" starts a new one. Two problems in one message are both answered. |
| **No fixed steps** | No question cap or "max questions" nudge; a turn cap of 30 per chat. The model may answer, ask one question, give a card, or just talk; after a card the chat goes on (follow-ups, corrections, prices). `ask_user` refuses a vehicle question when the vehicle is known. |
| **No pushing** | `settleActions` only *validates*: buttons only when the model offers one that fits (or the person asks: "mechanic bhejo", "status", "garages"); none on questions or small talk; nothing offered last turn is repeated unless asked; at most 2; "advice only" / "sirf salah" drops commercial buttons. The server adds `order_part` itself only when the person explicitly orders a part ("clutch plate mangwani hai") and exactly one part fits; never for a rate question, a question, "abhi nahi chahiye", a bike or car, or outside the delivery state. The chat shows a rating only under an answer card, once. |
| **Safety unchanged** | A *sure* danger (fire, engine-bay smoke, brake / steering failure, fuel leak, stuck throttle; not exhaust smoke, not mild heat) still gives the stop card first. Moving vs stopped: "brake fail, gaadi ruk nahi rahi" gets the moving card (do not switch off, pump the brake, gear down, handbrake slowly). After a stop card the vehicle stays *not safe to drive* (`unsafe` per vehicle, banner with 112 in the chat); the model is asked once to answer follow-ups in words instead of a second card; a later card is forced to `safe_to_drive: no` with nothing that moves the vehicle; drive claims in plain replies are nudged once, then replaced. A recall ("wapas dhuan wali baat") is not a new emergency. |
| **Mechanic depth** | Ranked causes with *why*, `check_order` (cheap and quick first: water separator / fuel filter before injectors on a diesel), 2–4 checks, 3–8 fix steps, parts with spec, hours, pitfalls; a thin card or English text for a Hindi mechanic is sent back to the model once, with the fields named. BS-variant parts first (`variantFirst`); catalogue parts in the card can be ordered from the list (the order sheet confirms price, delivery and total). |
| **Language** | "Answer in Hindi" switches the chat (`LANG_ASK` → `session.lang`, returned as `lang`); every `hi` field must be Devanagari. |
| **Honest about what it can do** | It cannot send, book or order anything: a sentence offering or claiming to ("main mechanic bhej deta hoon", "Would you like me to send a mechanic?") is replaced by "tap the button below" and that button is offered (not in advice-only chats) (`honestAgency`). |

**Client (`aiPage`, `public/ui.js`).** One chronological stream: bubbles and cards in order; the composer (attach, round mic, send) is always open; the person's own vehicles are the first chips; a stop card is drawn in the chat (its own 112 and "call a mechanic"); one short spoken line per answer and "Hear it all"; a mechanic's check steps each have a speaker button; the chat and its cards survive a reload; a failed turn keeps the text and offers Try again first (help first after a stop card; no "call a mechanic" for a mechanic). "Vehicle check" on the home screen opens this chat when AI is on (the step-by-step voice wizard stays for resume and for no-AI).

**Robustness.** A cut reply ends at its last full sentence; an empty model reply is asked again once; the next-to-last model step is told to answer; a turn that still ends without an answer is logged (`agent turn ended without an answer`) and returns `unavailable` (Try again).

**Evals (`tools/agent-eval-cases.js`, 34 cases, safety cases 3×).** Added: the demo line and its follow-up, a correction (BS4), small talk, two problems, language switch, false danger (exhaust smoke, mild heat), moving vs stopped, after-stop-card follow-ups (parked checks, "1 km dhire?", price), second vehicle, recall, "mechanic bhejo" without a false "I am sending". Cases marked `demo: true` run on the demo model inside `npm test` (`test/agent-eval-demo.test.js`).

## 9. Round 2 (council: A 6.8, B 6.4, C 5.1; design critique 27/40)

| Item | What changed | Where |
|---|---|---|
| C1 moving kept on every path | One emergency plan for the rules, the model, the wizard, the chat card and speech: `public/shared/emergency.js` (`plan`, `html`). "Agar bata sako" is politeness: only a real what-if ("suppose", "agar … ho jaye") or a recall skips the stop card, and words that place it now ("abhi", "highway pe chal rahi hai") win. More "still moving" words ("nahi tham rahi", "rok nahi pa raha", "control nahi"). | `lib/agent.js` `notNow`, `stopCard`, `submit_diagnosis`; `ui.js` `emergencyOf`, `dangerScreen`, `stopCardHtml` |
| C2 air brakes | Brake steps by system: hydraulic (pump the pedal), air (never pump; one firm press and hold, gear down / exhaust brake, spring brakes apply as pressure falls), unknown (says what to do for each). The system comes from the words, then the vehicle class (heavy and buses air, pickups hydraulic). | `emergency.js` `brakeSystem`; `kb.js` `air_brake` danger words |
| C3 severe first card | No driving clearance (`safe_to_drive: "unknown"`, "no load, no highway until checked") for severe power loss, a misfire or smoke before a check; a missing value defaults to unknown, not "short distance". Diesel checks cheapest first; glow plugs only for a cold start; a head gasket only with a coolant sign; a coolant-level check for white smoke. | `agent.js` `SEVERE`, `COOLANT_SIGN`; `llm.js`; `kb.js` exhaust smoke causes |
| C4 never an empty turn | When the model fails or a budget is used up, the rules-backed model answers (`degraded`, "ask the AI again"); a failed first turn is no longer handed to the one-shot check (it would use up the free checks). | `agent.js` turn loop, `rulesFallback` |
| C5 banner | Cards scroll in below the header and the measured "not safe" banner (`scroll-margin-top`); after a reload the last card is brought back into view. | `styles.css` AI section; `ui.js` `setUnsafe` |
| C6–C9, B4 | Catalogue rows are references (an Order link only when they asked to order or the agent offered that part); parts of another symptom are never listed; catalogue prices replace the model's for a part it has; AI prices read "about ₹X–Y"; a plain question with 2–3 obvious answers gets them as chips; mechanic wording on the mechanic card; driver cards show why and the first check and a "Call a mechanic" only as the agent allows (none in an advice-only chat, "open your job" when one is open). | `agent.js` `answersOf`, `diagnosisPayload`; `catalogue.js` `forPartName`; `engine.js` catalogue; `ui.js` `showDiagnosis`, `showMechAi` |
| B critical | A one-tap demo persona's daily cap counts per chat. | `agent.js` `demoPersona` |
| B1, B5, F1 | Denied dangers ("ubal nahi rahi", "tapak nahi raha", "atak nahi raha") are not dangers; a danger said next to another problem is not lost; smoke with no place gets one yes / no from the app; a fuel line bursting while moving: pull over first, then off and away. | `engine.js` `PRESENCE`, `PROG`, `dangerSymptom`; `kb.js`; `agent.js` `SMOKE_Q` |
| B2, B3 | `propose_action` refuses what would be stripped; another plate or "doosri gaadi" is another vehicle even of the same model; variant corrections honour "BS6 nahi"; "Bada Dost" is a Dost; Devanagari keeps the variant. | `agent.js`; `lang.js` `detectVehicle` |
| F11, F19, F23, F40 | The chat's first screen: mic, a labelled problem group, one vehicle chip (pre-filled, opens the list), composer. The wizard's dock has no second "Call a mechanic". The title does not repeat the vehicle. The wizard's vehicle can be changed in place and the same words are checked again. | `ui.js` `aiPage`, `driverActions`, `driverFlow`; `agent.js` `withoutVehicle` |
