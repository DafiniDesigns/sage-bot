import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
} from 'discord.js';
import { config } from '../config.js';
import { store } from '../reactions/store.js';
import { parseEmoji } from '../reactions/emoji.js';

const MSG_LINK = /\/channels\/\d+\/\d+\/(\d+)/;

function extractMessageId(input) {
  if (!input) return null;
  const link = input.match(MSG_LINK);
  if (link) return link[1];
  return /^\d+$/.test(input.trim()) ? input.trim() : null;
}

// Fetch a panel's message, preferring its stored channel, falling back to the
// channel the command was run in (covers v1-migrated panels with no channelId).
async function fetchPanelMessage(interaction, panel, messageId) {
  const channels = [];
  if (panel?.channelId) {
    const c = await interaction.client.channels.fetch(panel.channelId).catch(() => null);
    if (c) channels.push(c);
  }
  channels.push(interaction.channel);
  for (const channel of channels) {
    const msg = await channel.messages.fetch(messageId).catch(() => null);
    if (msg) return msg;
  }
  return null;
}

export const reactionrole = {
  data: new SlashCommandBuilder()
    .setName('reactionrole')
    .setDescription('Configure self-assignable roles via message reactions.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((s) =>
      s
        .setName('add')
        .setDescription('Map an emoji to a role (creates a fresh panel if no message is given).')
        .addRoleOption((o) =>
          o.setName('role').setDescription('Role to assign').setRequired(true),
        )
        .addStringOption((o) =>
          o.setName('emoji').setDescription('Emoji users react with').setRequired(true),
        )
        .addStringOption((o) =>
          o.setName('message').setDescription('Existing panel message ID or link (optional)'),
        )
        .addStringOption((o) =>
          o.setName('title').setDescription('Panel title (only when creating a new panel)'),
        )
        .addStringOption((o) =>
          o.setName('description').setDescription('Panel description (only when creating a new panel)'),
        )
        .addBooleanOption((o) =>
          o.setName('exclusive').setDescription('Only one role from this panel at a time (new panel only)'),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('edit')
        .setDescription('Change an existing panel’s title, description, or exclusive mode.')
        .addStringOption((o) =>
          o.setName('message').setDescription('Panel message ID or link').setRequired(true),
        )
        .addStringOption((o) => o.setName('title').setDescription('New panel title'))
        .addStringOption((o) => o.setName('description').setDescription('New panel description'))
        .addBooleanOption((o) =>
          o.setName('exclusive').setDescription('Only one role from this panel at a time'),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('remove')
        .setDescription('Remove an emoji→role mapping.')
        .addStringOption((o) =>
          o.setName('message').setDescription('Message ID or link').setRequired(true),
        )
        .addStringOption((o) =>
          o.setName('emoji').setDescription('Emoji to unmap').setRequired(true),
        ),
    )
    .addSubcommand((s) =>
      s.setName('list').setDescription('List configured reaction-role panels.'),
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'add') return addMapping(interaction);
    if (sub === 'edit') return editPanel(interaction);
    if (sub === 'remove') return removeMapping(interaction);
    if (sub === 'list') return listMappings(interaction);
  },
};

async function addMapping(interaction) {
  const role = interaction.options.getRole('role', true);
  const emoji = parseEmoji(interaction.options.getString('emoji', true));
  const messageInput = interaction.options.getString('message');
  const me = interaction.guild.members.me;

  if (role.managed || role.id === interaction.guild.id) {
    return interaction.reply({
      content: 'That role can’t be self-assigned (it’s a managed/integration role or @everyone).',
      ephemeral: true,
    });
  }
  if (me.roles.highest.comparePositionTo(role) <= 0) {
    return interaction.reply({
      content: `I can’t assign **${role.name}** — my highest role sits at or below it. Move my role above it in Server Settings → Roles.`,
      ephemeral: true,
    });
  }

  await interaction.deferReply({ ephemeral: true });

  const wantsPanelProps =
    interaction.options.getString('title') !== null ||
    interaction.options.getString('description') !== null ||
    interaction.options.getBoolean('exclusive') !== null;

  let message;
  let note = '';
  if (messageInput) {
    const id = extractMessageId(messageInput);
    if (!id) return interaction.editReply('Couldn’t parse that message ID or link.');
    message = await interaction.channel.messages.fetch(id).catch(() => null);
    if (!message) {
      return interaction.editReply(
        'Couldn’t find that message here. Run the command in the same channel as the panel message.',
      );
    }
    if (wantsPanelProps) {
      note = '\n_Note: title/description/exclusive are ignored when adding to an existing panel — use `/reactionrole edit` for those._';
    }
  } else {
    const title = interaction.options.getString('title') ?? 'Role Selection';
    const description =
      interaction.options.getString('description') ??
      'React below to assign yourself a role. Remove your reaction to drop it.';
    const embed = new EmbedBuilder()
      .setColor(config.accentColor)
      .setTitle(title)
      .setDescription(description);
    message = await interaction.channel.send({ embeds: [embed] });
  }

  try {
    await message.react(emoji.reactable);
  } catch {
    return interaction.editReply(
      `Couldn’t react with ${emoji.display}. Custom emoji must come from a server I’m in.`,
    );
  }

  store.setMapping(message.id, message.channel.id, emoji.key, role.id);

  // Apply exclusive on creation, if requested.
  if (!messageInput && interaction.options.getBoolean('exclusive') === true) {
    store.setExclusive(message.id, true);
  }

  return interaction.editReply(
    `Mapped ${emoji.display} → **${role.name}** on message \`${message.id}\`.\n` +
      `Add more roles to this same panel by passing \`message:${message.id}\`.${note}`,
  );
}

async function editPanel(interaction) {
  const id = extractMessageId(interaction.options.getString('message', true));
  if (!id) {
    return interaction.reply({ content: 'Couldn’t parse that message ID or link.', ephemeral: true });
  }
  const panel = store.get(id);
  if (!panel) {
    return interaction.reply({ content: 'That message isn’t a configured panel.', ephemeral: true });
  }

  const title = interaction.options.getString('title');
  const description = interaction.options.getString('description');
  const exclusive = interaction.options.getBoolean('exclusive');

  if (title === null && description === null && exclusive === null) {
    return interaction.reply({
      content: 'Nothing to change — provide a title, description, and/or exclusive setting.',
      ephemeral: true,
    });
  }

  await interaction.deferReply({ ephemeral: true });
  const changes = [];

  if (exclusive !== null) {
    store.setExclusive(id, exclusive);
    changes.push(`exclusive mode **${exclusive ? 'on' : 'off'}**`);
  }

  if (title !== null || description !== null) {
    const message = await fetchPanelMessage(interaction, panel, id);
    if (!message) {
      changes.push('_(couldn’t fetch the panel message to update its text)_');
    } else if (message.author.id !== interaction.client.user.id) {
      changes.push('_(can’t edit title/description — this panel is on a message I didn’t author)_');
    } else {
      const base = message.embeds[0]
        ? EmbedBuilder.from(message.embeds[0])
        : new EmbedBuilder().setColor(config.accentColor);
      if (title !== null) base.setTitle(title);
      if (description !== null) base.setDescription(description);
      await message.edit({ embeds: [base] });
      if (title !== null) changes.push('title');
      if (description !== null) changes.push('description');
    }
  }

  return interaction.editReply(`Updated panel \`${id}\`: ${changes.join(', ')}.`);
}

async function removeMapping(interaction) {
  const id = extractMessageId(interaction.options.getString('message', true));
  if (!id) {
    return interaction.reply({ content: 'Couldn’t parse that message ID or link.', ephemeral: true });
  }
  const emoji = parseEmoji(interaction.options.getString('emoji', true));
  const panel = store.get(id);
  if (!panel || !(emoji.key in panel.roles)) {
    return interaction.reply({ content: 'No such mapping found.', ephemeral: true });
  }

  store.removeMapping(id, emoji.key);

  const message = await fetchPanelMessage(interaction, panel, id);
  if (message) {
    const r = message.reactions.cache.find(
      (rc) => (rc.emoji.id ?? rc.emoji.name) === emoji.key,
    );
    await r?.remove().catch(() => {});
  }

  return interaction.reply({
    content: `Removed ${emoji.display} mapping from \`${id}\`.`,
    ephemeral: true,
  });
}

async function listMappings(interaction) {
  const all = store.all();
  const ids = Object.keys(all);
  if (ids.length === 0) {
    return interaction.reply({ content: 'No reaction-role panels configured yet.', ephemeral: true });
  }

  const lines = ids.map((mid) => {
    const panel = all[mid];
    const tag = panel.exclusive ? ' · _exclusive (one at a time)_' : '';
    const pairs = Object.entries(panel.roles)
      .map(([k, roleId]) => {
        const shown = /^\d+$/.test(k) ? `<:e:${k}>` : k;
        return `  ${shown} → <@&${roleId}>`;
      })
      .join('\n');
    return `**\`${mid}\`**${tag}\n${pairs}`;
  });

  return interaction.reply({
    content: lines.join('\n\n'),
    ephemeral: true,
    allowedMentions: { parse: [] },
  });
}
