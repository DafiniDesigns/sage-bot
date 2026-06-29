// Custom emoji in text form: <:name:id> or <a:name:id> (animated).
const CUSTOM = /^<(a?):(\w+):(\d+)>$/;

/**
 * Parse an emoji from a slash-command string option into a normalised shape.
 * - key: the stable identifier we store (custom emoji ID, or the unicode char)
 * - reactable: what to pass to message.react()
 * - display: how to show it back to the user
 */
export function parseEmoji(input) {
  const raw = input.trim();
  const m = raw.match(CUSTOM);
  if (m) {
    const [, animated, name, id] = m;
    return { key: id, reactable: id, display: `<${animated}:${name}:${id}>`, custom: true };
  }
  return { key: raw, reactable: raw, display: raw, custom: false };
}

/** Build the same stable key from a received reaction's emoji object. */
export function emojiKey(emoji) {
  return emoji.id ?? emoji.name;
}
