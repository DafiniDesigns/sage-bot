import { config } from '../config.js';

// Tracks output tokens spent today. Resets when the calendar day changes.
let spentToday = 0;
let day = new Date().getDate();

function rolloverIfNeeded() {
  const today = new Date().getDate();
  if (today !== day) {
    day = today;
    spentToday = 0;
  }
}

/** True if there's still budget left for a banter reply. */
export function hasBudget() {
  rolloverIfNeeded();
  return spentToday < config.banter.dailyTokenBudget;
}

/** Record token spend after an API call. */
export function record(outputTokens) {
  rolloverIfNeeded();
  spentToday += outputTokens || 0;
}

export function status() {
  rolloverIfNeeded();
  return { spentToday, budget: config.banter.dailyTokenBudget };
}
