import { describe, expect, it } from 'vitest';
import { TRIED, companyFor, getCompany } from '../src/data/companies.js';
import { costSource } from '../src/data/costSources.js';
import { sum } from '../src/lib/math.js';
import { spendInMonth } from '../src/model/actuals.js';
import {
  budgetParts,
  adjustBudget,
  carryOver,
  draftBudget,
  limitSchedule,
  withLatest,
} from '../src/model/budgets.js';
import { listChanges } from '../src/model/changes.js';
import { EVERYONE } from '../src/model/constants.js';
import { forecast } from '../src/model/forecast.js';
import { STARTING_PLAN, approvedForecast, pastForecast } from '../src/model/forecasts.js';
import { EMPTY_PLAN } from '../src/model/plan.js';
import {
  addNewAgent,
  ownCostReady,
  setAgentCost,
  setAgentModel,
  setMaxWork,
  setSwitched,
  agentCost,
  setWork,
} from '../src/model/agentPlan.js';
import { addUsers } from '../src/model/people.js';
import { budgetChoices, forecastRange } from '../src/model/range.js';
import { periodWeights } from '../src/model/time.js';
import { spentByMonth, trackBudget, trackParts } from '../src/model/tracking.js';

const before = getCompany('small');
const now = getCompany('february');
const plan = { ...STARTING_PLAN, span: [0, 2] };
const weights = periodWeights({ type: 'quarter' });
const result = forecast(now, plan);
const { budget } = approvedForecast(before, 1);
const total = (company, some) => sum(forecast(company, some).total.slice(0, 3));

describe('a forecast partway through', () => {
  it('shows what was spent in finished months, whatever someone plans', () => {
    const january = spendInMonth(now.past.at(-1));
    const plans = [
      plan,
      addUsers(now, plan, EVERYONE, 100),
      setWork(plan, 'Issue resolution', 50000),
    ];
    for (const some of plans) expect(forecast(now, some).total[0]).toBeCloseTo(january, 4);
    expect(result.agentSpend[0] + result.userSpend[0] + result.seatFees[0]).toBeCloseTo(january, 4);
  });
  it('learns from them: the months left start from the latest one', () => {
    const agent = 'Issue resolution';
    const { tasks } = result.agents[agent];
    expect(tasks[0]).toBe(now.past.at(-1).agents[agent].tasks);
    expect(tasks[1]).toBeGreaterThan(forecast(before, plan).agents[agent].tasks[1] * 2);
  });
  it('keeps everything before them the same', () => {
    expect(now.past.slice(0, 11)).toMatchObject(before.past);
  });
  it('averages what someone enters over the months left', () => {
    const { tasks } = forecast(now, setWork(plan, 'Lead research', 9000)).agents['Lead research'];
    expect((tasks[1] + tasks[2]) / 2).toBeCloseTo(9000, -1);
  });
  it('adds users only from now on', () => {
    const { users } = forecast(now, addUsers(now, plan, 'Sales', 40));
    expect(users.slice(0, 3).map((count) => count - result.users[0])).toEqual([0, 20, 40]);
  });
  it('has changes that still add up', () => {
    const some = setWork(addUsers(now, plan, 'Sales', 40), 'Lead research', 9000);
    const added = sum(listChanges(now, some, weights).map(({ amount }) => amount));
    expect(added).toBeCloseTo(total(now, some) - total(now, EMPTY_PLAN), 2);
  });
  it('is only unsure about the months left', () => {
    const range = forecastRange(now, result, weights, plan);
    expect(range.months[0]).toEqual([result.total[0], result.total[0]]);
    expect(range.high).toBeGreaterThan(range.estimate);
    expect(range.spent).toBeCloseTo(result.total[0], 4);
    for (const { amount } of budgetChoices(range)) expect(amount).toBeGreaterThan(range.spent);
  });
  it('works for one department, and once every month is finished', () => {
    const sales = companyFor('february', ['Sales']);
    expect(forecast(sales, plan).total[0]).toBeGreaterThan(0);
    const only = { ...plan, span: [0, 0] };
    const range = forecastRange(
      now,
      forecast(now, only),
      periodWeights({ type: 'custom', from: 0, to: 0 }),
      only,
    );
    expect(range.low).toBe(range.high);
  });
});

describe('a budget partway through', () => {
  const spent = spentByMonth(now, budget);
  const tracked = trackBudget({ company: now, budget, result });
  it('is the one the page would have made before', () => {
    const { name, planned: tasks } = TRIED;
    const agent = { name, benchmark: name, tasks, start: 0, department: 'Finance' };
    const made = addNewAgent(before, plan, agent);
    const then = forecast(before, made);
    const parts = budgetParts({ company: before, plan: made, result: then, weights });
    const range = forecastRange(before, then, weights, made);
    const same = draftBudget({ period: { type: 'quarter' } }, { parts, range, changes: [] });
    expect(budget.amount).toBe(same.amount);
    expect(budget.monthly).toEqual(same.monthly);
  });
  it('is likely to end at actual spend, then the latest forecast', () => {
    expect(tracked.isPartway).toBe(true);
    expect(tracked.spent).toBeCloseTo(spent[0], 4);
    expect(tracked.total).toBeCloseTo(sum(result.total.slice(0, 3)), 4);
    expect(sum(tracked.rows.map(({ spend }) => spend))).toBeCloseTo(tracked.total, 4);
  });
  it('explains the difference from the forecast it was made from', () => {
    const { comparison, actual, forecast: expected } = tracked.periods[0];
    expect(sum(comparison.reasons.map(({ effect }) => effect))).toBeCloseTo(actual - expected, -1);
    expect(comparison.reasons[0].name).toBe('Issue resolution');
  });
  it('keeps its total when the difference goes into the months left, over or under', () => {
    for (const actual of [spent, [200000], [260293], [260293, 100000]]) {
      const carried = carryOver(budget, actual);
      expect(sum(carried.monthly)).toBe(budget.amount);
      expect(carried.monthly.slice(0, actual.length)).toEqual(actual.map(Math.round));
      const change = sum(actual.map(Math.round)) - sum(budget.monthly.slice(0, actual.length));
      const left = (some) => sum(some.monthly.slice(actual.length));
      expect(left(budget) - left(carried)).toBe(change);
    }
  });
  it('leaves nothing, and never less, when the money is gone', () => {
    expect(carryOver(budget, [900000]).monthly).toEqual([900000, 0, 0]);
    expect(carryOver(budget, [1, 2, 3])).toBe(budget);
    expect(carryOver(budget, [])).toBe(budget);
  });
  it('moves the limits for the months left, and only those', () => {
    const limit = (some, month) => {
      const { organization, inConsole } = limitSchedule({ budget: some, scope: null })[month];
      return organization + sum(inConsole.map(({ suggested }) => suggested));
    };
    const parts = budgetParts({ company: now, plan, result, weights });
    const carried = withLatest(carryOver(budget, spent), parts);
    const change = carried.monthly[1] - budget.monthly[1];
    expect(Math.abs(limit(carried, 1) - limit(budget, 1) - change)).toBeLessThan(200);
  });
});

describe('an agent that has its own cost now', () => {
  const { name, example, costs } = TRIED;
  it('keeps the example, and the same forecast, until someone switches', () => {
    expect(ownCostReady(now, plan, name)).toMatchObject({ example, own: costs });
    expect(agentCost(now, plan, name)).toBe(example);
    expect(costSource(now, plan, name).kind).toBe('estimate');
    expect(total(now, setSwitched(plan, name, false))).toBe(total(now, plan));
  });
  it('uses its own cost after that, and can go back', () => {
    const switched = setSwitched(plan, name, true);
    const { tasks } = forecast(now, plan).agents[name];
    expect(costSource(now, switched, name).kind).toBe('actual');
    expect(total(now, switched) - total(now, plan)).toBeCloseTo(
      (tasks[1] + tasks[2]) * (costs - example),
      2,
    );
    expect(total(now, setSwitched(switched, name, false))).toBe(total(now, plan));
  });
  it('never changes the approved budget', () => {
    expect(trackBudget({ company: now, budget, result }).budget.amount).toBe(budget.amount);
  });
});

describe('where a cost comes from', () => {
  const agent = { name: 'New one', benchmark: 'Contract review', tasks: 1000, start: 0 };
  const added = addNewAgent(before, plan, agent);
  it('has one label for each kind of source', () => {
    const kind = (some, name = 'New one') => costSource(before, some, name).kind;
    expect(kind(added)).toBe('estimate');
    expect(kind(setAgentCost(added, 'New one', 3))).toBe('entered');
    expect(kind(setAgentModel(before, added, 'New one', 3))).toBe('estimate');
    expect(kind(plan, 'Issue resolution')).toBe('actual');
  });
  it('lets an agent just added have a max and a model', () => {
    const cost = (some) => sum(forecast(before, some).agents['New one'].total.slice(0, 3));
    expect(cost(added)).toBeCloseTo(12000, 4);
    expect(cost(setMaxWork(added, 'New one', 600))).toBeCloseTo(7200, 4);
    expect(cost(setAgentModel(before, added, 'New one', 3))).toBeCloseTo(600, 4); // Haiku costs a twentieth of Sonnet
  });
});

describe('unspent budget', () => {
  const spent = spentByMonth(now, budget);
  const quiet = {
    ...budget,
    monthly: budget.monthly.map((amount, i) => (i ? amount : amount + 40000)),
  };
  const roomy = { ...quiet, amount: budget.amount + 40000 };
  const busy = (extra) => ({
    ...result,
    total: result.total.map((amount, month) => (month === 2 ? roomy.monthly[2] + extra : amount)),
  });
  const calm = {
    ...result,
    total: result.total.map((amount, month) => (month === 1 ? 1000 : amount)),
  };
  it('goes only to a later month that needs it, and never more than there is', () => {
    const unspent = Math.floor(roomy.monthly[0] - spent[0]);
    expect(unspent).toBeGreaterThan(20000);
    for (const extra of [5000, 20000, 500000]) {
      const some = { ...busy(extra), total: busy(extra).total.map((v, m) => (m === 1 ? 1000 : v)) };
      const moved = adjustBudget(roomy, spent, some);
      expect(sum(moved.monthly)).toBe(sum(roomy.monthly));
      expect(moved.monthly[1]).toBe(roomy.monthly[1]);
      expect(moved.monthly[2] - roomy.monthly[2]).toBe(Math.min(extra, unspent));
      const planned = (some, i) => sum(Object.values(some.plan).map((row) => row[i]));
      expect(planned(moved, 2) - planned(roomy, 2)).toBeCloseTo(Math.min(extra, unspent), 4);
      expect(moved.monthly[0]).toBeGreaterThanOrEqual(Math.floor(spent[0]));
    }
  });
  it('stays where it is when no month needs it', () => {
    const none = { ...calm, total: calm.total.map((v, m) => (m === 2 ? 1000 : v)) };
    expect(adjustBudget(roomy, spent, none).monthly).toEqual(roomy.monthly);
  });
  it('lowers the months left when spend is over, as before', () => {
    expect(adjustBudget(budget, spent, result).monthly).toEqual(carryOver(budget, spent).monthly);
  });
});

describe('tracking each group and agent', () => {
  const add = (rows, field) => sum(rows.map((row) => row[field]));
  it('adds up to the quarter’s budget, actual spend, and where it’s heading', () => {
    const rows = trackParts({ company: now, budget, result });
    const tracked = trackBudget({ company: now, budget, result });
    expect(add(rows, 'budget')).toBeCloseTo(budget.amount, 0);
    expect(add(rows, 'actual')).toBeCloseTo(tracked.spent, 0);
    expect(add(rows, 'projected')).toBeCloseTo(tracked.total, 0);
  });
  it('adds up for a finished year too, including agents that started after its budget', () => {
    const { budget: year } = pastForecast(now);
    const rows = trackParts({ company: now, budget: year });
    expect(add(rows, 'budget')).toBeCloseTo(year.amount, 0);
    expect(add(rows, 'projected')).toBeCloseTo(
      trackBudget({ company: now, budget: year }).total,
      0,
    );
    expect(rows.some(({ hasBudget }) => !hasBudget)).toBe(true);
  });
});
