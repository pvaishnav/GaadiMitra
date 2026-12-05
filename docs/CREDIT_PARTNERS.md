# Credit and EMI through a lending partner

**Decision:** Gaadi Mitra does not lend. A regulated lender (a bank or NBFC) provides the credit; the app shows the lender's offers, takes the buyer's consent and passes the application on. The lender decides, discloses, lends and collects. You carry no credit risk.

*Rules checked on 5 December 2026 against RBI's Digital Lending Directions, 2025 (8 May 2025). Provider details come from public pages and have not been confirmed with the providers: ask each for current terms. Have a lawyer review the final agreement.*

## 1. What the rules mean for this design

You would be a **Lending Service Provider (LSP)**: an agent of the lender for finding customers and supporting the application.

| RBI rule (Digital Lending Directions, 2025) | What the app does |
|---|---|
| Fees to an LSP must be paid by the lender, **never charged to the borrower by the LSP** | Gaadi Mitra adds no fee to the buyer's EMI. Any referral fee you earn comes from the lender. |
| The borrower gets a **Key Fact Statement (KFS)** with the all-in APR before signing | Every offer shows the lender's name, tenure, EMI, APR and a KFS link. |
| Each offer shown must name the lender | The sheet names the lender, and the consent text names it again. |
| Loan disbursal and repayment are **directly between borrower and lender** | The borrower repays the lender. The app never collects EMIs. |
| Borrower consent and data minimisation | Only name, mobile number, KYC status and the bill amount are shared, after a consent tick. |
| Cooling-off period after the loan | The lender's "cancelled" message undoes the payment in the app and reopens the bill. |
| Default-loss guarantees are tightly restricted | **Do not offer to cover defaults.** Any guarantee you give must be inside the lender's agreement and within RBI limits. |
| Lenders report their digital lending apps; third-party apps must not claim RBI approval | Never write "RBI approved" in the app. Say "Loan by <lender name>". |

## 2. Two kinds of credit, two kinds of partner

| Who | What they need | Product to ask for |
|---|---|---|
| **Garages and shops buying parts** | 15–30 days to pay, repeat purchases | B2B buy-now-pay-later / closed-loop channel finance: the lender pays you now, the garage repays the lender later |
| **Drivers and fleets paying a big repair bill** | Spread an engine or clutch job over 3–12 months | Consumer or commercial EMI at checkout, optionally no-cost |

**Easiest first step: switch on what Razorpay already offers.** You already use Razorpay Checkout. EMI, cardless EMI and Pay Later options appear there once enabled on your account, and Razorpay documents a B2B Checkout Financing pay-later facility for business buyers. Ask your Razorpay account manager which are live for your account, then set `CREDIT_CHECKOUT_NOTE=1`. This needs no code.

**Then add a dedicated partner** for garage credit and no-cost EMI. Start conversations with providers that run embedded B2B credit:
- **Rupifi, ePayLater, KredX Pay Later, Actyv, Finbox** (a credit-infrastructure provider that connects several lenders): all publicly describe embedded BNPL or channel finance for businesses. KredX's page, for example, says buyers need to be operating for 6+ months with a CIBIL score above 650 or be new to credit. Many of your garages may not qualify, so ask each partner for its approval rate on small garages in Chhattisgarh.
- **Banks and NBFCs directly**, through a single lender or a multi-lender stack, if you want better pricing later.

## 3. What this build already does

- **Offers** for a bill or a parts order (₹1,000 to ₹1,00,000, configurable): no-cost EMI and standard EMI, each with lender, tenure, EMI, APR and KFS link.
- **Consent** before anything is sent. The amount always comes from your own bill, not from the browser.
- **One application per bill.** A decline leaves the bill unchanged, so the buyer can still pay online or in cash.
- **When the lender pays:** the bill or order is marked paid in full, the mechanic or store is settled as for any online payment, and the payment shows as `credit_partner` with the subvention and the net amount.
- **Cooling-off or reversal:** a signed "cancelled" message undoes the payment and reopens the bill.
- **Safe repeats:** the lender's webhook is HMAC-signed and can be received twice without double counting.
- **Owner view:** EMI volume and no-cost subsidy cost on the dashboard, with applications and approvals at `/api/admin/credit`.
- **Demo:** `CREDIT_PROVIDER=sandbox` (on automatically in demo mode) uses a pretend lender. Its rates and approval rules are placeholders.

**What a real partner needs from you:** one adapter file with three pieces, `offers()`, `apply()` and a signed webhook, mapped to that partner's API (the contract is at the top of `lib/credit.js`). It is a day or two of work once you have their API documents and sandbox keys. The sandbox adapter shows the shape.

## 4. No-cost EMI: who pays for "no cost"

"No-cost" means the buyer pays only the bill, in instalments. The interest is paid to the lender **up front by someone else**, here by you, as a deduction from what the lender pays you (the subvention).

Worked example (all numbers are placeholders until a partner quotes):

| | ₹ |
|---|---|
| Parts order, buyer pays in 3 equal EMIs | 10,000 |
| Lender pays you now, after a 2.5% subvention | 9,750 |
| Your cost of "no-cost" | 250 |
| Your margin on this order (list price less 15%, less your purchase cost) | *your number* |

**Rule of thumb:** offer no-cost only when the subvention is a small share of your margin on that order. `CREDIT_MAX_SUBVENTION_PCT` (default 3%) is a hard ceiling in the code. Standard EMI costs you nothing: the buyer pays the lender's interest, and the lender may pay you a referral fee.

To keep your cost down, restrict no-cost EMI to parts orders above a threshold, to KYC-verified garages and repeat customers, and to 3-month terms.

## 5. Questions to ask every partner

1. Are you the lender or a platform for other lenders? Which regulated entities lend, and are they on RBI's list of reported digital lending apps?
2. Which products: B2B pay-later in days, EMI in months, no-cost EMI? Minimum and maximum ticket? Which tenures?
3. What do you charge the borrower (interest, processing fee, penal charges)? Show a sample Key Fact Statement.
4. What do you charge **us**: referral fee, subvention percentage, per-application fee? Who bears subvention on no-cost?
5. How do you decide? Do you use our data (jobs, ratings, KYC)? What is the approval rate for small garages and owner-drivers in Chhattisgarh?
6. Settlement: how many days until you pay us after the buyer's approval? Is the money paid to us or directly to the seller? What is the process if the loan is cancelled in the cooling-off period?
7. **Defaults and recourse:** do you require any default guarantee or first-loss cover from us? (Be very careful: RBI restricts default-loss guarantees.)
8. Collections: who collects, and how are borrowers treated? Who handles complaints and the grievance contact?
9. Integration: API documents, sandbox, webhook signature, hosted application page or embedded?
10. Data: what data you take from us and keep, and how consent and deletion work.
11. Branding: can the lender's name be shown clearly in our screens, as RBI requires?

## 6. Roll-out

1. **Week 0–2:** ask Razorpay what is live on your account; collect quotes from two or three partners using the questions above; have your lawyer review the LSP agreement.
2. **Week 2–4:** build the chosen adapter; test in the partner's sandbox; show the partner your consent screen and KFS link.
3. **Pilot:** 10–15 garages and 2–3 fleets in Raipur, no-cost EMI limited to 3-month terms on orders above a threshold.
4. **Measure:** approval rate, share of orders using credit, orders per garage before and after, subvention cost per ₹100 of credit sales, repayment problems the partner reports, and complaints.
5. **Widen** only if credit raises order value or frequency by more than it costs.
