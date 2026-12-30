import { describe, expect, it } from 'vitest';
import { companyFor } from '../src/data/companies.js';
import { costSource, personSource } from '../src/data/costSources.js';
import { forecast } from '../src/model/forecast.js';
import { STARTING_PLAN } from '../src/model/forecasts.js';
import { setGrowth } from '../src/model/growth.js';
import { pastTests } from '../src/model/actuals.js';
import { agentCostRecord, agentTrendRecord, personRecord } from '../src/model/records.js';

const plan = { ...STARTING_PLAN, span: [0, 2] };

describe('the data behind “Actual”', () => {
  for (const id of ['small', 'february', 'large']) {
    const company = companyFor(id);
    it(`adds up to every agent's average cost: ${id}`, () => {
      for (const [name, { costPerTask, tasks }] of Object.entries(company.agents)) {
        const { total } = agentCostRecord(company, name);
        expect(total.cost / total.amount, name).toBeCloseTo(costPerTask, 2);
        expect(agentTrendRecord(company, name).rows.at(-1).amount).toBe(tasks);
      }
    });
    it(`ends at the usage per person that the forecast starts from: ${id}`, () => {
      const flat = forecast(company, setGrowth(plan, 'people', 0));
      for (const name of company.groupNames) {
        const { amount, cost, month } = personRecord(company, name).rows.at(-1);
        expect(month).toBeCloseTo(company.lastActual);
        expect(flat.groups[name].perUser[2]).toBeCloseTo(cost / amount, 1);
      }
    });
  }
  it('always names its months', () => {
    const company = companyFor('small');
    expect(personSource(company, plan, 'Engineering').text).toContain('November 2026');
    expect(personSource(company, plan, 'Engineering').text).toContain('May to November 2026');
    for (const name of Object.keys(company.agents))
      expect(costSource(company, plan, name).text, name).toMatch(/2026/);
  });
});

describe('how accurate past forecasts were', () => {
  it('is what the README and METHOD.md say', () => {
    const company = companyFor('february');
    const close = (list) => list.filter(({ miss }) => Math.abs(miss) <= 0.15).length;
    const early = pastTests(company, 3, 3);
    const late = pastTests(company, 1, 3).slice(-early.length);
    expect(late.map(({ months }) => months)).toEqual(early.map(({ months }) => months));
    expect([close(early), close(late), early.length]).toEqual([3, 6, 6]);
  });
});
