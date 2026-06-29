import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

// Panel shape (v2):
//   { [messageId]: { channelId, exclusive, roles: { [emojiKey]: roleId } } }
const FILE = 'data/reactionRoles.json';
let data = {};

function save() {
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(data, null, 2));
}

// v1 panels were a flat { [emojiKey]: roleId } map. Wrap them in the v2 shape.
function migrate() {
  let changed = false;
  for (const [mid, val] of Object.entries(data)) {
    if (val && typeof val === 'object' && !('roles' in val)) {
      data[mid] = { channelId: null, exclusive: false, roles: { ...val } };
      changed = true;
    }
  }
  if (changed) {
    save();
    console.log('[reactionrole] migrated existing panels to v2 settings format');
  }
}

(function load() {
  if (existsSync(FILE)) {
    try {
      data = JSON.parse(readFileSync(FILE, 'utf8'));
    } catch {
      console.warn('[reactionrole] reactionRoles.json was unreadable; starting fresh');
      data = {};
    }
  }
  migrate();
})();

export const store = {
  get: (messageId) => data[messageId] ?? null,

  setMapping(messageId, channelId, emojiKey, roleId) {
    const panel = data[messageId] ?? { channelId, exclusive: false, roles: {} };
    if (channelId) panel.channelId = channelId;
    panel.roles[emojiKey] = roleId;
    data[messageId] = panel;
    save();
  },

  removeMapping(messageId, emojiKey) {
    const panel = data[messageId];
    if (!panel) return;
    delete panel.roles[emojiKey];
    // Drop the whole panel once it has no roles left.
    if (Object.keys(panel.roles).length === 0) delete data[messageId];
    save();
  },

  setExclusive(messageId, value) {
    const panel = data[messageId];
    if (!panel) return false;
    panel.exclusive = value;
    save();
    return true;
  },

  all: () => data,
};
