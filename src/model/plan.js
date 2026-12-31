// A plan holds only what someone changed. Every function returns a new plan.
//   users:     { [group]: { add, start, by } }, users to add by the end of the forecast. Without a start
//              month, they join evenly over its dates, or through `by` if the forecast got longer since.
//   work:      { [agent]: tasks a month, on average over the forecast }, where someone replaced the prediction
//   workOver:  { [agent]: [first, last] }, the months an amount in `work` averages, if the forecast got longer since
//   starts:    how many agents nobody has named yet will start, or null for the prediction,
//              and `startsBy`, the last month they start in, if the forecast got longer since
//   pace:      { [agent]: how much its work grows each month, where 0.05 is 5% }, where someone set it
//   most:      { [agent]: the most it will run in a month, or null for no max }, where someone set one
//   switched: { [agent]: true }, where someone chose its own average over the example it started with
//   confirmed: { [agent]: true }, where someone said a change in its cost will last
//   agentCosts: { [agent]: cost of each run }, where someone replaced the agent's own average
//   growth:    how much of the recent trend to keep, for people and for agents (see growth.js)
//   rates:     how much each grows a month instead, where 0.05 is 5%, if someone entered it (see growth.js)
//   trending:  whether everything else keeps changing at its recent pace. Off only for comparisons.
//   agentDates: { [agent]: { start, end } }, for a cost or model that doesn't apply to the whole forecast
//   groups:    { [group]: { split, models } }, each { value, start, end, everyone, choice }. The value is
//              the average shares over the forecast, unless there's a month they start in. Without an
//              end, a change lasts through the forecast.
//   agents:    { [agent]: { tasks, start } }, the monthly work of agents that haven't started yet
//   adoption:  how a new organization's usage builds up, or null for typical use from the start:
//              { months } to reach typical use, then { growth } a month, such as 0.02
//   newGroups: { [group]: name of its benchmark or of a similar group, or { perUser } }
//   newAgents: { [agent]: name of its benchmark }
//   firstAgents: a new organization's agents from setup, which aren't changes to its forecast
//   expected:  what someone said is coming up, such as a busy season (see expected.js)
//   span:      the first and last month of the forecast
import { BENCHMARKS } from '../data/benchmarks.js';
import { averageSpend, departmentOf, getCompany } from '../data/companies.js';
import { roundCents, sum } from '../lib/math.js';

export const without = (object, name) => {
  const { [name]: _removed, ...rest } = object;
  return rest;
};

export const EMPTY_PLAN = {
  users: {},
  work: {},
  pace: {},
  starts: null,
  most: {},
  trending: false,
  growth: { people: 1, agents: 1 },
  rates: { people: null, agents: null },
  groups: {},
  agents: {},
  agentModels: {},
  agentCosts: {},
  agentDates: {},
  confirmed: {},
  switched: {},
  newGroups: {},
  adoption: null,
  newAgents: {},
  firstAgents: null,
  expected: [],
  span: [0, 11],
};

export const groupNames = (company, plan) => [
  ...company.groupNames,
  ...Object.keys(plan.newGroups),
];

/** A group's rates. A new group borrows them and starts with no users. */
export function groupInfo(company, plan, name) {
  if (company.groups[name]) return company.groups[name];
  const source = plan.newGroups[name];
  if (company.groups[source]) return { ...company.groups[source], users: 0 };
  const { perUser, past = [1] } = BENCHMARKS[source] ?? source;
  const { split, mix, costs } = averageGroup(company);
  const change = perUser / (sum(split.map((share, i) => share * costs[i])) / 100);
  return {
    users: 0,
    split,
    mix,
    splitShift: split.map(() => 0),
    mixShift: mix.map(() => 0),
    costs: costs.map((cost) => (source.perUser ? cost * change : roundCents(cost * change))),
    past,
  };
}

const averages = new WeakMap();

/** The organization's own mix of users and models, for a new group that isn't like any other. */
function averageGroup(company) {
  if (!averages.has(company)) {
    // A customer with no groups yet borrows the sample company's mix.
    const groups = Object.values((company.isNew ? getCompany('small') : company).groups);
    const blend = (read, weigh) =>
      read(groups[0]).map(
        (_, i) =>
          sum(groups.map((group) => read(group)[i] * weigh(group, i))) /
          (sum(groups.map((group) => weigh(group, i))) || 1),
      );
    averages.set(company, {
      split: blend(
        (group) => group.split,
        (group) => group.users,
      ),
      costs: blend(
        (group) => group.costs,
        (group, i) => group.users * group.split[i],
      ),
      mix: blend(
        (group) => group.mix,
        (group) => group.users * averageSpend(group.split, group.costs),
      ),
    });
  }
  return averages.get(company);
}

export function groupDepartment(company, plan, name) {
  if (company.groups[name]) return departmentOf(name);
  const source = plan.newGroups[name];
  if (company.groups[source]) return departmentOf(source);
  return BENCHMARKS[source]?.department ?? name;
}

export const isDuring = (dates, month) =>
  month >= (dates?.start ?? -Infinity) && month <= (dates?.end ?? Infinity);

/** The first and last month of a change. Without dates of its own, that's every month left in the forecast. */
export function monthsOf(company, plan, dates) {
  const [first, last] = openSpan(company, plan);
  return [dates?.start ?? first, dates?.end ?? last];
}

/** What to store for those months. A change that lasts through the forecast still does if its dates change. */
export function datesFrom(company, plan, [from, to]) {
  const [first, last] = openSpan(company, plan);
  const end = to >= last ? null : to;
  return { start: from <= first && end == null ? null : from, end };
}

/** The months of a forecast that don't have actual spend yet, as [first, last]. */
export const openSpan = (company, { span: [first, last] }) => [
  Math.min(last, Math.max(first, company.lastActual + 1)),
  last,
];

/**
 * Adds a number to a name that's taken: "Legal", then "Legal 2". Groups and agents share one list, because budgets and
 * limits find each by its name, and "sales" is taken if "Sales" is.
 */
export function uniqueName(name, taken) {
  const key = (text) => text.trim().toLowerCase();
  const used = new Set(taken.map(key));
  const wanted = name.trim();
  let unique = wanted;
  for (let i = 2; used.has(key(unique)); i++) unique = `${wanted} ${i}`;
  return unique;
}

/**
 * Changes a forecast's dates. For a later last month, see lengthen.js. Every change keeps the months someone gave it: one that already started stays
 * started, and one that starts later than the forecast ends isn't in it.
 */
export const fitToSpan = (plan, span) => ({ ...plan, span });

/** Drops changes to groups and agents that a forecast no longer covers. */
export function planFor(company, plan) {
  const keep = (object, covered) =>
    Object.fromEntries(Object.entries(object).filter(([name]) => covered(name)));
  const newGroups = keep(plan.newGroups, (name) => {
    const source = plan.newGroups[name];
    return source.perUser || BENCHMARKS[source] || company.groups[source];
  });
  return {
    ...plan,
    newGroups,
    groups: keep(plan.groups, (name) => company.groups[name] || newGroups[name]),
    users: keep(plan.users, (name) => company.groups[name] || newGroups[name]),
    work: keep(plan.work, (name) => company.agents[name]),
    pace: keep(plan.pace ?? {}, (name) => company.agents[name]),
    agents: keep(plan.agents, (name) => company.agents[name] || plan.newAgents[name]),
    expected: plan.expected.filter(
      ({ about }) =>
        !about ||
        about.kind === 'everything' ||
        company.groups[about.name] ||
        newGroups[about.name] ||
        company.agents[about.name] ||
        plan.newAgents[about.name],
    ),
  };
}
