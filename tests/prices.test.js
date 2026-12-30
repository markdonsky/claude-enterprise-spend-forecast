// Model prices must match what Anthropic publishes, because the page labels them “Published by Anthropic.”
// Source: https://platform.claude.com/docs/en/about-claude/pricing, checked December 30, 2026. When prices
// change, update this list from that page, then the app’s prices.
import { describe, expect, it } from 'vitest';
import { MODELS } from '../src/model/constants.js';

// Dollars per million input tokens. Haiku 5.5 costs $0.10 for prompts up to 100,000 tokens, and $0.50 above.
const PUBLISHED = {
  'Fable 5.2': 8,
  'Opus 5.6': 4,
  'Sonnet 5.6': 2,
  'Haiku 5.5': 0.1,
};

describe('model prices', () => {
  it('match Anthropic’s published prices', () => {
    expect(Object.fromEntries(MODELS.map(({ name, inputPrice }) => [name, inputPrice]))).toEqual(
      PUBLISHED,
    );
  });
});
