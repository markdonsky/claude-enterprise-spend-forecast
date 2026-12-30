import { describe, expect, it } from 'vitest';
import { checkItem } from '../src/claude/readWithClaude.js';
import { companyFor } from '../src/data/companies.js';
import { NEW_CUSTOMER } from '../src/data/newCustomer.js';
import { sum } from '../src/lib/math.js';
import { startingBudget } from '../src/model/budgets.js';
import { addExpected } from '../src/model/expected.js';
import { forecast } from '../src/model/forecast.js';
import { STARTING_PLAN } from '../src/model/forecasts.js';
import {
  addNewAgent,
  clearWork,
  setAgentCost,
  setNewAgent,
  setPace,
  setWork,
} from '../src/model/agentPlan.js';
import { budgetChoices, forecastRange } from '../src/model/range.js';
import { readExpected } from '../src/model/readExpected.js';
import { allMonths } from '../src/model/time.js';

const company = companyFor('small');
const planOver = (span) => ({ ...STARTING_PLAN, span });
const weightsOf = ([from, to]) => allMonths.map((m) => (m >= from && m <= to ? 1 : 0));

describe('a budget for a longer forecast', () => {
  for (const id of ['small', 'large', 'february'])
    for (const span of [
      [3, 5],
      [0, 11],
      [6, 17],
      [0, 23],
    ])
      it(`is halfway to the upper estimate, if the forecast is too long to test: ${id}, ${span}`, () => {
        const [some, plan, weights] = [companyFor(id), planOver(span), weightsOf(span)];
        const range = forecastRange(some, forecast(some, plan), weights, plan);
        const choices = budgetChoices(range).map(({ amount }) => amount);
        expect(choices.length).toBeGreaterThan(5);
        expect(choices).toEqual(choices.toSorted((a, b) => a - b));
        if (!range.isEstimated) return;
        const near = (a, b) => expect(Math.abs(a / b - 1)).toBeLessThan(0.011);
        near(choices[0], range.estimate);
        near(choices.at(-1), range.high);
        near(startingBudget(range), (range.estimate + range.high) / 2);
      });
  it('stays the forecast for a company with no history', () => {
    const plan = planOver([0, 11]);
    const result = forecast(NEW_CUSTOMER, plan);
    const range = forecastRange(NEW_CUSTOMER, result, weightsOf([0, 11]), plan);
    expect(startingBudget(range)).toBe(Math.round(range.estimate));
  });
});

describe('people who join or leave every month', () => {
  const item = { text: '', about: { kind: 'group', name: 'Sales' }, times: null, work: null };
  const people = (some) =>
    forecast(
      company,
      addExpected(planOver([0, 11]), [{ ...item, ...some }]),
    ).groups.Sales.users.slice(0, 8);
  it('adds up, and stays after the last month', () => {
    expect(people({ add: 5, every: true, from: 1, to: 3 })).toEqual([
      200, 205, 210, 215, 215, 215, 215, 215,
    ]);
    expect(people({ add: -60, every: true, from: 0, to: 11 })).toEqual([
      140, 80, 20, 0, 0, 0, 0, 0,
    ]);
    expect(people({ add: 5, from: 1, to: 3 })).toEqual([200, 205, 205, 205, 200, 200, 200, 200]);
  });
  it('costs the same as one entry for each month', () => {
    const plan = planOver([0, 11]);
    const each = Array.from({ length: 12 }, (_, i) => ({
      ...item,
      about: { kind: 'group', name: 'Engineering' },
      add: 3,
      from: i,
      to: 11,
    }));
    const total = (items) => sum(forecast(company, addExpected(plan, items)).total.slice(0, 12));
    expect(total([{ ...each[0], every: true }])).toBeCloseTo(total(each), 4);
  });
  it('is read from a sentence', () => {
    const read = (text) => readExpected(text, company, planOver([0, 11]))[0];
    expect(read('Sales hires 5 people every month')).toMatchObject({
      add: 5,
      every: true,
      from: 0,
      to: 11,
    });
    expect(read('5 people leave Sales each month from March to June')).toMatchObject({
      add: -5,
      every: true,
      from: 2,
      to: 5,
    });
    expect(read('5 people join Sales in March').every).toBeUndefined();
    expect(
      checkItem(
        { about: item.about, add: 5, every: true, from: '2027-01', to: '2027-06' },
        '',
        company,
        planOver([0, 11]),
      ),
    ).toMatchObject({ add: 5, every: true, from: 0, to: 5 });
  });
});

describe('an agent’s own monthly growth', () => {
  const plan = planOver([0, 11]);
  const runs = (some) => forecast(company, some).agents['Issue resolution'].tasks.slice(0, 12);
  const now = company.agents['Issue resolution'].tasks;
  it('compounds from the latest actual month', () => {
    expect(runs(setPace(plan, 'Issue resolution', 0.05))).toEqual(
      allMonths.slice(0, 12).map((m) => Math.round(now * 1.05 ** (m + 2))),
    );
    expect(new Set(runs(setPace(plan, 'Issue resolution', 0)))).toEqual(new Set([now]));
  });
  it('replaces a volume, and the other way around', () => {
    const grown = setPace(setWork(plan, 'Issue resolution', 100), 'Issue resolution', 0.1);
    expect(grown.work).toEqual({});
    expect(setWork(grown, 'Issue resolution', 100).pace).toEqual({});
    expect(runs(clearWork(grown, ['Issue resolution']))).toEqual(runs(plan));
  });
  it('still stops at the most there is to do', () => {
    expect(
      Math.max(
        ...forecast(company, setPace(plan, 'Claude Ship', 0.5)).agents['Claude Ship'].tasks.slice(
          0,
          12,
        ),
      ),
    ).toBe(1800);
  });
});

it('a new agent can take a few months to reach its full volume', () => {
  let plan = addNewAgent(company, planOver([0, 11]), {
    name: 'Bids',
    benchmark: 'Other agent',
    tasks: 1000,
    start: 2,
    department: null,
  });
  plan = setAgentCost(plan, 'Bids', 2);
  const runs = (some) => forecast(company, some).agents.Bids.tasks.slice(0, 8);
  expect(runs(plan)).toEqual([0, 0, 1000, 1000, 1000, 1000, 1000, 1000]);
  expect(runs(setNewAgent(plan, 'Bids', { buildUp: 4 }))).toEqual([
    0, 0, 250, 500, 750, 1000, 1000, 1000,
  ]);
});
