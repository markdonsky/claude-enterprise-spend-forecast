// A budget is a forecast plus a buffer, broken down by month, group, and agent, and then approved:
//   { from, to, forecast, amount, buffer, parts, split, monthly, plan, changes }
//   parts:   every group and agent, with its forecast for each month
//   split:   { [part]: amount }, the budget for each group and agent
//   monthly: the budget for each month
//   plan:    { [part]: amounts by month }, which adds up to both
// It keeps its own copy of the forecast, so it stays the same if the forecast changes later.
import { AGENTS, NEW_AGENTS } from '../data/agents.js';
import { averageSpend, departmentOf } from '../data/companies.js';
import { splitByWeight, sum } from '../lib/math.js';
import { forecastFromPast } from './actuals.js';
import { SEAT_FEE } from './constants.js';
import { agentInfo } from './agentPlan.js';
import { groupInfo } from './plan.js';
import {
  AGENT_MISS,
  USAGE_MISS,
  budgetChoices,
  busyAgentSpend,
  busyGroupSpend,
  closestChoice,
} from './range.js';
import { DAYS_IN_MONTH, monthsBetween, periodMonths, totalFor } from './time.js';

export const SHARED = 'Shared agents';

/**
 * Every group and agent, with its forecast, largest first within each kind.
 *   owner: the group whose budget it's part of. Someone can choose an agent's owner. Otherwise, it's
 *          the group whose users give the agent its work.
 *   swing: how much more it could spend if every month were a busy one, or with no history, how far off its
 *          estimate could be
 */
export function budgetParts({ company, plan, result, weights, owners = {} }) {
  const inBudget = (values) => values.filter((_, month) => weights[month]);
  const groups = Object.entries(result.groups).map(([name, group]) => {
    const spend = totalFor(group.userSpend, weights);
    return {
      name,
      kind: 'group',
      owner: company.groups[name] ? departmentOf(name) : name,
      forecast: totalFor(group.total, weights),
      swing: company.isNew
        ? spend * USAGE_MISS
        : busyGroupSpend(company, plan, name, spend) - spend,
      busy: busyGroupSpend(company, plan, name, 1),
      isAssumed: company.isNew,
      months: inBudget(group.total),
      users: inBudget(group.users),
      seats: inBudget(group.total.map((total, month) => total - group.userSpend[month])),
    };
  });
  const known = new Set(groups.map((part) => part.owner));
  const agents = Object.entries(result.agents).map(([name, agent]) => {
    const forecast = totalFor(agent.total, weights);
    const { services, department, isNew: isAssumed = false } = agentInfo(company, plan, name);
    const owner = [owners[name], department].find((option) => known.has(option)) ?? SHARED;
    return {
      name,
      kind: services ? 'claude' : name === NEW_AGENTS ? 'new' : 'custom',
      owner: owners[name] === SHARED ? SHARED : owner,
      forecast,
      swing: company.isNew
        ? forecast * AGENT_MISS
        : busyAgentSpend(company, plan, name, forecast) - forecast,
      busy: busyAgentSpend(company, plan, name, 1),
      isAssumed,
      months: inBudget(agent.total),
    };
  });
  const largestFirst = (list) => list.sort((a, b) => b.forecast - a.forecast);
  return [...largestFirst(groups), ...largestFirst(agents)];
}

/**
 * Splits an amount in whole dollars that add up. Each part gets its forecast. Anything extra goes
 * where spend varies most, so limits have room in a busy month.
 */
export function splitBudget(parts, amount) {
  const extra = Math.max(0, amount - sum(parts.map((part) => part.forecast)));
  const swings = sum(parts.map((part) => part.swing));
  const amounts = splitByWeight(
    parts.map((part) => part.forecast + (swings ? (extra * part.swing) / swings : 0)),
    Math.round(amount),
  );
  return Object.fromEntries(parts.map(({ name }, i) => [name, amounts[i]]));
}

/** Changes the total, and keeps each part's share. */
function rescaleSplit(split, amount) {
  const names = Object.keys(split);
  const amounts = splitByWeight(Object.values(split), Math.round(amount));
  return Object.fromEntries(names.map((name, i) => [name, amounts[i]]));
}

/**
 * A new budget is about 80% likely to be enough. For a forecast too long to test, it's halfway to the upper
 * estimate. For a company with no history, it's the high estimate.
 */
export const startingBudget = (range, confidence) =>
  closestChoice(budgetChoices(range), confidence)?.amount ?? Math.round(range.estimate);

const bufferOf = ({ amount, forecast }) => amount / forecast - 1;
/** "13% above the forecast" */
export function bufferLabel(budget) {
  // A percentage of nothing doesn't mean anything.
  if (budget.forecast < 0.5)
    return budget.amount < 0.5 ? 'the same as the forecast' : 'above the forecast';
  const buffer = bufferOf(budget);
  const percent = Math.round(Math.abs(buffer) * 100);
  if (!percent) return 'the same as the forecast';
  return `${percent}% ${buffer > 0 ? 'above' : 'below'} the forecast`;
}

/**
 * Each part's budget by month. It follows the part's own forecast. If someone changed a month, every
 * part moves with it, and each part still adds up to its budget.
 */
function planByMonth(parts, split, monthly) {
  const rows = parts.map(({ name, months }) => fit(months, split[name] ?? 0));
  if (monthly) {
    for (let round = 0; round < 60; round++) {
      monthly.forEach((target, i) => {
        const now = sum(rows.map((row) => row[i]));
        for (const row of rows) row[i] = now ? (row[i] * target) / now : target / rows.length;
      });
      rows.forEach((row, p) => (rows[p] = fit(row, split[parts[p].name] ?? 0)));
    }
  }
  return Object.fromEntries(parts.map(({ name }, i) => [name, rows[i]]));
}
/** Scales values so they add up to a total. */
function fit(values, total) {
  const all = sum(values);
  return values.map((value) => (all ? (value * total) / all : total / values.length));
}

/** Months that have already ended get what they cost. The buffer is only for the months after them. */
function afterActual(parts, amount, done) {
  const totals = parts[0].months.map((_, i) => sum(parts.map((part) => part.months[i])));
  const actual = totals.slice(0, done).map(Math.round);
  return [...actual, ...splitByWeight(totals.slice(done), amount - sum(actual))];
}

function makeBudget({ from, to, forecast, amount, parts, split, monthly, changes = [] }) {
  const plan = planByMonth(parts, split, monthly);
  const months = monthsBetween(from, to).map((_, i) =>
    sum(Object.values(plan).map((row) => row[i])),
  );
  return {
    from,
    to,
    forecast,
    amount,
    parts,
    split,
    plan,
    monthly: monthly ?? splitByWeight(months, amount),
    changes,
  };
}

/** Null follows the forecast in every month. */
const startingMonths = (parts, amount, { finished, spent }) =>
  finished && finished < parts[0].months.length && amount > spent
    ? afterActual(parts, amount, finished)
    : null;

/** The budget as it stands now. Until someone changes it, it follows the forecast. */
export function draftBudget({ draft, period, confidence }, { parts, range, changes }) {
  const [from, to] = periodMonths(period);
  const amount = draft?.amount ?? startingBudget(range, confidence);
  const isCurrent = draft?.split && parts.every(({ name }) => draft.split[name] != null);
  const fits = draft?.monthly?.length === to - from + 1;
  return makeBudget({
    from,
    to,
    amount,
    parts,
    forecast: range.estimate,
    split: isCurrent ? draft.split : splitBudget(parts, amount),
    monthly: fits ? draft.monthly : startingMonths(parts, amount, range),
    changes: changes.map(({ title, amount: effect }) => ({ title, effect })),
  });
}

/** Changes the total, a month, or a group or agent. Whatever isn't changed keeps its share. */
export function changeBudget(draft, budget, { amount, month, name, value }) {
  const rescale = (values, total) => splitByWeight(values, total);
  if (month != null) {
    const monthly = budget.monthly.map((now, i) => (i === month ? Math.round(value) : now));
    const total = sum(monthly);
    return { amount: total, monthly, split: draft?.split && rescaleSplit(draft.split, total) };
  }
  if (name != null) {
    const split = { ...budget.split, [name]: Math.round(value) };
    const total = sum(Object.values(split));
    return { amount: total, split, monthly: draft?.monthly && rescale(draft.monthly, total) };
  }
  return {
    amount,
    split: draft?.split && rescaleSplit(draft.split, amount),
    monthly: draft?.monthly && rescale(draft.monthly, amount),
  };
}

/**
 * Part of the sample data: a budget for 2026, as if it was made and approved at the end of March. It
 * holds actual spend from January to March, then what this page would have forecast at the time.
 */
const MADE_AFTER = 2; // March, counting from January as 0
export function sampleBudget(company) {
  const months = Array.from({ length: 12 }, (_, month) =>
    month <= MADE_AFTER ? company.past[month] : forecastFromPast(company, MADE_AFTER, month),
  );
  const largestFirst = (a, b) => b.forecast - a.forecast;
  const groups = company.groupNames
    .map((name) => {
      const spend = months.map(({ groups: { [name]: g } }) => g.users * (SEAT_FEE + g.perUser));
      const users = months.map((month) => month.groups[name].users);
      const seats = users.map((count) => count * SEAT_FEE);
      return { name, kind: 'group', owner: departmentOf(name), months: spend, users, seats };
    })
    .map((part) => ({ ...part, forecast: sum(part.months), busy: 1, swing: sum(part.months) }));
  const agents = Object.keys(company.agents)
    .map((name) => {
      const { services, department } = AGENTS[name];
      return {
        name,
        kind: services ? 'claude' : 'custom',
        owner: department ?? SHARED,
        months: months.map((month) => month.agents[name].cost),
      };
    })
    .map((part) => ({ ...part, forecast: sum(part.months), busy: 1, swing: sum(part.months) }))
    .filter((part) => part.forecast);
  const parts = [...groups.sort(largestFirst), ...agents.sort(largestFirst)];
  const forecast = sum(parts.map((part) => part.forecast));
  const amount = Math.round((forecast * 1.1) / 1000) * 1000;
  return {
    ...makeBudget({
      from: -12,
      to: -1,
      forecast,
      amount,
      parts,
      split: splitBudget(parts, amount),
      monthly: afterActual(parts, amount, MADE_AFTER + 1),
    }),
    madeAfter: MADE_AFTER,
  };
}

/**
 * An approved budget once some of its months are finished. If the difference so far goes into the months
 * left, finished months get what was spent, and the rest share what remains, so the total stays the same.
 * `spent` is actual spend in each finished month.
 */
export function carryOver(budget, spent) {
  const done = spent.length;
  if (!done || done >= budget.monthly.length) return budget;
  const actual = spent.map(Math.round);
  const left = Math.max(0, Math.round(budget.amount) - sum(actual));
  const monthly = [...actual, ...splitByWeight(budget.monthly.slice(done), left)];
  const plan = Object.fromEntries(
    Object.entries(budget.plan).map(([name, row]) => [
      name,
      row.map((value, i) => (budget.monthly[i] ? (value * monthly[i]) / budget.monthly[i] : 0)),
    ]),
  );
  return { ...budget, monthly, plan };
}

/**
 * An approved budget partway through, after someone chooses to adjust it. Over budget so far, the months left get less.
 * Under budget, what's unspent goes only to later months that are forecast to go over their own budget. The total
 * never changes. `result` is the latest forecast.
 */
export function adjustBudget(budget, spent, result) {
  const done = spent.length;
  const saved = budget.monthly.slice(0, done).map((amount, i) => amount - spent[i]);
  const unspent = Math.floor(sum(saved));
  if (unspent <= 0) return carryOver(budget, spent);
  if (!result || done >= budget.monthly.length) return budget;

  let left = unspent;
  const added = budget.monthly.map((amount, i) => {
    if (i < done) return 0;
    const short = Math.round((result.total[budget.from + i] ?? 0) - amount);
    const gets = Math.min(left, Math.max(0, short));
    left -= gets;
    return gets;
  });
  const taken = splitByWeight(
    saved.map((amount) => Math.max(0, amount)),
    unspent - left,
  );
  const monthly = budget.monthly.map((amount, i) => amount + added[i] - (taken[i] ?? 0));

  // In each month, it goes to the groups and agents that need it.
  const latest = (name, i) =>
    (result.groups[name] ?? result.agents[name])?.total[budget.from + i] ?? 0;
  const names = Object.keys(budget.plan);
  const plan = Object.fromEntries(names.map((name) => [name, [...budget.plan[name]]]));
  monthly.forEach((amount, i) => {
    if (i < done)
      for (const name of names) plan[name][i] *= budget.monthly[i] ? amount / budget.monthly[i] : 0;
    if (!added[i]) return;
    const over = names.map((name) => Math.max(0, latest(name, i) - plan[name][i]));
    const weights = sum(over) ? over : names.map((name) => plan[name][i]);
    names.forEach((name, at) => (plan[name][i] += (added[i] * weights[at]) / (sum(weights) || 1)));
  });
  return { ...budget, monthly, plan };
}

/** The same budget, with each part's latest forecast, to check limits against what's expected now. */
export const withLatest = (budget, parts) => ({
  ...budget,
  parts: budget.parts.map((part) => {
    const now = parts.find(({ name }) => name === part.name);
    return now ? { ...part, months: now.months, users: now.users, busy: now.busy } : part;
  }),
});

export const NOT_STARTED = 'New agents';
const NOT_NAMED = 'Likely agents';
/** What kind of spend a part is. Claude Ship and Claude Tag are each their own type. */
export const typeOf = ({ kind, name }) =>
  ({ group: 'Groups', claude: name, custom: 'Claude Managed Agents', new: NOT_STARTED })[kind];
const inTypeOrder = ({ kind }) => ['group', 'claude', 'custom', 'new'].indexOf(kind);

/** The same parts under headings: by the group that owns them, or by type. */
export function arrangeParts(parts, view) {
  if (view === 'type')
    return [...new Set(parts.toSorted((a, b) => inTypeOrder(a) - inTypeOrder(b)).map(typeOf))].map(
      (title) => ({
        title,
        items: parts
          .filter((part) => typeOf(part) === title)
          .map((part) => ({ ...part, label: part.kind === 'new' ? NOT_NAMED : part.name })),
      }),
    );
  // Nobody uses an agent that hasn't started, so it's only under a team if someone chose one.
  const titleOf = ({ kind, owner }) => (kind === 'new' && owner === SHARED ? NOT_STARTED : owner);
  const last = [SHARED, NOT_STARTED];
  const owners = [...new Set(parts.map(titleOf))].filter((title) => !last.includes(title));
  return [...owners, ...last]
    .map((title) => ({
      title,
      items: parts
        .filter((part) => titleOf(part) === title)
        .map((part) => ({ ...part, label: labelUnder(title, part) })),
    }))
    .filter(({ items }) => items.length);
}

/** Under "Engineering", the group "Engineering" is its people, and "Engineering, Japan" is "Japan". */
const labelUnder = (title, { name, kind }) => {
  if (kind === 'new') return title === NOT_STARTED ? NOT_NAMED : NOT_STARTED;
  if (kind !== 'group') return name;
  return name === title ? 'People' : name.replace(`${title}, `, '');
};

// ----- limits
// Users of the same type don't all spend the same. This made-up spread stands in for each user's
// real spend, which Claude has.
const USER_SPREAD = 0.5;

/** The chance that a standard normal value is below z. */
function normalBelow(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail =
    0.3989423 *
    Math.exp((-z * z) / 2) *
    t *
    (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - tail : tail;
}

/** How many of a group's users would reach a monthly limit for each user. */
export function usersStopped(company, plan, name, group, month, limit) {
  if (!limit) return 0;
  const { costs } = groupInfo(company, plan, name);
  const split = group.split[month];
  const users = group.users[month];
  // Model changes raise or lower what everyone spends.
  const price = group.userSpend[month] / (users * averageSpend(split, costs) || 1);
  return Math.round(
    sum(
      split.map((share, type) => {
        const middle = Math.log(costs[type] * price) - USER_SPREAD ** 2 / 2;
        return (
          ((users * share) / 100) * (1 - normalBelow((Math.log(limit) - middle) / USER_SPREAD))
        );
      }),
    ),
  );
}

/**
 * Limits for one month. Claude's limits reset monthly, so each month has its own, from the budget for
 * that month. Seat fees are fixed, so a group's limit covers only what its users spend.
 */
function limitsIn(budget, i) {
  return budget.parts.map((part) => {
    const seats = part.seats?.[i] ?? 0;
    const expected = part.months[i] - seats;
    return {
      name: part.name,
      kind: part.kind === 'group' ? 'group' : 'agent',
      users: part.users?.[i],
      expected,
      busy: expected * part.busy,
      isAssumed: part.isAssumed,
      suggested: Math.max(0, Math.round(budget.plan[part.name][i] - seats)),
    };
  });
}

/** Each part's limit in every month: { [part]: [amounts] }. */
export function limitsByPart(budget) {
  const limits = {};
  monthsBetween(budget.from, budget.to).forEach((_, i) => {
    for (const { name, suggested } of limitsIn(budget, i)) (limits[name] ??= []).push(suggested);
  });
  return limits;
}

/** The day a limit would stop work in a busy month, or null if it wouldn't. */
export const stopDay = (limit, busy) =>
  busy > limit + 0.5 ? Math.max(1, Math.floor((DAYS_IN_MONTH * limit) / busy)) : null;

/**
 * What a budget that's less than its forecast leaves out, or null if it covers it:
 * { short, share, parts: [{ name, forecast, budget, short, month, day, limit, expected }] }. Each part is a group or agent whose share of the budget is less
 * than its forecast, largest first, with the first month its limit would run out and about when.
 */
export function shortfall({ amount, forecast, parts, plan, split, from }, lastActual) {
  if (amount >= forecast - 0.5) return null;
  const found = parts.map(({ name, months, seats, forecast: own }) => {
    // A limit covers usage, not seats, and a finished month can't run out.
    const usage = (list, i) => Math.max(0, list[i] - (seats?.[i] ?? 0));
    const days = months.map((_, i) =>
      from + i > lastActual ? stopDay(usage(plan[name], i), usage(months, i)) : null,
    );
    const i = days.findIndex((day) => day != null);
    const part = { name, forecast: own, budget: split[name], short: own - split[name] };
    if (i < 0) return { ...part, month: null, day: null };
    const [limit, expected] = [usage(plan[name], i), usage(months, i)];
    return { ...part, month: from + i, day: days[i], limit, expected };
  });
  return {
    short: forecast - amount,
    share: 1 - amount / forecast,
    parts: found.filter(({ short }) => short >= 1).sort((a, b) => b.short - a.short),
  };
}

/** What goes on the spend limit page, for every month the budget covers. */
export const limitSchedule = ({ budget, scope }) =>
  Object.fromEntries(
    monthsBetween(budget.from, budget.to).map((month, i) => [
      month,
      mapToSpendLimits(limitsIn(budget, i), !scope),
    ]),
  );

/**
 * Where each suggested limit goes on Claude's own spend limit page:
 *   a group gets a monthly pooled budget
 *   Claude Ship and Claude Tag have their own rows, under services
 *   agents the company built are limited by workspace, in Claude Console
 * The organization's limit covers everything except Claude Console.
 */
function mapToSpendLimits(rows, coversOrganization) {
  const groups = [];
  const services = [];
  const inConsole = [];
  for (const row of rows) {
    const rowServices = AGENTS[row.name]?.services;
    if (row.kind === 'group') groups.push(row);
    else if (!rowServices) inConsole.push(row);
    else {
      const names = Object.keys(rowServices);
      const amounts = splitByWeight(Object.values(rowServices), row.suggested);
      names.forEach((name, i) =>
        services.push({
          name,
          agent: row.name,
          expected: row.expected * rowServices[name],
          busy: row.busy * rowServices[name],
          suggested: amounts[i],
        }),
      );
    }
  }
  const organization = coversOrganization
    ? sum([...groups, ...services].map((row) => row.suggested))
    : null;
  return { organization, groups, services, inConsole };
}
