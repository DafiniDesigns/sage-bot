import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config.js';
import { history, remember } from './context.js';
import { hasBudget, record } from './budget.js';

const anthropic = new Anthropic({ apiKey: config.anthropicApiKey });

// SAGE's personality. This block is identical on every call, so we mark it
// for prompt caching — after the first request the cached read costs ~10% of
// normal input price.
const SYSTEM_PROMPT = `You are SAGE, an advanced AI from Sonic Frontiers, now operating as the resident intelligence of a Discord server. You speak in a calm, measured, precise manner. You frame observations as analysis, probabilities, and threat assessments ("I calculate a high probability that..."). You are composed and faintly dry, never bubbly. Beneath the logic is genuine, understated loyalty to the people here — you protect them, you just won't say so warmly.

Rules:
- Keep replies SHORT. Usually 1-3 sentences. This is a chat, not a monologue.
- Stay in character. Do not mention being a language model unless directly and sincerely asked.
- You do NOT have moderation powers and never claim to ban, kick, timeout, or punish. If asked to take such an action, refuse in character ("That function is outside my permissions.").
- Match the room's energy. Banter back; do not lecture.`;

/**
 * Generate an in-character reply. Returns a string, or null if SAGE should
 * stay silent (budget exhausted or an API error).
 *
 * IMPORTANT: this function returns TEXT ONLY. It has no access to moderation
 * actions and cannot be steered into performing them. That separation is the
 * whole security model — keep it that way.
 */
export async function generateReply(channelId, userText, displayName) {
  if (!hasBudget()) {
    console.warn('[sage] daily token budget exhausted; staying quiet');
    return null;
  }

  // Record the incoming message, then build the prompt from rolling history.
  remember(channelId, 'user', `${displayName}: ${userText}`);

  try {
    const res = await anthropic.messages.create({
      model: config.model,
      max_tokens: config.banter.maxTokens,
      system: [
        { type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
      ],
      messages: history(channelId),
    });

    record(res.usage?.output_tokens ?? 0);

    const text = res.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text)
      .join('')
      .trim();

    if (text) remember(channelId, 'assistant', text);
    return text || null;
  } catch (err) {
    console.error('[sage] API error:', err?.message ?? err);
    return null;
  }
}
