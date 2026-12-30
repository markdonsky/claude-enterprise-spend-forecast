// The budget page's check: whether a buffer is enough, with and without past usage.
import { describe, expect, it } from 'vitest';
import { companyFor } from '../src/data/companies.js';
import { NEW_CUSTOMER } from '../src/data/newCustomer.js';
import { sum } from '../src/lib/math.js';
import { budgetParts, splitBudget, startingBudget } from '../src/model/budgets.js';
import { pastOverages, roomIn, usingMore } from '../src/model/bufferCheck.js';
import { forecast } from '../src/model/forecast.js';
import { STARTING_PLAN } from '../src/model/forecasts.js';
import { budgetChoices, forecastRange } from '../src/model/range.js';
import { firstPlan, setUse } from '../src/model/rollout.js';
import { periodFrom, periodMonths, periodWeights } from '../src/model/time.js';

const setUp = (company, plan, period) => {
  const weights = periodWeights(period);
  const result = forecast(company, plan);
  return { weights, result, range: forecastRange(company, result, weights, plan) };
};

describe('with past usage', () => {
  const period = periodFrom(3, 3);
  const company = companyFor('february');
  const { range } = setUp(company, { ...STARTING_PLAN, span: periodMonths(period) }, period);

  it('covers every past forecast with the largest budget', () => {
    const largest = budgetChoices(range).at(-1).amount;
    expect(pastOverages(range).every(({ over }) => over <= roomIn(range, largest))).toBe(true);
  });
});

describe('with no past usage', () => {
  const period = periodFrom(0, 3);
  const plan = firstPlan(period);
  const { weights, result, range } = setUp(NEW_CUSTOMER, plan, period);
  it('starts from the high estimate, between no buffer and twice as much', () => {
    const choices = budgetChoices(range);
    const start = startingBudget(range);
    expect(choices[0].amount).toBe(Math.round(range.estimate));
    expect(start).toBeGreaterThanOrEqual(range.high);
    expect(start).toBeLessThan(range.high * 1.01);
    expect(choices.at(-1).amount).toBeGreaterThan(start);
  });
  it('shows what 25% more usage adds', () => {
    const bars = usingMore(NEW_CUSTOMER, plan, weights, range.estimate);
    const others = bars.find(({ name }) => name === 'Everyone else');
    const perUser = plan.newGroups['Everyone else'].perUser;
    const next = setUp(NEW_CUSTOMER, setUse(plan, 'Everyone else', perUser * 1.25), period).range
      .estimate;
    expect(others.over).toBeCloseTo(next / range.estimate - 1, 9);
  });
  it('is covered one at a time by the recommended budget, which allows for the same amounts', () => {
    const bars = usingMore(NEW_CUSTOMER, plan, weights, range.estimate);
    const room = roomIn(range, startingBudget(range));
    expect(bars.length).toBeGreaterThan(1);
    for (const { over } of bars) expect(over).toBeLessThanOrEqual(room + 1e-6);
  });
  it('shares the buffer between everyone', () => {
    const parts = budgetParts({ company: NEW_CUSTOMER, plan, result, weights });
    const amount = startingBudget(range);
    const split = splitBudget(parts, amount);
    expect(sum(Object.values(split))).toBe(amount);
    for (const { name, forecast } of parts) expect(split[name]).toBeGreaterThan(forecast);
  });
});
