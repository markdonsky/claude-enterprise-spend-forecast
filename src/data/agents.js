// Agents that already run at the sample companies. In the product, the list comes from usage data:
//   Claude Ship and Claude Tag report their own spend
//   agents a company builds have a name and an ID in Claude Console, and cost is recorded for each ID
// Each one belongs to a department, or to the whole company.
// Which model each one runs on is made up: 2 is Sonnet, from the list in constants.js.
import { manyOf } from '../lib/format.js';
import { jobOf } from './agentJobs.js';

const unitsOf = (job) => {
  const one = jobOf(job)?.unit || 'run';
  return { items: manyOf(one), item: one };
};
const built = (department, job) => ({
  ...unitsOf(job),
  ...jobOf(job), // what one session covers
  department,
  model: 2,
});

export const AGENTS = {
  // Code Review, PR Steward, and Claude Approvals can start each other, so they're counted
  // together, by pull request.
  // `services` names its rows on Claude's spend limit page, and its share of the cost on each. The
  // split is made up: $40 of reviews and $5 of fixes.
  'Claude Ship': {
    items: 'pull requests',
    item: 'pull request',
    unit: 'pull request',
    run: 'One pull request, including every review and fix',
    department: 'Engineering',
    services: { 'Claude Code Review': 40 / 45, 'PR Steward': 5 / 45 },
  },
  'Claude Tag': {
    // Each thread is its own session: claude.com/docs/claude-tag/concepts/how-it-works
    items: 'Slack threads',
    item: 'Slack thread',
    unit: 'Slack thread',
    run: 'One Slack thread where someone gives Claude work, including the replies',
    department: null,
    services: { 'Claude Tag': 1 },
  },
  // The company built the rest. Claude counts their sessions, and doesn't know what each one did.
  // Their limits are set in Claude Console.
  'Issue resolution': built('Customer Support', 'Issue resolution'),
  // Claude Managed Agents records which version of an agent each session used. This change is made up, but
  // the costs before and after it come from the sample company's spend. Months count from January 2026.
  'Invoice processing': {
    ...built('Finance', 'Invoice processing'),
    change: { month: 10, date: 'November 1, 2026', what: 'New instructions and tools' },
  },
  'Lead research': built('Sales', 'Lead research'),
  'Campaign reports': built('Marketing', 'Campaign reports'),
  'Supplier checks': built('Operations', 'Supplier checks'),
  'Ticket triage': built('Customer Support', 'Ticket triage'),
  'Expense review': built('Finance', 'Expense review'),
  'Call notes': built('Sales', 'Call notes'),
  'Content drafts': built('Marketing', 'Content drafts'),
  'Incident reports': built('Operations', 'Incident reports'),
  'Contract review': built('Finance', 'Contract review'), // starts in the February sample
};
/** Stands for agents that nobody has named yet. */
export const NEW_AGENTS = 'New agents';
// What each department at the larger company built. Each one runs in ten countries, so there are 1,000.
const JOBS = {
  'Customer Support':
    'Issue resolution, Ticket triage, Refund requests, Order status, Returns, Escalation summaries, Chat replies, Email replies, Knowledge base updates, Call summaries, Warranty claims, Account recovery, Billing questions, Outage updates, Survey analysis, Quality review, Translation, Onboarding help, Renewal reminders, Feedback tagging',
  Finance:
    'Invoice processing, Expense review, Account reconciliation, Month-end close, Vendor onboarding, Payment matching, Tax research, Audit evidence, Budget variance, Cash forecasting, Contract terms, Credit review, Collections, Purchase orders, Journal entries, Revenue schedules, Fixed assets, Travel policy, Board reports, Fraud review',
  Sales:
    'Lead research, Lead scoring, Account plans, Call prep, Call notes, Proposal drafts, Pricing requests, Contract redlines, CRM updates, Renewal risk, Pipeline review, Territory planning, Competitor research, Demo setup, Security questionnaires, Order entry, Partner matching, Win-loss analysis, Quote approval, Forecast notes',
  Marketing:
    'Campaign reports, Content drafts, Image requests, Search research, Social posts, Email campaigns, Event follow-up, Audience research, Brand review, Press monitoring, Product launches, Webinar recaps, Case studies, Ad copy, Landing pages, Survey reports, Localization, Newsletter, Analyst research, Asset tagging',
  Operations:
    'Supplier checks, Inventory planning, Shipment tracking, Demand planning, Maintenance schedules, Incident reports, Safety reviews, Purchase requests, Quality checks, Route planning, Facilities requests, Compliance checks, Site inspections, Returns processing, Capacity planning, Staff scheduling, Vendor scorecards, Permit tracking, Energy reports, Process documentation',
};
/** Adds the larger company's agents to the list, and returns their names for one department. */
export const addAgentsFor = (department, countries) =>
  JOBS[department].split(', ').flatMap((job) =>
    countries.map((country) => {
      const name = `${job}, ${country}`;
      AGENTS[name] = built(department, job);
      return name;
    }),
  );

/**
 * Cost per session for agents with no history. Anthropic doesn't publish these yet, so they're made up.
 * `past` turns the low, middle, and high cost into the range.
 */
const benchmark = (job, low, middle, high) => ({
  ...unitsOf(job),
  ...jobOf(job),
  model: job && 2, // Sonnet, as an example
  low,
  high,
  costPerTask: middle,
  costRange: [low, high],
  monthsKnown: Infinity, // its range comes from the benchmark
  past: [low / middle, 1, high / middle],
});
export const AGENT_BENCHMARKS = {
  // For customers who haven't turned these on yet
  'Claude Ship': { ...benchmark(null, 40, 45, 60), ...AGENTS['Claude Ship'] },
  'Claude Tag': { ...benchmark(null, 2, 2.5, 3), ...AGENTS['Claude Tag'] },
  'Customer outreach': benchmark('Customer outreach', 0.3, 0.6, 1.2),
  'Contract review': benchmark('Contract review', 2, 4, 8),
  'Issue resolution': benchmark('Issue resolution', 0.8, 1.6, 3),
  'Data analysis': benchmark('Data analysis', 1.5, 3, 7),
  'Other agent': benchmark('Other agent', 0.5, 2, 8),
};

// Only for the first forecast's cards. Each cost is the sample company's average, rounded.
export const STARTER_BENCHMARKS = {
  'Invoice processing': benchmark('Invoice processing', 0.7, 1.4, 2.8),
  'Lead research': benchmark('Lead research', 0.45, 0.9, 1.8),
  'Campaign reports': benchmark('Campaign reports', 1.5, 3, 6),
};
