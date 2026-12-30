import { describe, expect, it } from 'vitest';
import { checkItem } from '../src/claude/readWithClaude.js';
import { companyFor } from '../src/data/companies.js';
import { NEW_CUSTOMER } from '../src/data/newCustomer.js';
import { budgetParts, draftBudget, limitSchedule } from '../src/model/budgets.js';
import { listChanges } from '../src/model/changes.js';
import { addExpected, isReady, removeExpected } from '../src/model/expected.js';
import { forecast } from '../src/model/forecast.js';
import { STARTING_PLAN } from '../src/model/forecasts.js';
import { EMPTY_PLAN, fitToSpan, planFor } from '../src/model/plan.js';
import { forecastRange } from '../src/model/range.js';
import { examplesFor, readExpected } from '../src/model/readExpected.js';
import { firstPlan } from '../src/model/rollout.js';
import { chartData } from '../src/lib/chart.js';
import { periodMonths, periodName, periodWeights, totalFor } from '../src/model/time.js';

const company = companyFor('small');
const year = { ...STARTING_PLAN, span: [0, 11] };
const say = (text, plan = year) => addExpected(plan, readExpected(text, company, plan));
const before = forecast(company, year);

describe('reading what someone says', () => {
  // [sentence, who, times, runs, people, first month, last month]
  const all = [
    ['Support tickets double over the holidays', 'Issue resolution', 2, null, null, 10, 11],
    ['Finance triples its use in January for the audit', 'Finance', 3, null, null, 0, 0],
    ['25 contractors join Engineering from February to May', 'Engineering', null, null, 25, 1, 4],
    ['Everything slows by 25% in August', null, 0.75, null, null, 7, 7],
    ['We may lose 20 people in Sales in March', 'Sales', null, null, -20, 2, 11],
    ['Marketing doubles from May to July', 'Marketing', 2, null, null, 4, 6],
    [
      'Issue resolution does 60,000 runs in November',
      'Issue resolution',
      null,
      60000,
      null,
      10,
      10,
    ],
    ['Issue resolution does 60k runs in November', 'Issue resolution', null, 60000, null, 10, 10],
    ['Turn off Call notes in June', 'Call notes', 0, null, null, 5, 11],
    ['Pause Call notes in June', 'Call notes', 0, null, null, 5, 5],
    ['40 interns join Engineering for the summer', 'Engineering', null, null, 40, 5, 7],
    ['Decrease Marketing use by 10% in September', 'Marketing', 0.9, null, null, 8, 8],
    ['Claude Ship triples from June', 'Claude Ship', 3, null, null, 5, 11],
    ['Sales uses Claude 30% more in Q4', 'Sales', 1.3, null, null, 9, 11],
    ['Invoices double until April', 'Invoice processing', 2, null, null, 0, 3],
  ];
  for (const [text, name, times, work, add, from, to] of all)
    it(text, () => {
      const [item, ...more] = readExpected(text, company, year);
      expect(more).toEqual([]);
      expect(item).toMatchObject({ times, work, add, from, to });
      expect(item.about.name).toBe(name);
    });
  it('takes separate months apart', () => {
    const items = readExpected(
      'Invoices double in March, June, September, and December',
      company,
      year,
    );
    expect(items.map(({ from, to }) => [from, to])).toEqual([
      [2, 2],
      [5, 5],
      [8, 8],
      [11, 11],
    ]);
  });
  it('leaves out what it wasn’t told, and doesn’t guess', () => {
    expect(readExpected('Tickets will spike in November', company, year)[0].times).toBe(null);
    expect(readExpected('Support tickets won’t double in March', company, year)[0].times).toBe(
      null,
    );
    expect(readExpected('40 interns join in June', company, year)[0].about).toBe(null);
    const plan = say('Tickets will spike in November');
    expect(isReady(plan.expected[0])).toBe(false);
    expect(forecast(company, plan).total).toEqual(before.total);
  });
  it('offers only examples it understands, for every company and time frame', () => {
    for (const id of ['small', 'february', 'large', 'new'])
      for (const span of [
        [0, 2],
        [0, 11],
      ]) {
        const isNew = id === 'new';
        const plan = isNew
          ? firstPlan({ type: 'custom', from: span[0], to: span[1] })
          : { ...STARTING_PLAN, span };
        const own = isNew ? NEW_CUSTOMER : companyFor(id);
        const examples = examplesFor(own, plan);
        expect(examples.length).toBeGreaterThan(1);
        for (const text of examples)
          expect(readExpected(text, own, plan).every(isReady)).toBe(true);
      }
  });
  it('checks what Claude says before using it', () => {
    const check = (item) => checkItem(item, 'x', company, year);
    const about = { kind: 'agent', name: 'Issue resolution' };
    expect(check({ about, times: 2, from: '2027-11', to: '2027-12' })).toMatchObject({
      about,
      times: 2,
      from: 10,
      to: 11,
    });
    expect(check({ about: { kind: 'agent', name: 'Made up' }, times: 2 }).about).toBe(null);
    expect(check({ about, times: '2', from: 'soon' })).toMatchObject({ times: null, from: null });
    expect(check({ about, times: -1 }).times).toBe(null);
    expect(check({ about: { kind: 'everything' }, add: 10 }).about).toBe(null);
    expect(check(null)).toMatchObject({ about: null, times: null, from: null });
  });
});

describe('what’s coming up', () => {
  it('changes only its own months, by the right amount', () => {
    const after = forecast(company, say('Support tickets double over the holidays'));
    after.total.forEach((total, month) => {
      const extra =
        month === 10 || month === 11 ? before.agents['Issue resolution'].total[month] : 0;
      expect(Math.abs(total - before.total[month] - extra)).toBeLessThan(3);
    });
  });
  it('for a team covers only its people, and for everything covers all but seat fees', () => {
    const finance = forecast(company, say('Finance triples its use in January for the audit'));
    expect(finance.total[0] - before.total[0]).toBeCloseTo(
      2 * before.groups.Finance.userSpend[0],
      4,
    );
    const all = forecast(company, say('Everything slows by 25% in August'));
    const share = (all.total[7] - all.seatFees[7]) / (before.total[7] - before.seatFees[7]);
    expect(share).toBeCloseTo(0.75, 3);
    expect(all.seatFees).toEqual(before.seatFees);
  });
  it('lets people join and leave, with their seats', () => {
    const after = forecast(company, say('25 contractors join Engineering from February to May'));
    expect(after.users.slice(0, 6).map((users) => users - 1000)).toEqual([0, 25, 25, 25, 25, 0]);
    expect(after.seatFees[1] - before.seatFees[1]).toBe(500);
  });
  it('never gives an agent more work than there is', () => {
    const after = forecast(company, say('Claude Ship triples from June'));
    expect(after.agents['Claude Ship'].tasks[8]).toBe(before.agents['Claude Ship'].most[8]);
  });
  it('is listed as changes that add up to the difference, in the order it was said', () => {
    let plan = say('Everything slows by 25% in August');
    plan = say('Issue resolution doubles in August', plan);
    plan = say('10 contractors join Sales in August', plan);
    const weights = periodWeights({ type: 'year' });
    const added = (some) => some.reduce((total, { amount }) => total + amount, 0);
    const changes = listChanges(company, plan, weights);
    const total = (monthly) => monthly.slice(0, 12).reduce((a, b) => a + b, 0);
    const change = total(forecast(company, plan).total) - total(before.total);
    expect(added(changes.filter(({ type }) => type === 'expected'))).toBeCloseTo(change, 2);
    const start = total(forecast(company, EMPTY_PLAN).total);
    expect(added(changes)).toBeCloseTo(total(forecast(company, plan).total) - start, 2);
  });
  it('reaches the budget and that month’s limits', () => {
    const plan = say('Issue resolution doubles in November');
    const period = { type: 'year' };
    const weights = periodWeights(period);
    const limitIn = (some, month) => {
      const result = forecast(company, some);
      const range = forecastRange(company, result, weights, some);
      const parts = budgetParts({ company, plan: some, result, weights });
      const budget = draftBudget({ period }, { parts, range, changes: [] });
      const { inConsole } = limitSchedule({ budget, scope: null })[month];
      return inConsole.find(({ name }) => name === 'Issue resolution').suggested;
    };
    expect(limitIn(plan, 10) / limitIn(year, 10)).toBeGreaterThan(1.8);
  });
  it('can be removed, and stays through a change of dates', () => {
    const plan = say('Support tickets double over the holidays');
    expect(forecast(company, removeExpected(plan, 1)).total).toEqual(before.total);
    expect(fitToSpan(plan, [0, 2]).expected).toEqual(plan.expected);
    const sales = companyFor('small', ['Sales']);
    expect(planFor(sales, plan).expected).toEqual([]);
  });
});

describe('a custom time range', () => {
  const custom = (from, to) => ({ type: 'custom', from, to });
  it('has the same total as those months of a longer one', () => {
    const totalOf = (period) =>
      totalFor(
        forecast(company, { ...STARTING_PLAN, span: periodMonths(period) }).total,
        periodWeights(period),
      );
    const quarters = [custom(0, 2), custom(3, 5), custom(6, 8), custom(9, 11)].map(totalOf);
    // Agents not started yet are counted up to the end of each forecast, so this is close, not exact.
    expect(quarters.reduce((a, b) => a + b, 0) / totalOf({ type: 'year' })).toBeCloseTo(1, 2);
    expect(totalOf(custom(0, 2))).toBe(totalOf({ type: 'quarter' }));
  });
  it('is named the way people would say it', () => {
    expect(periodName(custom(3, 5))).toBe('Q2 2027');
    expect(periodName(custom(12, 23))).toBe('2028');
    expect(periodName(custom(1, 3))).toBe('February to April 2027');
  });
  it('reads “January” as the one it covers', () => {
    const plan = { ...STARTING_PLAN, span: [6, 17] };
    const months = (text) => readExpected(text, company, plan).map(({ from, to }) => [from, to]);
    expect(months('Finance triples its use in January')).toEqual([[12, 12]]);
    expect(months('Sales doubles from November to February')).toEqual([[10, 13]]);
    expect(months('Support tickets double over the holidays')).toEqual([[10, 11]]);
    expect(months('Sales doubles in the spring')).toEqual([[14, 16]]);
  });
  it('works for every range, from one month to two years', () => {
    for (let from = 0; from < 24; from++)
      for (const to of [from, from + 2, from + 11, 23].filter((month) => month < 24)) {
        const period = custom(from, to);
        const plan = { ...STARTING_PLAN, span: [from, to] };
        const weights = periodWeights(period);
        const result = forecast(company, plan);
        const range = forecastRange(company, result, weights, plan);
        const parts = budgetParts({ company, plan, result, weights });
        const budget = draftBudget({ period }, { parts, range, changes: [] });
        expect(range.high).toBeGreaterThan(range.estimate);
        expect(budget.amount).toBeGreaterThan(0);
        expect(Object.keys(limitSchedule({ budget, scope: null }))).toHaveLength(to - from + 1);
        const { points } = chartData({ company, period, result, range, budgets: [budget] });
        expect(points.every(({ total }) => Number.isFinite(total) && total > 0)).toBe(true);
        expect(points.at(-1).month).toBe(to);
        const examples = examplesFor(company, plan);
        expect(examples.length).toBeGreaterThan(1);
      }
  });
});

describe('sentences it used to misread', () => {
  const plan = { ...STARTING_PLAN, span: [0, 11] };
  const read = (text) => readExpected(text, companyFor('small'), plan)[0];
  it('knows when people leave', () => {
    expect(read('Sales drops by 120 people in October').add).toBe(-120);
    expect(read('Finance shrinks by 9 people from July').add).toBe(-9);
    expect(read('Sales use drops 20% in July').times).toBeCloseTo(0.8);
  });
  it('reads a number of runs, not zero', () => {
    expect(read('Lead research runs 18,000 times in January').work).toBe(18000);
    expect(read('Lead research runs 3 times as much in May').times).toBe(3);
  });
});

describe('years and closing dates in a sentence', () => {
  const company = companyFor('small');
  const when = (text) =>
    readExpected(text, company, { ...STARTING_PLAN, span: [0, 23] }).map(({ from, to }) => [
      from,
      to,
    ]);
  it('uses the year someone gives', () => {
    expect(when('Sales usage doubles in March 2028')).toEqual([[14, 14]]);
    expect(when('Sales usage doubles from March to June 2028')).toEqual([[14, 17]]);
    expect(when('Sales usage doubles from November to January 2028')).toEqual([[10, 12]]);
    expect(when('Sales usage doubles from March 2027 to June 2028')).toEqual([[2, 17]]);
    expect(when('20 people join Sales from May 2028 on')).toEqual([[16, 23]]);
  });
  it('doesn’t read year-end as an end date', () => {
    expect(when('Finance usage doubles in December for year-end close')).toEqual([[11, 11]]);
  });
  it('keeps people for one month when it says only', () => {
    expect(when('5 temps join Sales in April only')).toEqual([[3, 3]]);
  });
});
