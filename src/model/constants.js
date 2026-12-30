// Facts published by Anthropic.
export const SEAT_FEE = 20; // dollars per user each month
// Prices are dollars per million input tokens. Descriptions are the ones Claude Console uses.
export const MODELS = [
  {
    name: 'Fable 5.2',
    short: 'Fable',
    inputPrice: 8,
    tags: ['Most capable', 'Research', 'Multi-day tasks'],
  },
  {
    name: 'Opus 5.6',
    short: 'Opus',
    inputPrice: 4,
    tags: ['Complex projects', 'Agents', 'Coding'],
  },
  {
    name: 'Sonnet 5.6',
    short: 'Sonnet',
    inputPrice: 2,
    tags: ['Everyday tasks', 'Writing', 'Cost-efficient'],
  },
  {
    name: 'Haiku 5.5',
    short: 'Haiku',
    inputPrice: 0.1, // for prompts up to 100,000 tokens. Longer prompts cost $0.50
    tags: ['Fastest', 'Lowest cost', 'High volume'],
  },
];

export const EVERYONE = 'Organization';

export const USER_TYPES = [
  {
    id: 'light',
    name: 'Light',
    tags: ['Quick questions', 'Occasional drafts', 'Under $50 a month'],
  },
  { id: 'standard', name: 'Typical', tags: ['Regular work', 'Most days', '$50 to $200 a month'] },
  { id: 'power', name: 'Heavy', tags: ['Claude Code', 'Cowork', 'Over $200 a month'] },
];
