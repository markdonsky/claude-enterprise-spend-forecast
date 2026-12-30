import { describe, expect, it } from 'vitest';
import { companyFor } from '../src/data/companies.js';
import { sum } from '../src/lib/math.js';
import { forecast } from '../src/model/forecast.js';
import { STARTING_PLAN } from '../src/model/forecasts.js';
import { growthRate, setGrowth, setRate } from '../src/model/growth.js';
import { startingBudget } from '../src/model/budgets.js';
import { forecastRange } from '../src/model/range.js';
import { addExpected } from '../src/model/expected.js';
import { EMPTY_PLAN } from '../src/model/plan.js';
import { setStarts } from '../src/model/agentPlan.js';
import { examplesFor, readExpected } from '../src/model/readExpected.js';
import { periodWeights } from '../src/model/time.js';

/** The budget the page would start with for a plan. */
const budgetFor = (company, plan, weights) =>
  startingBudget(forecastRange(company, forecast(company, plan), weights, plan));
const quarter = { type: 'quarter' };
const plan = { ...STARTING_PLAN, span: [0, 2] };
/** No maximum for any agent. */
const noMost = ({ agents }) => Object.fromEntries(Object.keys(agents).map((name) => [name, null]));
const total = (company, some) => sum(forecast(company, some).total.slice(0, 3));

describe('the growth in a forecast', () => {
  for (const id of ['small', 'february', 'large']) {
    const company = companyFor(id);
    it(`can be turned off: ${id}`, () => {
      const none = setStarts(setGrowth(setGrowth(plan, 'people', 0), 'agents', 0), 0);
      expect(total(company, none)).toBeCloseTo(total(company, { ...EMPTY_PLAN, span: [0, 2] }), 2);
    });
    it(`grows exactly as much as someone enters, however high: ${id}`, () => {
      const months = company.monthsToJanuary;
      for (const rate of [-1, -0.05, 0.02, 0.5, 1]) {
        const people = forecast(company, setRate(plan, 'people', rate));
        const flat = forecast(company, setGrowth(plan, 'people', 0));
        const agents = forecast(
          company,
          setRate({ ...plan, most: noMost(company) }, 'agents', rate),
        );
        for (let month = Math.max(0, company.lastActual + 1); month < 12; month++) {
          const times = (1 + rate) ** (month + months);
          expect(people.userSpend[month]).toBeCloseTo(flat.userSpend[month] * times, 2);
          for (const name of Object.keys(company.agents))
            expect(agents.agents[name].tasks[month]).toBe(
              Math.round(company.agents[name].tasks * times),
            );
        }
      }
    });
    it(`goes back to the trend after a rate, and stays between -100% and 1,000%: ${id}`, () => {
      for (const kind of ['people', 'agents']) {
        expect(growthRate(company, setRate(plan, kind, 0.454), kind)).toBe(0.454);
        expect(growthRate(company, setRate(plan, kind, 50), kind)).toBe(10);
        expect(growthRate(company, setRate(plan, kind, -2), kind)).toBe(-1);
        expect(setGrowth(setRate(plan, kind, 0.3), kind, 1)).toEqual(plan);
      }
    });
  }
});

describe('what a change does to the budget', () => {
  const company = companyFor('small');
  const weights = periodWeights(quarter);
  it('raises the suggested budget by more than the forecast, because the buffer grows too', () => {
    const [text] = examplesFor(company, plan);
    const next = addExpected(plan, readExpected(text, company, plan));
    const added = total(company, next) - total(company, plan);
    const budget = (some) => budgetFor(company, some, weights);
    expect(budget(plan)).toBe(833000);
    expect(added).toBeGreaterThan(0);
    expect(budget(next) - budget(plan)).toBeGreaterThan(added);
  });
});
