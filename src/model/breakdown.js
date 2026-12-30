// What a total is made of: seats, usage, active agents, and new agents, each next to its budget and actual spend.
import { averageSpend } from '../data/companies.js';
import { dollarsAndCents, plural } from '../lib/format.js';
import { sum } from '../lib/math.js';
import { SEAT_FEE } from './constants.js';
import { modelEffect, sharesOf } from './mix.js';
import { usersIn } from './people.js';
import { EMPTY_PLAN, groupInfo, groupNames } from './plan.js';
import { monthName, monthsBetween, totalFor } from './time.js';

export const rate = (value) =>
  Math.abs(value) < 0.0005
    ? 'with no growth'
    : `${value < 0 ? 'falling' : 'growing'} ${(Math.abs(value) * 100).toFixed(1).replace(/\.0$/, '')}% per month`;

/** Budget and actual spend for any group or agent, and for the rows, or nulls without an approved budget. */
export function trackedAmounts({ company, plan, budget, isApproved }) {
  if (!isApproved) return null;
  const { split, from, to } = budget;
  const finished = monthsBetween(from, to).filter((month) => month <= company.lastActual);
  const past = finished.map((month) => company.past[month + 12]);
  const seatsIn = (groups) => sum(Object.values(groups).map(({ users }) => users)) * SEAT_FEE;
  const isGroup = (name) => company.groups[name] || plan.newGroups[name];
  const spendOf = ({ users, perUser } = { users: 0, perUser: 0 }) => users * (SEAT_FEE + perUser);
  const of = (name) => ({
    budget: split[name] ?? 0,
    actual: sum(
      past.map(({ groups, agents }) =>
        isGroup(name)
          ? spendOf(groups[name]) // nothing yet for a group that joins later
          : (agents[name]?.cost ?? 0),
      ),
    ),
  });
  const names = Object.keys(split);
  const total = (some) => ({
    budget: sum(some.map((name) => of(name).budget)),
    actual: sum(some.map((name) => of(name).actual)),
  });
  const people = total(names.filter(isGroup));
  // Seats cost the same however much people use Claude, so the rest of the budget for people is for usage.
  const seats = {
    budget: Math.min(people.budget, sum(budget.parts.flatMap(({ seats: fees = [] }) => fees))),
    actual: sum(past.map(({ groups }) => seatsIn(groups))),
  };
  return {
    months: finished.length
      ? finished.length === 1
        ? monthName(finished[0])
        : `${monthName(finished[0])} to ${monthName(finished.at(-1))}`
      : '',
    of,
    rows: {
      people,
      seats,
      usage: { budget: people.budget - seats.budget, actual: people.actual - seats.actual },
      agents: total(names.filter((name) => !isGroup(name))),
      active: total(names.filter((name) => company.agents[name])),
      expected: total(names.filter((name) => !isGroup(name) && !company.agents[name])),
    },
  };
}

/** What a group or an agent cost in the latest actual month. */
export function latestSpend(company, name) {
  const { groups, agents } = company.past.at(-1);
  if (groups[name]) return groups[name].users * (SEAT_FEE + groups[name].perUser);
  return agents[name]?.cost ?? 0;
}

/** Seats, usage, and agents, each with its budget and where its spend is heading. */
export function trackedRows({ company, plan, result, weights, budget }) {
  const { rows } = trackedAmounts({ company, plan, budget, isApproved: true });
  const spend = (list) => totalFor(list, weights);
  const { active, expected } = agentRows(company);
  const amounts = [
    ['seats', 'Seats', spend(result.seatFees)],
    ['usage', 'Usage', spend(result.userSpend)],
    ['active', 'Active agents', active(result, weights)],
    ['expected', 'New agents', expected(result, weights)],
  ];
  return amounts.map(([id, title, amount]) => ({ id, title, amount, budget: rows[id].budget }));
}

/** What the active and expected rows add up to. Agents someone has planned count as expected. */
export const agentRows = (company) => {
  const spend = (test) => (result, weights) =>
    sum(
      Object.entries(result.agents)
        .filter(([name]) => test(name))
        .map(([, { total }]) => totalFor(total, weights)),
    );
  return {
    active: spend((name) => company.agents[name]),
    expected: spend((name) => !company.agents[name]),
  };
};

/** "Estimate: $105 per person per month once usage has ramped up", with any model changes included. */
export function typicalUse(company, plan) {
  const names = groupNames(company, plan);
  const people = names.map((name) => usersIn(company, plan, name));
  const costs = names.map((name) => {
    const { costs: each } = groupInfo(company, plan, name);
    const usual = averageSpend(sharesOf(company, plan, name, 'split'), each);
    return usual * modelEffect(company, plan, name);
  });
  const typical = sum(costs.map((cost, i) => cost * people[i])) / (sum(people) || 1);
  const months = plan.adoption?.months ?? 1;
  return `Estimate: ${dollarsAndCents(typical)} per person per month${months > 1 ? ' once usage has ramped up' : ''}`;
}

/** The same rows for a finished year: actual spend, next to its budget. */
export function pastRows(company, budget) {
  const { rows, of } = trackedAmounts({ company, plan: EMPTY_PLAN, budget, isApproved: true });
  const months = company.past.slice(budget.from + 12, budget.to + 13);
  const last = months.at(-1).groups;
  const people = sum(Object.values(last).map(({ users }) => users));
  const spend = sum(Object.values(last).map(({ users, perUser }) => users * perUser));
  const until = monthName(budget.to);
  const bySize = (a, b) => b.amount - a.amount;
  const groupItems = (kind) =>
    company.groupNames
      .map((name) => {
        const own = months.map(({ groups }) => groups[name]);
        return {
          name,
          amount: sum(
            own.map(({ users, perUser }) => users * (kind === 'seats' ? SEAT_FEE : perUser)),
          ),
          note:
            kind === 'seats'
              ? `${plural(last[name].users, 'person', 'people')} in ${until}`
              : `${dollarsAndCents(last[name].perUser)} per person in ${until}`,
          perPerson: kind === 'usage' && {
            spend: last[name].users * last[name].perUser,
            people: last[name].users,
          },
        };
      })
      .sort(bySize);
  // Agents the budget didn't include, because they started after it was made.
  const agents = Object.keys(company.agents)
    .map((name) => ({ name, isNew: !(name in budget.split), ...of(name) }))
    .map(({ actual, ...item }) => ({ ...item, amount: actual }))
    .filter(({ amount, budget }) => amount || budget)
    .sort(bySize);
  const [active, added] = [false, true].map((isNew) =>
    agents.filter((item) => item.isNew === isNew),
  );
  const amountOf = (items) => sum(items.map(({ amount }) => amount));
  return [
    {
      title: 'People',
      rows: [
        {
          id: 'seats',
          title: 'Seats',
          amount: rows.seats.actual,
          budget: rows.seats.budget,
          note: `${plural(people, 'person', 'people')} in ${until}, at $${SEAT_FEE} per month`,
          items: groupItems('seats'),
        },
        {
          id: 'usage',
          title: 'Usage',
          amount: rows.usage.actual,
          budget: rows.usage.budget,
          note: `${dollarsAndCents(spend / people)} per person in ${until}`,
          perPerson: { spend, people },
          items: groupItems('usage'),
        },
      ],
    },
    {
      title: 'Agents',
      rows: [
        {
          id: 'active',
          title: 'Active agents',
          amount: amountOf(active),
          budget: rows.active.budget,
          note: `${plural(active.length, 'agent')} running when the budget was made`,
          items: active,
        },
        {
          id: 'expected',
          title: 'New agents',
          amount: amountOf(added),
          budget: 0,
          note: `${plural(added.length, 'agent')} started later`,
          items: added,
        },
      ],
    },
  ];
}
