// Turns a forecast into the points a chart needs. The chart and Copy page both use this.
import { forecastFromPast, spendInMonth } from '../model/actuals.js';
import { monthLabel, monthName, monthsBetween, periodMonths, yearOf } from '../model/time.js';
import { budgetInMonth } from '../model/tracking.js';
import { agentSpendInMonth, forecast } from '../model/forecast.js';
import { STARTING_PLAN } from '../model/forecasts.js';

const MONTHS_SHOWN = 6; // of actual spend
const STEPS = [
  100, 200, 250, 500, 1e3, 2e3, 25e2, 5e3, 1e4, 2e4, 25e3, 5e4, 1e5, 2e5, 25e4, 5e5, 1e6, 2e6, 25e5,
  5e6, 1e7, 2e7, 25e6, 5e7, 1e8,
];

/** The top of a chart and the amounts to mark on its axis. */
export function axisFor(highest) {
  // Past the largest step, use a power of ten, so there are never more than about 11 lines.
  const step = STEPS.find((size) => highest / size <= 5) ?? 10 ** Math.floor(Math.log10(highest));
  const top = Math.ceil((highest * 1.06) / step) * step;
  return { top, ticks: Array.from({ length: top / step + 1 }, (_, i) => i * step) };
}

/** Actual spend, then the forecast, by month. */
export function chartData({ company, period, result, usual = result, range = null, budgets }) {
  const [start, end] = periodMonths(period);
  // December 2026 isn't over, so it's what the page would estimate for one month ahead.
  const hasPast = company.past.length > 0;
  const { lastActual } = company;
  const december =
    hasPast && lastActual < -1 && forecastFromPast(company, lastActual + 12, lastActual + 13);
  // Before a forecast that starts later, spend is what the page predicts if nobody changes anything.
  const lead = hasPast && start > 0 && forecast(company, { ...STARTING_PLAN, span: [0, end] });
  const inMonth = (month, past, from) => {
    if (month <= lastActual) return past(company.past[month + 12]);
    if (month < 0) return past(december);
    return from(month < start ? lead : result)[month];
  };
  const points = monthsBetween(
    hasPast ? Math.min(start, lastActual - MONTHS_SHOWN + 1) : start,
    end,
  ).map((month) => {
    const isActual = month <= lastActual;
    const budget = budgets
      .filter(({ from, to }) => month >= from && month <= to)
      .sort((a, b) => a.to - a.from - (b.to - b.from))[0];
    return {
      month,
      label: monthLabel(month),
      isActual,
      isAhead: month >= lastActual,
      isForecast: month >= 0 && !isActual,
      type: isActual ? 'Actual' : month < 0 ? 'This month, so far and expected' : 'Forecast',
      total: inMonth(month, spendInMonth, ({ total }) => total),
      agents: inMonth(month, agentSpendInMonth, ({ agentSpend }) => agentSpend),
      // Spend before what someone said is coming up, for the months it changes.
      usual:
        month >= start && !isActual && Math.abs(result.total[month] - usual.total[month]) > 0.5
          ? { total: usual.total[month], agents: usual.agentSpend[month] }
          : null,
      range: month >= start && !isActual ? range.months[month] : null,
      budget: budget ? budgetInMonth(budget, month) : null,
    };
  });
  const highest = Math.max(
    ...points.flatMap((p) => [p.total, p.usual?.total ?? 0, p.range?.[1] ?? 0, p.budget ?? 0]),
  );
  for (const point of points)
    point.isOver = point.budget != null && point.budget < point.total - 0.5;
  return {
    points,
    showBudget: points.some(({ budget, total }) => budget > total + 0.5),
    ...axisFor(highest),
  };
}

/**
 * The parts of one month's bar. If planned changes only add spend, they're their own part on top of what was there. If
 * they take any away, the bar shows what's left of agents and people, and `was` is the total before them.
 */
export function barParts({ total, agents, usual }) {
  const people = total - agents;
  if (!usual) return { agents, people, coming: 0, was: null };
  const before = { agents: usual.agents, people: usual.total - usual.agents };
  if (agents < before.agents - 0.5 || people < before.people - 0.5)
    return { agents, people, coming: 0, was: usual.total };
  return { ...before, coming: total - usual.total, was: null };
}

/** Labels every month, or fewer when there are many. The year appears when it first applies. */
export function ticksFor(points) {
  const every = Math.ceil(points.length / 9);
  let shownYear = null;
  return points.map(({ month, label: name }, i) => {
    if ((points.length - 1 - i) % every) return { name, label: '', year: '' };
    const isNew = yearOf(month) !== shownYear;
    shownYear = yearOf(month);
    return { name, label: monthName(month).slice(0, 3), year: isNew ? shownYear : '' };
  });
}

export const CHART_COLORS = {
  total: '#6a9bcc',
  agents: '#d97757',
  comingUp: '#C2568F',
};
