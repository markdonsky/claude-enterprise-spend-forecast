// Benchmarks for spend per person, for groups with no past usage. `past` is how the low, middle, and high ends
// compare with the middle. The amounts are the typical ones in levels.js, which says where they come from.
import { DEVELOPER_SOURCE, PEOPLE_LEVELS, PEOPLE_SOURCE, TYPICAL } from './levels.js';

const typical = (group) => PEOPLE_LEVELS[group][TYPICAL][0];
export const BENCHMARKS = {
  'Developers who use Claude Code': {
    perUser: typical('Developers'),
    past: [0.75, 1, 1.25],
    department: 'Engineering',
    basis: 'the middle of the $150 to $250 a month in',
    ...DEVELOPER_SOURCE,
  },
  'People who don’t use Claude Code': {
    perUser: typical('Everyone else'),
    past: [1],
    basis: 'from July 2026 planning estimates. Reported by',
    ...PEOPLE_SOURCE,
  },
};

/** What Anthropic publishes now, to check the benchmarks against. */
export const ANTHROPIC_AVERAGES = {
  Developers: {
    amount: '$150 to $250 a month',
    source: 'Anthropic’s Claude Code cost guide',
    link: 'https://code.claude.com/docs/en/costs',
  },
  'Everyone else': {
    amount: 'less than $75 a month',
    source: 'Anthropic’s prospectus, for July to September 2026',
    link: 'https://www.sec.gov/Archives/edgar/data/2130357/000162828026073040/anthropicpbc-fwpxeeaprospea.htm',
  },
};
