import { config } from '../config.js';

// In-memory rolling history, keyed by channel ID. Resets on restart — that's
// fine for banter. If you want persistence later, back this with a tiny DB.
const channels = new Map();

/** Record a message into a channel's rolling buffer. role is 'user' | 'assistant'. */
export function remember(channelId, role, content) {
  if (!content) return;
  const buf = channels.get(channelId) ?? [];
  buf.push({ role, content });
  // Keep only the last N entries so prompts stay small and cheap.
  while (buf.length > config.banter.contextWindow) buf.shift();
  channels.set(channelId, buf);
}

/** Get the current history for a channel as Anthropic-shaped messages. */
export function history(channelId) {
  return channels.get(channelId) ?? [];
}
