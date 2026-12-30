import { describe, expect, it } from 'vitest';
import { AGENTS, AGENT_BENCHMARKS } from '../src/data/agents.js';
import { averageSpend, companyFor, getCompany } from '../src/data/companies.js';
import { chartData } from '../src/lib/chart.js';
import { sum } from '../src/lib/math.js';
import {
  PAST_MONTHS,
  compareWithForecast,
  forecastFromPast,
  pastMisses,
  spendInMonth,
} from '../src/model/actuals.js';
import {
  SHARED,
  arrangeParts,
  budgetParts,
  changeBudget,
  draftBudget,
  limitSchedule,
  limitsByPart,
  sampleBudget,
  splitBudget,
  startingBudget,
  usersStopped,
} from '../src/model/budgets.js';
import { listChanges } from '../src/model/changes.js';
import { EVERYONE } from '../src/model/constants.js';
import { STARTING_PLAN, nextQuarter, withActualCosts } from '../src/model/forecasts.js';
import { agentSpendInMonth, averageOver, forecast } from '../src/model/forecast.js';
import { agentSpendRange, budgetChoices, forecastRange } from '../src/model/range.js';
import { EMPTY_PLAN, fitToSpan } from '../src/model/plan.js';
import {
  addNewAgent,
  agentInfo,
  clearWork,
  expectedStarts,
  removeNewAgent,
  setAgentCost,
  setMaxWork,
  setAgentModel,
  confirmCost,
  costToCheck,
  setStarts,
  setWork,
} from '../src/model/agentPlan.js';
import { addNewGroup, addUsers, usersAdded } from '../src/model/people.js';
import { clearShares, setModelAccess, setShares, sharesNow, sharesOf } from '../src/model/mix.js';
import { trackBudget } from '../src/model/tracking.js';
import { DEFAULT_PERIOD as QUARTER, periodWeights, totalFor } from '../src/model/time.js';

const small = getCompany('small');
const DEFAULT_PERIOD = { ...QUARTER, type: 'year' };
const year = periodWeights(DEFAULT_PERIOD);
const quarter = periodWeights(QUARTER);
const total = (company, plan, weights = year) => totalFor(forecast(company, plan).total, weights);
const people = (company, plan) =>
  total(company, plan) - totalFor(forecast(company, plan).agentSpend, year);
const engineerCost =
  20 + averageSpend(small.groups.Engineering.split, small.groups.Engineering.costs);

/** A plan that uses every kind of change. */
function busyPlan(company) {
  let plan = { ...EMPTY_PLAN, trending: true };
  plan = addUsers(company, plan, EVERYONE, 200);
  plan = addUsers(company, plan, company.groupNames[1], -3, 5);
  plan = setShares(company, plan, EVERYONE, 'split', [40, 40, 20]);
  plan = setShares(company, plan, EVERYONE, 'models', [5, 30, 55, 10], { start: 4 });
  plan = setWork(plan, 'Claude Ship', 2500);
  plan = setShares(company, plan, company.groupNames[0], 'split', [20, 40, 40]);
  plan = addNewAgent(company, plan, {
    name: 'Outreach',
    benchmark: 'Customer outreach',
    tasks: 4000,
    start: 3,
  });
  return addNewGroup(company, plan, {
    name: 'Legal',
    source: 'People who don’t use Claude Code',
    users: 40,
  }).plan;
}

describe('new users', () => {
  it('join evenly, in whole numbers, by the end of the forecast', () => {
    const quarter = { ...EMPTY_PLAN, span: [0, 2] };
    const { users } = forecast(small, addUsers(small, quarter, 'Sales', 10)).groups.Sales;
    expect(users.slice(0, 4)).toEqual([203, 207, 210, 210]);
    const year = forecast(small, addUsers(small, EMPTY_PLAN, 'Sales', 10)).groups.Sales.users;
    expect(year.every(Number.isInteger)).toBe(true);
    expect(year[11]).toBe(210);
  });

  it('can all join in one month, at their group’s average', () => {
    const plan = addUsers(small, EMPTY_PLAN, 'Engineering', 100, 9);
    expect(people(small, plan) - people(small, EMPTY_PLAN)).toBeCloseTo(100 * engineerCost * 3, 4);
  });

  it('for everyone are shared out exactly', () => {
    const plan = addUsers(small, EMPTY_PLAN, EVERYONE, 77);
    expect(usersAdded(small, plan, EVERYONE)).toBe(77);
    expect(usersAdded(small, addUsers(small, plan, EVERYONE, -5000), EVERYONE)).toBe(-1000);
  });

  it('start at zero, whatever happened in the past', () => {
    expect(forecast(small, { ...EMPTY_PLAN, trending: true }).users[11]).toBe(1000);
  });

  it('don’t add work for agents', () => {
    const trending = { ...EMPTY_PLAN, trending: true };
    const work = (plan) => forecast(small, plan).agents['Issue resolution'].tasks;
    expect(work(addUsers(small, trending, 'Customer Support', 300))).toEqual(work(trending));
  });
});

describe('recent trends', () => {
  const trending = { ...EMPTY_PLAN, trending: true };
  it('carry on in each mix, by the same amount each month', () => {
    const [first, last] = [small.past.at(-7), small.past.at(-1)].map((m) => m.groups.Finance);
    const { split } = forecast(small, trending).groups.Finance;
    const december = last.split.map((now, i) => now + (13 * (now - first.split[i])) / 6);
    split[11].forEach((share, i) => expect(share).toBeCloseTo(december[i], 6));
    expect(split[1][2] - split[0][2]).toBeCloseTo(split[11][2] - split[10][2], 6);
    split.forEach((shares) => expect(sum(shares)).toBeCloseTo(100, 6));
  });

  it('average the mix someone sets, and come back when it’s cleared', () => {
    for (const target of [
      [10, 40, 50],
      [97, 2, 1],
      [0, 0, 100],
    ]) {
      const plan = setShares(small, trending, 'Finance', 'split', target);
      const shown = sharesOf(small, plan, 'Finance', 'split');
      shown.forEach((share, i) => expect(share).toBeCloseTo(target[i], 6));
      for (const month of forecast(small, plan).groups.Finance.split.slice(0, 12))
        expect(Math.min(...month)).toBeGreaterThanOrEqual(-1e-9);
      expect(clearShares(small, plan, 'Finance', 'split').groups).toEqual({});
    }
  });

  it('for an agent average the work someone sets, whoever joins', () => {
    const plan = addUsers(small, setWork(trending, 'Claude Tag', 5000), 'Engineering', 100);
    const { tasks } = forecast(small, plan).agents['Claude Tag'];
    expect(averageOver(tasks, [0, 11])).toBeCloseTo(5000, 0);
    expect(tasks[11]).toBeGreaterThan(tasks[0]);
    expect(clearWork(plan, ['Claude Tag']).work).toEqual({});
  });

  it('for agents come with a range of costs', () => {
    for (const { costPerTask, costRange } of Object.values(small.agents)) {
      expect(costRange[0]).toBeLessThanOrEqual(costPerTask);
      expect(costRange[1]).toBeGreaterThanOrEqual(costPerTask);
    }
    const [low, high] = agentSpendRange(small, trending, 'Claude Ship', 1000);
    expect(low).toBeLessThan(1000);
    expect(high).toBeGreaterThan(1000);
    expect(agentSpendRange(small, trending, 'Incident reports', 1000)).toBe(null);
  });

  it('never give an agent more work than there is', () => {
    const work = (plan) => forecast(small, plan).agents['Claude Ship'].tasks[11];
    expect(work(trending)).toBe(1800);
    expect(work(addUsers(small, trending, 'Engineering', 150))).toBe(2700);
    expect(work(setWork(trending, 'Claude Ship', 9000))).toBe(1800);
    const capped = setMaxWork(trending, 'Claude Ship', 1500);
    expect(work(capped)).toBe(1500);
    expect(work(addUsers(small, capped, 'Engineering', 150))).toBe(1500);
    expect(work(setMaxWork(trending, 'Claude Ship', null))).toBeGreaterThan(1800);
  });

  it('put a new agent on the team someone chose', () => {
    const agent = {
      name: 'Helper',
      benchmark: 'Customer outreach',
      tasks: 10,
      department: 'Finance',
    };
    expect(agentInfo(small, addNewAgent(small, trending, agent), 'Helper').department).toBe(
      'Finance',
    );
  });

  it('use the cost someone enters, until its model changes', () => {
    const spend = (plan) => forecast(small, plan).agents['Issue resolution'];
    const edited = setAgentCost(
      setAgentModel(small, trending, 'Issue resolution', 3),
      'Issue resolution',
      2,
    );
    const { tasks, total } = spend(edited);
    expect(total[0]).toBe(tasks[0] * 2);
    expect(setAgentModel(small, edited, 'Issue resolution', 1).agentCosts).toEqual({});
    const effects = listChanges(small, edited, periodWeights({ type: 'quarter' }));
    expect(effects.some(({ type }) => type === 'agentCosts')).toBe(true);
  });

  it('ask about a change in cost until someone decides', () => {
    const name = 'Invoice processing';
    const change = costToCheck(small, trending, name);
    expect([change.before.toFixed(2), change.now]).toEqual(['1.14', 1.37]);
    expect(costToCheck(small, confirmCost(trending, name), name)).toBe(null);
    expect(costToCheck(small, setAgentCost(trending, name, change.before), name)).toBe(null);
    expect(costToCheck(small, trending, 'Claude Ship')).toBe(null);
  });

  it('say what one run of every agent covers', () => {
    getCompany('large'); // adds its agents to the list
    const described = [...Object.values(AGENTS), ...Object.values(AGENT_BENCHMARKS)];
    expect(described.length).toBeGreaterThan(1000);
    expect(described.filter(({ run }) => !run)).toEqual([]);
  });

  it('for new agents carry on the pace and cost of the company’s own', () => {
    const { recent, months, curve, agents } = small.launches;
    expect(expectedStarts(small, trending)).toBe(Math.round((recent / months) * 13));
    expect(curve[0]).toBeCloseTo(sum(agents.map(({ costs }) => costs[0])) / agents.length, 6);
    // One agent that starts in December 2026 costs what a typical one did, month by month.
    const one = forecast(small, setStarts({ ...trending, span: [0, 0] }, 1));
    const { total: spend } = one.agents['New agents'];
    expect(spend[0]).toBeCloseTo((curve[0] + curve[1]) / 2, 6);
    expect(spend[11]).toBeCloseTo(curve.at(-1), 6);
    expect(sum(forecast(small, setStarts(trending, 0)).agents['New agents'].total)).toBe(0);
  });

  it('for agents counts their own work, whatever happens to users', () => {
    const tasks = (month) => small.past.at(month).agents['Claude Ship'].tasks;
    const change = (tasks(-1) - tasks(-7)) / 6 / tasks(-1);
    expect(small.agents['Claude Ship'].monthlyChange).toBeCloseTo(change, 6);
  });
});

it('the chart shows every month of the forecast, and adds up to it', () => {
  const plan = { ...EMPTY_PLAN, trending: true };
  const result = forecast(small, plan);
  const range = forecastRange(small, result, year);
  const { points } = chartData({
    company: small,
    period: DEFAULT_PERIOD,
    result,
    range,
    budgets: [],
  });
  const ahead = points.filter((point) => point.isForecast);
  expect(ahead.at(-1).label).toBe('December 2027');
  expect(sum(ahead.map((point) => point.total))).toBeCloseTo(total(small, plan), 4);
});

describe('models by group', () => {
  const trending = { ...EMPTY_PLAN, trending: true };
  it('moves work to the most capable model allowed', () => {
    const limited = setModelAccess(trending, ['Sales'], 2);
    const [fable, opus, sonnet] = sharesOf(small, limited, 'Sales', 'models');
    const usual = sharesOf(small, trending, 'Sales', 'models');
    expect([fable, opus]).toEqual([0, 0]);
    expect(sonnet).toBeCloseTo(usual[0] + usual[1] + usual[2], 6);
    expect(total(small, limited)).toBeLessThan(total(small, trending));
    expect(setModelAccess(limited, ['Sales'], 0).groups).toEqual({});
  });
});

describe('forecast', () => {
  it('adds a new group at a published average, a similar group’s, or someone’s own', () => {
    const added = (source) => {
      const { plan } = addNewGroup(small, EMPTY_PLAN, {
        name: 'Legal',
        source,
        users: 10,
        start: 0,
      });
      return (people(small, plan) - people(small, EMPTY_PLAN)) / 120 - 20;
    };
    expect(added('People who don’t use Claude Code')).toBeCloseTo(70, 0);
    expect(added('Developers who use Claude Code')).toBeCloseTo(200, 0);
    expect(added({ perUser: 90 })).toBeCloseTo(90, 0);
    expect(added('Engineering')).toBeCloseTo(engineerCost - 20, 0);
  });
});

describe('changes', () => {
  it.each(['small', 'large'])('add up to the whole difference for the %s company', (id) => {
    const company = getCompany(id);
    const plan = busyPlan(company);
    for (const type of ['quarter', 'year']) {
      const weights = periodWeights({ ...DEFAULT_PERIOD, type });
      const listed = sum(listChanges(company, plan, weights).map((change) => change.amount));
      expect(listed).toBeCloseTo(
        total(company, plan, weights) - total(company, EMPTY_PLAN, weights),
        2,
      );
    }
  });

  it('to planned agents can be removed', () => {
    const { agents, newAgents } = removeNewAgent(busyPlan(small), 'Outreach');
    expect([agents, newAgents]).toEqual([{}, {}]);
  });

  it('for everyone reach the target exactly', () => {
    const target = [40, 40, 20];
    const split = setShares(small, EMPTY_PLAN, EVERYONE, 'split', target);
    sharesOf(small, split, EVERYONE, 'split').forEach((share, i) =>
      expect(share).toBeCloseTo(target[i], 1),
    );
  });
});

describe('forecast vs. actual', () => {
  it.each(PAST_MONTHS)('reasons add up for $label', (period) => {
    for (const id of ['small', 'large']) {
      const { forecast: expected, actual, reasons } = compareWithForecast(getCompany(id), period);
      expect(sum(reasons.map((reason) => reason.effect))).toBeCloseTo(actual - expected, 2);
    }
  });
});

const partsOf = (company, plan, owners) =>
  budgetParts({ company, plan, result: forecast(company, plan), weights: year, owners });

describe('the past a forecast starts from', () => {
  it('has a mix of user types and models for every month', () => {
    for (const month of small.past)
      for (const { split, mix } of Object.values(month.groups)) {
        expect(sum(split)).toBeCloseTo(100, 6);
        expect(sum(mix)).toBeCloseTo(100, 6);
      }
    sharesNow(small, 'Sales', 'split').forEach((share, i) =>
      expect(share).toBeCloseTo(small.past.at(-1).groups.Sales.split[i], 6),
    );
  });

  it('is all the accuracy check uses', () => {
    const changed = structuredClone(small);
    changed.past[9].groups.Sales.perUser = 9999;
    changed.past[9].agents['Claude Ship'].tasks = 9999;
    expect(forecastFromPast(changed, 8, 9)).toEqual(forecastFromPast(small, 8, 9));
    expect(pastMisses(small)).toHaveLength(6);
  });
});

it('a large company’s 1,000 agents add up to the work they share', () => {
  const large = getCompany('large');
  expect(Object.keys(large.agents)).toHaveLength(1002);
  const { reasons, actual, forecast: expected } = pastMisses(large)[0];
  expect(sum(reasons.map((reason) => reason.effect))).toBeCloseTo(actual - expected, 0);
});

describe('forecast range', () => {
  it.each(['small', 'large'])('covers every past test of the same length, for %s', (id) => {
    const company = getCompany(id);
    const range = forecastRange(company, forecast(company, EMPTY_PLAN), quarter);
    expect(range.tests).toHaveLength(5);
    const misses = range.tests.map(({ miss }) => miss);
    expect(range.low / range.estimate - 1).toBeCloseTo(Math.min(0, ...misses), 6);
    expect(range.high / range.estimate - 1).toBeCloseTo(Math.max(0, ...misses), 6);
  });

  it('widens every month, and gives no percentage without enough history', () => {
    const result = forecast(small, EMPTY_PLAN);
    for (const weights of [quarter, year]) {
      const { months } = forecastRange(small, result, weights);
      const widths = months.map(([low, high], i) => (high - low) / result.total[i]);
      weights.forEach((on, i) => {
        if (on && i) expect(widths[i]).toBeGreaterThan(widths[i - 1]);
      });
    }
    const range = forecastRange(small, result, year);
    expect(range.isEstimated).toBe(true);
  });

  it('is wider for an agent on a different model, and its cost follows the price', () => {
    const plan = setAgentModel(small, EMPTY_PLAN, 'Issue resolution', 1);
    const [before, after] = [EMPTY_PLAN, plan].map((some) => forecast(small, some));
    const spend = (result) => totalFor(result.agents['Issue resolution'].total, quarter);
    expect(spend(after)).toBeCloseTo(spend(before) * 2, 4);
    const range = forecastRange(small, after, quarter, plan);
    expect(range.added).toBeCloseTo(spend(after) * 0.45, 4);
    expect(setAgentModel(small, plan, 'Issue resolution', 2)).toEqual(EMPTY_PLAN);
  });
});

/** The budget a new forecast would start with. */
function budgetFrom(company, plan, draft = null) {
  const result = forecast(company, plan);
  const range = forecastRange(company, result, year);
  const parts = budgetParts({ company, plan, result, weights: year });
  const view = { parts, range, changes: listChanges(company, plan, year) };
  return draftBudget({ draft, period: DEFAULT_PERIOD }, view);
}
const adds = (budget) => ({
  parts: sum(Object.values(budget.split)),
  months: sum(budget.monthly),
  plan: sum(Object.values(budget.plan).flat()),
});

describe('budgets', () => {
  it('start with enough for 4 of 5 past forecasts, and go up from there', () => {
    const range = forecastRange(small, forecast(small, EMPTY_PLAN), quarter);
    const amount = startingBudget(range);
    const covered = range.tests.filter(({ miss }) => range.estimate * (1 + miss) <= amount);
    expect(covered).toHaveLength(4);
    const choices = budgetChoices(range);
    expect(choices).toHaveLength(11);
    choices.forEach(({ amount: choice }, i) => {
      if (i) expect(choice).toBeGreaterThan(choices[i - 1].amount);
    });
  });

  it.each(['small', 'large'])('add up by month, and by group and agent, for %s', (id) => {
    const company = getCompany(id);
    const budget = budgetFrom(company, busyPlan(company));
    const { parts, months, plan } = adds(budget);
    expect(parts).toBe(budget.amount);
    expect(months).toBe(budget.amount);
    expect(plan).toBeCloseTo(budget.amount, 2);
  });

  it('still add up after changing a month, a group, and the total', () => {
    const plan = { ...EMPTY_PLAN, trending: true };
    let draft = null;
    const change = (what) => {
      draft = changeBudget(draft, budgetFrom(small, plan, draft), what);
      const budget = budgetFrom(small, plan, draft);
      expect(adds(budget).parts).toBe(budget.amount);
      expect(adds(budget).months).toBe(budget.amount);
      expect(adds(budget).plan).toBeCloseTo(budget.amount, 0);
      return budget;
    };
    const before = budgetFrom(small, plan);
    const busy = change({ month: 10, value: before.monthly[10] + 50000 });
    expect(busy.amount).toBe(before.amount + 50000);
    expect(busy.monthly[0]).toBe(before.monthly[0]);
    // November's limits go up, and no other month's do by much.
    const limit = (budget, month) => sum(Object.values(limitsByPart(budget)).map((l) => l[month]));
    expect(limit(busy, 10) - limit(before, 10)).toBeGreaterThan(49000);
    expect(Math.abs(limit(busy, 3) - limit(before, 3))).toBeLessThan(10);

    const capped = change({ name: 'Claude Ship', value: 1000000 });
    expect(capped.split['Claude Ship']).toBe(1000000);
    expect(change({ amount: 5000000 }).amount).toBe(5000000);
  });

  it('are tracked by month, with the same totals', () => {
    const budget = sampleBudget(small);
    const { periods, spent } = trackBudget({ company: small, budget });
    expect(sum(periods.map((period) => period.budget))).toBeCloseTo(budget.amount, 0);
    expect(sum(periods.map((period) => period.forecast))).toBeCloseTo(budget.forecast, 2);
    expect(sum(periods.map((period) => period.actual ?? 0))).toBeCloseTo(spent, 4);
    expect(spent).toBeCloseTo(sum(small.past.map(spendInMonth)), 4);
    expect(periods[2].isForecast).toBe(false); // March, when the forecast was made
    const { comparison, actual, forecast: expected } = periods[7];
    expect(sum(comparison.reasons.map((reason) => reason.effect))).toBeCloseTo(
      actual - expected,
      2,
    );
    expect(periods[11].actual).toBe(null); // December isn't finished
  });

  it.each(['small', 'large'])('list every part once in each view for the %s company', (id) => {
    const company = getCompany(id);
    const parts = partsOf(company, busyPlan(company), { 'Claude Tag': 'Marketing' });
    for (const view of ['group', 'type']) {
      const names = arrangeParts(parts, view).flatMap(({ items }) =>
        items.map((item) => item.name),
      );
      expect(names.toSorted()).toEqual(parts.map((part) => part.name).toSorted());
    }
    const ownerOf = (name) => parts.find((part) => part.name === name).owner;
    expect(ownerOf('Claude Ship')).toBe('Engineering');
    expect(ownerOf('Claude Tag')).toBe('Marketing');
    expect(ownerOf('Outreach')).toBe(SHARED);
  });

  it('put the buffer where spend varies most', () => {
    const parts = partsOf(small, EMPTY_PLAN);
    const spend = sum(parts.map((part) => part.forecast));
    const split = splitBudget(parts, spend * 1.1);
    const added = (name) => split[name] / parts.find((part) => part.name === name).forecast - 1;
    expect(added('Supplier checks')).toBeGreaterThan(added('Claude Ship'));
    expect(added('Claude Ship')).toBeGreaterThan(added('Sales'));
  });

  it('become monthly limits that add up to the budget, without seat fees', () => {
    const plan = { ...EMPTY_PLAN, trending: true };
    const budget = budgetFrom(small, plan);
    const months = Object.values(limitSchedule({ budget, scope: null }));
    const limits = months.map(
      ({ organization, inConsole }) => organization + sum(inConsole.map((row) => row.suggested)),
    );
    const seats = totalFor(forecast(small, plan).seatFees, year);
    expect(Math.abs(sum(limits) + seats - budget.amount)).toBeLessThan(100);
    // Normal spend fits every month, even as it grows.
    months.forEach(({ groups, services }) =>
      [...groups, ...services].forEach((row) =>
        expect(row.suggested).toBeGreaterThan(row.expected - 1),
      ),
    );
  });

  it('a lower limit per user stops more users', () => {
    const { groups } = forecast(small, EMPTY_PLAN);
    const stopped = (limit) =>
      usersStopped(small, EMPTY_PLAN, 'Engineering', groups.Engineering, 0, limit);
    expect(stopped(null)).toBe(0);
    expect(stopped(200)).toBeGreaterThan(stopped(1000));
    expect(stopped(1)).toBe(300);
  });

  it('fill in Claude’s spend limit page without losing a dollar', () => {
    const budget = budgetFrom(small, EMPTY_PLAN);
    const { organization, groups, services, inConsole } = limitSchedule({ budget, scope: null })[0];
    const add = (list) => sum(list.map((row) => row.suggested));
    expect(organization).toBe(add(groups) + add(services));
    const all = sum(Object.values(limitsByPart(budget)).map((months) => months[0]));
    expect(organization + add(inConsole)).toBe(all);
    expect(limitSchedule({ budget, scope: ['Sales'] })[0].organization).toBe(null);
  });
});

describe('changing the dates', () => {
  it('keeps what someone entered, in the months they chose', () => {
    const plan = addUsers(small, busyPlan(small), 'Finance', 7, 9);
    const { span, ...rest } = fitToSpan(plan, [0, 2]);
    expect(span).toEqual([0, 2]);
    expect({ ...rest, span: plan.span }).toEqual(plan);
    // People who join in October aren't in a forecast that ends in March, or phased into it.
    const finance = (some) => forecast(small, some).groups.Finance.users.slice(0, 3);
    expect(finance(fitToSpan(plan, [0, 2]))).toEqual(finance({ ...plan, users: {}, span: [0, 2] }));
  });
});

describe('forecasts for some groups', () => {
  it('include their department’s agents, but not the ones everyone shares', () => {
    const engineering = companyFor('small', ['Engineering']);
    expect(Object.keys(engineering.agents)).toEqual(['Claude Ship']);
    expect(engineering.agents['Claude Ship'].tasks).toBe(small.agents['Claude Ship'].tasks);
    expect(total(engineering, EMPTY_PLAN)).toBeLessThan(total(small, EMPTY_PLAN));
  });

  it('share an agent’s work by users when a department has many groups', () => {
    const large = getCompany('large');
    const names = large.groupNames.filter((name) => name.startsWith('Engineering'));
    const each = names.map((name) => companyFor('large', [name]).agents['Claude Ship'].tasks);
    const all = large.agents['Claude Ship'].tasks;
    expect(Math.abs(sum(each) - all)).toBeLessThan(names.length);
  });
});

it('the example matches the numbers in the two-page writeup', () => {
  const company = companyFor('february');
  const { plan: both } = nextQuarter(company, 1);
  const usual = withActualCosts(company, { ...STARTING_PLAN, span: [3, 5] });
  const onlySales = { ...usual, users: both.users };
  const inQuarter = (some) => {
    const { total, agentSpend } = forecast(company, some);
    return [total, agentSpend].map((monthly) => sum(monthly.slice(3, 6)));
  };
  const january = company.past.at(-1);
  const atJanuary = [spendInMonth(january), agentSpendInMonth(january)].map((value) => value * 3);
  const [trend, trendAgents] = inQuarter(usual).map((value, i) => value - atJanuary[i]);
  const people = inQuarter(onlySales)[0] - inQuarter(usual)[0];
  const outreach = inQuarter(both)[0] - inQuarter(onlySales)[0];
  const hundreds = (value) => Math.round(value / 100) * 100;
  expect([trendAgents, trend - trendAgents, people, outreach].map(hundreds)).toEqual([
    191200, 23400, 11700, 9000,
  ]);
  expect(Math.round((trendAgents / (trend + people + outreach)) * 100)).toBe(81);
  expect(Math.round((trend + people + outreach) / 1000)).toBe(235);
});
