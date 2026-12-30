// Numbers that appear in more than one place, or that explain each other, agree.
import { describe, expect, it } from 'vitest';
import { sum } from '../src/lib/math.js';
import { addNewAgent, jumpIn, setNewAgent } from '../src/model/agentPlan.js';
import { pastMisses } from '../src/model/actuals.js';
import { budgetParts, draftBudget, sampleBudget } from '../src/model/budgets.js';
import { listChanges } from '../src/model/changes.js';
import { forecast, forecastAgent } from '../src/model/forecast.js';
import { approvedForecast, STARTING_PLAN } from '../src/model/forecasts.js';
import { growthRate, setRate } from '../src/model/growth.js';
import { addUsers } from '../src/model/people.js';
import { forecastRange } from '../src/model/range.js';
import { trackBudget } from '../src/model/tracking.js';
import { totalFor } from '../src/model/time.js';
import { companyFor } from '../src/data/companies.js';

const february = companyFor('february');
const before = companyFor('small');
const q2 = { ...STARTING_PLAN, span: [3, 5] };
const weights = Array.from({ length: 24 }, (_, m) => (m >= 3 && m <= 5 ? 1 : 0));

describe('the same number in two places', () => {
  it('compares the six latest months', () => {
    expect(pastMisses(february).map(({ period }) => period.label)[5]).toContain('January');
  });
  it('gives new people the same cost, listed or added', () => {
    const plan = addUsers(february, q2, 'Sales', 100, 3);
    const listed = listChanges(february, plan, weights).find(({ type }) => type === 'users');
    const spend = (some) => totalFor(forecast(february, some).total, weights);
    expect(listed.amount).toBeCloseTo(spend(plan) - spend(q2), 4);
  });
  it('reaches the same last month if someone enters the trend’s rate, for people', () => {
    const people = (plan) => forecast(february, plan).userSpend[5];
    const entered = setRate(q2, 'people', growthRate(february, q2, 'people'));
    expect(people(entered) / people(q2)).toBeCloseTo(1, 6);
  });
  it('and for agents, if none is at its maximum', () => {
    const company = { ...february, most: {} };
    const agents = (plan) => forecast(company, { ...plan, starts: 0 }).agentSpend[5];
    const entered = setRate(q2, 'agents', growthRate(company, q2, 'agents'));
    expect(agents(entered) / agents(q2)).toBeCloseTo(1, 3); // work is in whole tasks
  });
});

describe('budgets', () => {
  it('only add a buffer to months that hadn’t ended', () => {
    const budget = sampleBudget(february);
    const months = budget.parts[0].months.map((_, i) => sum(budget.parts.map((p) => p.months[i])));
    [0, 1, 2].forEach((i) => expect(budget.monthly[i]).toBeCloseTo(months[i], 0));
    expect(budget.monthly[3]).toBeGreaterThan(months[3]);
    expect(sum(budget.monthly)).toBe(budget.amount);
  });
  it('leave finished months of a new budget at what they cost', () => {
    const plan = { ...STARTING_PLAN, span: [0, 2] };
    const quarter = Array.from({ length: 24 }, (_, m) => (m < 3 ? 1 : 0));
    const result = forecast(february, plan);
    const parts = budgetParts({ company: february, plan, result, weights: quarter });
    const range = forecastRange(february, result, quarter, plan);
    const period = { type: 'custom', from: 0, to: 2 };
    const budget = draftBudget({ period }, { parts, range, changes: [] });
    expect(budget.monthly[0]).toBe(Math.round(result.total[0]));
    expect(sum(budget.monthly)).toBe(budget.amount);
  });
  it('find an agent that will go over its own part of a month', () => {
    const active = approvedForecast(before, 'q1');
    const plan = { ...active.plan, span: [0, 2] };
    const { short } = trackBudget({
      company: february,
      budget: active.budget,
      result: forecast(february, plan),
    });
    expect(short[0].name).toBe('Issue resolution');
    expect(short[0].over.every(({ spend, budget }) => spend > budget)).toBe(true);
  });
});

describe('agents', () => {
  it('can keep growing after they ramp up, and don’t unless someone says so', () => {
    const planned = { name: 'Leads', benchmark: 'Lead research', tasks: 900, start: 3 };
    const base = addNewAgent(february, q2, planned);
    const tasks = (some) => forecastAgent(february, some, 'Leads').tasks.slice(3, 8);
    const flat = setNewAgent(base, 'Leads', { buildUp: 3 });
    expect(tasks(flat).map(Math.round)).toEqual([300, 600, 900, 900, 900]);
    const grows = setNewAgent(flat, 'Leads', { growth: 0.1 });
    expect(tasks(grows).map(Math.round)).toEqual([300, 600, 900, 990, 1089]);
  });
  it('point out a jump, but not an agent that just started', () => {
    const jumped = Object.keys(february.agents).filter((name) => jumpIn(february, name));
    expect(jumped).toEqual(['Issue resolution']);
  });
});
