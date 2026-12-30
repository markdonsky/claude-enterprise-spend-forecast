// The two sample companies. Everything about them is made up.
import small from './sample-company.json';
import { MODELS, SEAT_FEE, USER_TYPES } from '../model/constants.js';
import { AGENTS, addAgentsFor } from './agents.js';
import { forecast } from '../model/forecast.js';
import { EMPTY_PLAN } from '../model/plan.js';
import { sharesInMonth } from '../model/mix.js';
import { roundCents, seededRandom, splitByWeight, sum } from '../lib/math.js';

const TYPE_IDS = USER_TYPES.map(({ id }) => id);
const COUNTRIES = [
  'United States',
  'United Kingdom',
  'India',
  'Germany',
  'Canada',
  'France',
  'Japan',
  'Australia',
  'Brazil',
  'Singapore',
];
const LARGE_COMPANY_USERS = 100000;
const DEFAULT_HISTORY = 6; // months of past usage a forecast starts from
const SWING_MONTHS = 6; // the least it takes to see how much an agent's spend varies

export const mixPrice = (mix) => sum(mix.map((share, i) => share * MODELS[i].inputPrice));

const raws = {};
const cache = {};
/** `history` is how many past months the averages and growth come from. */
export function getCompany(id, history = DEFAULT_HISTORY) {
  if (id === 'february')
    return (cache[`february ${history}`] ??= twoMonthsLater(getCompany('small', history)));
  raws[id] ??= id === 'large' ? scaleUp(small) : small;
  cache[`${id} ${history}`] ??= summarize(raws[id], history);
  return cache[`${id} ${history}`];
}

/**
 * The small company on February 1, 2027, with actual spend for December and January. Both months are made
 * up: they follow the forecast, except that people used Claude a little more, and a support agent also
 * started answering email in January.
 */
const LATER = [
  { use: 1.02, work: { 'Issue resolution': 1 } },
  { use: 1.05, work: { 'Issue resolution': 4.1, 'Claude Ship': 0.97 } },
];
/** The planned agent. All of its numbers are made up. */
export const TRIED = { name: 'Contract review', planned: 150, example: 4, ran: 148, costs: 2.65 };
const NOT_YET = { tasks: 0, cost: 0 };
const withoutIt = (month) => ({
  ...month,
  agents: { ...month.agents, [TRIED.name]: NOT_YET },
});
function twoMonthsLater(company) {
  const { result, plan } = forecastNext(company);
  const later = LATER.map(({ use, work }, step) => ({
    groups: Object.fromEntries(
      company.groupNames.map((name) => {
        const { users, perUser, split } = result.groups[name];
        const mix = sharesInMonth(company, plan, name, 'models', step - 1);
        return [
          name,
          { users: users[step], perUser: perUser[step] * use, split: split[step], mix },
        ];
      }),
    ),
    agents: Object.fromEntries(
      Object.keys(company.agents).map((name) => {
        const tasks = Math.round(result.agents[name].tasks[step] * (work[name] ?? 1));
        return [name, { tasks, cost: tasks * company.agents[name].costPerTask }];
      }),
    ),
  }));
  // An agent someone planned in December, with an example cost. It started in January, and costs less.
  later[1].agents[TRIED.name] = { tasks: TRIED.ran, cost: TRIED.ran * TRIED.costs };
  later[0].agents[TRIED.name] = NOT_YET;
  const next = asCompany({
    costs: costsByGroup(company.groups),
    past: [...company.past.map(withoutIt), ...later],
    history: company.history,
    most: company.most,
    monthsToJanuary: company.monthsToJanuary - LATER.length,
  });
  const { example, ran } = TRIED;
  Object.assign(next.agents[TRIED.name], { startedWith: example, ran, ranIn: 'January 2027' });
  return next;
}
/** What the page would forecast for the months right after the last one with actual spend. */
function forecastNext(company) {
  const plan = { ...EMPTY_PLAN, trending: true };
  const next = { ...company, monthsToJanuary: 1, lastActual: -1 };
  return { plan, result: forecast(next, plan) };
}

// The sample records hold how much each group spent per user every month, but only one mix of user
// types and one mix of models, both averages from June to November 2026. The monthly history of each
// mix is made up here: light use shrinks, power use grows, and work moves to more capable models.
// Its size is set so that together they explain the group's steady growth in spend per user. What's
// left over each month is noise, which the page shows as "Other".
const MIDDLE_OF_AVERAGE = 7.5; // between August and September, counting from January as 0
const SPLIT_SHIFT = [-0.02, 0.01, 0.05];
const MIX_SHIFT = [0.05, 0.03, -0.02, -0.03];
const FROM_USER_TYPES = 0.6; // of the growth; the rest comes from models

function sharesInPast(average, shift, size, month) {
  const moved = average.map((share, i) =>
    Math.max(share * (1 + shift[i] * size * (month - MIDDLE_OF_AVERAGE)), share / 20),
  );
  return moved.map((share) => (share * 100) / sum(moved));
}

/** Finds how fast a mix has to shift for `priceOf` to grow by `growth` over the whole history. */
function mixHistory(average, shift, months, growth, priceOf) {
  const at = (size, month) => sharesInPast(average, shift, size, month);
  const grown = (size) => priceOf(at(size, months - 1)) / priceOf(at(size, 0));
  let [low, high] = [-2, 2];
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (grown(middle) < growth) low = middle;
    else high = middle;
  }
  return Array.from({ length: months }, (_, month) => at(low, month));
}

/** A group's average monthly spend per user, for any split between light, typical, and heavy users. */
export const averageSpend = (split, costs) =>
  roundCents(sum(split.map((share, i) => share * costs[i])) / 100);

/** Turns raw records into what the forecast needs: averages, mixes, and past months. */
function summarize(raw, history) {
  const perUserIn = ({ users, peopleSpend }) => (peopleSpend - users * SEAT_FEE) / users;
  const months = raw.history.length;
  const costs = {};
  const mixes = {};
  for (const [name, { users, cost, mix }] of Object.entries(raw.groups)) {
    const all = sum(TYPE_IDS.map((type) => users[type]));
    const split = TYPE_IDS.map((type) => (users[type] / all) * 100);
    const steady = steadyTrend(raw.history.map((month) => perUserIn(month.groups[name])));
    const growth = steady.at(-1) / steady[0];
    costs[name] = TYPE_IDS.map((type) => cost[type]); // monthly, by type
    mixes[name] = {
      split: mixHistory(split, SPLIT_SHIFT, months, growth ** FROM_USER_TYPES, (shares) =>
        sum(shares.map((share, i) => share * costs[name][i])),
      ), // percent of users by type
      mix: mixHistory(mix, MIX_SHIFT, months, growth ** (1 - FROM_USER_TYPES), mixPrice), // by model
    };
  }
  const past = raw.history.map((month, index) => ({
    groups: Object.fromEntries(
      Object.entries(month.groups).map(([name, group]) => [
        name,
        {
          users: group.users,
          perUser: perUserIn(group),
          split: mixes[name].split[index],
          mix: mixes[name].mix[index],
        },
      ]),
    ),
    agents: Object.fromEntries(
      Object.keys(raw.agents).map((name) => {
        const [tasks, cost] = raw.agents[name][index];
        return [name, { tasks, cost }];
      }),
    ),
  }));
  const most = raw.mostWorkPerUser;
  return asCompany({ costs, past, history, most, monthsToJanuary: 2 });
}

/**
 * `monthsToJanuary` counts from the last month with actual spend to the first month forecast.
 * Today, that's November 2026 to January 2027.
 */
function asCompany({ costs: costsOf, past, history, most, monthsToJanuary }) {
  const latest = past.at(-1);
  const span = growthMonths({ past, history });
  const before = past.at(-1 - span);
  const groups = Object.fromEntries(
    Object.entries(costsOf).map(([name, costs]) => {
      const { users, perUser, split, mix } = latest.groups[name];
      const shiftOf = (kind) =>
        latest.groups[name][kind].map((share, i) => (share - before.groups[name][kind][i]) / span);
      const usual = averageSpend(split, costs);
      return [
        name,
        {
          users,
          split,
          mix,
          // Percentage points a month, over the chosen history.
          splitShift: shiftOf('split'),
          mixShift: shiftOf('mix'),
          // Scaled so that they add up to what this group's users spent in the latest month.
          costs: costs.map((cost) => (cost * perUser) / usual),
          past: swingsAround(past.map((month) => month.groups[name].perUser)),
        },
      ];
    }),
  );
  const agents = Object.fromEntries(
    Object.keys(latest.agents).map((name) => [name, summarizeAgent(name, past, history)]),
  );
  return {
    groups,
    groupNames: Object.keys(groups),
    agents,
    past,
    history,
    most, // the most work there is for some agents, for each user
    launches: launchesIn(past, history),
    monthsToJanuary,
    lastActual: -monthsToJanuary, // the latest month with actual spend, where January 2027 is 0
  };
}

const ENOUGH_AGENTS = 3; // to call an average typical
/**
 * The company's own agents that started in months we have, and what a typical one costs in its first
 * month, its second, and so on. This is where the forecast for agents nobody has named comes from.
 */
function launchesIn(past, history) {
  const last = past.length - 1;
  const agents = Object.keys(past[last].agents)
    .filter((name) => !AGENTS[name].services)
    .map((name) => {
      const monthly = past.map((month) => month.agents[name]);
      const start = monthly.findIndex(({ tasks }) => tasks);
      return { name, start, costs: monthly.slice(start).map(({ cost }) => cost) };
    })
    .filter(({ start }) => start > 0);
  const months = growthMonths({ past, history });
  const enough = Math.min(ENOUGH_AGENTS, agents.length);
  const curve = [];
  for (let age = 0; age < past.length; age++) {
    const known = agents.map(({ costs }) => costs[age]).filter((cost) => cost != null);
    if (!known.length || known.length < enough) break;
    curve.push(sum(known) / known.length);
  }
  // How much agents differ from the typical one. With more of them, the differences even out.
  const ratios = agents.map(({ costs }) => {
    const same = costs.slice(0, curve.length);
    return sum(same) / sum(curve.slice(0, same.length));
  });
  const spread = Math.sqrt(sum(ratios.map((ratio) => (ratio - 1) ** 2)) / (ratios.length || 1));
  const recent = agents.filter(({ start }) => start > last - months).length;
  return { agents, recent, months, curve, spread };
}

/**
 * The average change a month over the chosen history, as a share of the latest month. 0.02 means it
 * goes up each month by 2% of what it is now.
 */
function monthlyChange(values, history) {
  const span = growthMonths({ past: values, history });
  const latest = values.at(-1);
  return latest ? (latest - values.at(-1 - span)) / span / latest : 0;
}

/** How far each value was from a steady trend. 1 is right on it. */
function swingsAround(values) {
  const trend = steadyTrend(values);
  return values.map((value, i) => value / trend[i]);
}

const costsByGroup = (groups) =>
  Object.fromEntries(Object.entries(groups).map(([name, { costs }]) => [name, costs]));

/**
 * The company as it was at the end of a past month, with nothing that came later. Months count from
 * January 2026, which is 0. Agents that hadn't started yet are left out.
 */
export function companyAsOf(company, lastKnown) {
  const known = company.past.slice(0, lastKnown + 1);
  const started = Object.entries(known.at(-1).agents).filter(([, { tasks }]) => tasks);
  const past = known.map((month) => ({
    groups: month.groups,
    agents: Object.fromEntries(started.map(([name]) => [name, month.agents[name]])),
  }));
  return asCompany({
    costs: costsByGroup(company.groups),
    past,
    history: company.history,
    most: company.most,
    monthsToJanuary: 1,
  });
}

const scoped = new Map();
/**
 * The company as if it had only the chosen groups, for a forecast that covers part of it. A
 * department's agents come along, in proportion to its users. Agents the whole company shares,
 * such as Claude Tag, belong only in a forecast for the whole organization.
 */
export function companyFor(id, groupNames, history) {
  const company = getCompany(id, history);
  if (!groupNames) return company;
  const key = JSON.stringify([id, groupNames, company.history]);
  if (!scoped.has(key)) scoped.set(key, limitToGroups(company, groupNames));
  return scoped.get(key);
}

function limitToGroups(company, names) {
  const pick = (groups) => Object.fromEntries(names.map((name) => [name, groups[name]]));
  const departments = new Set(names.map(departmentOf));
  const agentNames = Object.keys(company.agents).filter((name) =>
    departments.has(AGENTS[name].department),
  );
  const past = company.past.map((month) => {
    const groups = pick(month.groups);
    const agents = agentNames.map((name) => {
      const inDepartment = ([group]) => departmentOf(group) === AGENTS[name].department;
      const users = (all) =>
        sum(
          Object.entries(all)
            .filter(inDepartment)
            .map(([, group]) => group.users),
        );
      const share = users(groups) / users(month.groups);
      const { tasks, cost } = month.agents[name];
      return [name, { tasks: Math.round(tasks * share), cost: Math.round(cost * share) }];
    });
    return { groups, agents: Object.fromEntries(agents) };
  });
  return asCompany({
    costs: costsByGroup(pick(company.groups)),
    past,
    history: company.history,
    most: company.most,
    monthsToJanuary: company.monthsToJanuary,
  });
}

/** The department a group belongs to: "Engineering, Japan" is in Engineering. */
export const departmentOf = (groupName) => groupName.split(', ')[0];

function summarizeAgent(name, past, history) {
  const { department, change } = AGENTS[name];
  const usersIn = ({ groups }) =>
    sum(
      Object.entries(groups)
        .filter(([group]) => !department || departmentOf(group) === department)
        .map(([, group]) => group.users),
    );
  const workingIn = (months) =>
    past
      .slice(-months)
      .map((month) => month.agents[name])
      .filter((month) => month.tasks);
  const recent = workingIn(history);
  const averageCost = (months) =>
    sum(months.map((month) => month.cost)) / sum(months.map((month) => month.tasks));
  // After an agent changes, only what it has cost since then says what it will cost next.
  const isChanged = change && past.length > change.month;
  const since = isChanged ? past.slice(change.month).map((month) => month.agents[name]) : recent;
  const costPerTask = averageCost(since);
  const latest = past.at(-1).agents[name];

  // How far each month was from a steady trend, in tasks and in cost per task. 1 is right on it.
  const working = workingIn(Math.max(history, SWING_MONTHS));
  // After a sudden jump, the trend's first months can be close to zero, so no month counts as more than
  // twice its trend.
  const trend = steadyTrend(working.map((month) => month.tasks)).map((value, i) =>
    Math.max(value, working[i].tasks / 2),
  );
  const swings = working.map(
    (month, i) => (month.tasks / trend[i]) * (month.cost / month.tasks / costPerTask),
  );
  const averageSwing = sum(swings) / swings.length;
  return {
    costPerTask: roundCents(costPerTask),
    // The lowest and highest monthly average cost over the same months.
    costRange: [Math.min, Math.max].map((edge) =>
      roundCents(edge(...recent.map((month) => month.cost / month.tasks))),
    ),
    monthsKnown: recent.length,
    changed: isChanged && {
      ...change,
      before: averageCost(recent.slice(0, -since.length)),
      tasks: sum(since.map((month) => month.tasks)),
    },
    tasks: latest.tasks,
    users: usersIn(past.at(-1)), // the users behind it, for the most work there can be
    monthlyChange: monthlyChange(
      past.map((month) => month.agents[name].tasks),
      history,
    ),
    past: swings.map((swing) => swing / averageSwing),
  };
}

/** A trend is measured from the month before, so it can't use the first month. */
const growthMonths = ({ past, history }) => Math.min(history, past.length - 1);

/** The straight line closest to these values. */
function steadyTrend(values) {
  const middle = (values.length - 1) / 2;
  const average = sum(values) / values.length;
  const slope =
    sum(values.map((value, i) => (i - middle) * (value - average))) /
    (sum(values.map((_, i) => (i - middle) ** 2)) || 1);
  return values.map((_, i) => average + slope * (i - middle));
}

/** Makes the 100,000-user company: the small one, split by country and varied at random. */
function scaleUp(raw) {
  const departments = Object.keys(raw.groups);
  const usersIn = (users) => sum(TYPE_IDS.map((type) => users[type]));
  const teams = departments.flatMap((department) =>
    COUNTRIES.map((country, i) => {
      const name = `${department}, ${country}`;
      const size = i === 0 ? 2.6 : 0.35 + 0.65 * seededRandom(`size ${name}`);
      return { department, name, weight: usersIn(raw.groups[department].users) * size };
    }),
  );
  const sizes = splitByWeight(
    teams.map((team) => team.weight),
    LARGE_COMPANY_USERS,
  );

  const groups = {};
  const history = raw.history.map(({ month }) => ({ month, groups: {} }));
  teams.forEach(({ department, name }, i) => {
    const source = raw.groups[department];
    const costChange = 0.75 + seededRandom(`cost ${name}`) * 0.5;
    const powerChange = 0.6 + seededRandom(`power ${name}`) * 0.8;
    const byType = splitByWeight(
      TYPE_IDS.map((type) => source.users[type] * (type === 'power' ? powerChange : 1)),
      sizes[i],
    );
    groups[name] = {
      users: Object.fromEntries(TYPE_IDS.map((type, t) => [type, Math.max(1, byType[t])])),
      cost: Object.fromEntries(
        TYPE_IDS.map((type) => [type, roundCents(source.cost[type] * costChange)]),
      ),
      mix: source.mix,
    };
    raw.history.forEach((month, m) => {
      const { users, peopleSpend } = month.groups[department];
      const scaled = Math.max(1, Math.round((sizes[i] * users) / usersIn(source.users)));
      const wobble = 0.95 + seededRandom(`history ${m} ${name}`) * 0.1;
      const perUser = (peopleSpend / users - SEAT_FEE) * costChange * wobble;
      history[m].groups[name] = { users: scaled, peopleSpend: scaled * (SEAT_FEE + perUser) };
    });
  });

  // Agents do the same work per user, at the same cost, as at the small company. The work that a
  // department's own agents do there is shared by 200 agents here, some much larger than others. They
  // start in different months.
  const agents = {};
  const scaledFor = (department, months) => {
    const count = (month) =>
      sum(
        Object.entries(month.groups)
          .filter(([group]) => !department || departmentOf(group) === department)
          .map(([, g]) => g.users),
      );
    return months.map(([tasks, cost], m) => {
      const larger = count(history[m]) / count(raw.history[m]);
      return [Math.round(tasks * larger), Math.round(cost * larger)];
    });
  };
  const builtBy = {};
  for (const [name, months] of Object.entries(raw.agents)) {
    const { department, services } = AGENTS[name];
    if (services) agents[name] = scaledFor(department, months);
    else (builtBy[department] ??= []).push(months);
  }
  for (const [department, all] of Object.entries(builtBy)) {
    const together = raw.history.map((_, m) => [0, 1].map((i) => sum(all.map((one) => one[m][i]))));
    const scaled = scaledFor(department, together);
    const first = together.findIndex(([tasks]) => tasks);
    const names = addAgentsFor(department, COUNTRIES);
    const sizes = names.map((agent) => 0.03 + seededRandom(`size ${agent}`) ** 5);
    const costs = names.map((agent) => 0.5 + seededRandom(`cost ${agent}`));
    const starts = names.map((agent, i) =>
      i ? first + Math.floor(seededRandom(`start ${agent}`) * (raw.history.length - first)) : first,
    );
    names.forEach((agent) => (agents[agent] = []));
    scaled.forEach(([tasks, cost], m) => {
      const work = splitByWeight(
        sizes.map((size, i) =>
          m < starts[i] ? 0 : size * (0.85 + 0.3 * seededRandom(`${m} ${names[i]}`)),
        ),
        tasks,
      );
      const spend = splitByWeight(
        work.map((value, i) => value * costs[i]),
        cost,
      );
      names.forEach((agent, i) => agents[agent].push([work[i], spend[i]]));
    });
  }
  return { groups, agents, history, mostWorkPerUser: raw.mostWorkPerUser };
}
