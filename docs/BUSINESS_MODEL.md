# Revenue, incentives and keeping work on the app

All numbers below are **starting values you can change** with environment variables. Validate them with 20 to 30 real garages before treating them as final.

## 1. Where the money comes from

| Stream | How it works | Setting |
|---|---|---|
| **Parts margin** | Garages and drivers buy from the warehouse first, at list price less 15%, plus GST. | `PRICE_DISCOUNT_PCT` |
| **Platform fee on repairs** | A percentage of each repair bill, on labour and on parts the mechanic supplies. **Parts bought through the app carry no fee**, because you already earn on them. | `FEE_BASE_PCT` (12%) |
| **AI check-up plans** | 3 free AI check-ups a month; monthly ₹99 (20), quarterly ₹249 (70), yearly ₹799 (300). | `AI_FREE_PER_MONTH`, `PLANS_JSON` |
| **Store partner margin** | Out-of-town stores restock from the warehouse at wholesale. | none yet |

**AI plan economics.** Cost per check-up = what the model provider charges for about 1,500 output tokens plus the prompt. Look it up on your provider's pricing page, then check that the price per check-up in each plan (₹5, ₹3.6 and ₹2.7 for the sample plans) is comfortably above it. Cached answers cost nothing but still use a customer's quota. If the cost is too high, switch `LLM_PROVIDERS` to an open-source model first and keep Opus as the fallback.

## 2. The mechanic fee, and how it falls

| Situation | Fee |
|---|---|
| A customer the mechanic **brought onto the app** | **3%** (`FEE_OWN_PCT`) |
| Any other customer | **12%**, minus the discounts below, never under 3% |

Discounts for platform-sourced customers:

| Action | Fee reduction |
|---|---|
| KYC verified | −2 |
| Profile complete (name, skills, location, garage type) | −1 |
| 1–2 / 3–5 / 6+ KYC-verified referrals | −1 / −2 / −3 |
| 5+ / 15+ customers onboarded | −1 / −2 |
| Rating 4.5+ with 10+ reviews | −1 |

**Referral rewards (tiered, same for mechanics, shops and riders).** Paid when the person you referred has their KYC verified, by DigiLocker or by manual review:

| Your Nth verified referral | 1–10 | 11–20 | 21–30 | … | 91–100 | 101+ |
|---|---|---|---|---|---|---|
| Reward | ₹50 (1.0x) | ₹55 (1.1x) | ₹60 (1.2x) | +₹5 per 10 | ₹95 (1.9x) | ₹100 flat |

The referrer chooses how to take it: **cash** (wallet bonus, paid out with settlements), **app credits** (not withdrawable, buy AI check-up plans), or **free AI check-ups** (₹10 each, so ₹50 = 5 check-ups; any remainder stays as credits). Settings: `REF_BONUS_RS`, `REF_BONUS_MAX_RS`, `CHECKUP_CREDIT_RS`.

**Cash bonuses (wallet).**
- **₹50** when a customer you onboarded signs in, and pays a bill of ₹300 or more that the customer made or confirmed.

A mechanic who does everything right pays about 3% on their own customers and 4–5% on app-sourced work. A mechanic who does nothing pays 12%.

**Settlement.** Online payments go to you. The balance owed to a mechanic is: online collections + bonuses − all platform fees − payouts already made. Cash jobs still carry a fee, so the balance can be negative, and the Money tab in the admin screen shows it. The admin marks each payout with a bank reference.

## 3. Reducing number swapping

Number swapping happens when the app finds the customer and then the mechanic takes the relationship offline. People rarely cheat for fun: they do it to save the fee, or because the app gives them nothing in return. The plan removes both reasons.

**Make staying on the app cheaper for the mechanic**
1. **Onboard the customer.** Once a mechanic brings a customer onto the app, every later job with that customer costs 3%, which is less than the cost of taking cash off-app and losing the rating, warranty and bonuses. This is the main lever and it is built.
2. **Bill walk-ins in the app.** "Add your own customer" creates the account and starts a bill in one step, so repeat customers are never a lead the platform has to be paid for.
3. **Reputation counts.** App score (KYC, completed jobs, referrals, onboarded customers) is half of the overall rating, and it only grows through jobs done on the app.
4. **Referral and onboarding bonuses** are paid only for real, verified people, and the onboarding bonus needs a payment the customer made or confirmed, so fake customers earn nothing.

**Make staying on the app better for the customer**
5. **Warranty** (`WARRANTY_DAYS`, default 15) only on jobs billed and paid in the app.
6. **Service history, itemised GST-ready bills and reminders** live on the customer's account.
7. **Verified, rated mechanics.** Ratings exist only for completed in-app jobs.
8. **Add next, not built yet:** loyalty cashback in the customer wallet on parts orders, and priority dispatch to a customer's usual mechanic.

**Make leaking harder and visible (suggested next steps)**
9. **Masked calling.** Route calls through a virtual number (Exotel, Knowlarity or Twilio) so the real number is never shown. This needs a telephony account; today phone numbers are visible during an active job, as in most local-service apps.
10. **Leakage signals for the admin:** a mechanic who often accepts a job and cancels it, a high share of cash payments, or the same customer asking for the same mechanic again with no job in between. Treat these as prompts for a conversation, not as proof.
11. **Contract terms:** put the off-app dealing rule in the mechanic agreement, with a clear consequence (fee at the base rate, then removal).

## 4. Ratings for every persona

**Overall rating = a blend of the app score and the stars from other people.** The more reviews a person has, the more the stars count (weight 20% with none, up to 70% with 20 or more). A brand-new mechanic leans on their app score instead of being stuck with no rating.

| Persona | App score (100 points) is built from |
|---|---|
| **Mechanic** | KYC 25 · profile 10 · jobs completed 20 · reliability (completed vs cancelled) 15 · referrals 15 · customers onboarded 15 |
| **Parts store** | KYC 25 · profile 10 · orders fulfilled 25 · acceptance (accepted vs passed or timed out) 25 · referrals 15 |
| **Rider** | KYC 30 · profile 10 · deliveries 35 · reliability 10 · referrals 15 |
| **Customer** | profile 20 · paid jobs 25 · payment reliability 35 · referrals 20 |

**Tiers:** Bronze under 35, Silver 35–59, Gold 60–79, Platinum 80+. Gold and Platinum need verified KYC (for mechanics, stores and riders). Tiers show as badges next to a person's name on jobs, and the overall score is on every public profile.

## 5. KYC

Mechanics, stores and riders choose one of two ways:

- **DigiLocker (instant, recommended).** The user signs in to DigiLocker and consents; we read their eAadhaar through the API Setu partner API (OAuth2 with PKCE) and mark them verified with no human step. We keep only the name, date of birth and **last 4 digits** of the Aadhaar number; the access token is used once and never stored. One DigiLocker account can verify only one app account. Needs partner registration (`DIGILOCKER_*` settings).
- **Upload an ID photo for manual review.** Aadhaar, PAN, driving licence or voter ID (front, optional back; JPG, PNG, WebP or PDF up to 2 MB, photos are downscaled on the phone), plus the last 4 characters, legal name, address and business name. Photos are stored privately (never served publicly), shown only to admins in the KYC tab, and **deleted as soon as the admin verifies or rejects**; only masked metadata is kept.

## 6. What to watch in the first 60 days

| Measure | Why |
|---|---|
| Share of repairs billed in the app vs total jobs a mechanic reports | the leakage rate |
| Customers onboarded per mechanic, and how many return within 30 days | whether the 3% lever works |
| KYC-verified share of active mechanics | trust and fee discounts |
| AI check-ups used per person, free-to-paid conversion, model cost per check-up | whether plans make money |
| Average fee percentage actually collected | your real take rate |
