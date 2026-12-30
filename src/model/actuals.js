// Compares past forecasts with actual spend. Each one uses the same method as today's forecast, and
// only the months before it for the usage trend and costs.
import { count, dollars, dollarsAndCents, plural } from '../lib/format.js';
import { sum } from '../lib/math.js';
import { AGENTS, NEW_AGENTS } from '../data/agents.js';
import { SEAT_FEE } from './constants.js';
import { companyAsOf, departmentOf } from '../data/companies.js';
import { agentSpendInMonth, forecast } from './forecast.js';
import { EMPTY_PLAN } from './plan.js';
import { MONTH_NAMES, monthLabel } from './time.js';

// Months here count from January 2026, which is 0. A forecast needs three earlier months.
export const PAST_MONTHS = Array.from({ length: 8 }, (_, i) => ({
  id: `m${i + 3}`,
  label: `${MONTH_NAMES[i + 3]} 2026`,
  short: MONTH_NAMES[i + 3].slice(0, 3),
  months: [i + 3],
}));
export const spendInMonth = (month) =>
  sum(Object.values(month.groups).map(({ users, perUser }) => users * (SEAT_FEE + perUser))) +
  agentSpendInMonth(month);

const TRENDING = { ...EMPTY_PLAN, trending: true };
const pastForecasts = new WeakMap();
/** The forecast this page would have made at the end of a past month, knowing nothing later. */
function forecastAsOf(company, lastKnown) {
  if (!pastForecasts.has(company)) pastForecasts.set(company, {});
  const made = pastForecasts.get(company);
  if (!made[lastKnown]) {
    const then = companyAsOf(company, lastKnown);
    // The most work there is depends on users, and those are known only for the month being tested.
    const most = Object.fromEntries(Object.keys(company.most ?? {}).map((name) => [name, null]));
    made[lastKnown] = { then, result: forecast(then, { ...TRENDING, most }) };
  }
  return made[lastKnown];
}

/**
 * What that forecast said for one month, by group and agent. It uses the number of users there
 * really were, because people plan that number themselves. So it only tests the usage trend.
 */
export function forecastFromPast(company, lastKnown, month) {
  const { then, result } = forecastAsOf(company, lastKnown);
  const step = month - lastKnown - 1;
  const groups = company.groupNames.map((name) => {
    const known = company.past[month] ?? company.past.at(-1);
    return [name, { users: known.groups[name].users, perUser: result.groups[name].perUser[step] }];
  });
  const agents = Object.keys(company.agents).map((name) => {
    const agent = result.agents[name];
    if (!agent) return [name, { tasks: 0, costPerTask: 0, cost: 0 }];
    const { costPerTask } = then.agents[name];
    const most = company.most[name]
      ? company.most[name] * usersBehind(company, month, name)
      : Infinity;
    const tasks = Math.round(Math.min(agent.tasks[step], most));
    return [name, { tasks, costPerTask, cost: tasks * costPerTask }];
  });
  const cost = result.agents[NEW_AGENTS]?.total[step];
  if (cost) agents.push([NEW_AGENTS, { tasks: 0, costPerTask: 0, cost }]);
  return { groups: Object.fromEntries(groups), agents: Object.fromEntries(agents) };
}

/** The users who give an agent its work, in one month. */
function usersBehind(company, month, name) {
  const { department } = AGENTS[name];
  const known = company.past[month] ?? company.past.at(-1);
  return sum(
    Object.entries(known.groups)
      .filter(([group]) => !department || departmentOf(group) === department)
      .map(([, { users }]) => users),
  );
}

/**
 * `lastKnown` is the last month the forecast could use. It's usually the month before. `planned` is what the
 * forecast had for agents someone added to it, by month: { agents, others } (see approvedForecast).
 */
export function compareWithForecast(
  company,
  period,
  lastKnown = period.months[0] - 1,
  planned = null,
) {
  const expected = period.months.map((month) => {
    const made = forecastFromPast(company, lastKnown, month);
    if (!planned) return made;
    const others = { tasks: 0, costPerTask: 0, cost: planned.others[month] ?? 0 };
    return { ...made, agents: { ...made.agents, ...planned.agents, [NEW_AGENTS]: others } };
  });
  const actual = period.months.map((month) => company.past[month]);
  const isKnown = (name) => expected[0].agents[name].costPerTask;
  const known = Object.keys(company.agents).filter(isKnown);
  const started = Object.keys(company.agents).filter(
    (name) => !isKnown(name) && actual.some((month) => month.agents[name].tasks),
  );
  const reasons = [
    ...company.groupNames.map((name) => groupReason(company, period, name, expected, actual)),
    ...known.map((name) => agentReason(name, expected, actual)),
    newAgentsReason(started, expected, actual),
  ].sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
  return {
    period,
    madeIn: MONTH_NAMES[lastKnown],
    forecast: sum(expected.map(spendInMonth)),
    actual: sum(actual.map(spendInMonth)),
    reasons,
  };
}

const FIRST_TEST = 2; // a forecast needs three months of spend, so the first was made after March
/** The furthest ahead that past spend can test. */
export const longestTest = (company) => company.past.length - 1 - FIRST_TEST;

const tested = new WeakMap();
/**
 * What the page would have forecast in each past month, next to what was spent. Each test covers the
 * same number of months, the same distance ahead, as the forecast it's for. `miss` is 0.1 for 10% over.
 */
export function pastTests(company, monthsAhead, length) {
  if (!tested.has(company)) tested.set(company, {});
  const known = tested.get(company);
  const key = `${monthsAhead}:${length}`;
  if (known[key]) return known[key];
  const count = Math.max(0, company.past.length - FIRST_TEST - monthsAhead - length + 1);
  known[key] = Array.from({ length: count }, (_, i) => {
    const madeAfter = FIRST_TEST + i;
    const months = Array.from({ length }, (_, step) => madeAfter + monthsAhead + step);
    const forecast = sum(
      months.map((month) => spendInMonth(forecastFromPast(company, madeAfter, month))),
    );
    const actual = sum(months.map((month) => spendInMonth(company.past[month])));
    return { madeAfter, months, forecast, actual, miss: actual / forecast - 1 };
  });
  return known[key];
}
export const missesAhead = (company, monthsAhead) =>
  pastTests(company, monthsAhead, 1).map(({ miss }) => miss);

const misses = new WeakMap();
/** How far actual spend was from the forecast in each of the last six months. 0.1 is 10% over. */
export function pastMisses(company) {
  if (!misses.has(company)) {
    const last = company.past.length - 1;
    const recent = Array.from({ length: 6 }, (_, i) => last - 5 + i).map((month) => {
      const period = { label: monthLabel(month - 12), months: [month] };
      const comparison = compareWithForecast(company, period);
      return { ...comparison, miss: comparison.actual / comparison.forecast - 1 };
    });
    misses.set(company, recent);
  }
  return misses.get(company);
}

/**
 * For each group and agent, the furthest a month's spend went above its estimate in the last six
 * months. 0.1 is 10%. One without at least two months to compare is left out.
 */
const highs = new WeakMap();
function furthestMonths(company) {
  if (company.isNew) return {};
  if (!highs.has(company)) {
    const found = {};
    for (const { reasons, period } of pastMisses(company)) {
      for (const { name, forecast, actual } of reasons)
        if (forecast >= 1)
          (found[name] ??= []).push({
            share: actual / forecast - 1,
            when: period.label,
            forecast,
            actual,
          });
    }
    const enough = Object.entries(found).filter(([, list]) => list.length > 1);
    const highest = (list) =>
      list.reduce((most, month) => (month.share > most.share ? month : most));
    highs.set(company, Object.fromEntries(enough.map(([name, list]) => [name, highest(list)])));
  }
  return highs.get(company);
}
export const largestVariances = (company) =>
  Object.fromEntries(
    Object.entries(furthestMonths(company)).map(([name, { share }]) => [name, share]),
  );
/** The month behind it: { share, when, forecast, actual }. */
export const varianceDetail = (company, name) => furthestMonths(company)[name] ?? null;

function groupReason(company, period, name, expected, actual) {
  const before = expected.map((month) => month.groups[name]);
  const months = actual.map((month) => month.groups[name]);
  const users = sum(months.map((m) => m.users));
  const perUser = sum(months.map((m) => m.users * m.perUser)) / users;
  const usual = sum(before.map((m) => m.users * m.perUser)) / users;
  const change = perUser - usual;
  return reason({
    name,
    kind: 'group',
    plain: `${dollars(perUser)} per person instead of ${dollars(usual)}`,
    forecast: users * (SEAT_FEE + usual),
    actual: users * (SEAT_FEE + perUser),
    parts: [
      {
        label: 'Spend per person, a month',
        forecast: dollarsAndCents(usual),
        actual: dollarsAndCents(perUser),
        effect: users * change,
        text: `each person spent ${dollars(Math.max(1, Math.abs(change)))} ${change < 0 ? 'less' : 'more'} per month`,
      },
    ],
    record: recordNote(
      company,
      period,
      (month) => month.groups[name].perUser,
      'highest spend per person',
      'lowest spend per person',
      0,
    ),
  });
}

function agentReason(name, expected, actual) {
  const { items, item } = AGENTS[name];
  const before = expected.map((month) => month.agents[name]);
  const months = actual.map((month) => month.agents[name]);
  const tasks = sum(months.map((month) => month.tasks));
  const cost = sum(months.map((month) => month.cost));
  const expectedTasks = sum(before.map((month) => month.tasks));
  const costPerTask = tasks ? cost / tasks : 0;
  const usualCost = before[0].costPerTask;
  const changeOf = (now, then) => `${Math.round(Math.abs(now / then - 1) * 100)}%`;
  const moreOrLess = tasks < expectedTasks ? 'fewer' : 'more';
  return reason({
    name,
    kind: 'agent',
    plain: `${count(tasks)} ${items} instead of ${count(expectedTasks)}, at ${dollarsAndCents(costPerTask)} each${dollarsAndCents(costPerTask) === dollarsAndCents(usualCost) ? '' : ` instead of ${dollarsAndCents(usualCost)}`}`,
    forecast: expectedTasks * usualCost,
    actual: cost,
    parts: [
      {
        label: capitalize(items),
        forecast: count(expectedTasks),
        actual: count(tasks),
        effect: (tasks - expectedTasks) * usualCost,
        text: expectedTasks
          ? `it handled ${changeOf(tasks, expectedTasks)} ${moreOrLess} ${items}`
          : `it started after the forecast was made, and handled ${count(tasks)} ${items}`,
      },
      {
        label: 'Average cost of each',
        forecast: dollarsAndCents(usualCost),
        actual: tasks ? dollarsAndCents(costPerTask) : 'None yet',
        effect: tasks * (costPerTask - usualCost),
        text: `each ${item} cost ${changeOf(costPerTask, usualCost || 1)} ${costPerTask < usualCost ? 'less' : 'more'}`,
      },
    ],
    record: { part: 0, note: '' },
  });
}

/** Agents that started after the forecast was made, compared with what it expected for them. */
function newAgentsReason(names, expected, actual) {
  const forecast = sum(expected.map((month) => month.agents[NEW_AGENTS]?.cost ?? 0));
  const cost = sum(actual.map((month) => sum(names.map((name) => month.agents[name].cost))));
  const listed = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more`] : names;
  const started = names.length ? `${joinWords(listed)} started` : 'None started';
  return reason({
    name: NEW_AGENTS,
    kind: 'agent',
    plain: `${started}. ${dollars(cost)} instead of ${dollars(forecast)}`,
    forecast,
    actual: cost,
    parts: [
      {
        label: 'Spend',
        forecast: dollars(forecast),
        actual: dollars(cost),
        effect: cost - forecast,
        text: `${plural(names.length, 'new agent')} started after the forecast was made`,
      },
    ],
    record: { part: 0, note: '' },
  });
}

const capitalize = (text) => text[0].toUpperCase() + text.slice(1);

/** Keeps the parts that matter for the one-line explanation, largest first. */
function reason({ parts, record, ...rest }) {
  const size = sum(parts.map((part) => Math.abs(part.effect)));
  const largest = [...parts].sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
  const main = size ? largest.filter((part) => Math.abs(part.effect) / size >= 0.2) : [];
  const text = joinWords(main.map((part) => part.text)) || 'no change';
  return {
    ...rest,
    parts,
    effect: sum(parts.map((part) => part.effect)),
    text,
    note: largest[0] === parts[record.part] ? record.note : '',
  };
}

const joinWords = (words) =>
  words.length < 3 ? words.join(', and ') : `${words.slice(0, -1).join(', ')}, and ${words.at(-1)}`;

function recordNote(company, { months }, read, highest, lowest, part) {
  const soFar = company.past
    .slice(0, months.at(-1) + 1)
    .map(read)
    .filter((value) => value > 0);
  const none = { part, note: '' };
  if (months.length > 1 || soFar.length < 5) return none;
  const now = read(company.past[months[0]]);
  if (now >= Math.max(...soFar)) return { part, note: `The ${highest} so far` };
  if (now <= Math.min(...soFar)) return { part, note: `The ${lowest} so far` };
  return none;
}

const percentOff = ({ forecast, actual }) =>
  `${Math.abs(((actual - forecast) / forecast) * 100).toFixed(1)}%`;
const overOrUnder = ({ forecast, actual }) => (actual < forecast ? 'under' : 'over');

/** What happened, what drove it, and what pulled the other way. */
export function explain(comparison) {
  const { period, forecast, actual, reasons } = comparison;
  const difference = actual - forecast;
  const verb = difference < 0 ? 'saved' : 'added';
  const matters = reasons.filter((r) => Math.abs(r.effect) >= 1);
  const same = matters.filter((r) => Math.sign(r.effect) === Math.sign(difference));
  const opposite = matters.filter((r) => Math.sign(r.effect) === -Math.sign(difference));
  const sentences = [
    `${period.label} came in ${dollars(Math.abs(difference))} (${percentOff(comparison)}) ${overOrUnder(comparison)} the forecast.`,
  ];
  const [first, second] = same;
  if (first)
    sentences.push(
      `The biggest reason was ${first.name}: ${first.text}, which ${verb} ${dollars(Math.abs(first.effect))}.`,
    );
  if (second && Math.abs(second.effect) > Math.abs(sum(same.map((r) => r.effect))) * 0.15) {
    sentences.push(`${second.name} ${verb} another ${dollars(Math.abs(second.effect))}.`);
  }
  const offset = Math.abs(sum(opposite.map((r) => r.effect)));
  if (offset > Math.abs(difference) * 0.15)
    sentences.push(`${nameOffsets(opposite)} pulled the other way, by ${dollars(offset)}.`);
  return sentences.join(' ');
}

function nameOffsets(reasons) {
  if (reasons.length === 1) return reasons[0].name;
  if (reasons.length > 8) return `${reasons.length} smaller changes`;
  return `${reasons[0].name} and ${plural(reasons.length - 1, 'other')}`;
}
