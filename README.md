# Worth

**An assistant for your money, built for Egypt.**

Worth tracks everything you own — gold, foreign currency, real estate, vehicles, investments — converts it all to EGP using live prices, and lets you ask an AI companion questions about your own portfolio in English or Egyptian Arabic.

Solo project. React Native (Expo) + Firebase + the Claude API.

---

## Why this exists

Most net worth trackers are built for a financial life that doesn't match ours. Egyptian wealth sits in gold jewellery measured in grams and karat, in dollars held as a hedge against the pound, in an apartment, in a car. Try logging "20 grams of 21k gold" in an app built abroad — you can't, so people fall back on spreadsheets that go stale the moment gold moves.

Worth models those assets natively:

| You own | You enter | Worth computes |
|---|---|---|
| Gold jewellery | 20 grams, 21k | Live gold price × purity → EGP |
| Dollars | 3,200 USD | Live USD→EGP rate → EGP |
| An apartment | Your own valuation | EGP as entered |

---

## Features

- **Live valuation** — gold priced per gram by karat; USD, EUR, GBP, SAR, AED, KWD converted at live rates. Responses are cached (rates 1h, gold 12h) to stay inside free API tiers.
- **Worth AI** — a companion that can see your real portfolio and answers in English or Egyptian Arabic. Ask "كام فلوسي دلوقتي؟" and it answers from your actual assets.
- **Allocation breakdown** — see what share of your wealth is gold vs. property vs. cash.
- **Accounts and sync** — email/password auth, data in Firestore, live updates across devices.
- **Dark and light themes** — dark by default, because a money app shouldn't glare at you at night.
- **Undo, not confirm** — deleting an asset gives you four seconds and an Undo button instead of a "are you sure?" dialog.

---

## Architecture

```
┌──────────────────┐
│  Expo / RN app   │  screens, theme, live price fetching
└────────┬─────────┘
         │  Firebase SDK (authenticated)
         ▼
┌──────────────────┐       ┌─────────────────────┐
│    Firestore     │◄──────┤  askAI Cloud Func   │
│ users/{uid}/...  │ reads │  (europe-west1)     │
└──────────────────┘       └──────────┬──────────┘
         ▲                            │ Anthropic API key
         │ security rules:            │ (Google Secret Manager)
         │ a user touches             ▼
         │ only their own    ┌─────────────────────┐
         └───── data         │   Claude (Sonnet)   │
                             └─────────────────────┘
```

### Three decisions worth explaining

**1. The Anthropic API key never ships in the app.**
A mobile binary can be decompiled, so any key inside it is public. The key lives in Google Secret Manager and is only ever read by the `askAI` Cloud Function. The phone calls our function; our function calls Claude.

**2. The AI doesn't trust the app.**
The request from the phone carries the user's *question* and nothing else. The function reads their assets from Firestore itself, and takes the user's identity from the verified Firebase auth token rather than from the request body — so a modified client can't ask for someone else's portfolio or inflate the numbers it reasons about. The daily question limit (10/user/day) is enforced server-side for the same reason: a limit the client can edit is not a limit.

**3. No fake numbers on a money screen.**
The dashboard originally carried a "+3.2% this month" pill from the design mockup. Computing it honestly requires historical net-worth snapshots, which don't exist yet, so it was removed rather than left showing a decorative number. In a financial app, a figure on screen is an implied promise.

The AI is also constrained by design: it explains and educates, but never recommends buying or selling. Investment advice is regulated in Egypt, and an MVP has no business giving it.

---

## Tech stack

| Layer | Choice |
|---|---|
| App | React Native via Expo (SDK 57), Expo Router, TypeScript |
| Auth & database | Firebase Auth, Cloud Firestore (live `onSnapshot` subscriptions) |
| Server | Firebase Cloud Functions v2 (TypeScript, `europe-west1`) |
| AI | Anthropic Claude, proxied server-side |
| Prices | ExchangeRate-API (FX), GoldAPI (gold) |
| UI | Custom theme system, `lucide-react-native`, `react-native-svg`, gesture-handler |

---

## Running it locally

```bash
git clone https://github.com/youssefsol2006/worth.git
cd worth
npm install
cp .env.example .env     # then add your own ExchangeRate-API and GoldAPI keys
npx expo start
```

Scan the QR code with Expo Go (you'll need to be signed in to the same Expo account in the CLI and the app).

The AI feature additionally needs a Firebase project with Blaze billing, the function deployed from `functions/`, and an Anthropic key stored as a secret:

```bash
firebase functions:secrets:set ANTHROPIC_API_KEY
firebase deploy --only functions
```

---

## Project structure

```
app/              screens (Expo Router): welcome, login, signup, dashboard, add-asset, ai
services/         firebase, firestore, prices, caching, net-worth math, AI client
functions/src/    the askAI Cloud Function — rate limiting, prompt building, Claude call
constants/        colors, theme tokens, API config
contexts/         auth state, theme state
firestore.rules   per-user access rules
```

---

## Status

MVP, actively being built. Working today: auth, asset CRUD, live gold and FX valuation, allocation breakdown, Worth AI chat.

Not done yet: historical snapshots (so the chart and percentage change are still placeholders), an edit-asset screen, crypto and stocks, Arabic UI with RTL, and a production build. Deliberately out of scope: bank syncing, automated property valuation, and anything resembling investment advice.

---

Built by [Youssef Khaled](https://github.com/youssefsol2006).
