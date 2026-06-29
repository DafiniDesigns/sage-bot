# SAGE — Discord Bot

A Sonic Frontiers themed Discord bot. Two halves, deliberately separate:

- **Deterministic admin core** (`src/commands/`) — slash commands, permission
  gating, moderation actions. Plain `discord.js`. The language model has no path
  to any of this.
- **Banter layer** (`src/banter/`) — SAGE's in-character chatter, powered by
  Claude Haiku 4.5. Produces **text only**. It cannot ban, kick, or time anyone
  out, which means no amount of prompt injection in chat can make it do so.

That wall is the security model. Keep the two folders from reaching into each
other and a hostile message in the banter channel can never become an admin
action.

## Setup

1. **Install** (Node 18+):
   ```bash
   npm install
   ```

2. **Create the Discord app** at <https://discord.com/developers/applications>:
   - Make a bot, copy its **token** → `DISCORD_TOKEN`.
   - Copy the **Application ID** → `DISCORD_CLIENT_ID`.
   - Under **Bot → Privileged Gateway Intents**, enable **Message Content Intent**
     and **Server Members Intent**.

3. **Configure**:
   ```bash
   cp .env.example .env
   # fill in DISCORD_TOKEN, DISCORD_CLIENT_ID, ANTHROPIC_API_KEY
   # set DEV_GUILD_ID to your test server for instant command deploys
   # optionally set BANTER_CHANNEL_ID for a free-chat channel
   ```

4. **Invite the bot** with an OAuth2 URL that has the `bot` and
   `applications.commands` scopes, plus the **Moderate Members** permission.

5. **Deploy slash commands**, then **run**:
   ```bash
   npm run deploy
   npm start
   ```

## Using SAGE

- `/ping` — health check.
- `/timeout` — times a member out (requires the Moderate Members permission).
- **Chat** — @mention her anywhere, or talk in `BANTER_CHANNEL_ID` if set.

## Cost & safety controls

All in `.env`:

- `BANTER_MAX_TOKENS` — caps reply length (keeps her terse and cheap).
- `BANTER_COOLDOWN_SECONDS` — per-user rate limit.
- `BANTER_DAILY_TOKEN_BUDGET` — when daily output tokens exceed this, the banter
  layer goes quiet until midnight. Admin commands are never affected.

Haiku 4.5 is $1 / $5 per million input / output tokens, and the SAGE system
prompt is prompt-cached, so steady-state banter cost is low. Watch real spend in
the Anthropic console for the first few days and tune the budget.

## Where to take it next

- Persist rolling context (swap the in-memory `Map` in `banter/context.js` for
  SQLite) so she survives restarts.
- Add a `/sage-status` command surfacing today's token spend from `budget.js`.
- Human-in-the-loop: let SAGE *suggest* a mod action that a real moderator
  confirms with a button — never an autonomous execution.
