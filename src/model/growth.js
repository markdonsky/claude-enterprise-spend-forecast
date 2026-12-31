// The growth a forecast starts with, before anyone changes anything. It carries on the company's recent
// trend in three things. The number of people isn't one of them, because people plan that themselves.
//   plan.growth: { people, agents }, as a share of the recent trend: 1 keeps it, 0 is none
//   plan.rates:  { people, agents }, how much they grow each month instead, if someone entered it, or null
//   plan.starts: how many new agents will start (see plan.js)
import { NEW_AGENTS } from '../data/agents.js';
import { clamp } from '../lib/math.js';
import { forecast } from './forecast.js';
import { STARTING_PLAN } from './forecasts.js';

/** The choices for growth, as a share of the recent trend, from none to twice as fast. */
export const GROWTH_STEPS = [
  { share: 0, name: 'No growth', note: 'Stays at the latest month’s actual level.' },
  { share: 0.5, name: 'Slower', note: 'Grows at half the pace of recent months.' },
  { share: 1, name: 'Recent trend', note: 'Grows at the same pace as recent months.' },
  { share: 1.5, name: 'Faster', note: 'Grows one and a half times as fast as recent months.' },
  { share: 2, name: 'Much faster', note: 'Grows twice as fast as recent months.' },
];
export const TREND_STEP = 2;
/** “Slower growth,” or null for a share that isn't one of the choices. */
export const growthName = (share) =>
  GROWTH_STEPS.find((step) => step.share === share)?.name ?? null;

export const setGrowth = (plan, kind, share) => ({
  ...plan,
  growth: { ...plan.growth, [kind]: share },
  rates: { ...plan.rates, [kind]: null },
});
// A trend adds about the same amount of work each month, so its rate falls over time. The rate shown is the average
// from the latest actual month to the forecast's last one, so entering it gives the same spend at the end
// unless an agent is at its maximum, because the trend's rate already allows for that.
const lastOf = (company, plan) => Math.max(company.lastActual + 1, plan.span[1]);

/** Only the trend: no people, agents, or anything else that someone added. */
const trendOnly = (plan, growth) => ({ ...STARTING_PLAN, span: plan.span, starts: 0, growth });
const spendIn = {
  people: (result, month) => result.userSpend[month],
  agents: (result, month) => result.agentSpend[month] - result.agents[NEW_AGENTS].total[month],
};

/** Spend in the forecast's last month, for any share of the trend. */
const spendAt = (company, plan, kind) => (share) => {
  const growth = { people: 0, agents: 0, [kind]: share };
  return spendIn[kind](forecast(company, trendOnly(plan, growth)), lastOf(company, plan));
};
/** The two amounts a growth rate comes from. */
export function growthParts(company, plan, kind) {
  const at = spendAt(company, plan, kind);
  return { flat: at(0), trend: at(plan.growth[kind]), last: lastOf(company, plan) };
}

/**
 * Gives how much a kind of spend grows each month, on top of the month before, for any share of the trend. 0.02
 * is 2%. Growth someone enters for one agent, or for a new organization, works the same way.
 */
function rateFinder(company, plan, kind) {
  const at = spendAt(company, plan, kind);
  const now = at(0);
  const months = lastOf(company, plan) - company.lastActual;
  return (share) => (now ? Math.max(0, at(share) / now) ** (1 / months) - 1 : 0);
}
/** The average from the latest actual month to the forecast's last one. */
export const growthRate = (company, plan, kind) =>
  plan.rates?.[kind] ?? rateFinder(company, plan, kind)(plan.growth[kind]);

// Usage can't fall by more than all of it. The highest is only there to catch typing mistakes.
export const LOWEST_RATE = -1;
export const HIGHEST_RATE = 10; // 1,000% a month
export const limitRate = (rate) => clamp(rate, LOWEST_RATE, HIGHEST_RATE);
/** Sets exactly how much usage grows each month from its latest actual level, in place of the trend. */
export const setRate = (plan, kind, rate) => ({
  ...setGrowth(plan, kind, 0),
  rates: { ...plan.rates, [kind]: limitRate(rate) || null },
});
