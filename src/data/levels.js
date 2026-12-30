// How much people and agents could be used, from light to heavy, for an organization with no usage of its own yet.
// Each level says what it looks like, because nobody knows the number on day one. The amounts are benchmarks to
// start from. In the product, Anthropic would publish and approve them.
//
// People. Typical for developers is $200, the middle of the $150 to $250 a month that Anthropic publishes for
// each developer. Anthropic publishes no light or heavy amounts, so the rest come from planning estimates for
// July 2026, as reported by LeanOps. Anthropic no longer lists those.
//                 Light (median)  Typical (average)  Heavy (top 10%)
//   Claude Code   $40             $200 (Anthropic)   $500
//   Cowork        $10             $40                $100
//   Chat          $5              $30                $90
// Developers use the first row, and everyone else uses the other two added together. Everyone else's typical
// $70 is within the less than $75 that Anthropic publishes for people who don't use Claude Code. The levels in
// between are about halfway, and the descriptions are my own.
const CODING = [
  [40, 'Ask Claude Code for help now and then.'],
  [120, 'Use Claude Code a couple of days a week.'],
  [200, 'Use Claude Code on most workdays, to write and review code.'],
  [350, 'Use Claude Code every day, including for large tasks.'],
  [500, 'Work with Claude Code all day, often with several sessions at once.'],
];
const EVERYDAY = [
  [15, 'Ask Claude a few questions a week.'],
  [45, 'Chat with Claude a few times a week, and try Cowork now and then.'],
  [70, 'Chat with Claude on most workdays, and give Cowork a few larger tasks each week.'],
  [130, 'Chat with Claude every day, and use Cowork on most days.'],
  [190, 'Give Cowork large tasks every day, such as research and reports.'],
];
const BOTH_TEXTS = [
  'Ask Claude a few questions a week, and get help with code now and then.',
  'Use Claude a few times a week, for everyday work and code.',
  'Use Claude on most workdays, for everyday work and code.',
  'Use Claude every day, including for large tasks.',
  'Give Claude large tasks all day, often several at once.',
];
const BOTH = BOTH_TEXTS.map((text, i) => [EVERYDAY[i][0] + CODING[i][0], text]);

/** What a group will use Claude for. Each one covers the products that usually go with it. */
export const WORK = [
  {
    id: 'everyday',
    title: 'Everyday work',
    text: 'Writing, research, and analysis, mostly with Chat and Cowork.',
    levels: EVERYDAY,
  },
  {
    id: 'coding',
    title: 'Coding',
    text: 'Writing and reviewing code, mostly with Claude Code.',
    levels: CODING,
  },
  {
    id: 'both',
    title: 'Both',
    text: 'Everyday work and coding, with Chat, Cowork, and Claude Code.',
    levels: BOTH,
  },
];
export const PEOPLE_LEVELS = { Developers: CODING, 'Everyone else': EVERYDAY };
/** The levels for a new group, from what it will use Claude for. */
export const levelsFor = (name, { work } = {}) =>
  WORK.find(({ id }) => id === work)?.levels ?? PEOPLE_LEVELS[name] ?? EVERYDAY;
export const TYPICAL = 2; // where every slider starts

/** Where light and heavy, and everyone else's amounts, come from. */
export const PEOPLE_SOURCE = {
  source: 'LeanOps',
  link: 'https://leanopstech.com/blog/claude-code-cost-per-developer/',
};
/** Where typical use for developers comes from. */
export const DEVELOPER_SOURCE = {
  source: 'Anthropic’s Claude Code cost guide',
  link: 'https://code.claude.com/docs/en/costs',
};

/**
 * Pull requests per developer per month. 3 and 5 are about 0.66 and 1.2 a week, two of the lines between LinearB's
 * ranges. 10 is about 2.4 a week, which DX found for developers who use AI every day.
 */
export const PULL_REQUESTS = [3, 4, 5, 7.5, 10];
export const PULL_REQUEST_SOURCES = [
  { source: 'LinearB', link: 'https://linearb.io/library/engineering-benchmarks-and-research' },
  { source: 'DX', link: 'https://getdx.com/blog/how-to-measure-ai-impact-engineering-team/' },
];

/** Other agents have no published benchmark, so these are multiples of a typical amount. */
export const AGENT_LEVELS = [
  [0.25, 'A trial with one team.'],
  [0.5, 'Regular work for one team.'],
  [1, 'Regular work for a few teams.'],
  [2, 'Regular work for most teams.'],
  [4, 'Constant work, across the organization.'],
];
