// A second, separate calculation of a forecast, to check the page's own. It starts from the sample company's raw
// past months and uses plain arithmetic. It doesn't use any of the forecast's code.
import raw from '../../src/data/sample-company.json' with { type: 'json' };

const PRICE = [8, 4, 2, 0.1]; // dollars per million input tokens: Fable, Opus, Sonnet, Haiku
const SEAT = 20;
const LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // days in each month
const HISTORY = 6; // months the trends and averages come from
const SERVICES = ['Claude Ship', 'Claude Tag']; // not agents the company started
const CHANGED = { 'Invoice processing': 10 }; // its cost counts from November 2026, when it changed
const TYPES = ['light', 'standard', 'power'];

const add = (list) => list.reduce((total, value) => total + value, 0);
const cents = (value) => Math.round(value * 100) / 100;
const priceOf = (mix) => add(mix.map((share, i) => share * PRICE[i])) / 100;
const isIn = (event, month) => month >= event.from && month <= event.to;

/** Carries on a mix's recent monthly change, never below zero, and always adding up to 100. */
function mixIn(now, before, months) {
  const moved = now.map((share, i) =>
    Math.max(0, share + ((share - before[i]) / HISTORY) * months),
  );
  return moved.map((share) => (share * 100) / add(moved));
}

/** What each person in a group spends in a month, if nothing's planned, and the mix of models behind it. */
function usualPerson(past, name, months, isFlat) {
  const [now, before] = [past.at(-1), past.at(-1 - HISTORY)].map(({ groups }) => groups[name]);
  const ahead = isFlat ? 0 : months;
  const typeCosts = TYPES.map((type) => raw.groups[name].cost[type]);
  const averageOf = (split, costs) => cents(add(split.map((share, i) => share * costs[i])) / 100);
  // Scaled so that today's mix of people costs what they spent last month.
  const costs = typeCosts.map((cost) => (cost * now.perUser) / averageOf(now.split, typeCosts));
  const models = mixIn(now.mix, before.mix, ahead);
  const spend =
    (averageOf(mixIn(now.split, before.split, ahead), costs) * priceOf(models)) / priceOf(now.mix);
  return { spend, models };
}

/** A new mix of models, after a move or a limit. */
function mixAfter(mix, event) {
  if (event.t === 'limit')
    return mix.map((share, i) =>
      i < event.access ? 0 : i === event.access ? add(mix.slice(0, i + 1)) : share,
    );
  const taken = mix.map((share, i) =>
    i !== event.to_ && (event.off == null || i === event.off) ? (share * event.percent) / 100 : 0,
  );
  return mix.map((share, i) => share - taken[i] + (i === event.to_ ? add(taken) : 0));
}

const costNow = (past, name) => {
  const rows = past
    .slice(Math.max(CHANGED[name] ?? 0, past.length - HISTORY))
    .map(({ agents }) => agents[name])
    .filter(({ tasks }) => tasks);
  return cents(add(rows.map(({ cost }) => cost)) / add(rows.map(({ tasks }) => tasks)));
};

/** How many agents started recently, and what they usually cost in their first month, second, and so on. */
function newAgentPattern(past) {
  const started = Object.keys(past[0].agents)
    .filter((name) => !SERVICES.includes(name))
    .map((name) => past.map(({ agents }) => agents[name]))
    .map((months) => ({ months, start: months.findIndex(({ tasks }) => tasks) }))
    .filter(({ start }) => start > 0);
  const byAge = started.map(({ months, start }) => months.slice(start).map(({ cost }) => cost));
  const curve = [];
  for (let age = 0; ; age++) {
    const known = byAge.map((costs) => costs[age]).filter((cost) => cost != null);
    if (!known.length || known.length < Math.min(3, started.length)) break;
    curve.push(add(known) / known.length);
  }
  const recent = started.filter(({ start }) => start > past.length - 1 - HISTORY).length;
  return { curve, recent };
}

/** Each month's spend, from a list of events. Month 0 is January 2027, the last with actual spend. */
export function byHand(past, events, [first, last]) {
  const ofType = (type) => events.filter(({ t }) => t === type);
  const latest = past.at(-1);
  const groups = Object.keys(latest.groups);
  const agents = Object.keys(latest.agents);
  const trend = ofType('trend')[0] ?? {};
  const teams = ofType('newGroup');
  const planned = ofType('newAgent');
  const { curve, recent } = newAgentPattern(past);
  const starts = ofType('starts')[0]?.n ?? Math.round((recent / HISTORY) * last);

  const peopleIn = (name, month) => {
    const team = teams.find((event) => event.name === name);
    const usual = team ? (month >= team.from ? team.n : 0) : latest.groups[name].users;
    const joined = ofType('heads').filter((event) => event.who === name && isIn(event, month));
    const hired = ofType('every').filter((event) => event.who === name && month >= event.from);
    return Math.max(
      0,
      usual +
        add(joined.map(({ n }) => n)) +
        add(hired.map(({ n, from, to }) => n * (Math.min(month, to) - from + 1))),
    );
  };
  /** How busy it is, compared with usual. A change shorter than a month counts for part of it. */
  const busy = (name, month) =>
    ofType('times')
      .filter((event) => isIn(event, month) && ['*', name].includes(event.who))
      .reduce((now, { x, days = 99 }) => {
        const length = LENGTHS[month % 12] + (month === 13 ? 1 : 0); // February 2028
        return now * (1 + ((x - 1) * Math.min(days, length)) / length);
      }, 1);

  const groupSpend = (name, month) => {
    const team = teams.find((event) => event.name === name);
    if (team) return peopleIn(name, month) * (SEAT + team.per * busy(name, month));
    const { spend, models } = usualPerson(past, name, month, trend.people === 0);
    const change = events.find(
      (event) =>
        ['move', 'limit'].includes(event.t) &&
        ['*', name].includes(event.who) &&
        isIn(event, month),
    );
    const each = change ? (spend * priceOf(mixAfter(models, change))) / priceOf(models) : spend;
    return peopleIn(name, month) * (SEAT + each * busy(name, month));
  };

  const agentSpend = (name, month) => {
    const own = (type) => events.find((event) => event.t === type && event.who === name);
    const during = (type) =>
      events.find((event) => event.t === type && event.who === name && isIn(event, month));
    const now = latest.agents[name].tasks;
    const slope = (now - past.at(-1 - HISTORY).agents[name].tasks) / HISTORY;
    const limit =
      own('max')?.n ??
      (name === 'Claude Ship' ? Math.round(6 * peopleIn('Engineering', month)) : Infinity);
    const onTrend = (m) => Math.max(0, now + (trend.agents ?? 1) * slope * m);
    let runs = own('pace') ? now * (1 + own('pace').p / 100) ** month : onTrend(month);
    runs = Math.min(runs, limit);
    if (own('volume')) {
      // An average for the whole forecast keeps the shape of the trend. Finished months don't count.
      const months = [];
      for (let m = Math.max(1, first); m <= last; m++) months.push(Math.min(onTrend(m), limit));
      runs = Math.min((runs * own('volume').n * months.length) / add(months), limit);
    }
    const usual = runs;
    runs = during('runs')?.n ?? runs * busy(name, month);
    runs = Math.min(runs, Math.max(usual, limit));
    const cost = during('cost')?.c ?? costNow(past, name);
    const model = during('model');
    return Math.round(runs) * (model ? (cost * PRICE[model.i]) / PRICE[model.now] : cost);
  };

  const plannedSpend = ({ name, n, c, from, steps = 1 }, month) =>
    month < from
      ? 0
      : Math.round(n * Math.min(1, (month - from + 1) / steps) * busy(name, month)) * c;

  /** Likely agents start evenly, and each one costs what others did at the same age. */
  const likelySpend = (month) => {
    let total = 0;
    for (let start = 1; start <= month; start++)
      total +=
        (starts / Math.max(1, last)) * (curve[Math.min(month - start, curve.length - 1)] ?? 0);
    return total * busy('New agents', month);
  };

  const months = [];
  for (let month = first; month <= last; month++) {
    if (month <= 0) {
      const { groups, agents } = past[month + 12];
      months.push(
        add(Object.values(groups).map(({ users, perUser }) => users * (SEAT + perUser))) +
          add(Object.values(agents).map(({ cost }) => cost)),
      );
      continue;
    }
    months.push(
      add([...groups, ...teams.map(({ name }) => name)].map((name) => groupSpend(name, month))) +
        add(agents.map((name) => agentSpend(name, month))) +
        add(planned.map((event) => plannedSpend(event, month))) +
        likelySpend(month),
    );
  }
  return months;
}

/** The same for an organization with no usage: days of use, a ramp-up, growth after it, and its agents. */
export function newByHand({ groups, months, growth, agents }, [first, last]) {
  const all = [];
  for (let month = first; month <= last; month++) {
    const age = month - first + 1;
    const ramp = Math.min(1, age / months) * (1 + growth) ** Math.max(0, age - months);
    const people = groups.map(({ n, perUser }) => n * (SEAT + perUser * ramp));
    const work = agents.map(({ n, c, from, steps }) =>
      month < from ? 0 : Math.round(n * Math.min(1, (month - from + 1) / steps)) * c,
    );
    all.push(add(people) + add(work));
  }
  return all;
}
