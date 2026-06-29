import { store } from './store.js';
import { emojiKey } from './emoji.js';

// Reactions on messages the bot didn't cache (i.e. almost everything after a
// restart) arrive as partials. We must fetch them before reading properties,
// or reaction roles silently do nothing.
async function resolve(reaction) {
  if (reaction.partial) {
    try { await reaction.fetch(); } catch { return false; }
  }
  if (reaction.message.partial) {
    try { await reaction.message.fetch(); } catch { return false; }
  }
  return true;
}

export async function handleReactionAdd(reaction, user) {
  if (user.bot) return; // ignore the bot's own seed reactions, and other bots
  if (!(await resolve(reaction))) return;

  const { message } = reaction;
  if (!message.guild) return;

  const panel = store.get(message.id);
  if (!panel) return; // not a reaction-role panel — leave it alone

  const key = emojiKey(reaction.emoji);
  const roleId = panel.roles[key];

  // Disallowed emoji on a panel message: strip it to keep the panel clean.
  // (Requires the Manage Messages permission.)
  if (!roleId) {
    await reaction.users.remove(user.id).catch(() => {});
    return;
  }

  const member = await message.guild.members.fetch(user.id).catch(() => null);
  if (!member) return;
  await member.roles.add(roleId).catch((e) =>
    console.error('[reactionrole] role add failed:', e.message),
  );

  // Exclusive panel: a user may hold only one role from it at a time. Remove
  // their other reactions on this message; each removal fires reaction-remove,
  // which drops the corresponding role.
  if (panel.exclusive) {
    for (const r of message.reactions.cache.values()) {
      const otherKey = emojiKey(r.emoji);
      if (otherKey === key) continue; // keep the one they just picked
      if (!(otherKey in panel.roles)) continue; // ignore non-panel reactions
      try { await r.users.fetch(); } catch { continue; }
      if (r.users.cache.has(user.id)) {
        await r.users.remove(user.id).catch(() => {});
      }
    }
  }
}

export async function handleReactionRemove(reaction, user) {
  if (user.bot) return;
  if (!(await resolve(reaction))) return;

  const { message } = reaction;
  if (!message.guild) return;

  const panel = store.get(message.id);
  if (!panel) return;

  const key = emojiKey(reaction.emoji);
  const roleId = panel.roles[key];
  if (!roleId) return; // a stripped/foreign emoji being removed — ignore

  const member = await message.guild.members.fetch(user.id).catch(() => null);
  if (!member) return;
  await member.roles.remove(roleId).catch((e) =>
    console.error('[reactionrole] role remove failed:', e.message),
  );
}
