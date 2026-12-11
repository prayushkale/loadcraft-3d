/**
 * Equivalent public API pricing estimates (USD per 1M tokens) for subscription
 * quota transparency across Claude Code, Codex, and Antigravity.
 *
 * NOTE: All three CLIs run on flat subscriptions (actual marginal spend = $0),
 * so these rates compute an "Equivalent API USD" benchmark in logs/USAGE.md.
 * If a CLI emits a native total_cost_usd field, run-worker.mjs records both.
 */

export const MODEL_PRICING_PER_1M = {
  // Claude Code (2.1.345) & Antigravity Claude models
  opus: { input: 15.0, cachedInput: 1.5, output: 75.0, tier: 'flagship' },
  'claude-opus-5-5-high': { input: 15.0, cachedInput: 1.5, output: 75.0, tier: 'flagship' },
  'claude-opus-5-5-medium': { input: 15.0, cachedInput: 1.5, output: 75.0, tier: 'flagship' },
  'claude-opus-5-5-low': { input: 15.0, cachedInput: 1.5, output: 75.0, tier: 'flagship' },
  sonnet: { input: 3.0, cachedInput: 0.3, output: 15.0, tier: 'mid' },
  'claude-sonnet-5-5-high': { input: 3.0, cachedInput: 0.3, output: 15.0, tier: 'mid' },
  'claude-sonnet-5-5-medium': { input: 3.0, cachedInput: 0.3, output: 15.0, tier: 'mid' },
  'claude-sonnet-5-5-low': { input: 3.0, cachedInput: 0.3, output: 15.0, tier: 'mid' },
  haiku: { input: 0.8, cachedInput: 0.08, output: 4.0, tier: 'cheap' },

  // Codex (0.177.0) verified local slugs
  'gpt-6.2-astra': { input: 10.0, cachedInput: 1.0, output: 40.0, tier: 'flagship' },
  'gpt-6.2-sol': { input: 2.5, cachedInput: 0.25, output: 10.0, tier: 'mid' },
  'gpt-6.1-terra': { input: 3.0, cachedInput: 0.3, output: 12.0, tier: 'visual' },
  'gpt-reserve': { input: 1.0, cachedInput: 0.1, output: 4.0, tier: 'cheap' },
  'gpt-6-luna': { input: 0.4, cachedInput: 0.04, output: 1.6, tier: 'cheap' },

  // Antigravity Gemini models (verified via `agy models`)
  'gemini-4-neon-xhigh': { input: 2.5, cachedInput: 0.25, output: 15.0, tier: 'flagship' },
  'gemini-4-neon-high': { input: 2.5, cachedInput: 0.25, output: 15.0, tier: 'flagship' },
  'gemini-4-neon-medium': { input: 2.5, cachedInput: 0.25, output: 15.0, tier: 'mid' },
  'gemini-4-neon-low': { input: 2.5, cachedInput: 0.25, output: 15.0, tier: 'mid' },
  'gemini-4-carbon-high': { input: 1.25, cachedInput: 0.125, output: 5.0, tier: 'mid' },
  'gemini-4-carbon-medium': { input: 1.25, cachedInput: 0.125, output: 5.0, tier: 'mid' },
  'gemini-4-carbon-low': { input: 1.25, cachedInput: 0.125, output: 5.0, tier: 'cheap' },
  'gemini-4-hydrogen-high': { input: 0.3, cachedInput: 0.03, output: 1.2, tier: 'cheap' },
  'gemini-4-hydrogen-medium': { input: 0.3, cachedInput: 0.03, output: 1.2, tier: 'cheap' },
  'gemini-4-hydrogen-low': { input: 0.3, cachedInput: 0.03, output: 1.2, tier: 'cheap' },
};

export function lookupPricing(modelName) {
  if (!modelName) return { input: 3.0, cachedInput: 0.3, output: 15.0, tier: 'mid' };
  const exact = MODEL_PRICING_PER_1M[modelName];
  if (exact) return exact;
  const lower = String(modelName).toLowerCase();
  if (lower.includes('opus') || lower.includes('astra')) return MODEL_PRICING_PER_1M.opus;
  if (lower.includes('haiku') || lower.includes('luna') || lower.includes('hydrogen')) {
    return MODEL_PRICING_PER_1M.haiku;
  }
  if (lower.includes('neon')) return MODEL_PRICING_PER_1M['gemini-4-neon-high'];
  if (lower.includes('carbon')) return MODEL_PRICING_PER_1M['gemini-4-carbon-medium'];
  if (lower.includes('terra')) return MODEL_PRICING_PER_1M['gpt-6.1-terra'];
  if (lower.includes('sol')) return MODEL_PRICING_PER_1M['gpt-6.2-sol'];
  return MODEL_PRICING_PER_1M.sonnet;
}

export function estimateEquivUsd(modelName, usage) {
  const rates = lookupPricing(modelName);
  const inputTokens = Math.max(0, Number(usage.inputTokens || 0));
  const cachedTokens = Math.max(0, Number(usage.cachedInputTokens || 0));
  const outputTokens = Math.max(0, Number(usage.outputTokens || 0));
  const billableInput = Math.max(0, inputTokens - cachedTokens);
  const usd =
    (billableInput / 1_000_000) * rates.input +
    (cachedTokens / 1_000_000) * rates.cachedInput +
    (outputTokens / 1_000_000) * rates.output;
  return Number(usd.toFixed(4));
}
