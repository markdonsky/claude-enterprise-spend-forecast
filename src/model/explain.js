// What each number on the page is made of. Every explanation reads the same amounts the page shows, so it can't
// say something different. It's shown by Calc.jsx.
//   { lines: [{ label, value }], total, label, result, note }
//   value:  dollars if it's a number, or text such as "1,000 people"
//   total:  the dollars the lines add up to
//   result: the answer in words, when it isn't a sum, such as "2% per month". `label` says how it was worked out
import { NEW_AGENTS } from '../data/agents.js';
import {
  count,
  dollars,
  dollarsAndCents,
  missPercent,
  plural,
  roundEstimate,
} from '../lib/format.js';
import { sum } from '../lib/math.js';
import { forecastFromPast, spendInMonth } from './actuals.js';
import { latestSpend } from './breakdown.js';
import { SEAT_FEE } from './constants.js';
import { agentSpendInMonth } from './forecast.js';
import { expectedStarts } from './agentPlan.js';
import { growthParts } from './growth.js';
import { AGENT_MISS, NEW_MODEL_MISS, USAGE_MISS } from './range.js';
import { forecastInMonth } from './tracking.js';
import { DAYS_IN_MONTH, monthLabel, monthName, monthsBetween, yearOf } from './time.js';

const line = (label, value) => ({ label, value });
const isMoney = ({ value }) => typeof value === 'number';
export const sharePercent = (share) => `${count(share * 100)}%`;
const each = (value) => (value < 9.995 ? dollarsAndCents(value) : `about ${dollars(value)}`);
const nameOf = (name) => (name === NEW_AGENTS ? 'Likely agents' : name);

/** A sum: its lines, without the empty ones, and what they add up to. */
export function sumOf(lines, note) {
  const kept = lines.filter(({ value }) => !(typeof value === 'number') || Math.abs(value) >= 0.5);
  return {
    lines: kept.length ? kept : lines.slice(0, 1),
    total: sum(lines.map(({ value }) => value)),
    note,
  };
}

/** Whether rounding each line to whole dollars makes the sum look slightly off. */
export const looksOff = ({ lines, total }) =>
  total != null &&
  lines.every(isMoney) &&
  sum(lines.map(({ value }) => Math.round(value))) !== Math.round(total);

const MOST = 6;
/** Named amounts, largest first, with the small ones together. */
export function listOf(items, note) {
  const largest = items.toSorted((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const kept = largest.filter(({ value }) => Math.abs(value) >= 0.5);
  if (kept.length <= MOST + 1) return sumOf(kept.length ? kept : items, note);
  const rest = kept.slice(MOST);
  return sumOf(
    [...kept.slice(0, MOST), line(`${rest.length} others`, sum(rest.map(({ value }) => value)))],
    note,
  );
}

const LONG = 8;
export const quarterOf = (month) => `Q${Math.floor(((month + 24) % 12) / 3) + 1} ${yearOf(month)}`;
/** One line for each month, or for each quarter if there are many. */
function byMonth(months, spendIn, labelIn = monthName, note) {
  if (months.length <= LONG)
    return sumOf(
      months.map((month) => line(labelIn(month), spendIn(month))),
      note,
    );
  const quarters = [...new Set(months.map(quarterOf))];
  return sumOf(
    quarters.map((quarter) =>
      line(quarter, sum(months.filter((month) => quarterOf(month) === quarter).map(spendIn))),
    ),
    note,
  );
}

/** "This minus that", such as a budget and its forecast. */
export const difference = (after, amount, before, less, note) => ({
  lines: [line(after, amount), line(before, -less)],
  total: amount - less,
  label: 'Difference',
  note,
});

/** One amount divided by another, as a percentage over it. */
export const overBy = (spendLabel, spend, forecastLabel, forecast, result, note) => ({
  lines: [
    line(spendLabel, spend),
    line(forecastLabel, forecast),
    // From the amounts as shown, so the three lines add up. The percentage uses the exact amounts.
    line('Difference', Math.round(spend) - Math.round(forecast)),
  ],
  label: 'Difference ÷ forecast',
  result,
  note,
});

export const perPerson = (spend, people, when) => ({
  lines: [line(`Usage in ${when}`, spend), line('People', count(people))],
  label: 'Usage ÷ people',
  result: dollarsAndCents(spend / people),
  note: 'Seat fees are separate.',
});

/** Explains any part of a forecast. */
export function forecastParts({ company, result, weights }) {
  const months = weights.flatMap((weight, month) => (weight ? [month] : []));
  const over = (list) => sum(months.map((month) => list[month]));
  const when = (month) => `${monthName(month)}${month <= company.lastActual ? ', actual' : ''}`;
  const isActive = (name) => Boolean(company.agents[name]);
  const agents = (test) =>
    Object.entries(result.agents)
      .filter(([name]) => test(name))
      .map(([name, { total }]) => line(nameOf(name), over(total)));
  const spendOn = (test) => sum(agents(test).map(({ value }) => value));
  const people = (list, month) => plural(list[month], 'person', 'people');

  const group = (name) => {
    const { users, total } = result.groups[name];
    return byMonth(
      months,
      (month) => total[month],
      (month) =>
        users[month]
          ? `${when(month)}: ${people(users, month)} × ${each(total[month] / users[month])}`
          : when(month),
      `Includes the $${SEAT_FEE} seat fee for each person.`,
    );
  };
  const agent = (name) => {
    const { tasks, total } = result.agents[name];
    const isLikely = name === NEW_AGENTS;
    return byMonth(
      months,
      (month) => total[month],
      (month) => {
        if (!tasks[month]) return when(month);
        if (isLikely) return `${when(month)}: about ${plural(tasks[month], 'agent')} running`;
        return `${when(month)}: ${count(tasks[month])} × ${each(total[month] / tasks[month])}`;
      },
      isLikely ? 'Each one costs what a typical agent did in its first months.' : undefined,
    );
  };
  return {
    total: () =>
      sumOf([
        line('Seats', over(result.seatFees)),
        line('Usage', over(result.userSpend)),
        line('Active agents', spendOn(isActive)),
        line(
          'New agents',
          spendOn((name) => !isActive(name)),
        ),
      ]),
    people: () =>
      sumOf([line('Seats', over(result.seatFees)), line('Usage', over(result.userSpend))]),
    allAgents: () =>
      sumOf([
        line('Active agents', spendOn(isActive)),
        line(
          'New agents',
          spendOn((name) => !isActive(name)),
        ),
      ]),
    seats: () =>
      byMonth(
        months,
        (month) => result.seatFees[month],
        (month) =>
          `${when(month)}: ${plural(result.seatFees[month] / SEAT_FEE, 'person', 'people')} × $${SEAT_FEE}`,
      ),
    usage: () =>
      byMonth(
        months,
        (month) => result.userSpend[month],
        (month) =>
          result.users[month]
            ? `${when(month)}: ${people(result.users, month)} × ${each(result.userSpend[month] / result.users[month])}`
            : when(month),
      ),
    active: () => listOf(agents(isActive)),
    expected: () => listOf(agents((name) => !isActive(name))),
    group,
    agent,
    part: (name) => (result.groups[name] ? group(name) : agent(name)),
    /** Compared with every month being like the latest actual one. */
    change: (names, amount) => {
      const latest = sum(names.map((name) => latestSpend(company, name)));
      return difference(
        'Forecast',
        amount + latest * months.length,
        `${monthLabel(company.lastActual)}: ${dollars(latest)} × ${plural(months.length, 'month')}`,
        latest * months.length,
      );
    },
  };
}

/** Whether a budget would have been enough for each past period. `room` is the buffer, as a share of the forecast. */
export function pastPeriodsParts(bars, room) {
  const isEnough = ({ over }) => over <= room + 1e-6;
  return {
    lines: bars.map((bar) => line(bar.name, isEnough(bar) ? 'Enough' : 'Too small')),
    label: 'Tests this budget covers',
    result: `${count(bars.filter(isEnough).length)} of ${count(bars.length)}`,
    note: 'The forecast was run on past months, as if they hadn’t happened yet, and compared with what was really spent. It used the actual number of people, so it tests usage and costs, not a hiring plan. The data is a sample.',
  };
}

/** Why the check uses 25% more for a group and 45% more for an agent. */
export const USING_MORE_NOTE =
  'People: Anthropic publishes a typical range of $150 to $250 a month for each developer, about 25% either side of the middle. Agents: no typical costs are published, so an agent’s cost is borrowed from a similar one. In a check of 5,700 published coding tasks, a borrowed cost was typically 45% off.';

/**
 * What one bar shows: the forecast, what one group or agent going over plan adds, the total, and whether the budget
 * covers it. `buffer` is how far spend can go over the forecast before it goes over the budget.
 */
export function overPlanParts({ name, kind, before, after }, amount, buffer) {
  const extra = after - before;
  const left = buffer - extra;
  const what =
    kind === 'agents' ? `costing ${sharePercent(AGENT_MISS)}` : `using ${sharePercent(USAGE_MISS)}`;
  return {
    lines: [
      line('Forecast', before),
      line(`${name} ${what} more`, extra),
      line('Total spend', after),
      line('Budget', amount),
    ],
    label: left >= -0.5 ? 'Left in budget' : 'Over budget',
    result: dollars(Math.abs(left)),
    note: USING_MORE_NOTE,
  };
}

/** The buffer: the budget, less the forecast. */
export const bufferAmount = (amount, forecast) => ({
  lines: [line('Budget', amount), line('Forecast', -forecast)],
  total: amount - forecast,
  label: 'Buffer',
});

/** How far one share of the budget is from covering its own case. */
export const shareShortParts = ({ name, extra, room }) => ({
  lines: [line(`If ${name} goes over plan`, extra), line(`${name}’s own buffer`, -room)],
  total: extra - room,
  label: 'Short',
  note: 'If spend limits follow each share of the budget, this one would be reached first. The rest of the budget has room to move here.',
});

/** Whether the budget covers every group and agent going over plan at the same time. */
export const allAtOnceParts = (extra, buffer) => ({
  lines: [line('Buffer', buffer), line('Extra spend if all go over plan at once', -extra)],
  total: buffer - extra,
  label: 'Left over',
  note: USING_MORE_NOTE,
});

/** Whether a budget is big enough if one group or agent uses more than planned. `room` is the buffer, as a share. */
export function usingMoreParts(bars, room) {
  const isEnough = ({ over }) => over <= room + 1e-6;
  return {
    lines: bars.map((bar) => line(bar.name, isEnough(bar) ? 'Enough' : 'Not enough')),
    label: 'Big enough for',
    result: `${count(bars.filter(isEnough).length)} of ${count(bars.length)}`,
    note: USING_MORE_NOTE,
  };
}

/** What the high estimate adds for agents on a different model, which have no actual cost there yet. */
export const newModelParts = ({ addedModel }) => ({
  lines: [
    line('Forecast for agents on a new model', addedModel / NEW_MODEL_MISS),
    line('Could be off by', sharePercent(NEW_MODEL_MISS)),
  ],
  label: `Forecast × ${sharePercent(NEW_MODEL_MISS)}`,
  result: dollars(addedModel),
  note: 'A cost from a different model was typically 45% off in a check of published coding tasks. Only months that haven’t ended count.',
});

/** The part of a buffer for agents with no history to test. */
export const setAsideParts = ({ addedNew, addedModel }) =>
  sumOf(
    [
      { label: `New agents, ${sharePercent(AGENT_MISS)} of their cost`, value: addedNew },
      { label: `Agents on a new model, ${sharePercent(NEW_MODEL_MISS)}`, value: addedModel },
    ],
    'How far off these costs could be. Only months that haven’t ended count.',
  );

/** How far spend could go over the forecast for the months left, as a share. */
export const roomParts = ({ estimate, spent, added }, amount, result) => ({
  lines: [
    line('Budget', amount),
    ...(spent ? [line('Actual spend so far', -spent)] : []),
    ...(added >= 0.5 ? [line('For agents with no history', -added)] : []),
    line(spent ? 'Forecast for the months left' : 'Forecast', estimate - spent),
  ],
  label: 'What’s left, over the forecast',
  result,
});

/** Spend if people's usage and every agent all ran high at once, which the range doesn't cover. */
export const togetherParts = ({ estimate, together }) => ({
  lines: [
    line('Forecast', estimate),
    line(`Usage per person ${sharePercent(USAGE_MISS)} higher`, together.people),
    line(`Every agent ${sharePercent(AGENT_MISS)} higher`, together.agents),
  ],
  label: 'All higher at once',
  result: dollars(together.high),
  note: 'Seat fees are set prices, so they don’t change.',
});

/** What the range adds, both ways, for new agents, whose cost is a benchmark until they run. */
export const newAgentParts = ({ addedNew }) => ({
  lines: [
    line('Forecast for new agents', addedNew / AGENT_MISS),
    line('Could be off by', sharePercent(AGENT_MISS)),
  ],
  label: `Forecast × ${sharePercent(AGENT_MISS)}`,
  result: dollars(addedNew),
  note: 'A new agent’s cost comes from a benchmark, not your own history. An agent’s cost was typically 45% off when another team’s agent stood in for it, the same allowance used with no history at all. Entering your own cost per task removes this. Only months that haven’t ended count.',
});

/** The high estimate, or both ends of the range. The amounts shown are rounded. */
/** The worst past miss behind a high estimate, as a share of the months left, or null without past tests. */
export function worstMiss({ tests, estimate, spent, added, high }) {
  return tests?.length ? (high - estimate - added) / (estimate - spent) : null;
}

export function rangeParts(range, isRange) {
  const { estimate, spent, added, high, low, tests, isUntested } = range;
  const shown = (value, way) => dollars(roundEstimate(value, way));
  if (isRange && !isUntested)
    return {
      lines: [
        line('Forecast', estimate),
        line('It could be lower by', estimate - low),
        line('It could be higher by', high - estimate),
      ],
      label: 'Range, rounded outward',
      result: `${shown(low, 'down')} to ${shown(high, 'up')}`,
      note: `Based on how far actual spend was from past forecasts.${range.addedNew > 0 ? ` New agents add ${dollars(range.addedNew)} each way, because their costs come from benchmarks.` : ''}${range.addedModel > 0 ? ` Agents on a new model add ${dollars(range.addedModel)} each way.` : ''}`,
    };
  if (isUntested)
    return {
      lines: [line('Forecast', estimate), line('It could be higher or lower by', high - estimate)],
      label: 'Range, rounded outward',
      result: `${shown(low, 'down')} to ${shown(high, 'up')}`,
      note: 'Usage per person could be 25% off, and each agent’s cost could be 45% off. These are planning assumptions, not measurements. The range assumes they don’t all go up at once, so it’s less than adding them up. If they did, spend could be higher than this range.',
    };
  const extra = high - estimate - added;
  const open = estimate - spent;
  return {
    lines: [
      line('Forecast', estimate),
      line(
        tests.length
          ? `About ${missPercent(extra / open)} more, like the worst past forecast`
          : 'Room for error',
        extra,
      ),
      ...(range.addedModel > 0 ? [line('Agents on a new model', range.addedModel)] : []),
      ...(range.addedNew > 0 ? [line('New agents, from benchmarks', range.addedNew)] : []),
    ],
    label: 'High estimate, rounded up',
    result: shown(high, 'up'),
    note: tests.length
      ? `Past forecasts made this far ahead were tested against actual spend. The worst was ${missPercent(extra / open)} over${spent ? `, so the months left, ${dollars(open)}, could run that far over` : ''}.`
      : 'Based on how far spend went over past forecasts, which grows for later months.',
  };
}

/** How much usage grows each month. */
export function growth(company, plan, kind, result) {
  if (plan.rates?.[kind]) return { lines: [], result, label: 'You entered this rate' };
  const { flat, trend, last } = growthParts(company, plan, kind);
  const what = kind === 'people' ? 'usage' : 'agent spend';
  return {
    lines: [
      line(`${monthName(last)} ${what} with no growth`, flat),
      line(`${monthName(last)} ${what} at this pace`, trend),
    ],
    label: `${sharePercent(trend / (flat || 1) - 1)} over ${plural(last - company.lastActual, 'month')}, or`,
    result,
  };
}

/** How many agents will probably start. */
export function likelyStarts(company, plan) {
  const starts = expectedStarts(company, plan);
  if (plan.starts != null)
    return { lines: [], label: 'You entered this number', result: `${starts}` };
  const { recent, months } = company.launches;
  const ahead = plan.span[1] + company.monthsToJanuary;
  return {
    lines: [
      line(`Started in the last ${plural(months, 'month')}`, plural(recent, 'agent')),
      line(`Months until the end of ${monthName(plan.span[1])}`, count(ahead)),
    ],
    label: `${recent} ÷ ${months} × ${ahead}, rounded`,
    result: `${starts}`,
  };
}

/** An agent's quietest and busiest months so far, compared with a steady trend. */
export function agentRange([low, high], spend, result) {
  const compared = (value) => `${dollars(spend)} × ${sharePercent(value / spend)}`;
  return {
    lines: [
      line('Quietest month so far', compared(low)),
      line('Busiest month so far', compared(high)),
    ],
    label: 'Range, rounded outward',
    result,
    note: 'Each percentage compares that month with a steady trend. An agent on a newer model has a wider range.',
  };
}

// ----- tracking each group, agent, and department

/** A group's or agent's months: actual for the finished ones, forecast for the rest. */
export const trackedMonths = (byMonth, isActualOnly = false) =>
  sumOf(
    byMonth
      .filter(({ isActual }) => isActual || !isActualOnly)
      .map(({ month, amount, isActual }) =>
        line(isActual ? monthName(month) : `${monthName(month)} (forecast)`, amount),
      ),
  );

/** A department's groups and agents, each with its amount. */
export const membersOf = (rows, field) => listOf(rows.map((row) => line(row.name, row[field])));

// ----- budgets

export const budgetSum = ({ amount, forecast }, note) =>
  sumOf(
    [
      line('Forecast', forecast),
      line(amount < forecast ? 'Less than the forecast' : 'Buffer', amount - forecast),
    ],
    note,
  );

/** Explains any part of a budget, by name. */
export function budgetParts({ parts, split, plan, from, to, monthly, amount, forecast }) {
  const months = monthsBetween(from, to);
  const find = (names) => parts.filter(({ name }) => names.includes(name));
  const forecastOf = (names) => sum(find(names).map((part) => part.forecast));
  const amountOf = (names) => sum(names.map((name) => split[name] ?? 0));
  const seatsIn = (names, i) => sum(find(names).map(({ seats }) => seats?.[i] ?? 0));
  const inMonth = (names, i) => sum(names.map((name) => plan[name]?.[i] ?? 0));
  const isGroup = ({ kind }) => kind === 'group';
  const all = parts.map(({ name }) => name);
  return {
    forecast: (names) => {
      const own = find(names);
      return own.length === 1
        ? byMonth(months, (month) => own[0].months[month - from])
        : listOf(own.map((part) => line(nameOf(part.name), part.forecast)));
    },
    buffer: (names) =>
      amount < forecast
        ? difference(
            'Forecast',
            forecastOf(names),
            'Budget',
            amountOf(names),
            'The budget is less than the forecast. This is how much of the forecast it doesn’t cover.',
          )
        : difference(
            'Budget',
            amountOf(names),
            'Forecast',
            forecastOf(names),
            !(forecast > 0)
              ? 'With no forecast to go by, the budget is split evenly.'
              : amount > forecast
                ? 'More of the buffer goes where spend varies most.'
                : undefined,
          ),
    budget: (names) => budgetSum({ amount: amountOf(names), forecast: forecastOf(names) }),
    monthForecast: (i) => {
      const inThis = (test) => sum(parts.filter(test).map((part) => part.months[i]));
      return sumOf([
        line('People', inThis(isGroup)),
        line(
          'Agents',
          inThis((part) => !isGroup(part)),
        ),
      ]);
    },
    monthBudget: (i) =>
      budgetSum({ amount: monthly[i], forecast: forecastInMonth({ parts, from }, from + i) }),
    monthLimit: (i, total) => ({
      ...difference('Budget', inMonth(all, i), 'Seat fees', seatsIn(all, i)),
      total,
    }),
    seats: () => byMonth(months, (month) => seatsIn(all, month - from)),
    usage: () =>
      listOf(
        parts.filter(isGroup).map(({ name, forecast: own, seats }) => line(name, own - sum(seats))),
      ),
    agents: () =>
      listOf(
        parts
          .filter((part) => !isGroup(part))
          .map((part) => line(nameOf(part.name), part.forecast)),
      ),
    /** The budget for seats, usage, active agents, or new ones. */
    type: (id, company) => {
      const people = parts.filter(isGroup).map(({ name }) => name);
      const fees = sum(months.map((_, i) => seatsIn(people, i)));
      if (id === 'seats') return byMonth(months, (month) => seatsIn(people, month - from));
      if (id === 'usage')
        return difference('Budget for all groups', amountOf(people), 'Seat fees', fees);
      return listOf(
        parts
          .filter(
            (part) => !isGroup(part) && Boolean(company.agents[part.name]) === (id === 'active'),
          )
          .map(({ name }) => line(nameOf(name), split[name] ?? 0)),
      );
    },
  };
}

// ----- past and current months

/** People and agents in one month, whether it's complete or still a forecast. */
export function monthSpend(company, result, month, spend) {
  const past = month <= company.lastActual && company.past[month + 12];
  const agents = past ? agentSpendInMonth(past) : result?.agentSpend[month];
  if (agents == null) return null;
  return sumOf([line('People', spend - agents), line('Agents', agents)]);
}

/** A list of months with their own amounts, such as actual spend so far. */
export const monthRows = (rows, field = 'spend') =>
  byMonth(
    rows.map(({ id }) => id),
    (month) => rows.find(({ id }) => id === month)[field],
  );

/** One group or agent in a finished year. */
export function pastItem(company, budget, id, name) {
  const spendIn = (month) => {
    const { groups, agents } = company.past[month + 12];
    if (!groups[name]) return agents[name]?.cost ?? 0;
    return groups[name].users * (id === 'seats' ? SEAT_FEE : groups[name].perUser);
  };
  return byMonth(monthsBetween(budget.from, budget.to), spendIn);
}

// Past forecasts count months from January 2026.
const pastName = (month) => monthLabel(month - 12);
/** What a past forecast said, or what was spent, in the months it was tested on. */
export const testForecast = (company, { madeAfter, months }) =>
  sumOf(
    months.map((month) =>
      line(pastName(month), spendInMonth(forecastFromPast(company, madeAfter, month))),
    ),
    `Made with data through ${pastName(madeAfter)}.`,
  );
export const testActual = (company, { months }) =>
  sumOf(months.map((month) => line(pastName(month), spendInMonth(company.past[month]))));

// ----- limits

/** When spend at the forecast, with no busy month, would reach a limit. */
export const forecastDay = (limit, expected, result) => ({
  lines: [line('Monthly limit', limit), line('Forecast for this month', expected)],
  label: `${DAYS_IN_MONTH} days × limit ÷ forecast`,
  result,
});

export const limitDay = (limit, busy, result, isAssumed) => ({
  lines: [line('Monthly limit', limit), line('Spend in a busy month', busy)],
  label: busy > limit + 0.5 ? `${DAYS_IN_MONTH} days × limit ÷ spend` : 'The limit covers it',
  result,
  note: isAssumed
    ? 'There’s no history yet, so this assumes how much higher a busy month could be.'
    : 'A busy month is like the busiest recent one, compared with its trend.',
});
