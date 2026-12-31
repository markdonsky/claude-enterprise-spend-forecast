// Compares actual spend with a budget, and with the forecast that budget was made from.
import { sum } from '../lib/math.js';
import { compareWithForecast, forecastFromPast, spendInMonth } from './actuals.js';
import { AGENTS } from '../data/agents.js';
import { SHARED, adjustBudget } from './budgets.js';
import { SEAT_FEE } from './constants.js';
import { monthLabel, monthName, monthsBetween } from './time.js';

const inYear = (month) => month + 12; // past months count from January 2026

/** What a budget sets aside for one month. */
export const budgetInMonth = (budget, month) => budget.monthly[month - budget.from];
/** What its forecast expected for one month. */
export const forecastInMonth = (budget, month) =>
  sum(budget.parts.map((part) => part.months[month - budget.from]));

/** One month of a budget. */
function trackPeriod({ company, budget }, month) {
  const isFinished = month <= company.lastActual;
  // Until a forecast was made, its months hold actual spend, so there's nothing to compare.
  const isForecast = budget.madeAfter == null || inYear(month) > budget.madeAfter;
  const label = monthLabel(month);
  return {
    id: month,
    label,
    isFinished,
    isForecast,
    budget: budgetInMonth(budget, month),
    forecast: forecastInMonth(budget, month),
    actual: isFinished ? spendInMonth(company.past[inYear(month)]) : null,
    comparison:
      isFinished && isForecast
        ? compareWithForecast(
            company,
            { label, months: [inYear(month)] },
            budget.madeAfter,
            budget.planned,
          )
        : null,
  };
}

/** Actual spend in each of a budget's finished months. */
export const spentByMonth = (company, budget) =>
  monthsBetween(budget.from, budget.to)
    .filter((month) => month <= company.lastActual)
    .map((month) => spendInMonth(company.past[inYear(month)]));

/**
 * `context` is { company, budget, result, carries }. The result is the latest forecast, if it covers these months.
 * With `carries`, someone chose to move the difference so far to the months left, so each row's `budget` is its
 * adjusted amount. `before` is always what was approved, and `carried` is what the adjustment would give it.
 */
export function trackBudget(context) {
  const { company, budget, result, carries = false } = context;
  const months = monthsBetween(budget.from, budget.to);
  const periods = months.map((month) => trackPeriod(context, month));

  const past = months.filter((month) => month <= company.lastActual);
  const spendIn = (month) => spendInMonth(company.past[inYear(month)]);
  const spent = sum(past.map(spendIn));
  // December 2026 uses the latest usage, because it's nearly over. Later months use the latest forecast.
  const latest = (month) =>
    month < 0
      ? spendInMonth(forecastFromPast(company, inYear(company.lastActual), inYear(month)))
      : (result?.total[month] ?? forecastInMonth(budget, month));
  const total = spent + sum(months.filter((month) => month > company.lastActual).map(latest));

  // Partway through, each month is next to what it's been given, and what it had before.
  const gap = spent - sum(past.map((month) => budgetInMonth(budget, month)));
  const carried = adjustBudget(budget, past.map(spendIn), result);
  const isPartway = past.length > 0 && past.length < months.length;
  const isCarried = Boolean(carries) && isPartway && carried !== budget;
  const given = isCarried ? carried : budget;
  const rows = months.map((month, i) => ({
    id: month,
    label: monthName(month),
    before: budget.monthly[i],
    carried: carried.monthly[i],
    budget: given.monthly[i],
    spend: i < past.length ? spendIn(month) : latest(month),
    isActual: i < past.length,
  }));

  // Groups and agents forecast to go over their own part of a later month, even if the month's total is fine.
  const short = Object.entries(given.plan)
    .map(([name, plan]) => {
      const spend = (result?.groups[name] ?? result?.agents[name])?.total;
      const over = months.flatMap((month, i) =>
        i < past.length || !spend || month < 0
          ? []
          : [{ month, budget: plan[i], spend: spend[month], over: spend[month] - plan[i] }],
      );
      return { name, over: over.filter((item) => item.over > Math.max(100, item.budget * 0.05)) };
    })
    .filter(({ over }) => over.length)
    .sort((a, b) => sum(b.over.map((m) => m.over)) - sum(a.over.map((m) => m.over)));

  let runningTotal = 0;
  const ranOut = past.find((month) => (runningTotal += spendIn(month)) > budget.amount);
  return {
    budget,
    periods,
    rows,
    gap,
    isPartway,
    isCarried,
    short,
    spent,
    total,
    status: total > budget.amount + 0.5 ? 'Over budget' : 'On track',
    hasStarted: past.length > 0,
    ranOutIn: ranOut == null ? null : monthName(ranOut),
  };
}

/**
 * Each group and agent next to its own budget: what it has actually spent in the finished months, and where it's
 * heading, with the latest forecast for the months left. Agents that started after the budget was made have no
 * budget of their own. `department` is the group whose budget it's part of, as on the Budget page.
 */
export function trackParts({ company, budget, result }) {
  const months = monthsBetween(budget.from, budget.to);
  const owners = Object.fromEntries(budget.parts.map((part) => [part.name, part]));
  const isGroup = (name) => owners[name]?.kind === 'group' || Boolean(company.groups[name]);
  const isFinished = (month) => month <= company.lastActual;
  const actualIn = (name, month) => {
    const { groups, agents } = company.past[inYear(month)];
    return isGroup(name)
      ? (groups[name]?.users ?? 0) * (SEAT_FEE + (groups[name]?.perUser ?? 0))
      : (agents[name]?.cost ?? 0);
  };
  const forecastIn = (name, month) =>
    (result?.groups[name] ?? result?.agents[name])?.total[month] ??
    owners[name]?.months[month - budget.from] ??
    0;
  const started = Object.keys(company.agents).filter(
    (name) => !owners[name] && months.some((month) => isFinished(month) && actualIn(name, month)),
  );
  return [...budget.parts.map(({ name }) => name), ...started].map((name) => {
    const byMonth = months.map((month) => ({
      month,
      isActual: isFinished(month),
      amount: isFinished(month) ? actualIn(name, month) : forecastIn(name, month),
    }));
    const actual = sum(byMonth.filter(({ isActual }) => isActual).map(({ amount }) => amount));
    return {
      name,
      kind: isGroup(name) ? 'group' : 'agent',
      department:
        owners[name]?.owner ?? AGENTS[name]?.department ?? (isGroup(name) ? name : SHARED),
      budget: sum(budget.plan[name] ?? []),
      actual,
      projected: sum(byMonth.map(({ amount }) => amount)),
      byMonth,
      hasBudget: Boolean(owners[name]),
    };
  });
}
