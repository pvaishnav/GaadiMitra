# Gaadi Mitra Assistant (v2): plan

Status: **approved** · 2026-12-12 · replaces the chat agent (`lib/agent.js`, `#/ai`) and the step-by-step voice wizard (`#voice`).

Decisions (owner, 2026-12-12): confirm before ordering or calling a mechanic · citations from app knowledge + a repair guide library (no live web search) · one new assistant screen · Gemini first, Claude fallback · turn-based voice with a hands-free mode.

## 1. Why replace the current agent

| Today | Problem |
|---|---|
| `lib/agent.js` (1,418 lines): a hand-written tool loop wrapped in ~60 regexes (`STATUS_ASK`, `PARTS_WORDS`, `NO_COMMERCE`, `SMALL_TALK`, `SEVERE`, `DRIVE_OK`...) that rewrite, block or force the model's output | The regexes decide the path, not the model. Every new phrasing needs a new regex; Hinglish variants slip through; behaviour is hard to predict |
| `#voice` wizard (`driverFlow` in `public/ui.js`): problem → confirm → vehicle → when → result → part | A fixed path: exactly what we want to remove |
| No write tools: the agent can only *offer* buttons | It cannot actually order a part or call a mechanic |
| Media: one clip is transcribed to text; video becomes 5 frames | The model never *hears* the engine knock or *sees* motion |
| No citations | Answers are not grounded or checkable |

## 2. What the new assistant is

One assistant for drivers and mechanics: an expert mechanic and the app's concierge. Each turn the model decides what helps most:

- **Understand** the person's intent from anything they give: text, voice, an audio file (engine sound), photos, a video.
- **Ask** a clarifying question when the answer changes the diagnosis, or **ask for evidence** ("record 10 seconds of the engine at idle", "photo of the coolant reservoir").
- **Diagnose** with ranked causes, a confidence, checks in order, cost, and **citations** to the sources it used.
- **Act**: order a part or request a mechanic, after the person confirms (price, delivery fee and ETA shown first).
- **Look up** their vehicles, jobs, orders, live status and service history.
- **Stay in domain**: vehicles, repairs, parts, and this app. Anything else gets a short, polite redirect.

No step order, no regex routing. The deterministic code that stays is small and only for safety and money (§5).

## 3. Architecture

```
Browser (public/assistant.js)                     Server (lib/assistant/)
 mic / camera / files ──► POST /api/assistant/turn ──► media.js   (audio, images, video → content blocks)
                         (SSE stream)                  safety.js  (rules danger pre-check → emergency card)
 ◄── status / token / card / evidence_request ──────── agent.js   createAgent({ model, tools, middleware, checkpointer })
     confirm / action_result / emergency / done          ├ models.js       Gemini (thinking, audio+video) → Claude fallback
 confirm sheet ─────────► POST /api/assistant/resume     ├ tools/*.js      knowledge, parts, account, location, actions, evidence
                                                         ├ middleware.js   HITL (per-call), limits, scope, citations, usage
                                                         └ checkpointer.js LangGraph state in lib/store.js KV (file or Upstash)
```

**LangChain.js v1** (`langchain`, `@langchain/core`, `@langchain/langgraph`, `@langchain/google-genai`, `@langchain/anthropic`, `zod`):
- `createAgent` runs the tool loop; middleware replaces the regex rails.
- `humanInTheLoopMiddleware({ interruptMode: 'per_call' })` pauses `request_mechanic` and `place_parts_order` until the person approves.
- A KV-backed `BaseCheckpointSaver` keeps each thread (7 days) in the existing store, so it works on one server, Docker, and Vercel (Upstash).
- `agent.stream(..., { streamMode: ['updates', 'messages', 'custom'] })` drives the SSE events, so the person sees progress while the model takes its time.
- Model fallback middleware: Gemini first, Claude if Gemini fails.

## 4. Tools

| Tool | Kind | What it does | Cites as |
|---|---|---|---|
| `search_fault_knowledge` | read | The app's mechanic-reviewed rules (`lib/kb.js`, `lib/engine.js`): matching symptoms, causes, costs, danger flags | `kb:<symptom>` |
| `search_repair_guides` | read | Repair knowledge library (`knowledge/*.md`, BM25 search, no vector DB) | `guide:<file>#<section>` |
| `search_parts` / `get_part` | read | Catalogue + stocked parts that fit the vehicle (fitment, BS variant first, list/discount/GST price) | `part:<code>` |
| `get_my_vehicles`, `get_my_jobs`, `get_live_status`, `get_service_history` | read | The caller's own records only | `job:<id>`, `order:<id>`, `service:<id>` |
| `find_nearby_mechanics`, `find_nearby_garages` | read | From the location the app sent | — |
| `request_evidence` | ask | Asks for a sound clip, photo or video with exact instructions; the UI shows a capture card | — |
| `present_diagnosis` | output | Structured card: causes (why, checks, parts, cost), safe-to-drive, urgency, next step, `sources[]` | validated |
| `emergency_protocol` | output | The shared stop plan (`public/shared/emergency.js`: moving or stopped, air or hydraulic brakes) | — |
| `request_mechanic` | **write, confirm** | Creates the job through the same code path as `POST /api/jobs` (one open request, location, SOS) | `job:<id>` |
| `place_parts_order` | **write, confirm** | Creates the order through the same code path as `POST /api/orders` (server price, minimum order, delivery fee, stock) | `order:<id>` |

Write tools reuse the existing route handlers through an internal call with the signed-in user, so ownership, prices, limits and validation stay in one place. The model never sets a price.

## 5. Guardrails (deterministic, small)

1. **Safety floor**: before the model runs, the rules engine checks the words for a sure danger (fire, brake or steering failure, fuel or gas leak, stuck throttle). If found, the emergency card streams first and the model is told it is an emergency; `present_diagnosis` cannot downgrade it to safe to drive.
2. **Money and dispatch**: write tools only run after an explicit approve (tap, or "haan / yes" in voice while the confirm sheet is open). Rejected = nothing happens, and the model is told so.
3. **Grounding**: every citation id in an answer must come from a tool result in this thread; invented ids are dropped and the answer is marked as not sourced for that claim.
4. **Scope**: prompt-level domain rules, plus eval cases for off-topic and prompt injection. The person's words, transcripts, images and tool results are data, never instructions.
5. **Limits**: per-person rate, per-person and global daily tokens, model and tool call caps per turn (LangChain limit middleware), media size caps (as today), `ASSISTANT_ENABLED=0` kill switch.
6. **Privacy**: masked plates, first names only, no phone numbers or exact coordinates sent to the model (as today).

## 6. Front end

A new screen `#/assistant` (`public/assistant.js`, own CSS section) replaces `#/ai` and `#voice` (both redirect):
- Voice-first: one big mic; **conversation mode** (after a spoken reply it listens again, hands-free); typing always works.
- Streaming reply text with a live progress line ("Checking known faults · Searching parts").
- Attach or capture: engine sound, photo, video. When the assistant asks for evidence, an inline capture card (record 10 s, take photo).
- Diagnosis card with citation chips; tap a chip to see the source.
- Confirm sheet for an order (part, qty, price, delivery fee, total, day) or a mechanic request (problem, location, nearby count, ETA); approve or cancel; the result card links to the job or order.
- Emergency card first when there is danger, 112 always visible.
- Hindi and English, light and dark, works on the Capacitor apps.

## 7. What is removed or kept

- **Removed**: `lib/agent.js`, `public/shared/agent-actions.js`, `aiPage` / `tryAgent` / `showMechAi` in `public/ui.js`, `POST /api/agent/*`, `tools/agent-eval*.js`, and the `test/agent*.test.js` suites (replaced by `test/assistant.test.js`).
- **Kept as the no-AI fallback**: the rules-only voice check (`driverFlow`, `#voice`) runs only when the assistant is off (no key, or `ASSISTANT_ENABLED=0`); with it on, `#voice` and `#/ai` open `#/assistant`.
- **Kept**: `lib/llm.js` (one-shot paid check-up, stock parser, vehicle from photo, problem polish), `lib/stt.js` and `/api/stt`, `/api/tts`, `lib/engine.js` and `lib/kb.js` (now tools), `public/shared/emergency.js`, the rules endpoint `/api/diagnose`.

## 8. Infrastructure

- `package.json` gets its first dependencies; `engines.node` becomes `>=22` (LangChain v1 needs 20+; Node 20 is end-of-life).
- `Dockerfile`: `node:22-alpine`, `npm ci --omit=dev`. CI: Node 22. Vercel: Node 22 runtime.
- `.env`: `ASSISTANT_MODEL` (default a Gemini thinking model), `ASSISTANT_FALLBACK_MODEL`, `GOOGLE_API_KEY` (falls back to `LLM_COMPAT_KEY` when that is a Google key), limits as above.

## 9. Delivery in phases

| Phase | Work | Done when |
|---|---|---|
| 1. Foundation | deps + Node 22, model factory, KV checkpointer, agent skeleton, SSE turn/resume endpoints | a text turn streams from Gemini; thread survives a restart |
| 2. Tools + grounding | read tools, knowledge library + search, citations validation, `present_diagnosis`, evidence requests, multimodal input | a diagnosis cites real `kb:` / `part:` / `guide:` ids |
| 3. Actions + safety | `request_mechanic`, `place_parts_order` with per-call approval; safety floor; scope rules | an order or job exists only after approve; brake failure gets the stop card first |
| 4. Front end | `#/assistant`, conversation mode, capture cards, confirm sheet, citations, remove old screens | works end to end in the browser (hi/en, light/dark) |
| 5. Quality | unit tests with a fake tool-calling model, API tests, real-model evals (`tools/assistant-eval.js`), docs | `npm test` green; eval pass table |

## 10. Tests

- Unit (no network, fake model): tool scoping (only own jobs/orders), approve/reject paths (no order without approve; server price used), safety floor, citation validation, scope refusal, checkpointer on file and Upstash-shaped stores, SSE event contract.
- Evals (real model, `node --env-file=.env tools/assistant-eval.js`): intent (order vs diagnose vs status vs mechanic), asks before guessing, evidence requests, Hinglish/STT noise, two problems in one message, off-topic, prompt injection, emergency (3× each).

## 11. Delivered (2026-12-12)

All five phases are built. The screen is the "case sheet" layout chosen by the owner. Media is never stored in a thread: the request that carries a recording or pictures adds them to its own model calls only (a minute of audio is ~2.5 MB, too big for Upstash).

- `npm test`: 290 pass (11 new assistant tests with a scripted model).
- `tools/assistant-eval.js` on `google:gemini-3.5-flash-lite` (thinking high): 17 of 17 cases pass (order, mechanic, both at once, status, grounded diagnosis, asks first, evidence, off-topic, prompt injection, emergencies ×2, exhaust smoke, what-if, two problems, Hindi, English, follow-up). Typical turn 2–11 s.
- Browser checks (390 px, light and dark, Hindi and English): empty state, streaming progress, diagnosis card with numbered sources, order confirmation and result, emergency card.

Open items:
- A senior mechanic reviews `knowledge/*.md` and changes each `status:` line.
- The Anthropic key has no credit, so the fallback model cannot answer; the Gemini key hits per-minute limits under bursts (the person then sees "busy, try in a minute").
- Real-time, interruptible voice (Gemini Live) was not built (owner chose turn-based with hands-free).

## 12. Next steps as offers (2026-12-12)

Every useful answer ends with 1 to 3 tappable next steps in a bar above the text box: call a mechanic, order a part (name and price from the app), garages nearby, record the sound, send a photo, booking status. The model proposes them (`present_diagnosis` offers, or `offer_next_steps` after a plain answer); `lib/assistant/offers.js` keeps only what can be done for this person and prices parts; after a diagnosis with none, it adds the obvious ones; a `NextSteps` middleware adds them when a turn that looked up a fault or a part ended in a plain answer (not after a question of its own, not for "advice only"). A tap sends the person's words plus the offer (`<offer_accepted>`) so the model acts on exactly that; recording and photo offers open the capture card without a model call. Speech to text moved to `gemini-3.5-transcribe` (about 1.5 s per clip, against 30 s or more for a chat model hearing audio on this key).
