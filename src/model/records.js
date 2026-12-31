// The actual usage behind each number labeled "Actual", month by month, so anyone can check it.
import { sum } from '../lib/math.js';
import { rangeLabel } from './time.js';

/** Every past month, with its place in time, from `first` or from the earliest one there is. */
const monthsOf = ({ past, lastActual }) =>
  past.map((record, i) => ({ ...record, month: lastActual - past.length + 1 + i }));
/** The month recent trends are measured from, to the latest actual month. */
const inTrend = (company) => monthsOf(company).slice(-company.history - 1);

const recordOf = (rows) => ({
  rows,
  range: rangeLabel(rows[0].month, rows.at(-1).month),
});

/** What each person in a group used by month, without seat fees. */
export const personRecord = (company, name) =>
  recordOf(
    inTrend(company)
      .filter(({ groups }) => groups[name]?.users)
      .map(({ month, groups: { [name]: group } }) => ({
        month,
        amount: group.users,
        cost: group.users * group.perUser,
      })),
  );

const agentRows = (months, name) =>
  months.map(({ month, agents }) => ({
    month,
    amount: agents[name]?.tasks ?? 0,
    cost: agents[name]?.cost ?? 0,
  }));

/** The months in an agent's average cost, with their totals. After an agent changed, only what followed. */
export function agentCostRecord(company, name) {
  const { changed } = company.agents[name];
  const months = monthsOf(company);
  const rows = agentRows(
    changed ? months.slice(changed.month) : months.slice(-company.history),
    name,
  ).filter(({ amount }) => amount);
  return {
    ...recordOf(rows),
    total: { amount: sum(rows.map((row) => row.amount)), cost: sum(rows.map((row) => row.cost)) },
  };
}

/** The months an agent's recent trend comes from, with zeros from before it started. */
export const agentTrendRecord = (company, name) => recordOf(agentRows(inTrend(company), name));

/** What the three recent trends are measured from: usage per person, agent spend, and active agents. */
export const trendsRecord = (company) =>
  recordOf(
    inTrend(company).map(({ month, groups }) => {
      const people = Object.values(groups);
      return {
        month,
        perPerson:
          sum(people.map(({ users, perUser }) => users * perUser)) /
          sum(people.map(({ users }) => users)),
      };
    }),
  );

/**
 * Each active agent's cost in the first and latest months of the recent trend. An agent that started later starts
 * from its first month with any cost.
 */
export function agentsTrendRecord(company) {
  const months = inTrend(company);
  const rows = Object.keys(company.agents).map((name) => {
    const first = months.find(({ agents }) => agents[name]?.cost > 0) ?? months.at(-1);
    const last = months.at(-1);
    return {
      name,
      from: first.month,
      first: first.agents[name]?.cost ?? 0,
      last: last.agents[name]?.cost ?? 0,
    };
  });
  return {
    ...recordOf(months),
    rows: rows.toSorted((a, b) => b.last - a.last),
    first: months[0].month,
  };
}
