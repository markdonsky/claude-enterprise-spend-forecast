import { describe, expect, it } from 'vitest';
import { companyFor } from '../src/data/companies.js';
import { NEW_CUSTOMER } from '../src/data/newCustomer.js';
import { growthDrivers, monthReasons, restoreEdit, undoEdits } from '../src/model/drivers.js';
import { listEdits } from '../src/model/edits.js';
import { setGrowth } from '../src/model/growth.js';
import { forecast } from '../src/model/forecast.js';
import { nextQuarter } from '../src/model/forecasts.js';
import { periodWeights } from '../src/model/time.js';
import { sum } from '../src/lib/math.js';

const company = companyFor('february');
const { plan, period } = nextQuarter(company, 1);
const result = forecast(company, plan);
const weights = periodWeights(period);

describe('What’s driving growth', () => {
  const drivers = growthDrivers(company, plan, result, weights);

  it('adds up to the forecast minus the latest month’s level', () => {
    const { history, yours, total, baseline } = drivers;
    expect(sum(history.rows.map(({ amount }) => amount))).toBeCloseTo(history.total, 2);
    expect(history.total + yours.total).toBeCloseTo(total, 2);
    expect(baseline + total).toBeCloseTo(sum(result.total.map((v, m) => v * (weights[m] ?? 0))), 2);
  });

  it('lists the largest prediction first, and each of your changes by name', () => {
    expect(drivers.history.rows[0].label).toBe('Agents doing more work');
    expect(drivers.yours.rows.map(({ type, change, when }) => [type, change, when])).toEqual([
      ['New people', 'Sales: 100 people', 'Gradually, by June 2027'],
      ['New agent', 'Customer outreach: 5,000 customers per month', 'From April 2027'],
    ]);
  });

  // QA-03: a change to a prediction was counted as past usage, so that total no longer meant what it said.
  it('lists a changed prediction with your changes, keeps past usage the same, and resets it', () => {
    const changed = setGrowth(plan, 'agents', 0.5);
    const before = growthDrivers(company, plan, result, weights);
    const next = growthDrivers(company, changed, forecast(company, changed), weights);
    expect(next.history).toEqual(before.history);
    const row = next.yours.rows.find(({ type }) => type === 'Agent growth');
    expect(row.change).toMatch(/Your history suggests 8% growth per month\.$/);
    expect(row.amount).toBeLessThan(0);
    expect(next.history.total + next.yours.total).toBeCloseTo(next.total, 2);
    expect(undoEdits(company, changed, [row.id])).toEqual(plan);
  });

  it('has nothing to show for an organization with no usage yet', () => {
    expect(growthDrivers(NEW_CUSTOMER, plan, result, weights)).toBeNull();
    expect(monthReasons(NEW_CUSTOMER, plan, result, result)).toEqual({});
  });
});

describe('Why each month changes', () => {
  const reasons = monthReasons(company, plan, result);

  it('splits each month into past usage and your changes, which add up', () => {
    for (const { change, history, yours } of Object.values(reasons))
      expect(history.total + yours.total).toBeCloseTo(change, 6);
  });

  it('marks each change you added in the month it starts', () => {
    const starts = Object.values(reasons).flatMap(({ starts }) => starts);
    expect(starts).toEqual([
      { type: 'New people', change: 'Sales: 100 people', when: 'Gradually, by June 2027' },
      {
        type: 'New agent',
        change: 'Customer outreach: 5,000 customers per month',
        when: 'From April 2027',
      },
    ]);
  });
});

describe('Adding back a removed change', () => {
  it('brings back only that change, keeping what changed since', () => {
    const [sales, outreach] = listEdits(company, plan);
    const later = listEdits(company, sales.undo).find(({ id }) => id === outreach.id).undo;
    const ids = listEdits(company, restoreEdit(later, plan, sales.undo)).map(({ id }) => id);
    expect(ids).toEqual([sales.id]);
    expect(restoreEdit(sales.undo, plan, sales.undo)).toEqual(plan);
  });
});
