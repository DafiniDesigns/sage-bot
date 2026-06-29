import { config } from '../config.js';

// Per-user cooldown timestamps.
const lastReply = new Map();

/**
 * Decide whether SAGE should respond to a message at all.
 * Returns { respond: boolean, reason: string }.
 *
 * She responds when:
 *   - the message is NOT from a bot (prevents loops), AND
 *   - she is @mentioned, OR it's in the designated banter channel, AND
 *   - the author isn't on cooldown.
 */
export function shouldRespond(message, clientUser) {
  if (message.author.bot) return { respond: false, reason: 'author is a bot' };
  if (!message.content?.trim()) return { respond: false, reason: 'empty content' };

  const mentioned = message.mentions.has(clientUser);
  const inBanterChannel =
    config.banter.channelId && message.channelId === config.banter.channelId;

  if (!mentioned && !inBanterChannel) {
    return { respond: false, reason: 'not addressed' };
  }

  const now = Date.now();
  const last = lastReply.get(message.author.id) ?? 0;
  const waitMs = config.banter.cooldownSeconds * 1000;
  if (now - last < waitMs) return { respond: false, reason: 'cooldown' };

  return { respond: true, reason: 'ok' };
}

/** Call after a successful reply to start the author's cooldown. */
export function markReplied(userId) {
  lastReply.set(userId, Date.now());
}

/** Strip the bot mention out of the text so SAGE doesn't see "@SAGE" noise. */
export function cleanContent(message, clientUser) {
  return message.content
    .replaceAll(`<@${clientUser.id}>`, '')
    .replaceAll(`<@!${clientUser.id}>`, '')
    .trim();
}
