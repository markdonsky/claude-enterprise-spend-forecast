// What makes a forecast higher than its latest actual month: the same months at that level, then what past usage
// predicts, then the changes someone added, in plain words. Everything adds up to the forecast.
import { count, plural } from '../lib/format.js';
import { sum } from '../lib/math.js';
import { spendInMonth } from './actuals.js';
import { agentInfo, newAgentsNote } from './agentPlan.js';
import { describe as describeItem, kindOf } from './planned.js';
import { rate } from './breakdown.js';
import { listChanges, listEffects } from './changes.js';
import { EVERYONE } from './constants.js';
import { growthRate, setGrowth } from './growth.js';
import { forecast } from './forecast.js';
import { agentRows } from './breakdown.js';
import { listEdits } from './edits.js';
import { usersAdded } from './people.js';
import { monthLabel, monthName, rangeLabel, totalFor } from './time.js';

/** "More Opus: 41% → 44%", from "Models: Fable 7% → 8%, Opus 41% → 44%, …": the model that gained the most. */
function modelNote(title) {
  const moves = [...title.matchAll(/(\w+) (\d+)% → (\d+)%/g)].map(([, name, from, to]) => ({
    name,
    from,
    to,
    gain: Number(to) - Number(from),
  }));
  const most = moves.toSorted((a, b) => b.gain - a.gain)[0];
  return most ? `More ${most.name}: ${most.from}% → ${most.to}%` : 'A different mix of models';
}

/** One driver in plain words: { label, note, place }, where place is what to open for its settings. */
function describe(company, plan, { type, title, start }) {
  const after = (text) => text.slice(text.indexOf(': ') + 2);
  const group = title.match(/^Usage, ([^:]+)/)?.[1];
  switch (type) {
    case 'users': {
      const added = usersAdded(company, plan, EVERYONE);
      const by = monthName(plan.span[1]);
      return {
        label: added < 0 ? 'Fewer people' : 'New people',
        note: `${count(Math.abs(added))} ${added < 0 ? 'fewer' : 'more'} by ${by}`,
        place: { view: 'people' },
      };
    }
    case 'split':
      return {
        label: 'People using Claude more',
        note:
          group && group !== 'Other groups'
            ? `${group}: ${after(title)}`
            : `Usage per person ${rate(growthRate(company, plan, 'people'))}`,
        place: { view: 'people' },
      };
    case 'models':
      return { label: 'Model mix', note: modelNote(title), place: { view: 'people' } };
    case 'work': {
      const agents = Object.keys(company.agents).length;
      return {
        label: 'Agents doing more work',
        note: `${plural(agents, 'agent')}, usage ${rate(growthRate(company, plan, 'agents'))}`,
        place: { view: 'agents' },
      };
    }
    case 'agentModels':
      return { label: 'Agents on a new model', note: after(title), place: { view: 'agents' } };
    case 'agentCosts':
      return { label: 'Agent costs', note: after(title), place: { view: 'agents' } };
    case 'starts':
      return {
        label: 'Likely new agents',
        note: newAgentsNote(company, plan),
        place: { view: 'expected' },
      };
    case 'agents': {
      const [, name, work] = title.match(/^Agents: (.+?), (.+)$/) ?? [];
      return {
        label: `New agent: ${name ?? after(title)}`,
        note: `Starts in ${monthLabel(start)}${work ? `, ${work}` : ''}`,
        place: name ? { view: 'agent', name } : { view: 'expected' },
      };
    }
    default:
      return { label: title, note: 'Planned change', place: null };
  }
}

/** Changes that add something new to the forecast, rather than adjust a prediction. */
const isAddition = ({ id }) => /^(users|new|expected) /.test(id);

/** Which prediction an adjustment changes, by the type listChanges gives it. */
const ADJUSTS = [
  [/^(growth people|split )/, 'split'],
  [/^models /, 'models'],
  [/^(growth agents|work |most )/, 'work'],
  [/^starts$/, 'starts'],
  [/^cost /, 'agentCosts'],
  [/^model /, 'agentModels'],
];
const adjusts = ({ id }) => ADJUSTS.find(([pattern]) => pattern.test(id))?.[1];

/** "Your history suggests 8% growth per month.", for a changed growth rate. */
function historyNote(company, plan, edits) {
  const kind = edits.find(({ id }) => id.startsWith('growth '))?.id.split(' ')[1];
  if (!kind) return null;
  const share = growthRate(company, setGrowth(plan, kind, 1), kind);
  return `Your history suggests ${Math.round(share * 100)}% growth per month.`;
}

/**
 * The plan with one removed change added back, keeping everything changed since. `before` and `after` are the plan
 * just before and after the change was removed.
 */
export function restoreEdit(current, before, after) {
  const next = { ...current };
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const [was, now] = [before[key], after[key]];
    if (was === now) continue;
    if (Array.isArray(was)) {
      const back = was.filter((item) => !now?.includes(item));
      next[key] = [
        ...(current[key] ?? []),
        ...back.filter((item) => !current[key]?.includes(item)),
      ];
    } else if (was && typeof was === 'object') {
      next[key] = { ...current[key] };
      for (const name of new Set([...Object.keys(was), ...Object.keys(now ?? {})])) {
        if (was[name] === now?.[name]) continue;
        if (name in was) next[key][name] = was[name];
        else delete next[key][name];
      }
    } else next[key] = was;
  }
  return next;
}

/** What to keep about a change when someone removes it, so it can be named and added back. */
export const removedChange = (plan, { id, title, undo }) => ({
  id,
  title,
  before: plan,
  after: undo,
});

/** The plan with the given changes undone, one at a time, so each undo applies to the plan before it. */
export function undoEdits(company, plan, ids) {
  let next = plan;
  for (const id of ids) {
    const edit = listEdits(company, next).find((item) => item.id === id);
    if (edit) next = edit.undo;
  }
  return next;
}

const TYPES = {
  add: 'New people',
  newGroup: 'New group',
  agent: 'New agent',
  times: 'Usage',
  work: 'Agent work',
  models: 'Models',
  model: 'Agent model',
  cost: 'Agent cost',
};

/** A change someone added, in the same three parts every time: { type, change, when }. */
export function structure(company, plan, { id, title, item, undo }) {
  const [, last] = plan.span;
  if (id.startsWith('users ')) {
    const name = id.slice(6);
    const { add, start, by } = plan.users[name];
    return {
      type: add < 0 ? 'Fewer people' : 'New people',
      change: `${name}: ${plural(Math.abs(add), 'person', 'people')}`,
      when: start == null ? `Gradually, by ${monthLabel(by ?? last)}` : `From ${monthLabel(start)}`,
    };
  }
  if (id.startsWith('new ')) {
    const name = id.slice(4);
    const { start, end, tasks } = plan.agents[name];
    const { items } = agentInfo(company, plan, name);
    return {
      type: 'New agent',
      change: `${name}: ${count(tasks)} ${items} per month`,
      when: end == null ? `From ${monthLabel(start)}` : rangeLabel(start, end),
    };
  }
  if (item) {
    const kind = kindOf(item);
    const to = item.to ?? last;
    // People who join stay, so they're from a month on, unless they leave before the end.
    const when =
      item.from == null
        ? rangeLabel(...plan.span)
        : kind === 'add' && to >= last
          ? `From ${monthLabel(item.from)}`
          : rangeLabel(item.from, to);
    const words = describeItem(company, undo, item);
    const change =
      kind === 'add'
        ? `${item.about?.name ?? item.newGroup?.name}: ${plural(Math.abs(item.add), 'person', 'people')}`
        : kind === 'agent'
          ? words.replace(/ (starts in|runs) [^:]+:/, ':')
          : words.replace(`, ${when}`, '').replace(/ starts in [A-Z][a-z]+ \d{4}/, '');
    return {
      type: kind === 'add' && item.add < 0 ? 'Fewer people' : (TYPES[kind] ?? 'Change'),
      change,
      when,
    };
  }
  // A change to what past usage predicts, such as an agent's work or model. Its months, if it has its own, end its
  // title: "Issue resolution: Haiku instead of Sonnet, May to June 2027." Otherwise it's every month of the forecast.
  const type = ADJUSTED.find(([pattern]) => pattern.test(id))?.[1] ?? 'Change';
  const dates = title.match(/, ((?:[A-Z][a-z]+(?: \d{4})? to )?[A-Z][a-z]+ \d{4})$/)?.[1];
  const history = id.startsWith('growth ') && historyNote(company, plan, [{ id }]);
  return {
    type,
    change: `${dates ? title.slice(0, -dates.length - 2) : title}${history ? `. ${history}` : ''}`,
    when: dates ?? rangeLabel(...plan.span),
  };
}

/** What kind of change an adjustment is, by its id. */
const ADJUSTED = [
  [/^growth people$/, 'Usage growth'],
  [/^growth agents$/, 'Agent growth'],
  [/^split /, 'Usage'],
  [/^models /, 'Models'],
  [/^work /, 'Agent work'],
  [/^most /, 'Agent maximum'],
  [/^model /, 'Agent model'],
  [/^cost /, 'Agent cost'],
  [/^starts$/, 'Likely agents'],
];

/**
 * The changes someone added, undone one at a time, newest plan first: { steps: [{ edit, months }], without, rest }.
 * `picks` says which changes to include.
 * Each step's months are what that change adds in each month, measured on top of the changes after it, so the steps
 * add up to the whole difference. `without` is the plan with none of them, and `rest` its forecast.
 */
function additions(company, plan, picks = isAddition) {
  const steps = [];
  let without = plan;
  let before = forecast(company, plan);
  for (const edit of listEdits(company, plan).filter(picks)) {
    const next = undoEdits(company, without, [edit.id]);
    const after = forecast(company, next);
    steps.push({ edit, months: before.total.map((value, month) => value - after.total[month]) });
    without = next;
    before = after;
  }
  return { steps, without, rest: before };
}

/**
 * Every change to a new customer's forecast since it was made, and what each one adds: { rows, total }. There's no past
 * usage to adjust, so a change of model or usage is listed like any other. Null for anyone with past usage, who sees
 * growthDrivers instead.
 */
export function changesSoFar(company, plan, weights) {
  if (!company.isNew) return null;
  const rows = additions(company, plan, () => true).steps.map(({ edit, months }) => ({
    ...edit,
    ...structure(company, plan, edit),
    amount: totalFor(months, weights),
  }));
  const { rest } = additions(company, plan, () => true);
  return {
    rows,
    total: sum(rows.map(({ amount }) => amount)),
    before: totalFor(rest.total, weights),
    beforeResult: rest,
  };
}

/**
 * How much the changes add to each row of the breakdown: { seats, usage, active, expected }, each
 * { after, before, change }, from the forecast with and without them. Together they add up to the changes' total.
 */
export function changesByRow(company, result, before, weights) {
  const parts = (from) => {
    const expected = agentRows(company).expected(from, weights);
    return {
      seats: totalFor(from.seatFees, weights),
      usage: totalFor(from.userSpend, weights),
      active: totalFor(from.agentSpend, weights) - expected,
      expected,
    };
  };
  const [now, then] = [parts(result), parts(before)];
  return Object.fromEntries(
    Object.keys(now).map((key) => [
      key,
      { after: now[key], before: then[key], change: now[key] - then[key] },
    ]),
  );
}

/**
 * Why the forecast is higher than the latest month, in two groups that add up to the whole difference:
 * { baseline, latest, months, label, total, history: { rows, total }, yours: { rows, total } }, or null without past
 * usage.
 *
 * history: what past usage predicts, with none of the person's changes, largest first. It stays the same whatever they
 * change, so it can be compared with their plan.
 * yours: every change they made, one row each, in the order they're listed, measured one after another. Changes can
 * affect each other, such as people who join an agent's group, so each is measured on top of the ones listed after it.
 */
export function growthDrivers(company, plan, result, weights) {
  if (company.isNew || !company.past?.length) return null;
  const months = weights.filter((weight) => weight > 0).length;
  const latest = spendInMonth(company.past.at(-1));
  const label = monthLabel(company.lastActual);
  const baseline = latest * months;
  const { steps, without, rest } = additions(company, plan, () => true);
  const yours = steps.map(({ edit, months: effect }) => ({
    ...edit,
    ...structure(company, plan, edit),
    amount: totalFor(effect, weights),
  }));
  const before = totalFor(rest.total, weights);

  // From past usage: the whole difference with none of their changes, explained one prediction at a time.
  const rows = listChanges(company, without, weights)
    .filter(({ amount }) => Math.abs(amount) >= 1)
    .map((change, i) => ({
      id: `${change.type}-${i}`,
      type: change.type,
      amount: change.amount,
      ...describe(company, without, change),
    }))
    .sort((a, b) => b.amount - a.amount);
  // What's left is agents' forecast cost per run, which isn't the same as the latest month's.
  const other = before - baseline - sum(rows.map(({ amount }) => amount));
  if (Math.abs(other) >= 1)
    rows.push({
      id: 'cost-per-run',
      amount: other,
      label: 'Agent cost per run',
      note: `The recent average, not ${monthName(company.lastActual)}’s`,
      place: { view: 'agents' },
    });

  return {
    baseline,
    latest,
    months,
    label,
    total: totalFor(result.total, weights) - baseline,
    history: { rows, total: before - baseline },
    yours: { rows: yours, total: sum(yours.map(({ amount }) => amount)) },
  };
}

const REASONS = {
  users: 'New people',
  split: 'People using Claude more',
  models: 'Model mix',
  work: 'Agents doing more work',
  starts: 'Likely new agents',
  agentModels: 'Agents on a new model',
  agentCosts: 'Agent costs',
};
const SMALLEST = 500; // a reason smaller than this isn't worth a line
const MOST = 3;

/**
 * Why each forecast month differs from the month before, in the same two groups as growthDrivers:
 * { [month]: { change, history: { total, reasons }, yours: { total, reasons }, starts } }. Reasons are
 * [{ label, amount }], biggest first. starts names the changes someone added that begin that month.
 */
export function monthReasons(company, plan, result) {
  if (company.isNew || !company.past?.length) return {};
  // As in growthDrivers, every change someone made is theirs, not past usage's.
  const { steps, without } = additions(company, plan, () => true);
  const effects = listEffects(company, without);
  const { lastActual } = company;
  const [, last] = plan.span;
  const first = (months) =>
    months.findIndex((value, month) => month > lastActual && Math.abs(value) > 0.5);
  const out = {};
  for (let month = lastActual + 1; month <= last; month++) {
    const step = (list) => list[month] - (month - 1 > lastActual ? list[month - 1] : 0);
    const byLabel = {};
    for (const effect of effects) {
      const label = REASONS[effect.type];
      if (label) byLabel[label] = (byLabel[label] ?? 0) + step(effect.months);
    }
    const biggest = (list, smallest) =>
      list
        .filter(({ amount }) => Math.abs(amount) >= smallest)
        .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
        .slice(0, MOST);
    const mine = steps.map(({ edit, months }) => ({
      label: structure(company, plan, edit).change,
      amount: step(months),
    }));
    const previous =
      month - 1 > lastActual ? result.total[month - 1] : spendInMonth(company.past.at(-1));
    const change = result.total[month] - previous;
    const yoursTotal = sum(mine.map(({ amount }) => amount));
    out[month] = {
      change,
      history: {
        total: change - yoursTotal,
        reasons: biggest(
          Object.entries(byLabel).map(([label, amount]) => ({ label, amount })),
          SMALLEST,
        ),
      },
      yours: { total: yoursTotal, reasons: biggest(mine, 0.5) },
      starts: steps
        .filter(({ months }) => first(months) === month)
        .map(({ edit }) => structure(company, plan, edit)),
    };
  }
  return out;
}
