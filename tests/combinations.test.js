// Every combination of what a new organization can choose, checked against plain arithmetic written here. It uses
// none of the forecast's code to work out what the answer should be.
import { describe, expect, it } from 'vitest';
import { AGENT_LEVELS, PEOPLE_LEVELS, PULL_REQUESTS, WORK } from '../src/data/levels.js';
import { NEW_CUSTOMER, STARTER_AGENTS } from '../src/data/newCustomer.js';
import { agentCost, setNewAgent } from '../src/model/agentPlan.js';
import {
  budgetParts,
  changeBudget,
  draftBudget,
  limitsByPart,
  startingBudget,
} from '../src/model/budgets.js';
import { forecast } from '../src/model/forecast.js';
import { withPeriod } from '../src/model/forecasts.js';
import { NOTHING, addAgentOfType, addChanges } from '../src/model/planned.js';
import { budgetChoices, forecastRange } from '../src/model/range.js';
import { agentLevels, firstPlan, setUse } from '../src/model/rollout.js';
import { periodFrom, periodWeights } from '../src/model/time.js';

const SEAT = 20;
const add = (list) => list.reduce((total, value) => total + value, 0);
/** Every choice from each list, together. */
const combine = (lists) =>
  Object.entries(lists).reduce(
    (all, [key, values]) => all.flatMap((one) => values.map((value) => ({ ...one, [key]: value }))),
    [{}],
  );
const near = (got, want) => Math.abs(got - want) <= 0.01 + Math.abs(want) * 1e-9;

/** What a month should cost: people, their seats, a ramp-up, growth after it, and each agent's work. */
function byHand({ groups, months, growth, agents }, first, month) {
  const rampOf = (age, length) => Math.min(1, age / length);
  const people = groups.map(({ n, use, from = first }) => {
    if (month < from) return 0;
    const age = month - from + 1;
    return n * (SEAT + use * rampOf(age, months) * (1 + growth) ** Math.max(0, age - months));
  });
  const work = agents.map(({ n, cost, from = first, steps }) =>
    month < from ? 0 : Math.round(n * rampOf(month - from + 1, steps)) * cost,
  );
  return { people: add(people), agents: add(work) };
}

const planOf = ({ first, length, groups, months, growth }) => {
  const people = Object.fromEntries(groups.map(({ name, n }) => [name, n]));
  const plan = groups.reduce(
    (next, { name, use }) => setUse(next, name, use),
    firstPlan(periodFrom(first, length), people),
  );
  return { ...plan, adoption: { months, growth } };
};
const amounts = (levels) => levels.map(([amount]) => amount);

/** Lists the combinations that don't match, so a failure says exactly which ones. */
function mismatches(all, plan, agentsOf = () => []) {
  return all.filter((item) => {
    const made = plan(item);
    const { total, seatFees, userSpend, agentSpend } = forecast(NEW_CUSTOMER, made);
    const agents = agentsOf(item, made);
    for (let month = item.first; month < item.first + item.length; month++) {
      const want = byHand({ ...item, agents }, item.first, month);
      if (
        !near(seatFees[month] + userSpend[month], want.people) ||
        !near(agentSpend[month], want.agents) ||
        !near(total[month], want.people + want.agents)
      )
        return true;
    }
    return false;
  });
}

const people = combine({
  developers: [0, 1, 55],
  others: [0, 150],
  codeUse: [...amounts(PEOPLE_LEVELS.Developers), 333.33],
  everydayUse: [...amounts(PEOPLE_LEVELS['Everyone else']), 12.5],
  months: [1, 3, 6, 12],
  growth: [0, 0.06, -0.05],
  first: [0, 5],
  length: [1, 3, 4, 12, 18],
}).map(({ developers, others, codeUse, everydayUse, ...rest }) => ({
  ...rest,
  groups: [
    { name: 'Developers', n: developers, use: codeUse },
    { name: 'Everyone else', n: others, use: everydayUse },
  ],
}));

const GROUPS = [
  { name: 'Developers', n: 55, use: 200 },
  { name: 'Everyone else', n: 150, use: 70 },
];
const LEVELS = [0, 1, 2, 3, 4];

describe('every combination for a new organization', () => {
  it(`is right for people: ${people.length.toLocaleString('en-US')} combinations`, () => {
    expect(mismatches(people, planOf)).toEqual([]);
  }, 60_000);

  it('is right for every agent, level, ramp-up, and first month: 2,800 combinations', () => {
    const all = combine({
      type: STARTER_AGENTS.map(({ name }) => name),
      level: LEVELS,
      steps: [1, 3, 6, 12],
      starts: [0, 1, 3],
      first: [0, 4],
      length: [1, 4, 12],
    })
      .filter(({ starts, length }) => starts < length)
      .map((item) => ({ ...item, groups: GROUPS, months: 3, growth: 0 }));
    const plan = (item) => {
      const next = addAgentOfType(NEW_CUSTOMER, planOf(item), {
        type: item.type,
        tasks: 1,
        start: item.first + item.starts,
      });
      const made = next;
      const [tasks] = agentLevels(NEW_CUSTOMER, made, item.type).levels[item.level];
      return setNewAgent(made, item.type, { tasks, buildUp: item.steps });
    };
    const agentsOf = (item, made) => {
      const cost = agentCost(NEW_CUSTOMER, made, item.type);
      // Claude Ship's amounts are pull requests for each developer. The rest are multiples of the typical amount.
      const typical = made.agents[item.type].tasks;
      if (item.type === 'Claude Ship')
        expect(Math.abs(typical - 55 * PULL_REQUESTS[item.level])).toBeLessThanOrEqual(5);
      return [{ n: typical, cost, from: item.first + item.starts, steps: item.steps }];
    };
    expect(all.length).toBe(2800);
    expect(mismatches(all, plan, agentsOf)).toEqual([]);
  }, 60_000);

  it('is right for a new group, whatever it uses Claude for', () => {
    const all = combine({
      work: WORK.map(({ id }) => id),
      level: LEVELS,
      n: [1, 40],
      joins: [0, 2],
      months: [1, 3, 6],
      first: [0, 4],
      length: [3, 12],
    }).map((item) => {
      const [use] = WORK.find(({ id }) => id === item.work).levels[item.level];
      const legal = { name: 'Legal', n: item.n, use, from: item.first + item.joins };
      return { ...item, growth: 0, groups: [...GROUPS, legal] };
    });
    const plan = ({ groups, ...item }) => {
      const [legal] = groups.slice(-1);
      const newGroup = { name: 'Legal', work: item.work, perUser: legal.use };
      return addChanges(NEW_CUSTOMER, planOf({ ...item, groups: GROUPS }), [
        { ...NOTHING, about: null, add: legal.n, from: legal.from, to: null, newGroup },
      ]);
    };
    expect(mismatches(all, plan)).toEqual([]);
  }, 60_000);

  it('gives the same answer after changing the dates as starting with those dates', () => {
    const dates = combine({ first: [0, 2, 5], length: [1, 3, 4, 12] });
    const wrong = [];
    for (const before of dates)
      for (const after of dates) {
        const start = (item) => {
          const plan = planOf({ ...item, groups: GROUPS, months: 3, growth: 0.02 });
          return addAgentOfType(NEW_CUSTOMER, plan, {
            type: 'Contract review',
            tasks: 1000,
            start: item.first,
          });
        };
        const active = {
          name: 'x',
          period: periodFrom(before.first, before.length),
          plan: start(before),
        };
        const moved = withPeriod(NEW_CUSTOMER, active, periodFrom(after.first, after.length)).plan;
        const [got, want] = [moved, start(after)].map((plan) => forecast(NEW_CUSTOMER, plan).total);
        for (let month = after.first; month < after.first + after.length; month++)
          if (!near(got[month], want[month])) wrong.push({ before, after, month });
      }
    expect(wrong).toEqual([]);
  });
});

describe('every budget', () => {
  const plans = combine({
    first: [0, 4],
    length: [1, 3, 12],
    months: [1, 6],
    agent: [null, 'Claude Ship', 'Contract review'],
  }).map((item) => {
    const plan = planOf({ ...item, groups: GROUPS, growth: 0 });
    const made = item.agent
      ? addAgentOfType(NEW_CUSTOMER, plan, {
          type: item.agent,
          tasks: 250,
          start: item.first,
        })
      : plan;
    const period = periodFrom(item.first, item.length);
    const weights = periodWeights(period);
    const result = forecast(NEW_CUSTOMER, made);
    const range = forecastRange(NEW_CUSTOMER, result, weights, made);
    const parts = budgetParts({ company: NEW_CUSTOMER, plan: made, result, weights });
    return { period, range, parts, result, weights };
  });
  const isWhole = ({ amount, split, monthly }) =>
    add(Object.values(split)) === amount && add(monthly) === amount;

  it('adds up by group, agent, and month, at every buffer and after every edit', () => {
    for (const { period, range, parts } of plans) {
      expect(add(parts.map(({ forecast }) => forecast))).toBeCloseTo(range.estimate, 6);
      const view = { parts, range, changes: [] };
      for (const { share, amount } of budgetChoices(range)) {
        const budget = draftBudget({ draft: null, period, confidence: share }, view);
        expect(budget.amount).toBe(amount);
        expect(isWhole(budget)).toBe(true);
        for (const edit of [
          { amount: amount + 12345 },
          { month: 0, value: 999 },
          { name: parts[0].name, value: 777 },
        ]) {
          const draft = changeBudget(null, budget, edit);
          const next = draftBudget({ draft, period }, view);
          expect(isWhole(next)).toBe(true);
          if (edit.month != null) expect(next.monthly[0]).toBe(999);
          if (edit.name) expect(next.split[edit.name]).toBe(777);
        }
        // Limits are the budget without seats.
        const limits = add(Object.values(limitsByPart(budget)).map(add));
        const seats = add(parts.flatMap((part) => part.seats ?? []));
        expect(Math.abs(limits + seats - amount)).toBeLessThan(parts.length * 12);
      }
    }
  });
  it('has a range that is 25% of people’s usage and 45% of each agent, combined', () => {
    for (const { range, result, weights } of plans) {
      const miss = add(
        weights.map((weight, month) =>
          weight
            ? Math.hypot(
                result.userSpend[month] * 0.25,
                ...Object.values(result.agents).map(({ total }) => total[month] * 0.45),
              )
            : 0,
        ),
      );
      expect(range.high - range.estimate).toBeCloseTo(miss, 6);
      expect(range.estimate - range.low).toBeCloseTo(miss, 6);
      expect(startingBudget(range)).toBeGreaterThanOrEqual(range.high - 1);
    }
  });
});

it('levels of other agents are multiples of the typical amount', () => {
  const plan = addAgentOfType(NEW_CUSTOMER, firstPlan(periodFrom(0, 3)), {
    type: 'Contract review',
    tasks: 1000,
    start: 0,
  });
  expect(amounts(agentLevels(NEW_CUSTOMER, plan, 'Contract review').levels)).toEqual(
    AGENT_LEVELS.map(([times]) => times * 1000),
  );
});
