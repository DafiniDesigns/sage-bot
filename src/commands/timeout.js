import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
} from 'discord.js';
import { config } from '../config.js';

// A real moderation action. Note: this is pure deterministic code. The banter
// model has NO path to this function. Permissions are enforced twice — at the
// command level (setDefaultMemberPermissions) and again at runtime.
export const timeout = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Temporarily time a member out.')
    .addUserOption((o) =>
      o.setName('member').setDescription('Member to time out').setRequired(true),
    )
    .addIntegerOption((o) =>
      o
        .setName('minutes')
        .setDescription('Duration in minutes (1–10080)')
        .setMinValue(1)
        .setMaxValue(10080)
        .setRequired(true),
    )
    .addStringOption((o) =>
      o.setName('reason').setDescription('Reason for the record'),
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  async execute(interaction) {
    // Runtime permission re-check — never trust the UI gate alone.
    if (!interaction.memberPermissions.has(PermissionFlagsBits.ModerateMembers)) {
      return interaction.reply({
        content: 'You lack the ModerateMembers permission.',
        ephemeral: true,
      });
    }

    const user = interaction.options.getUser('member', true);
    const minutes = interaction.options.getInteger('minutes', true);
    const reason = interaction.options.getString('reason') ?? 'No reason provided.';

    const member = await interaction.guild.members
      .fetch(user.id)
      .catch(() => null);
    if (!member) {
      return interaction.reply({
        content: 'That member is not in this server.',
        ephemeral: true,
      });
    }
    if (!member.moderatable) {
      return interaction.reply({
        content: 'I cannot moderate that member (role hierarchy or permissions).',
        ephemeral: true,
      });
    }

    await member.timeout(minutes * 60_000, reason);

    const embed = new EmbedBuilder()
      .setColor(config.accentColor)
      .setTitle('Timeout applied')
      .addFields(
        { name: 'Member', value: `${user.tag}`, inline: true },
        { name: 'Duration', value: `${minutes} min`, inline: true },
        { name: 'Reason', value: reason },
      );

    await interaction.reply({ embeds: [embed] });
  },
};
