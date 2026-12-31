// Whether a buffer is enough. With past usage, it's how far spend went over past forecasts. Without any, it's
// what using more than planned would add.
import { setNewAgent } from './agentPlan.js';
import { forecast } from './forecast.js';
import { plannedAgents, setUse } from './rollout.js';
import { AGENT_MISS, USAGE_MISS } from './range.js';
import { monthName, totalFor, yearOf } from './time.js';

const MOST_BARS = 6;
const shortName = (month) => monthName(month).slice(0, 3);
const periodOf = (months) => {
  const [first, last] = [months[0], months.at(-1)].map((month) => month - 12);
  const until = `${shortName(last)} ${yearOf(last)}`;
  return first === last ? until : `${shortName(first)} to ${until}`;
};

/** [{ name, over }] for each past forecast. `over` is 0.1 if spend was 10% higher. */
export const pastOverages = ({ tests }) =>
  tests.map(({ months, miss, forecast, actual }) => ({
    name: periodOf(months),
    over: miss,
    before: forecast,
    after: actual,
  }));

/**
 * [{ name, kind, over }] if one group uses 25% more than planned, or one agent 45% more, and nothing else changes. These
 * are the same amounts the recommended budget allows for, so it covers each of them on its own.
 */
export function usingMore(company, plan, weights, estimate) {
  const people = Object.entries(plan.newGroups)
    .filter(([, { perUser }]) => perUser)
    .map(([name, { perUser }]) => ({
      name,
      kind: 'people',
      plan: setUse(plan, name, perUser * (1 + USAGE_MISS)),
    }));
  const agents = plannedAgents(plan)
    .filter((name) => plan.agents[name].tasks)
    .map((name) => ({
      name,
      kind: 'agents',
      plan: setNewAgent(plan, name, { tasks: plan.agents[name].tasks * (1 + AGENT_MISS) }),
    }));
  return [...people, ...agents]
    .map(({ name, kind, plan }) => {
      const after = totalFor(forecast(company, plan).total, weights);
      return { name, kind, over: after / estimate - 1, before: estimate, after };
    })
    .filter(({ before, after }) => after - before >= 0.5) // not a group or agent that has stopped
    .sort((a, b) => b.over - a.over)
    .slice(0, MOST_BARS);
}

/**
 * The cases the total budget covers but a share of it doesn't. A share sets a spend limit, so that group or agent
 * could be stopped even though the budget as a whole has room.
 */
export function sharesShort(bars, budget, buffer) {
  return bars.flatMap(({ name, before, after }) => {
    const part = budget.parts.find((item) => item.name === name);
    if (!part) return [];
    const extra = after - before;
    const room = (budget.split?.[name] ?? part.forecast) - part.forecast;
    const short = extra - room;
    return short >= 0.5 && extra <= buffer + 1e-6 ? [{ name, extra, room, short }] : [];
  });
}

/** Total spend if every group uses 25% more than planned and every agent 45% more, all at the same time. */
export function allOverPlan(company, plan, weights) {
  let all = plan;
  for (const [name, { perUser }] of Object.entries(plan.newGroups))
    if (perUser) all = setUse(all, name, perUser * (1 + USAGE_MISS));
  for (const name of plannedAgents(plan))
    if (plan.agents[name].tasks)
      all = setNewAgent(all, name, { tasks: plan.agents[name].tasks * (1 + AGENT_MISS) });
  return totalFor(forecast(company, all).total, weights);
}

/** Whether there's any spend left to go over: not if the forecast is $0, or everything left in it is. */
export const hasSpendLeft = ({ estimate, spent }) => estimate - spent >= 0.5;

/**
 * How far spend can go over the forecast before it goes over the budget. Months that are complete can't change,
 * and `added` is room for agents that are new to their model.
 */
export const roomIn = ({ estimate, spent, added }, amount) =>
  (amount - spent - added) / (estimate - spent) - 1;
