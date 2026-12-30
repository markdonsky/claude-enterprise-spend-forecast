// The forecast, month by month:
//   Seat fees   = users × seat fee
//   User spend  = light, typical, and heavy users × spend for each, adjusted for models
//   Agent spend = work expected × average cost of each task
import { NEW_AGENTS } from '../data/agents.js';
import { averageSpend, mixPrice } from '../data/companies.js';
import { addLists, sum } from '../lib/math.js';
import { SEAT_FEE } from './constants.js';
import { expectedPeople, withExpected } from './expected.js';
import {
  agentCost,
  agentInfo,
  agentNames,
  maxWork,
  newAgentsInMonth,
  paceOf,
} from './agentPlan.js';
import { groupDepartment, groupInfo, groupNames, isDuring, openSpan } from './plan.js';
import { sharesInMonth } from './mix.js';
import { usersInMonth, usersToday } from './people.js';
import { FORECAST_MONTHS, allMonths } from './time.js';

/** One group, with only the parts of the plan named in `apply`. */
const EVERYTHING = [
  'users',
  'split',
  'models',
  'agents',
  'work',
  'agentModels',
  'agentCosts',
  'starts',
  'expected',
];
/** The share of typical use a new organization's people reach in a month: equal steps up, then growth. */
export function adoptionInMonth(company, plan, name, month) {
  if (!plan.adoption || company.groups[name]) return 1;
  const { months, growth } = plan.adoption;
  const age = month - (plan.users[name]?.start ?? plan.span[0]) + 1; // 1 in their first month
  if (age < 1) return 1;
  return Math.min(1, age / months) * (1 + growth) ** Math.max(0, age - months);
}

/** Usage compared with the latest actual month, if someone entered how much it grows. 1 is the same. */
function enteredGrowth(company, plan, name, month) {
  const isKnown = company.groups[name] || company.groups[plan.newGroups[name]];
  if (!plan.trending || !isKnown) return 1;
  return (1 + (plan.rates?.people ?? 0)) ** (month + company.monthsToJanuary);
}

export function forecastGroup(company, plan, name, apply = EVERYTHING) {
  const info = groupInfo(company, plan, name);
  const isExpected = apply.includes('expected');
  const result = { split: [], users: [], perUser: [], userSpend: [], total: [] };

  for (const month of allMonths) {
    // Finished months show what was really spent.
    if (month <= company.lastActual) {
      const {
        users = 0,
        perUser = 0,
        split = info.split,
      } = company.past.at(month - company.lastActual - 1).groups[name] ?? {};
      result.split.push(split);
      result.users.push(users);
      result.perUser.push(perUser);
      result.userSpend.push(users * perUser);
      result.total.push(users * (SEAT_FEE + perUser));
      continue;
    }
    const sharesFor = (kind, today) =>
      apply.includes(kind) ? sharesInMonth(company, plan, name, kind, month) : today;
    const planned = apply.includes('users')
      ? usersInMonth(company, plan, name, month)
      : usersToday(company, plan, name);
    const users = isExpected ? Math.max(0, planned + expectedPeople(plan, name, month)) : planned;
    const split = sharesFor('split', info.split);
    const priceChange = mixPrice(sharesFor('models', info.mix)) / mixPrice(info.mix);
    const usual =
      averageSpend(split, info.costs) *
      priceChange *
      adoptionInMonth(company, plan, name, month) *
      enteredGrowth(company, plan, name, month);
    const perUser = isExpected ? withExpected(plan, 'group', name, month, usual) : usual;
    const userSpend = users * perUser;

    result.split.push(split);
    result.users.push(users);
    result.perUser.push(perUser);
    result.userSpend.push(userSpend);
    result.total.push(users * SEAT_FEE + userSpend);
  }
  return result;
}

/** The average of a monthly list over a forecast's months. */
export const averageOver = (monthly, [first, last]) =>
  sum(monthly.slice(first, last + 1)) / (last - first + 1);

/** The users who give an agent its work, by month. */
const behind = new WeakMap(); // plans never change once made, so this is worked out once for each
function usersBehind(company, plan, department, isExpected) {
  if (!behind.has(plan)) behind.set(plan, new Map());
  const known = behind.get(plan);
  if (!known.has(company)) known.set(company, {});
  const byDepartment = known.get(company);
  const key = `${department} ${isExpected}`;
  byDepartment[key] ??= addLists(
    groupNames(company, plan)
      .filter((name) => !department || groupDepartment(company, plan, name) === department)
      .map((name) =>
        allMonths.map((month) =>
          Math.max(
            0,
            usersInMonth(company, plan, name, month) +
              (isExpected ? expectedPeople(plan, name, month) : 0),
          ),
        ),
      ),
    FORECAST_MONTHS,
  );
  return byDepartment[key];
}

/**
 * One agent. Its work keeps changing at its own recent pace, however many users there are, because an
 * agent can run without anyone asking it to. If someone sets its work, the same path moves up or down to
 * average that. Each task costs the agent's recent average. It can't do more work than there is, and
 * for some agents that does depend on users, such as pull requests. A new agent does the same work
 * every month, from the month it starts, unless someone enters how much it grows.
 */
export function forecastAgent(company, plan, name, apply = EVERYTHING) {
  const isExpected = apply.includes('expected');
  const actual = allMonths
    .filter((month) => month <= company.lastActual)
    .map(
      (month) =>
        company.past.at(month - company.lastActual - 1).agents[name] ?? { tasks: 0, cost: 0 },
    );
  /** Finished months show what was really spent, then the forecast takes over. */
  const after = (values, field) => [
    ...actual.map((month) => month[field]),
    ...values.slice(actual.length),
  ];
  if (name === NEW_AGENTS) {
    const months = allMonths.map((month) =>
      apply.includes('starts') ? newAgentsInMonth(company, plan, month) : { started: 0, cost: 0 },
    );
    return {
      tasks: after(
        months.map(({ started }) => Math.round(started)),
        'tasks',
      ),
      total: after(
        months.map(({ cost }, month) =>
          isExpected ? withExpected(plan, 'agent', name, month, cost) : cost,
        ),
        'cost',
      ),
    };
  }
  const info = agentInfo(company, plan, name);
  const users = info.isNew ? null : usersBehind(company, plan, info.department, isExpected);
  const target = plan.work[name];
  const growthIn = (month) => (users ? users[month] / info.users : 1);
  const limitIn = (month) => maxWork(company, plan, name, growthIn(month)) ?? Infinity;
  const tasks = allMonths.map((month) => {
    if (info.isNew) {
      const { tasks: planned, start, end = null, buildUp = 1, growth = 0 } = plan.agents[name];
      if (!apply.includes('agents') || !isDuring({ start, end }, month)) return 0;
      // It can take a few months to reach its full volume, in equal steps, and then keep growing.
      const age = month - start + 1;
      const grown = (1 + growth) ** Math.max(0, age - buildUp);
      return Math.min(planned * Math.min(1, age / buildUp) * grown, limitIn(month));
    }
    if (!apply.includes('work')) return info.tasks;
    const work = info.tasks * paceOf(company, plan, name, month);
    return Math.min(work, limitIn(month));
  });
  if (target != null && apply.includes('work')) {
    const change =
      target /
      (averageOver(tasks, openSpan(company, { span: plan.workOver?.[name] ?? plan.span })) || 1);
    tasks.forEach((value, month) => {
      tasks[month] = Math.min(value ? value * change : target, limitIn(month));
    });
  }
  // What's coming up comes last. Even then, an agent can't do more work than there is.
  if (isExpected)
    tasks.forEach((value, month) => {
      const expected = withExpected(plan, 'agent', name, month, value);
      tasks[month] = Math.min(expected, Math.max(value, limitIn(month)));
    });
  const rounded = tasks.map((value) => Math.max(0, Math.round(value)));
  const applied = {
    ...plan,
    agentModels: apply.includes('agentModels') ? plan.agentModels : {},
    agentCosts: info.isNew || apply.includes('agentCosts') ? plan.agentCosts : {},
  };
  const costIn = allMonths.map((month) => agentCost(company, applied, name, month));
  const most = allMonths.map(limitIn); // the most it can run each month, or Infinity
  return {
    tasks: after(rounded, 'tasks'),
    most,
    total: after(
      rounded.map((value, month) => value * costIn[month]),
      'cost',
    ),
  };
}

/** The whole company. */
export function forecast(company, plan) {
  const groups = Object.fromEntries(
    groupNames(company, plan).map((name) => [name, forecastGroup(company, plan, name)]),
  );
  const agents = Object.fromEntries(
    agentNames(company, plan).map((name) => [name, forecastAgent(company, plan, name)]),
  );
  const add = (items, field) =>
    addLists(
      items.map((item) => item[field]),
      FORECAST_MONTHS,
    );
  const users = add(Object.values(groups), 'users');
  const agentSpend = add(Object.values(agents), 'total');
  const people = add(Object.values(groups), 'total');
  const userSpend = add(Object.values(groups), 'userSpend');
  return {
    groups,
    agents,
    users,
    seatFees: users.map((count) => count * SEAT_FEE),
    userSpend,
    agentSpend,
    tasks: add(Object.values(agents), 'tasks'),
    total: people.map((value, month) => value + agentSpend[month]),
  };
}

export const agentSpendInMonth = ({ agents }) =>
  sum(Object.values(agents).map((agent) => agent.cost));
