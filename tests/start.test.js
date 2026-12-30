import { describe, expect, it } from 'vitest';
import { costSource } from '../src/data/costSources.js';
import { NEW_CUSTOMER, STARTER_AGENTS } from '../src/data/newCustomer.js';
import { sum } from '../src/lib/math.js';
import { forecast } from '../src/model/forecast.js';
import { addNewAgent, agentCost, agentInfo } from '../src/model/agentPlan.js';
import { addUsers } from '../src/model/people.js';
import { AGENT_MISS, USAGE_MISS, forecastRange } from '../src/model/range.js';
import {
  agentLevels,
  firstPlan,
  plannedAgents,
  resizeAgents,
  setUse,
  suggestedAgent,
} from '../src/model/rollout.js';
import {
  DEFAULT_PERIOD,
  monthsIn,
  periodFrom,
  periodLabel,
  periodWeights,
} from '../src/model/time.js';

const usual = firstPlan(DEFAULT_PERIOD);
const first = { ...usual, adoption: null }; // typical use from the start, so the sums are simple
const over = (list) => sum(list.slice(0, 3));
const total = (plan) => over(forecast(NEW_CUSTOMER, plan).total);
const withAgent = (plan, id, tasks) => {
  const { name } = STARTER_AGENTS.find((type) => type.id === id);
  const suggested = suggestedAgent(NEW_CUSTOMER, plan, id);
  return addNewAgent(NEW_CUSTOMER, plan, {
    name,
    benchmark: name,
    tasks: tasks ?? suggested.tasks,
    start: 0,
  });
};
const near = (a, b) => expect(Math.abs(a / b - 1)).toBeLessThan(0.001);

describe('a new deployment', () => {
  it('starts from usage, seats, and nothing for agents nobody added', () => {
    const result = forecast(NEW_CUSTOMER, first);
    expect(over(result.agentSpend)).toBe(0);
    expect(over(result.seatFees)).toBe(200 * 20 * 3);
    near(over(result.userSpend), (50 * 200 + 150 * 70) * 3);
  });
  it('follows the amount someone enters', () => {
    const edited = setUse(first, 'Developers', 225);
    near(total(edited) - total(first), 50 * (225 - 200) * 3);
  });
  it('adds exactly what an agent costs', () => {
    const plan = withAgent(first, 'support', 1000);
    const cost = agentCost(NEW_CUSTOMER, plan, 'Issue resolution');
    expect(total(plan) - total(first)).toBeCloseTo(1000 * cost * 3, 4);
  });
  it('suggests more work for more people, and for developers where that matters', () => {
    const larger = addUsers(NEW_CUSTOMER, first, 'Developers', 500);
    for (const { id } of STARTER_AGENTS) {
      const [small, large] = [first, larger].map((plan) => suggestedAgent(NEW_CUSTOMER, plan, id));
      expect(large.tasks).toBeGreaterThanOrEqual(small.tasks);
      expect(small.tasks).toBeGreaterThan(0);
    }
    expect(suggestedAgent(NEW_CUSTOMER, larger, 'code').tasks).toBe(2500);
  });
  it('has five different levels for every agent, from light to heavy, starting at typical', () => {
    for (const size of [5, 50, 4000]) {
      const sized = addUsers(
        NEW_CUSTOMER,
        addUsers(NEW_CUSTOMER, first, 'Developers', size),
        'Everyone else',
        size,
      );
      for (const { id, name } of STARTER_AGENTS) {
        const plan = withAgent(sized, id);
        const amounts = agentLevels(NEW_CUSTOMER, plan, name).levels.map(([amount]) => amount);
        expect(amounts).toEqual([...new Set(amounts)].sort((a, b) => a - b));
        expect(amounts[0]).toBeGreaterThan(0);
        expect(plan.agents[name].tasks).toBe(amounts[2]);
      }
    }
  });
  it('keeps an agent at its level when the headcount changes, unless someone typed a number', () => {
    const resized = (tasks) => {
      const plan = withAgent(first, 'code', tasks);
      const next = addUsers(NEW_CUSTOMER, plan, 'Developers', 100);
      return resizeAgents(NEW_CUSTOMER, plan, next).agents['Claude Ship'].tasks;
    };
    expect(resized(500)).toBe(1000); // heavy: 10 for each developer
    expect(resized(250)).toBe(500); // typical: 5
    expect(resized(333)).toBe(333);
  });
  it('gives every tile an agent with an explained cost', () => {
    for (const { id, name } of STARTER_AGENTS) {
      const plan = withAgent(first, id);
      expect(costSource(NEW_CUSTOMER, plan, name)).toMatchObject({ kind: 'estimate' });
      expect(costSource(NEW_CUSTOMER, plan, name).text).toMatch(/^A typical cost for one /);
      expect(agentInfo(NEW_CUSTOMER, plan, name).past).toHaveLength(3);
    }
  });
  it('has a range made of what could differ, and never the seats', () => {
    const plan = withAgent(first, 'support');
    const result = forecast(NEW_CUSTOMER, plan);
    const { low, high, estimate } = forecastRange(
      NEW_CUSTOMER,
      result,
      periodWeights(DEFAULT_PERIOD),
      plan,
    );
    const miss = sum(
      [0, 1, 2].map((m) =>
        Math.hypot(result.userSpend[m] * USAGE_MISS, result.agentSpend[m] * AGENT_MISS),
      ),
    );
    expect(high - estimate).toBeCloseTo(miss, 4);
    expect(estimate - low).toBeCloseTo(miss, 4);
  });
});

it('a period is a start month and a length', () => {
  expect(periodFrom(0, 3)).toEqual({ type: 'quarter' });
  expect(periodFrom(0, 12)).toEqual({ type: 'year' });
  expect(periodLabel(periodFrom(5, 6))).toBe('June to November 2027');
  for (const [from, months] of [
    [0, 3],
    [0, 12],
    [4, 1],
    [11, 6],
  ])
    expect(monthsIn(periodFrom(from, months))).toBe(months);
});

describe('building up to typical use', () => {
  const usage = (plan) => forecast(NEW_CUSTOMER, plan).userSpend;
  const typical = 50 * 200 + 150 * 70;
  it('takes three equal steps unless someone says otherwise, and never changes the seats', () => {
    [1 / 3, 2 / 3, 1, 1].forEach((share, month) => near(usage(usual)[month], typical * share));
    expect(over(forecast(NEW_CUSTOMER, usual).seatFees)).toBeCloseTo(200 * 20 * 3, 6);
  });
  it('grows only after that', () => {
    const plan = { ...firstPlan(periodFrom(0, 12)), adoption: { months: 2, growth: 0.1 } };
    [0.5, 1, 1.1, 1.21].forEach((share, month) => near(usage(plan)[month], typical * share));
  });
  it('starts when people do', () => {
    const plan = firstPlan(periodFrom(3, 3));
    near(usage(plan)[3], typical / 3);
    near(usage(plan)[5], typical);
  });
  it('lists agents in the same order, however they were added', () => {
    const add = (ids) => ids.reduce((plan, id) => withAgent(plan, id), usual);
    const [one, two] = [
      ['marketing', 'code', 'support'],
      ['support', 'marketing', 'code'],
    ].map(add);
    expect(plannedAgents(one)).toEqual(['Claude Ship', 'Issue resolution', 'Campaign reports']);
    expect(plannedAgents(two)).toEqual(plannedAgents(one));
  });
});
