// Extending a forecast: what was planned for the earlier months stays the same, and each change that ran to the old
// last month continues or ends, whichever someone chose.
import { describe, expect, it } from 'vitest';
import { getCompany } from '../src/data/companies.js';
import { forecast } from '../src/model/forecast.js';
import { newForecast, nextQuarter, withPeriod } from '../src/model/forecasts.js';
import { lastingChanges } from '../src/model/lengthen.js';
import { setStarts, setWork } from '../src/model/agentPlan.js';
import { addUsers } from '../src/model/people.js';
import { addChanges } from '../src/model/planned.js';
import { readChanges } from '../src/model/readChanges.js';
import { periodFrom } from '../src/model/time.js';

const company = getCompany('february');
const [Q2, LONGER] = [periodFrom(3, 3), periodFrom(3, 6)];
const start = newForecast(1, { period: Q2 });
const planOf = (text) =>
  addChanges(company, start.plan, readChanges(text, company, start.plan).items);
const spend = (plan) => forecast(company, plan).total;
const activeWith = (plan) => ({ ...start, plan });
const extend = (plan, continues) => withPeriod(company, activeWith(plan), LONGER, continues).plan;
const [PLANNED, ADDED] = [
  [3, 4, 5],
  [6, 7, 8],
];
const at = (list, months) => months.map((month) => list[month]);
const close = (got, want) => got.forEach((value, i) => expect(value).toBeCloseTo(want[i], 2));

/** Without likely agents, which are predicted again for any dates. */
const none = (plan) => setStarts(plan, 0);
const PLANS = {
  'people for a while': none(planOf('10 people join Sales in April')),
  'more usage': none(planOf('Engineering usage goes up 20% from May')),
  'a different model': none(planOf('Sales moves to Haiku in May')),
  'an agent’s model': none(planOf('Issue resolution moves to Haiku in May')),
  'an agent’s cost': none(planOf('Issue resolution costs $1.10 per issue from May')),
};
const KEPT = {
  'people who join evenly': none(addUsers(company, start.plan, 'Sales', 100)),
  'an agent’s average work': none(setWork(start.plan, 'Issue resolution', 9000)),
  'a number of new agents': setStarts(start.plan, 6),
};

describe('extending a forecast', () => {
  it.each(Object.entries({ ...PLANS, ...KEPT }))('keeps the earlier months: %s', (_, plan) => {
    for (const continues of [true, false])
      close(at(spend(extend(plan, continues)), PLANNED), at(spend(plan), PLANNED));
  });

  it.each(Object.entries(PLANS))('continues or ends, as chosen: %s', (_, plan) => {
    expect(lastingChanges(company, plan).length).toBeGreaterThan(0);
    const unchanged = at(spend(extend(none(start.plan), true)), ADDED);
    close(at(spend(extend(plan, false)), ADDED), unchanged);
    at(spend(extend(plan, true)), ADDED).forEach((value, i) =>
      expect(Math.abs(value - unchanged[i])).toBeGreaterThan(1),
    );
  });

  it('gives back the same forecast when the dates go back', () => {
    for (const plan of Object.values({ ...PLANS, ...KEPT })) {
      const longer = { ...activeWith(extend(plan, true)), period: LONGER };
      const back = withPeriod(company, longer, Q2).plan;
      close(at(spend(back), PLANNED), at(spend(plan), PLANNED));
    }
  });

  it('doesn’t ask about a change that lasts a week', () => {
    const plan = planOf('Everyone stops using Claude for 1 week in June');
    expect(plan.expected).toHaveLength(1);
    expect(lastingChanges(company, plan)).toEqual([]);
  });

  it('ends an agent added during setup, unless the organization is new', () => {
    const made = {
      ...nextQuarter(company, 1),
      plan: { ...none(nextQuarter(company, 1).plan), firstAgents: ['Customer outreach'] },
    };
    const agent = (org) =>
      withPeriod(org, made, LONGER, false).plan.agents['Customer outreach'].end ?? null;
    expect(agent(company)).toBe(5);
    expect(agent({ ...company, isNew: true })).toBe(null);
  });
});
