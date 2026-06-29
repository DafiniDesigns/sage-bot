import {
  Client,
  GatewayIntentBits,
  Partials,
  Events,
} from 'discord.js';
import { config } from './config.js';
import { commandMap } from './commands/index.js';
import { shouldRespond, markReplied, cleanContent } from './banter/gating.js';
import { generateReply } from './banter/sage.js';
import { handleReactionAdd, handleReactionRemove } from './reactions/handlers.js';

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, // privileged — enable in the Dev Portal
    GatewayIntentBits.GuildMembers, // needed for moderation/member fetch
    GatewayIntentBits.GuildMessageReactions, // reaction roles (not privileged)
  ],
  // Message/Reaction partials let reaction roles work on older messages that
  // aren't in the cache (i.e. after a restart).
  partials: [
    Partials.Channel,
    Partials.Message,
    Partials.Reaction,
    Partials.User,
  ],
});

client.once(Events.ClientReady, (c) => {
  console.log(`SAGE online as ${c.user.tag}. Monitoring ${c.guilds.cache.size} server(s).`);
});

// --- Deterministic half: slash commands -------------------------------------
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const command = commandMap.get(interaction.commandName);
  if (!command) return;
  try {
    await command.execute(interaction);
  } catch (err) {
    console.error(`[command:${interaction.commandName}]`, err);
    const reply = { content: 'Command failed. The error has been logged.', ephemeral: true };
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(reply).catch(() => {});
    } else {
      await interaction.reply(reply).catch(() => {});
    }
  }
});

// --- Banter half: LLM chatter (text only, no admin powers) ------------------
client.on(Events.MessageCreate, async (message) => {
  const { respond } = shouldRespond(message, client.user);
  if (!respond) return;

  const userText = cleanContent(message, client.user);
  if (!userText) return;

  await message.channel.sendTyping().catch(() => {});

  const reply = await generateReply(
    message.channelId,
    userText,
    message.member?.displayName ?? message.author.username,
  );

  if (reply) {
    markReplied(message.author.id);
    await message.reply(reply).catch(() => {});
  }
});

// --- Reaction roles (deterministic, no LLM) ---------------------------------
client.on(Events.MessageReactionAdd, (reaction, user) =>
  handleReactionAdd(reaction, user),
);
client.on(Events.MessageReactionRemove, (reaction, user) =>
  handleReactionRemove(reaction, user),
);

client.login(config.discordToken);
