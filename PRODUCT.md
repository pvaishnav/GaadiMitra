# Product

<!-- impeccable:product-schema 1 -->

## Platform

web (also wrapped as Android and iOS apps with Capacitor: `mobile/`)

## Users

- **Drivers and owner-drivers of commercial vehicles** (Tata Ace, pickups, trucks, auto-rickshaws) and fleet owners, often at the roadside: outdoors, noisy, one hand free, mid-range Android phones. Some prefer listening to reading; others read Hindi comfortably. Both must work well.
- **Independent mechanics and garage owners**, at the vehicle with dirty hands, who need technical depth (checks, readings, repair steps, parts).
- Confirmed by the owner (2026-12-12): drivers and mechanics are equally important for the assistant; drivers' preference between listening and reading is mixed.

## Product Purpose

Gaadi Mitra gets a stuck commercial vehicle moving again: diagnose the problem, estimate the cost, get a nearby mechanic to come (with live tracking), order the right part, and pay. The assistant is the front door: one conversation that understands what the person needs and does it, with their confirmation for anything that costs money or sends someone.

## Positioning

A mechanic-grade assistant in Hindi, Hinglish and English that hears engine sounds and sees photos, grounds its answers in the app's reviewed rules, repair guides and the real parts catalogue with prices, and can actually dispatch a mechanic or order a fitting part in the same conversation.

## Operating Context

- Voice in and out: server speech-to-text (Wispr Flow, OpenAI, Gemini) with the browser's recogniser as fallback; replies are spoken by the phone's voice or a studio voice.
- Parts delivery only in Chhattisgarh for now; mechanics wherever they are online.
- Emergencies (brake failure, fire, fuel or gas leak) must show first steps and 112 at once.

## Capabilities and Constraints

- Two languages in the UI (Hindi in Devanagari, English); people also type Hinglish in Roman letters.
- Strict CSP (no inline scripts, no remote scripts except Maps and Razorpay), installable offline shell, light and dark themes.
- Ordering and mechanic requests always need the person's explicit approval.

## Brand Commitments

- Name: Gaadi Mitra · गाड़ी मित्र. Keep the app's existing look (colours, fonts Poppins and Noto Sans Devanagari, cards) for the assistant: confirmed by the owner, 2026-12-12.

## Evidence on Hand

- Parts catalogue (3,819 parts) and supplier price list (Oct 2026), rule set of 44 problems, repair guides in `knowledge/` (drafts awaiting mechanic review). No testimonials or usage numbers in the repo: do not invent them.

## Product Principles

- Safety before anything else; never tell someone to drive a vehicle that is not safe.
- Nothing that costs money or sends a person happens without a clear yes.
- Say where an answer comes from.
