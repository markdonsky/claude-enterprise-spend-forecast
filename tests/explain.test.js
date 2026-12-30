// The tooltips that show how a number was worked out. Each one must add up, and must match the number it explains.
import { describe, expect, it } from 'vitest';
import { companyFor, getCompany } from '../src/data/companies.js';
import { sum } from '../src/lib/math.js';
import { budgetParts, draftBudget } from '../src/model/budgets.js';
import * as explain from '../src/model/explain.js';
import { forecast } from '../src/model/forecast.js';
import { STARTING_PLAN } from '../src/model/forecasts.js';
import { growthRate } from '../src/model/growth.js';
import { forecastRange } from '../src/model/range.js';
import { periodFrom, periodMonths, periodWeights, totalFor } from '../src/model/time.js';

const lines = ({ lines }) => sum(lines.map(({ value }) => value));
const matches = (explanation, amount) => {
  // Lines under fifty cents are left out.
  expect(Math.abs(lines(explanation) - explanation.total)).toBeLessThan(1);
  expect(explanation.total).toBeCloseTo(amount, 2);
  const labels = explanation.lines.map(({ label }) => label);
  expect(new Set(labels).size).toBe(labels.length);
};
const periods = [
  ['a quarter in progress', periodFrom(0, 3)],
  ['the next quarter', periodFrom(3, 3)],
  ['nine months', periodFrom(3, 9)],
  ['two years', periodFrom(1, 23)],
];

for (const id of ['small', 'february']) {
  describe(`${id}`, () => {
    const company = id === 'small' ? getCompany(id) : companyFor(id);
    it.each(periods)('adds up for %s', (_, period) => {
      const plan = { ...STARTING_PLAN, span: periodMonths(period) };
      const weights = periodWeights(period);
      const result = forecast(company, plan);
      const parts = explain.forecastParts({ company, result, weights });
      const spend = (list) => totalFor(list, weights);
      matches(parts.total(), spend(result.total));
      matches(parts.seats(), spend(result.seatFees));
      matches(parts.usage(), spend(result.userSpend));
      matches(parts.people(), spend(result.seatFees) + spend(result.userSpend));
      for (const [name, { total }] of Object.entries(result.groups))
        matches(parts.group(name), spend(total));
      for (const [name, { total }] of Object.entries(result.agents))
        matches(parts.agent(name), spend(total));

      const range = forecastRange(company, result, weights, plan);
      const budget = draftBudget(
        { period },
        { parts: budgetParts({ company, plan, result, weights }), range, changes: [] },
      );
      const of = explain.budgetParts(budget);
      matches(explain.budgetSum(budget), budget.amount);
      budget.monthly.forEach((amount, i) => matches(of.monthBudget(i), amount));
      for (const { name, forecast: own } of budget.parts) {
        matches(of.forecast([name]), own);
        matches(of.budget([name]), budget.split[name] ?? 0);
        matches(of.buffer([name]), (budget.split[name] ?? 0) - own);
      }
      matches(
        { ...explain.sumOf([...of.seats().lines, ...of.usage().lines, ...of.agents().lines]) },
        budget.forecast,
      );
    });
  });
}

it('gives the same monthly growth as the rate it explains, for any dates', () => {
  const company = companyFor('february');
  for (const last of [3, 5, 11])
    for (const kind of ['people', 'agents']) {
      const plan = { ...STARTING_PLAN, span: [3, last] };
      const [flat, trend] = explain.growth(company, plan, kind, '').lines;
      const monthly = (trend.value / flat.value) ** (1 / (last - company.lastActual)) - 1;
      expect(monthly).toBeCloseTo(growthRate(company, plan, kind), 6);
    }
});
