// Whether a buffer is enough. With past usage, it's how far spend went over past forecasts. Without any, it's
// what one step up in usage would add.
import { levelsFor } from '../data/levels.js';
import { setNewAgent } from './agentPlan.js';
import { forecast } from './forecast.js';
import { agentLevels, plannedAgents, setUse } from './rollout.js';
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

/** The next level up on a slider, or null if it's already at the top. */
const nextLevel = (levels, value) => levels.find(([amount]) => amount > value + 1e-6)?.[0] ?? null;

/** [{ name, over }] if one group or agent goes one step up on its slider, and nothing else changes. */
export function stepsUp(company, plan, weights, estimate) {
  const people = Object.entries(plan.newGroups)
    .filter(([, { perUser }]) => perUser)
    .map(([name, { perUser }]) => {
      const next = nextLevel(levelsFor(name, plan.newGroups[name]), perUser);
      return next && { name, plan: setUse(plan, name, next) };
    });
  const agents = plannedAgents(plan).map((name) => {
    const next = nextLevel(agentLevels(company, plan, name).levels, plan.agents[name].tasks);
    return next && { name, plan: setNewAgent(plan, name, { tasks: next }) };
  });
  return [...people, ...agents]
    .filter(Boolean)
    .map(({ name, plan }) => {
      const after = totalFor(forecast(company, plan).total, weights);
      return { name, over: after / estimate - 1, before: estimate, after };
    })
    .sort((a, b) => b.over - a.over)
    .slice(0, MOST_BARS);
}

/**
 * How far spend can go over the forecast before it goes over the budget. Months that are complete can't change,
 * and `added` is room for agents that are new to their model.
 */
export const roomIn = ({ estimate, spent, added }, amount) =>
  (amount - spent - added) / (estimate - spent) - 1;
