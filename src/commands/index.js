import { ping } from './ping.js';
import { timeout } from './timeout.js';
import { reactionrole } from './reactionrole.js';

// Add new commands here. Both the runtime (index.js) and the deploy script
// (deploy-commands.js) read from this single source of truth.
export const commands = [ping, timeout, reactionrole];

// Map for fast lookup at interaction time.
export const commandMap = new Map(commands.map((c) => [c.data.name, c]));
