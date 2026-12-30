// The budget page's check: whether a buffer is enough, with and without past usage.
import { describe, expect, it } from 'vitest';
import { companyFor } from '../src/data/companies.js';
import { NEW_CUSTOMER } from '../src/data/newCustomer.js';
import { sum } from '../src/lib/math.js';
import { budgetParts, splitBudget, startingBudget } from '../src/model/budgets.js';
import { pastOverages, roomIn, stepsUp } from '../src/model/bufferCheck.js';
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
  it('shows what one step up adds', () => {
    const [first] = stepsUp(NEW_CUSTOMER, plan, weights, range.estimate);
    const next = setUp(NEW_CUSTOMER, setUse(plan, 'Everyone else', 130), period).range.estimate;
    expect(first.name).toBe('Everyone else');
    expect(first.over).toBeCloseTo(next / range.estimate - 1, 9);
  });
  it('leaves out anything already at the top', () => {
    const heavy = setUse(plan, 'Developers', 500);
    const names = stepsUp(NEW_CUSTOMER, heavy, weights, range.estimate).map(({ name }) => name);
    expect(names).toEqual(['Everyone else']);
  });
  it('shares the buffer between everyone', () => {
    const parts = budgetParts({ company: NEW_CUSTOMER, plan, result, weights });
    const amount = startingBudget(range);
    const split = splitBudget(parts, amount);
    expect(sum(Object.values(split))).toBe(amount);
    for (const { name, forecast } of parts) expect(split[name]).toBeGreaterThan(forecast);
  });
});
