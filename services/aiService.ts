/**
 * Worth — AI Service
 *
 * The app's only doorway to Worth AI. It calls our own `askAI` Cloud
 * Function — never the Anthropic API directly, because the API key lives
 * server-side and must never ship inside the app.
 *
 *   this file  →  askAI Cloud Function  →  Anthropic  →  back
 *
 * httpsCallable automatically attaches the signed-in user's Firebase ID
 * token, which is how the function knows who's asking (and whose assets
 * to read). We never send the user's financial data from here — the
 * function reads it from Firestore itself, so it can't be faked.
 */

import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';

export type ChatMessage = { role: 'user' | 'assistant'; content: string };

type AskAIResponse = {
  text: string;
  used: number;   // questions used today
  limit: number;  // daily allowance
};

const callAskAI = httpsCallable<
  { message: string; history: ChatMessage[] },
  AskAIResponse
>(functions, 'askAI');

/** Thrown when the user hits their daily question limit. */
export class DailyLimitError extends Error {}

/**
 * TEMPORARY DEBUG SWITCH — turn back to `false` before real users see the app.
 *
 * When true, the chat screen shows the RAW error code coming back from the
 * server instead of a friendly message. Real users should never see this
 * (it's meaningless to them), but while we're hunting a bug it saves us
 * from having to dig through server logs.
 */
const SHOW_RAW_ERRORS = true;

/**
 * Ask Worth AI a question.
 * @param message  what the user typed
 * @param history  previous turns (so the AI remembers the conversation)
 */
export async function askWorthAI(
  message: string,
  history: ChatMessage[],
): Promise<AskAIResponse> {
  try {
    const result = await callAskAI({ message, history });
    return result.data;
  } catch (err: any) {
    // Firebase wraps our HttpsError codes; surface the useful ones.
    if (err?.code === 'functions/resource-exhausted') {
      throw new DailyLimitError(err.message);
    }
    if (err?.code === 'functions/unauthenticated') {
      throw new Error('Please log in again.');
    }
    // Log the full error object to the Metro terminal on the laptop.
    console.warn('[askWorthAI] code:', err?.code, '| message:', err?.message, err);

    if (SHOW_RAW_ERRORS) {
      // Show the real code on screen so we can diagnose from the phone.
      throw new Error(
        `[debug] ${err?.code ?? 'no-code'} — ${err?.message ?? String(err)}`,
      );
    }

    throw new Error("Worth AI couldn't answer right now. Please try again.");
  }
}

/** Starter prompts shown when the chat is empty. */
export const STARTER_PROMPTS = [
  'How much am I worth right now?',
  'Am I too concentrated in one asset?',
  'كام فلوسي دلوقتي؟',
  'What percentage of my wealth is in gold?',
];
