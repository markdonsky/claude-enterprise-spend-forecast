// One group of tests for each problem someone found while using the prototype, so none of them comes back.
import { describe, expect, it } from 'vitest';
import { companyFor } from '../src/data/companies.js';
import { NEW_CUSTOMER } from '../src/data/newCustomer.js';
import { axisFor } from '../src/lib/chart.js';
import { axisDollars, dollarLabels } from '../src/lib/format.js';
import { sum } from '../src/lib/math.js';
import { addNewAgent } from '../src/model/agentPlan.js';
import { typicalUse } from '../src/model/breakdown.js';
import { allOverPlan, usingMore } from '../src/model/bufferCheck.js';
import { budgetParts, draftBudget, shortfall } from '../src/model/budgets.js';
import {
  growthDrivers,
  changesByRow,
  changesSoFar,
  removedChange,
  restoreEdit,
} from '../src/model/drivers.js';
import { setMaxWork, setWork } from '../src/model/agentPlan.js';
import { listChanges } from '../src/model/changes.js';
import { listEdits } from '../src/model/edits.js';
import { forecast } from '../src/model/forecast.js';
import { STARTING_PLAN, approvedForecast, pastForecast } from '../src/model/forecasts.js';
import { tabStatus } from '../src/components/shared/Tabs.jsx';
import { modelEffect, setShares } from '../src/model/mix.js';
import { addUsers } from '../src/model/people.js';
import { forecastRange } from '../src/model/range.js';
import { readChanges } from '../src/model/readChanges.js';
import { SPEND_GOAL } from '../src/model/readExpected.js';
import { firstPlan } from '../src/model/rollout.js';
import { periodFrom, periodWeights, totalFor } from '../src/model/time.js';
import { trackBudget } from '../src/model/tracking.js';

const company = companyFor('february');
const before = companyFor('small');
const q1 = { ...STARTING_PLAN, span: [0, 2] };
const q2 = { ...STARTING_PLAN, span: [3, 5] };
const firstQuarter = periodFrom(0, 3);
const small = firstPlan(firstQuarter, { Developers: 10, 'Everyone else': 20 });

describe('moving a difference so far into the months left', () => {
  const { budget } = approvedForecast(before, 1);
  const result = forecast(company, q1);
  const approved = trackBudget({ company, budget, result });
  const moved = trackBudget({ company, budget, result, carries: true });
  const running = ({ rows }, i) => sum(rows.slice(0, i + 1).map((row) => row.spend - row.budget));

  it('starts from January going $8,589 over', () => {
    expect(approved.gap).toBeCloseTo(8589, -1);
    expect(running(approved, 0)).toBeCloseTo(approved.gap, 6);
  });
  it('leaves nothing over in January once its budget matches what was spent', () => {
    expect(moved.rows[0].budget).toBe(Math.round(moved.rows[0].spend));
    expect(Math.abs(running(moved, 0))).toBeLessThan(1);
  });
  it('keeps the approved budget, the total, and how the quarter ends', () => {
    expect(moved.rows.map((row) => row.before)).toEqual(budget.monthly);
    expect(sum(moved.rows.map((row) => row.budget))).toBeCloseTo(budget.amount, 0);
    expect(running(moved, 2)).toBeCloseTo(running(approved, 2), 0);
    expect(moved.gap).toBe(approved.gap);
    expect(moved.total).toBe(approved.total);
    expect(moved.status).toBe(approved.status);
  });
  it('measures later months, groups, and agents against the lower budgets', () => {
    const later = ({ rows }) => sum(rows.slice(1).map((row) => row.spend - row.budget));
    expect(later(moved)).toBeCloseTo(later(approved) + approved.gap, 0);
    const over = ({ short }) => sum(short.flatMap((part) => part.over.map((month) => month.over)));
    expect(over(moved)).toBeGreaterThan(over(approved));
  });
  it('does the same with unspent budget', () => {
    const larger = {
      ...budget,
      monthly: budget.monthly.map((value, i) => value + (i === 0 ? 20000 : 0)),
      amount: budget.amount + 20000,
    };
    const [was, now] = [false, true].map((carries) =>
      trackBudget({ company, budget: larger, result, carries }),
    );
    expect(now.isCarried).toBe(true);
    expect(sum(now.rows.map((row) => row.budget))).toBeCloseTo(larger.amount, 0);
    expect(running(now, 2)).toBeCloseTo(running(was, 2), 0);
    expect(now.rows[0].budget).toBeLessThan(was.rows[0].budget);
  });
  it('changes nothing until someone chooses it', () => {
    expect(approved.isCarried).toBe(false);
    expect(approved.rows.map((row) => row.budget)).toEqual(budget.monthly);
  });
});

describe('usage per person after a change of model', () => {
  const haiku = setShares(NEW_CUSTOMER, small, 'Developers', 'models', [0, 0, 0, 100]);

  it.each([
    ['before', small, 113],
    ['after a move to Haiku', haiku, 49],
  ])('matches what the forecast charges, %s', (_, plan, each) => {
    const { userSpend } = forecast(NEW_CUSTOMER, plan);
    expect(Math.round(userSpend[2] / 30)).toBe(each);
    expect(typicalUse(NEW_CUSTOMER, plan)).toContain(`$${each} per person per month`);
  });
  it('is unchanged without a change of model', () => {
    expect(modelEffect(NEW_CUSTOMER, small, 'Developers')).toBe(1);
    expect(modelEffect(company, q2, 'Engineering')).toBe(1);
  });
});

describe('a budget below its forecast', () => {
  const period = periodFrom(3, 3);
  const weights = periodWeights(period);
  const result = forecast(company, q2);
  const range = forecastRange(company, result, weights, q2);
  const parts = budgetParts({ company, plan: q2, result, weights });
  const draft = (amount) =>
    draftBudget({ draft: { amount }, period }, { parts, range, changes: [] });

  it('says nothing if the budget covers the forecast', () => {
    expect(shortfall(draft(Math.ceil(range.estimate)), company.lastActual)).toBeNull();
    expect(shortfall(draft(Math.round(range.estimate * 1.2)), company.lastActual)).toBeNull();
  });
  it('says how much is missing, and which groups and agents go without', () => {
    const low = draft(700000);
    const gap = shortfall(low, company.lastActual);
    expect(gap.short).toBeCloseTo(low.forecast - 700000, 0);
    expect(sum(gap.parts.map(({ short }) => short))).toBeCloseTo(gap.short, -1);
    const sizes = gap.parts.map(({ short }) => short);
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    for (const { day, month } of gap.parts.filter(({ day }) => day != null)) {
      expect(day).toBeGreaterThanOrEqual(1);
      expect(month).toBeGreaterThanOrEqual(3);
      expect(month).toBeLessThanOrEqual(5);
    }
    expect(gap.parts.some(({ day }) => day != null)).toBe(true);
  });
});

describe('a spend target in a description', () => {
  const read = (text) => readChanges(text, NEW_CUSTOMER, small);
  it.each([
    'Keep our quarterly spend below $4,000 and add 5 Developers in February',
    'Add 5 Developers in February but keep total spend under $4,000',
    '5 people join Developers in February, max $4,000',
  ])('keeps the people and explains the target: %s', (text) => {
    const { items, problem } = read(text);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ add: 5, from: 1, about: { name: 'Developers' } });
    expect(problem).toContain(SPEND_GOAL);
    expect(problem).toContain('isn’t included');
    expect(problem).not.toMatch(/price/i);
  });
  it.each(['Limit spend to $4k', 'Stay within $5,000', 'Reduce spend to 4,000 dollars'])(
    'adds nothing for a target alone: %s',
    (text) => expect(read(text)).toMatchObject({ items: [], problem: SPEND_GOAL }),
  );
  it.each([
    ['Issue resolution costs less than $2 per issue in May', 2],
    ['Issue resolution’s cost drops to $1 in May', 1],
  ])('still reads an agent’s price: %s', (text, cost) => {
    const { items, problem } = readChanges(text, company, q2);
    expect(problem).toBeNull();
    expect(items[0]).toMatchObject({ cost });
  });
  it('doesn’t call other amounts prices', () => {
    const { items, problem } = read('Give Developers another $500');
    expect(items).toHaveLength(0);
    expect(problem).not.toMatch(/price/i);
  });
});

describe('removing a change', () => {
  it('keeps its name, and adding it back restores the plan', () => {
    const plan = addUsers(company, q2, 'Sales', 10, 3);
    const [edit] = listEdits(company, plan);
    const removed = removedChange(plan, edit);
    expect(removed.title).toBe(edit.title);
    expect(removed.title).toBeTruthy();
    const restored = restoreEdit(removed.after, removed.before, removed.after);
    expect(forecast(company, restored).total).toEqual(forecast(company, plan).total);
  });
});

describe('a new customer’s changes', () => {
  const weights = periodWeights(firstQuarter);
  const total = (plan) => totalFor(forecast(NEW_CUSTOMER, plan).total, weights);
  const haiku = setShares(NEW_CUSTOMER, small, 'Developers', 'models', [0, 0, 0, 100]);
  const { items } = readChanges('Add 5 Developers in February', NEW_CUSTOMER, haiku);
  const plan = { ...haiku, expected: items };

  it('lists none for a forecast nobody has changed, or for anyone with past usage', () => {
    expect(changesSoFar(NEW_CUSTOMER, small, weights)).toMatchObject({ rows: [], total: 0 });
    expect(changesSoFar(company, q2, periodWeights(periodFrom(3, 3)))).toBeNull();
  });
  it('lists each change, and they add up to the difference in the forecast', () => {
    const changes = changesSoFar(NEW_CUSTOMER, plan, weights);
    expect(changes.rows.map(({ type }) => type).sort()).toEqual(['Models', 'New people']);
    expect(changes.total).toBeCloseTo(total(plan) - total(small), 6);
  });
  it('can remove each one and add it back', () => {
    for (const row of changesSoFar(NEW_CUSTOMER, plan, weights).rows) {
      const { before, after } = removedChange(plan, row);
      expect(total(after)).not.toBeCloseTo(total(plan), 0);
      expect(total(restoreEdit(after, before, after))).toBeCloseTo(total(plan), 6);
    }
  });
});

describe('a new customer’s breakdown says how much comes from their changes', () => {
  const weights = periodWeights(firstQuarter);
  const total = (plan) => totalFor(forecast(NEW_CUSTOMER, plan).total, weights);
  const haiku = setShares(NEW_CUSTOMER, small, 'Developers', 'models', [0, 0, 0, 100]);
  const { items } = readChanges('Add 5 Developers in February', NEW_CUSTOMER, haiku);
  const both = { ...haiku, expected: items };
  const byRow = (plan) => {
    const changes = changesSoFar(NEW_CUSTOMER, plan, weights);
    return {
      changes,
      rows: changesByRow(NEW_CUSTOMER, forecast(NEW_CUSTOMER, plan), changes.beforeResult, weights),
    };
  };
  const shown = (rows) =>
    Object.fromEntries(
      Object.entries(rows)
        .filter(([, { change }]) => Math.abs(change) >= 0.5)
        .map(([key, { change }]) => [key, Math.round(change)]),
    );

  it('matches the example: $8,600, then $4,731 with Haiku, then $4,985 with 5 more developers', () => {
    expect(Math.round(total(small))).toBe(8600);
    expect(Math.round(total(haiku))).toBe(4731);
    expect(Math.round(total(both))).toBe(4985);
  });
  it('puts a move to Haiku on the Usage row only', () => {
    const { changes, rows } = byRow(haiku);
    expect(shown(rows)).toEqual({ usage: -3869 });
    expect(Math.round(changes.before)).toBe(8600);
  });
  it('puts new people on both the Seats and Usage rows', () => {
    const { changes, rows } = byRow(both);
    expect(Object.keys(shown(rows)).sort()).toEqual(['seats', 'usage']);
    expect(Math.round(changes.before)).toBe(8600);
  });
  it('adds up to the Your changes total', () => {
    for (const plan of [haiku, both]) {
      const { changes, rows } = byRow(plan);
      expect(sum(Object.values(rows).map(({ change }) => change))).toBeCloseTo(changes.total, 6);
      expect(changes.before + changes.total).toBeCloseTo(total(plan), 6);
    }
  });
  it('shows no lines once both changes are removed', () => {
    const { changes } = byRow(small);
    expect(changes.rows).toEqual([]);
  });
  it('says when a model change applies: every month of the forecast', () => {
    const { changes } = byRow(haiku);
    expect(changes.rows[0].when).toBe('January to March 2027');
  });
});

describe('chart labels', () => {
  const labels = (values) => values.map(dollarLabels(values));
  it('shows small amounts exactly', () => {
    expect(labels([2287, 2943, 3370])).toEqual(['$2,287', '$2,943', '$3,370']);
  });
  it('adds a decimal only if two amounts would look the same', () => {
    expect(labels([24100, 24400, 31000])).toEqual(['$24.1K', '$24.4K', '$31.0K']);
    expect(labels([322000, 348000, 374000])).toEqual(['$322K', '$348K', '$374K']);
    expect(labels([950000, 1040000])).toEqual(['$950K', '$1.04M']);
  });
  it('gives every line on the axis its own label', () => {
    for (const most of [60, 400, 900, 3500, 9000, 45000, 360000, 2400000]) {
      const { ticks } = axisFor(most);
      expect(new Set(ticks.map(axisDollars)).size).toBe(ticks.length);
    }
  });
});

describe('what if a group or agent goes over plan', () => {
  const period = periodFrom(0, 3);
  let plan = firstPlan(period, { Developers: 10, 'Everyone else': 20 });
  plan = addNewAgent(NEW_CUSTOMER, plan, {
    name: 'Claude Ship',
    benchmark: 'Claude Ship',
    tasks: 50,
  });
  plan = addNewAgent(NEW_CUSTOMER, plan, {
    name: 'Claude Tag',
    benchmark: 'Claude Tag',
    tasks: 100,
  });
  const weights = periodWeights(period);
  const estimate = totalFor(forecast(NEW_CUSTOMER, plan).total, weights);
  const bars = usingMore(NEW_CUSTOMER, plan, weights, estimate);
  it('splits people from agents', () => {
    expect(
      bars
        .filter(({ kind }) => kind === 'people')
        .map(({ name }) => name)
        .sort(),
    ).toEqual(['Developers', 'Everyone else']);
    expect(
      bars
        .filter(({ kind }) => kind === 'agents')
        .map(({ name }) => name)
        .sort(),
    ).toEqual(['Claude Ship', 'Claude Tag']);
  });
  it('adds up to the same extra spend when they all go over plan at once', () => {
    const extra = sum(bars.map(({ after, before }) => after - before));
    expect(allOverPlan(NEW_CUSTOMER, plan, weights) - estimate).toBeCloseTo(extra, 0);
  });
});

it('shows what a finished period actually spent in its summary cards', () => {
  const company = companyFor('february');
  const past = pastForecast(company);
  const [spent, , track] = tabStatus({ company, active: past, forecast: 1, result: undefined });
  expect(spent.status).toBe('$1,414,630 spent');
  expect(track.status).toBe('$229,630 over');
});

describe('more work than an agent’s maximum', () => {
  const name = 'Claude Ship';
  const { most, total } = forecast(company, q2).agents[name];
  const plan = setWork(q2, name, most[5] + 300);
  const titles = (some) => listEdits(company, some).map(({ title }) => title);
  const limit = `${name}: ${most[5].toLocaleString('en-US')} pull requests per month, the maximum`;

  it('names the maximum, which is what the forecast uses', () => {
    expect(titles(plan)).toEqual([limit]);
    expect(forecast(company, plan).agents[name].tasks[5]).toBe(most[5]);
    expect(forecast(company, plan).agents[name].total[5]).toBeCloseTo(total[5], 6);
  });
  it('says the same wherever the change is described', () => {
    const weights = periodWeights(periodFrom(3, 3));
    const wrong = (most[5] + 300).toLocaleString('en-US');
    const result = forecast(company, plan);
    expect(JSON.stringify(growthDrivers(company, plan, result, weights))).not.toContain(wrong);
    expect(JSON.stringify(listChanges(company, plan, weights))).not.toContain(wrong);
  });
  it('keeps an amount below the maximum, and one that raises it', () => {
    expect(titles(setWork(q2, name, 1500))).toEqual([`${name}: 1,500 pull requests per month`]);
    const raised = setMaxWork(setWork(q2, name, 3000), name, 3000);
    expect(titles(raised)).toContain(`${name}: 3,000 pull requests per month`);
  });
});
