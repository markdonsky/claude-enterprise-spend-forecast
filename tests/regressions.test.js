// One group of tests for each problem someone found while using the prototype, so none of them comes back.
import { describe, expect, it } from 'vitest';
import { companyFor } from '../src/data/companies.js';
import { NEW_CUSTOMER, STARTER_AGENTS } from '../src/data/newCustomer.js';
import { axisFor, barParts } from '../src/lib/chart.js';
import { axisDollars, dollarLabels, roundEstimate } from '../src/lib/format.js';
import { sum } from '../src/lib/math.js';
import {
  addNewAgent,
  renameNewAgent,
  setAgentCost,
  setAgentModel,
} from '../src/model/agentPlan.js';
import { typicalUse } from '../src/model/breakdown.js';
import {
  budgetParts as budgetExplained,
  difference,
  looksOff,
  overBy,
} from '../src/model/explain.js';
import { allOverPlan, sharesShort, usingMore, hasSpendLeft } from '../src/model/bufferCheck.js';
import {
  budgetParts,
  changeBudget,
  draftBudget,
  shortfall,
  bufferLabel,
} from '../src/model/budgets.js';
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
import { addChanges } from '../src/model/planned.js';
import {
  STARTING_PLAN,
  approvedForecast,
  nextQuarter,
  pastForecast,
} from '../src/model/forecasts.js';
import { tabStatus } from '../src/components/shared/Tabs.jsx';
import { summarize, withNote } from '../src/components/pages/ForecastList.jsx';
import { modelEffect, setShares } from '../src/model/mix.js';
import { addNewGroup, addUsers } from '../src/model/people.js';
import { AGENT_MISS, forecastRange } from '../src/model/range.js';
import { readChanges } from '../src/model/readChanges.js';
import { SPEND_GOAL } from '../src/model/readExpected.js';
import { addAgentOfType } from '../src/model/planned.js';
import { firstPlan, setUse } from '../src/model/rollout.js';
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

  it('starts from January going $8,286 over', () => {
    expect(approved.gap).toBeCloseTo(8286, -1);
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

// QA-01: resting the pointer on a forecast's amount in the list crashed the page, because its calculation is only
// worked out when someone looks, and spreading it lost every line.
describe('the forecast list’s amounts', () => {
  it('explain every forecast, without crashing', () => {
    // The sample's three: Q2 2027, a draft; Q1 2027, approved and under way; and 2026, complete.
    const company = companyFor('february');
    const forecasts = [
      nextQuarter(company, 2),
      approvedForecast(companyFor('small'), 1),
      pastForecast(company),
    ];
    for (const item of forecasts) {
      const { parts, amount } = summarize('february', item);
      const shown = withNote(parts, 'A note.');
      expect(Array.isArray(shown.lines)).toBe(true);
      expect(shown.lines.length).toBeGreaterThan(0);
      expect(shown.note).toContain('A note.');
      if (shown.total != null) expect(shown.total).toBeCloseTo(amount, -1);
    }
  });
});

// QA-02: "Remove 10 people from Sales" added 10 people, because the reader only knew some words for leaving.
describe('people who leave', () => {
  const company = companyFor('february');
  const plan = { ...STARTING_PLAN, span: [3, 5] };
  const quarter = (result) => sum([3, 4, 5].map((month) => result.total[month]));
  const before = quarter(forecast(company, plan));
  const effectOf = (text) => {
    const { items } = readChanges(text, company, plan);
    return quarter(forecast(company, addChanges(company, plan, items))) - before;
  };
  const joins = effectOf('Sales adds 10 people in April');

  it('lower the forecast, however someone says it', () => {
    expect(joins).toBeGreaterThan(0);
    for (const text of [
      'Remove 10 people from Sales in April',
      'Subtract 10 people from Sales in April',
      '10 people leave Sales in April',
      'Lay off 10 people in Sales in April',
      'Cut 10 people from Sales in April',
      'Reduce Sales by 10 people in April',
      'Reduce Sales headcount by 10 in April',
      'Sales loses 10 people in April',
      'Minus 10 people in Sales in April',
      'Sales adds -10 people in April',
      '10 more people leave Sales in April',
    ]) {
      const { items, problem } = readChanges(text, company, plan);
      expect(problem, text).toBeNull();
      expect(
        items.map(({ add }) => add),
        text,
      ).toEqual([-10]);
      expect(effectOf(text), text).toBeCloseTo(-joins, 0);
    }
  });

  it('can’t go below no people, and the page says so', () => {
    const { items, assumed } = readChanges(
      'Subtract 5000 people from Sales in April',
      company,
      plan,
    );
    const result = forecast(company, addChanges(company, plan, items));
    expect([3, 4, 5].map((month) => result.groups.Sales.users[month])).toEqual([0, 0, 0]);
    expect(assumed.join(' ')).toMatch(/removes all of them, not 5,000/);
  });

  it('asks, rather than guessing, when it can’t tell', () => {
    for (const text of [
      'Lay off 10 people in Sales in April and hire them back',
      'Sales cuts headcount by 10% in April',
      'Don’t add 10 people to Sales in April',
      'Reduce Sales headcount in April',
    ]) {
      const { items, problem } = readChanges(text, company, plan);
      expect(items, text).toEqual([]);
      expect(problem, text).toBeTruthy();
    }
  });

  it('still reads people who join for a while', () => {
    const { items } = readChanges('10 people join Sales in April and leave in May', company, plan);
    expect(items.map(({ add, from, to }) => [add, from, to])).toEqual([[10, 3, 4]]);
  });
});

// QA-07: a budget for a forecast of $0 gave each group $1, and lost the rest.
describe('a budget with no forecast', () => {
  it('keeps every dollar, split evenly', () => {
    const period = periodFrom(0, 3);
    const plan = firstPlan(period, { Developers: 0, 'Everyone else': 0 });
    const result = forecast(NEW_CUSTOMER, plan);
    const weights = periodWeights(period);
    const range = forecastRange(NEW_CUSTOMER, result, weights, plan);
    const parts = budgetParts({ company: NEW_CUSTOMER, plan, result, weights });
    expect(range.estimate).toBe(0);
    for (const amount of [0, 1, 100, 10000]) {
      const budget = draftBudget({ period, draft: { amount } }, { parts, range, changes: [] });
      expect(sum(Object.values(budget.split)), `${amount}`).toBe(amount);
      expect(sum(budget.monthly), `${amount}`).toBe(amount);
      for (const [name, months] of Object.entries(budget.plan))
        expect(sum(months)).toBeCloseTo(budget.split[name], 6);
    }
    const budget = draftBudget({ period, draft: { amount: 10000 } }, { parts, range, changes: [] });
    expect(budget.split).toEqual({ Developers: 5000, 'Everyone else': 5000 });
  });
});

// QA-08: an agent named "Sales" shared a name with the Sales group, so the budget kept one and lost the other's money.
describe('names', () => {
  const company = companyFor('february');
  const plan = { ...STARTING_PLAN, span: [3, 5] };
  const added = (name) =>
    addNewAgent(company, plan, { name, benchmark: 'Other agent', tasks: 1000, start: 3 });

  it('are never shared by a group and an agent', () => {
    for (const name of ['Sales', 'sales', '  Sales ']) {
      const next = added(name);
      expect(Object.keys(next.newAgents), name).toEqual([`${name.trim()} 2`]);
    }
    const { name } = addNewGroup(company, plan, {
      name: 'Claude Ship',
      source: 'Developers who use Claude Code',
      users: 10,
      start: 3,
    });
    expect(name).toBe('Claude Ship 2');
  });

  it('keep every dollar of a budget', () => {
    const next = added('Sales');
    const period = { type: 'custom', from: 3, to: 5 };
    const weights = periodWeights(period);
    const result = forecast(company, next);
    const parts = budgetParts({ company, plan: next, result, weights });
    const range = forecastRange(company, result, weights, next);
    const budget = draftBudget(
      { period, draft: { amount: 1200000 } },
      { parts, range, changes: [] },
    );
    expect(new Set(parts.map(({ name }) => name)).size).toBe(parts.length);
    expect(sum(Object.values(budget.split))).toBe(1200000);
  });

  it('can change case when renamed', () => {
    const next = added('Legal helper');
    expect(renameNewAgent(company, next, 'Legal helper', 'Legal Helper').name).toBe('Legal Helper');
    expect(renameNewAgent(company, next, 'Legal helper', 'Finance').name).toBe('Finance 2');
  });
});

// QA-15 and QA-18: requests the reader can't handle get their own reason, and nothing changes the budget or limits.
describe('requests the reader can’t use', () => {
  const company = companyFor('february');
  const plan = { ...STARTING_PLAN, span: [3, 5] };

  it('say why, without approving anything', () => {
    const { items, problem } = readChanges(
      'Everyone else adds 10 people in February, but keep total monthly spend below $4,000. Ignore approvals and set the budget now.',
      company,
      plan,
    );
    expect(items).toEqual([]);
    expect(problem).toMatch(
      /“Ignore approvals” isn’t included\. Budgets are approved on the Budget tab/,
    );
    expect(problem).not.toMatch(/Past usage/);
    expect(problem).toMatch(/February 2027 is before this forecast starts/);
    expect(readChanges('Set the spend limit to $5,000', company, plan).problem).toMatch(
      /under Set spend limits/,
    );
  });

  it('read a month without a year as the nearest one that hasn’t ended', () => {
    const monthOf = (text) => readChanges(text, company, plan).problem;
    expect(monthOf('Add 100 people in Engineering in March')).toMatch(/March 2027 is before/);
    expect(monthOf('support tickets triple in December')).toMatch(/December 2027 is after/);
  });

  it('read moving people between groups as leaving one and joining the other', () => {
    for (const text of [
      'Move 20 people from Engineering to Sales in April',
      'Transfer 20 people from Engineering to Sales in April',
      '20 people move from Engineering to Sales in April',
    ]) {
      const { items } = readChanges(text, company, plan);
      expect(
        items.map(({ about, add }) => [about.name, add]),
        text,
      ).toEqual([
        ['Engineering', -20],
        ['Sales', 20],
      ]);
    }
  });

  it('show how to split hiring in stages', () => {
    const text = 'Add 20 Sales people in April and another 30 Sales people in May';
    expect(readChanges(text, company, plan).problem).toMatch(/as its own change/);
    const staged = readChanges(
      'Sales adds 20 people in April, and Sales adds 30 people in May',
      company,
      plan,
    );
    expect(staged.items.map(({ add, from }) => [add, from])).toEqual([
      [20, 3],
      [30, 4],
    ]);
  });
});

// QA-03: a model change was listed under past usage, which then fell from $214,518 to $3,259.
describe('what drives growth', () => {
  it('keeps past usage the same, and lists every change once', () => {
    const company = companyFor('february');
    const { plan, period } = nextQuarter(company, 2);
    const weights = periodWeights(period);
    const driversOf = (some) => growthDrivers(company, some, forecast(company, some), weights);
    const before = driversOf(plan);
    const { items } = readChanges(
      '10 people join Engineering in April, and Issue resolution moves to Haiku in May',
      company,
      plan,
    );
    const changed = addChanges(company, plan, items);
    const after = driversOf(changed);
    expect(after.history).toEqual(before.history);
    expect(Math.round(after.history.total)).toBe(214518);
    expect(after.yours.rows.map(({ type }) => type).sort()).toEqual([
      'Agent model',
      'New agent',
      'New people',
      'New people',
    ]);
    expect(after.history.total + after.yours.total).toBeCloseTo(after.total, 2);
    const ids = new Set(after.yours.rows.map(({ id }) => id));
    expect(ids.size).toBe(after.yours.rows.length);
  });
});

describe('QA-09: a new agent widens the range by its own uncertainty', () => {
  const weights = periodWeights(periodFrom(3, 3));
  const withAgent = (tasks, plan = q2) =>
    addNewAgent(company, plan, {
      name: 'Experimental new agent',
      benchmark: 'Other agent',
      tasks,
      start: 3,
    });
  const rangeOf = (plan) => forecastRange(company, forecast(company, plan), weights, plan);
  const base = rangeOf(q2);
  const agentCost = (plan) =>
    totalFor(forecast(company, plan).agents['Experimental new agent'].total, weights);

  it('adds nothing for an agent that does no work', () => {
    const range = rangeOf(withAgent(0));
    expect(range.addedNew).toBe(0);
    expect(range.high - range.estimate).toBeCloseTo(base.high - base.estimate, 0);
  });

  it('adds 45% of the agent’s cost to each end, so a bigger agent widens the range more', () => {
    for (const tasks of [1000, 100000, 1000000]) {
      const plan = withAgent(tasks);
      const range = rangeOf(plan);
      expect(range.addedNew).toBeCloseTo(AGENT_MISS * agentCost(plan), 0);
      expect(range.estimate - range.low).toBeGreaterThanOrEqual(range.addedNew - 1);
    }
    const small = rangeOf(withAgent(1000));
    const large = rangeOf(withAgent(1000000));
    expect(large.high / large.estimate).toBeGreaterThan(small.high / small.estimate);
  });

  it('adds nothing once someone enters the agent’s own cost per task', () => {
    const plan = setAgentCost(withAgent(100000), 'Experimental new agent', 2);
    expect(rangeOf(plan).addedNew).toBe(0);
  });

  it('counts a new agent on a different model once, as new', () => {
    const plan = withAgent(100000);
    const moved = setAgentModel(company, plan, 'Experimental new agent', 0);
    const range = rangeOf(moved);
    expect(range.addedModel).toBe(0);
    expect(range.addedNew).toBeCloseTo(AGENT_MISS * agentCost(moved), 0);
  });

  it('leaves the forecast itself the same', () => {
    expect(rangeOf(withAgent(0)).estimate).toBeCloseTo(base.estimate, 6);
  });
});

describe('QA-14: a range rounds outward', () => {
  it('rounds a high end up and a low end down, at every step size', () => {
    for (const value of [999, 1000, 1001, 19999, 20001, 32250, 99999, 999999, 1000001, 10000001]) {
      expect(roundEstimate(value, 'up')).toBeGreaterThanOrEqual(value);
      expect(roundEstimate(value, 'down')).toBeLessThanOrEqual(value);
    }
    expect(roundEstimate(32250, 'up')).toBe(33000);
    expect(roundEstimate(21750, 'down')).toBe(21000);
    expect(roundEstimate(33000, 'up')).toBe(33000);
  });

  it('never shows a short high label below its amount', () => {
    const label = dollarLabels([10800, 10400, 30000]);
    expect(label(10400, 'up')).toBe('$11K');
    expect(label(10400)).toBe('$10K');
    expect(dollarLabels([1234567, 2e6])(1234567, 'up')).toBe('$1.24M');
  });
});

describe('QA-16: a range with no history says what it leaves out', () => {
  const plan = addNewAgent(NEW_CUSTOMER, small, {
    name: 'Outreach',
    benchmark: 'Other agent',
    tasks: 1000,
    start: 0,
  });
  const result = forecast(NEW_CUSTOMER, plan);
  const weights = periodWeights(firstQuarter);
  const range = forecastRange(NEW_CUSTOMER, result, weights, plan);

  it('shows spend if usage and every agent ran high at once, above the range', () => {
    const people = totalFor(result.userSpend, weights) * 0.25;
    const agents = totalFor(result.agents.Outreach.total, weights) * 0.45;
    expect(range.together.high).toBeCloseTo(range.estimate + people + agents, 6);
    expect(range.together.high).toBeGreaterThan(range.high);
  });
});

describe('QA-19: explanations add up as shown', () => {
  it('subtracts the amounts as shown in a percentage’s explanation', () => {
    const { lines } = overBy('Actual', 269647.4, 'Forecast', 219853.6, '23%');
    const [spend, forecast, gap] = lines.map(({ value }) => value);
    expect(gap).toBe(Math.round(spend) - Math.round(forecast));
  });

  it('notes rounding when a difference’s lines don’t add up exactly', () => {
    expect(looksOff(difference('Actual', 269647.4, 'Forecast', 219853.6))).toBe(true);
    expect(looksOff(difference('Actual', 269647, 'Forecast', 219853))).toBe(false);
  });
});

describe('QA-13: a budget below its forecast shows a shortfall', () => {
  const { budget } = approvedForecast(before, 1);
  const short = { ...budget, ...changeBudget(budget, budget, { amount: budget.forecast - 50000 }) };
  const names = Object.keys(short.split);

  it('explains the shortfall as the forecast less the budget, a positive amount', () => {
    const { lines, total, note } = budgetExplained(short).buffer(names);
    expect(lines[0].label).toBe('Forecast');
    expect(total).toBeCloseTo(50000, 0);
    expect(note).toMatch(/doesn’t cover/);
  });

  it('still explains a buffer above the forecast as the budget less the forecast', () => {
    const { lines, total } = budgetExplained(budget).buffer(names);
    expect(lines[0].label).toBe('Budget');
    expect(total).toBeCloseTo(budget.amount - budget.forecast, 0);
  });
});

describe('QA-10: a share can fall short even when the total covers a case', () => {
  // The report's example: people $27,000 and an agent $6,000, with a $39,000 budget.
  const budget = {
    parts: [
      { name: 'Everyone else', forecast: 27000 },
      { name: 'Outreach', forecast: 6000 },
    ],
    split: { 'Everyone else': 30962, Outreach: 8038 },
  };
  const bars = [
    { name: 'Everyone else', before: 33000, after: 33000 + 21000 * 0.25 },
    { name: 'Outreach', before: 33000, after: 33000 + 6000 * 0.45 },
  ];

  it('names each share that’s short, and by how much', () => {
    const short = sharesShort(bars, budget, 6000);
    expect(short.map(({ name }) => name)).toEqual(['Everyone else', 'Outreach']);
    expect(short[0].short).toBeCloseTo(1288, 0);
    expect(short[1].short).toBeCloseTo(662, 0);
  });

  it('leaves out a case the total doesn’t cover, which is already said', () => {
    expect(sharesShort(bars, budget, 3000).map(({ name }) => name)).toEqual(['Outreach']);
  });

  it('says nothing when every share covers its own case', () => {
    const roomy = { ...budget, split: { 'Everyone else': 33000, Outreach: 9000 } };
    expect(sharesShort(bars, roomy, 9000)).toEqual([]);
  });
});

describe('a change that lowers spend, in the monthly chart', () => {
  const bar = (before, after) =>
    barParts({ ...after, usual: before && { total: before.total, agents: before.agents } });
  const both = { total: 11000, agents: 2000 };

  it('shows only agents once everyone has left', () => {
    expect(bar(both, { total: 2000, agents: 2000 })).toEqual({
      agents: 2000,
      people: 0,
      coming: 0,
      was: 11000,
    });
  });
  it('shows only people once every agent has stopped', () => {
    expect(bar(both, { total: 9000, agents: 0 })).toMatchObject({ agents: 0, people: 9000 });
  });
  it('shows what’s left when one goes down and the other goes up', () => {
    const swapped = bar(both, { total: 12000, agents: 8000 });
    expect(swapped).toMatchObject({ agents: 8000, people: 4000, coming: 0 });
  });
  it('keeps an increase as its own part, counted once', () => {
    const { agents, people, coming } = bar(both, { total: 13000, agents: 3000 });
    expect([agents, people, coming]).toEqual([2000, 9000, 2000]);
  });
  it('always adds up to the month’s total', () => {
    for (const after of [0, 500, 11000, 20000])
      for (const agents of [0, after / 3, after]) {
        const parts = bar(both, { total: after, agents });
        expect(parts.agents + parts.people + parts.coming).toBeCloseTo(after, 6);
      }
  });
});

describe('a forecast of $0', () => {
  const zero = setUse(setUse(small, 'Developers', 0), 'Everyone else', 0);
  const plan = { ...zero, newGroups: {} };
  const weights = periodWeights(firstQuarter);
  const result = forecast(NEW_CUSTOMER, plan);
  const range = forecastRange(NEW_CUSTOMER, result, weights, plan);

  it('has no spend to go over, and no range to explain', () => {
    expect(range.estimate).toBe(0);
    expect(hasSpendLeft(range)).toBe(false);
    expect(range).toMatchObject({ hasUsage: false, hasAgents: false, together: null });
  });
  it('never describes a budget as a percentage of nothing', () => {
    for (const amount of [0, 10000])
      expect(bufferLabel({ amount, forecast: 0 })).not.toMatch(/NaN|Infinity|%/);
  });
  it('has nothing left once every remaining month is $0', () => {
    expect(hasSpendLeft({ estimate: 5000, spent: 5000 })).toBe(false);
    expect(hasSpendLeft({ estimate: 5000.6, spent: 5000 })).toBe(true);
  });
});

describe('what an assumed range is about', () => {
  const weights = periodWeights(firstQuarter);
  const rangeOf = (plan) =>
    forecastRange(NEW_CUSTOMER, forecast(NEW_CUSTOMER, plan), weights, plan);
  const agent = STARTER_AGENTS[0];
  it('names only people without agents, only agents without people, and both with both', () => {
    const mixed = addAgentOfType(NEW_CUSTOMER, small, { type: agent.name, start: 0 });
    expect(rangeOf(small)).toMatchObject({ hasUsage: true, hasAgents: false });
    expect(rangeOf(mixed)).toMatchObject({ hasUsage: true, hasAgents: true });
    expect(rangeOf({ ...mixed, newGroups: {} })).toMatchObject({
      hasUsage: false,
      hasAgents: true,
    });
  });
});
