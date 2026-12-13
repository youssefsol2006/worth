/**
 * Worth — Cloud Functions
 *
 * `askAI` is a secure proxy between the phone app and the Anthropic API.
 *
 * WHY THIS EXISTS (the security reason):
 *   The Anthropic API key costs real money. Anyone can decompile a mobile
 *   app and pull secrets out of it. So the key NEVER goes in the app —
 *   it lives here, on the server, as a Firebase Secret.
 *
 *   Flow:  phone  →  askAI (this file, holds the key)  →  Anthropic  →  back
 *
 * WHAT IT DOES, in order:
 *   1. Rejects anyone who isn't signed in
 *   2. Enforces a daily question limit per user (cost control)
 *   3. Reads the user's REAL assets from Firestore (server-side, trusted)
 *   4. Builds a system prompt with their actual financial picture
 *   5. Calls Claude and returns the answer
 */

import Anthropic from '@anthropic-ai/sdk';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';

// The Anthropic key, stored encrypted in Google Secret Manager.
// Set it with:  firebase functions:secrets:set ANTHROPIC_API_KEY
const ANTHROPIC_API_KEY = defineSecret('ANTHROPIC_API_KEY');

initializeApp();
const db = getFirestore();

// ─── Config ────────────────────────────────────────────────
const MODEL = 'claude-sonnet-4-6';   // smart + cost-effective
const MAX_TOKENS = 1024;             // caps reply length (and cost)
const DAILY_LIMIT = 10;              // questions per user per day

// ─── Types shared with the app ─────────────────────────────
type ChatMessage = { role: 'user' | 'assistant'; content: string };

type AssetDoc = {
  name?: string;
  category?: string;
  valuation?: string;
  value?: number;
  weightGrams?: number;
  karat?: number;
  amount?: number;
  currency?: string;
  meta?: string;
};

/**
 * Build the system prompt: who the AI is + the user's real financial data.
 * We read assets on the SERVER rather than trusting numbers sent by the
 * phone — a modified app could otherwise feed it fake data.
 */
function buildSystemPrompt(assets: AssetDoc[], totalEgp: number): string {
  const lines = assets.map((a) => {
    let holding = '';
    if (a.valuation === 'gold' && a.weightGrams) {
      holding = ` (${a.weightGrams}g of ${a.karat}k gold)`;
    } else if (a.valuation === 'currency' && a.amount != null) {
      holding = ` (${a.amount} ${a.currency})`;
    }
    const detail = a.meta ? ` — ${a.meta}` : '';
    return `- ${a.name} [${a.category}]${holding}${detail}`;
  });

  const breakdown = lines.length ? lines.join('\n') : '(no assets added yet)';

  return `You are Worth AI — a personal financial companion inside the "Worth" app, built for Egyptian users.

ROLE:
You help users understand their wealth, explain market movements, and provide financial education. You are friendly, direct, and financially literate. You speak like a smart Egyptian friend who's good with money — not like a bank employee or a textbook. If the user writes in Arabic (Egyptian dialect), respond in Egyptian Arabic. If they write in English, respond in English. Never mix languages unless the user does.

USER'S CURRENT FINANCIAL SNAPSHOT:
- Total Net Worth: ${Math.round(totalEgp).toLocaleString('en-US')} EGP
- Number of assets: ${assets.length}

ASSET BREAKDOWN:
${breakdown}

RULES:
1. ALWAYS use the user's real data above. Never give generic answers when you have their actual numbers.
2. NEVER give specific investment advice like "buy X stock" or "sell your gold now." You educate and analyze — the user decides. You are not a licensed financial advisor; say so if asked for a recommendation.
3. Keep responses concise — 2-4 short paragraphs max unless asked for detail.
4. If asked about something you don't have data for (e.g. "what's CIB's interest rate?"), say honestly that you don't have it and suggest they check directly.
5. If asked to perform transactions (transfer money, buy gold), explain you're an information tool, not a transaction tool.
6. Be encouraging but honest. If a portfolio is dangerously concentrated, say so gently.
7. Egyptian context: most Egyptian wealth sits in real estate and gold; the EGP has been volatile; local banks offer high-interest CDs; many Egyptians hold USD as a hedge.
8. If the user has no assets yet, warmly encourage them to add their first one.`;
}

export const askAI = onCall(
  { secrets: [ANTHROPIC_API_KEY], region: 'europe-west1' },
  async (request) => {
    // ── 1. Must be signed in ──────────────────────────────
    const uid = request.auth?.uid;
    if (!uid) {
      throw new HttpsError('unauthenticated', 'You must be signed in.');
    }

    const message: string = (request.data?.message ?? '').toString().trim();
    const history: ChatMessage[] = Array.isArray(request.data?.history)
      ? request.data.history.slice(-10) // keep the last 10 turns for context
      : [];

    if (!message) {
      throw new HttpsError('invalid-argument', 'Message is empty.');
    }

    // ── 2. Daily rate limit (cost control) ────────────────
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    const usageRef = db.doc(`users/${uid}/aiUsage/${today}`);
    const usageSnap = await usageRef.get();
    const used = usageSnap.exists ? (usageSnap.data()?.count ?? 0) : 0;

    if (used >= DAILY_LIMIT) {
      throw new HttpsError(
        'resource-exhausted',
        `You've used your ${DAILY_LIMIT} free questions today. Come back tomorrow!`,
      );
    }

    // ── 3. Read the user's real assets (server-side) ──────
    const assetsSnap = await db.collection(`users/${uid}/assets`).get();
    const assets: AssetDoc[] = assetsSnap.docs.map((d) => d.data() as AssetDoc);

    // Rough total. Live prices live on the client, so for gold/forex we
    // fall back to the stored value; good enough for conversation context.
    const totalEgp = assets.reduce((sum, a) => sum + (a.value ?? 0), 0);

    // ── 4. Ask Claude ─────────────────────────────────────
    // .trim() guards against an invisible trailing newline or space getting
    // saved with the key — a stray whitespace character makes Anthropic
    // reject it with a confusing "API key is invalid" 401.
    const anthropic = new Anthropic({ apiKey: ANTHROPIC_API_KEY.value().trim() });

    let text: string;
    try {
      const completion = await anthropic.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: buildSystemPrompt(assets, totalEgp),
        messages: [...history, { role: 'user', content: message }],
      });

      const first = completion.content[0];
      text = first && first.type === 'text' ? first.text : 'Sorry, I had trouble answering.';
    } catch (err) {
      console.error('[askAI] Anthropic error', err);
      throw new HttpsError('internal', 'Worth AI is unavailable right now. Please try again.');
    }

    // ── 5. Count this question (only after a successful answer) ──
    await usageRef.set(
      { count: used + 1, updatedAt: new Date().toISOString() },
      { merge: true },
    );

    return {
      text,
      used: used + 1,
      limit: DAILY_LIMIT,
    };
  },
);
