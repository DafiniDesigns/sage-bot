import 'dotenv/config';

function required(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`[config] Missing required env var: ${name}`);
    process.exit(1);
  }
  return v;
}

export const config = {
  discordToken: required('DISCORD_TOKEN'),
  clientId: required('DISCORD_CLIENT_ID'),
  devGuildId: process.env.DEV_GUILD_ID || null,

  anthropicApiKey: required('ANTHROPIC_API_KEY'),
  model: 'claude-haiku-4-5',

  banter: {
    channelId: process.env.BANTER_CHANNEL_ID || null,
    maxTokens: Number(process.env.BANTER_MAX_TOKENS || 200),
    cooldownSeconds: Number(process.env.BANTER_COOLDOWN_SECONDS || 8),
    dailyTokenBudget: Number(process.env.BANTER_DAILY_TOKEN_BUDGET || 200000),
    contextWindow: 10, // rolling messages of history kept per channel
  },

  // SAGE's canonical cyan — CVD-safe, used for embeds.
  accentColor: 0x22d3ee,
};
