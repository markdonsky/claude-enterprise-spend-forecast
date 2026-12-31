import { isUpward } from '../model/range.js';
// Each page as Markdown, for the "Copy page" menu.
import { explain } from '../model/actuals.js';
import { arrangeParts, bufferLabel, typeOf } from '../model/budgets.js';
import { forecastInMonth } from '../model/tracking.js';
import { STATUS_LABELS, scopeLabel } from '../model/forecasts.js';
import { monthLabel, monthsBetween, periodLabel, rangeLabel, totalFor } from '../model/time.js';
import { sum } from './math.js';
import { plainText } from './richText.js';
import { chartData } from './chart.js';
import { count, dollars, roundEstimate, signedDollars } from './format.js';

const MOST_ROWS = 25;
const NOTE = 'Concept prototype. All companies and spend are sample data.';

const coverage = (scope) =>
  scope && scope.length <= MOST_ROWS ? scope.join('; ') : scopeLabel(scope);
const table = (headings, rows, most = MOST_ROWS) =>
  [headings, headings.map(() => '---'), ...rows.slice(0, most)]
    .map((row) => `| ${row.join(' | ')} |`)
    .join('\n') + (rows.length > most ? `\n\nAnd ${count(rows.length - most)} more.` : '');
const page = (...parts) => [...parts, NOTE].filter(Boolean).join('\n\n');
const rangeText = ({ low, high }) =>
  `${dollars(roundEstimate(low, 'down'))} to ${dollars(roundEstimate(high, 'up'))}`;

/** The same values as the chart. */
function chartTable({ points, showBudget }, rangeHeading) {
  const amount = (value) => (value == null ? '' : dollars(value));
  const headings = ['Period', 'Type', 'Spend', rangeHeading, 'Agent spend'];
  return table(
    showBudget ? [...headings, 'Budget'] : headings,
    points.map((point) => [
      point.label,
      point.type,
      dollars(point.total),
      point.isForecast && point.range
        ? rangeText({ low: point.range[0], high: point.range[1] })
        : '',
      dollars(point.agents),
      ...(showBudget ? [amount(point.budget)] : []),
    ]),
    points.length,
  );
}

/** Each group and its agents, with a subtotal for each. */
const splitTable = (parts, heading, amountOf) =>
  table(
    ['Budget owner', 'Group or agent', 'Type', heading],
    arrangeParts(parts, 'group').flatMap(({ title, items }) => [
      [`**${title}**`, '', '', `**${dollars(sum(items.map(amountOf)))}**`],
      ...items.map((item) => [
        '',
        item.label,
        item.kind === 'group' ? 'Group' : typeOf(item),
        dollars(amountOf(item)),
      ]),
    ]),
  );

export function forecastMarkdown({ company, active, view }) {
  const { weights, result, startingPoint, range, changes } = view;
  const budgets = [active.budget].filter(Boolean);
  const total = (list) => totalFor(list, weights);
  return page(
    `# ${active.name}: spend forecast`,
    `Covers: ${coverage(active.scope)}`,
    `**${periodLabel(active.period)}: ${dollars(total(result.total))}**. ${isUpward(range.estimate, range.low) ? `High estimate: ${dollars(roundEstimate(range.high, 'up'))}` : `${range.isUntested ? 'Estimated range:' : 'Estimated range:'} ${rangeText(range)}`}.`,
    table(
      ['Type of spend', 'Forecast'],
      [
        ['Seat fees', dollars(total(result.seatFees))],
        ['People’s usage', dollars(total(result.userSpend))],
        ['Agent spend', dollars(total(result.agentSpend))],
      ],
    ),
    '## Monthly spend',
    chartTable(
      chartData({ company, period: active.period, result, range, budgets }),
      range.isUntested ? 'Estimated range' : 'Estimated range',
    ),
    '## Forecast breakdown',
    !company.isNew &&
      `If usage stayed at its ${monthLabel(company.lastActual)} level, spend would be ${dollars(total(startingPoint.total))}.`,
    changes.length > 0 &&
      table(
        ['Change', 'Starts', 'Effect'],
        changes.map((c) => [c.title, monthLabel(c.start), signedDollars(c.amount)]),
      ),
    '## Forecast by group and agent',
    splitTable(view.parts, 'Forecast', (part) => part.forecast),
  );
}

export function budgetMarkdown({ active, budget }) {
  const { approval } = budget;
  return page(
    `# ${active.name}: budget`,
    `Covers: ${coverage(active.scope)}`,
    `**${rangeLabel(budget.from, budget.to)}: ${dollars(budget.amount)}** (${STATUS_LABELS[active.status].toLowerCase()})`,
    approval &&
      `Approved on ${approval.date}.${approval.notes ? `\n\n${plainText(approval.notes)}` : ''}`,
    `The budget is ${bufferLabel(budget)} of ${dollars(budget.forecast)}.`,
    budget.changes.length > 0 &&
      `## What’s in the forecast\n\n${budget.changes.map((c) => `- ${c.title}: ${signedDollars(c.effect)}`).join('\n')}`,
    '## By month',
    table(
      ['Month', 'Forecast', 'Budget'],
      monthsBetween(budget.from, budget.to).map((month, i) => [
        monthLabel(month),
        dollars(forecastInMonth(budget, month)),
        dollars(budget.monthly[i]),
      ]),
    ),
    '## By group and agent',
    splitTable(budget.parts, 'Budget', (part) => budget.split[part.name] ?? 0),
  );
}

/** The amounts a budget puts on Claude's spend limit page, month by month. */
export function limitsMarkdown({ active, schedule }) {
  const months = Object.entries(schedule);
  const [first, { groups, services, inConsole }] = months[0];
  const totalOf = ({ organization, ...rows }) =>
    organization ?? sum([...rows.groups, ...rows.services].map((row) => row.suggested));
  return page(
    `# ${active.name}: spend limits`,
    `From the ${dollars(active.budget.amount)} budget, without seat fees. Claude’s limits reset each month, so each month has its own.`,
    '## Total by month, without agents set in Claude Console',
    table(
      ['Month', 'Limit'],
      months.map(([month, mapped]) => [monthLabel(Number(month)), dollars(totalOf(mapped))]),
    ),
    `## ${monthLabel(Number(first))}`,
    table(
      ['Where', 'Limit', 'Amount'],
      [
        ...groups.map((row) => [row.name, 'Monthly pooled budget', dollars(row.suggested)]),
        ...services.map((row) => [row.name, 'Service limit', dollars(row.suggested)]),
        ...inConsole.map((row) => [
          row.name,
          'Workspace limit, in Claude Console',
          dollars(row.suggested),
        ]),
      ],
    ),
  );
}

export function trackingMarkdown(active, tracked) {
  const { budget, periods, rows, isCarried, spent, total, status } = tracked;
  const now = (id) => rows.find((row) => row.id === id).budget;
  const chosen = periods.findLast(({ isFinished }) => isFinished) ?? periods[0];
  const { comparison } = chosen;
  return page(
    `# ${active.name}: spend against the budget`,
    `Covers: ${coverage(active.scope)}, ${rangeLabel(budget.from, budget.to)}`,
    `**${status}.** ${dollars(spent)} spent of ${dollars(budget.amount)}. Forecast total: ${dollars(total)}.`,
    table(
      [
        'Period',
        'Actual',
        'Forecast',
        ...(isCarried ? ['Approved budget', 'Budget now'] : ['Budget']),
        `Variance from ${isCarried ? 'approved ' : ''}budget`,
      ],
      periods.map((period) => [
        period.label,
        period.actual == null
          ? ''
          : `${dollars(period.actual)}${period.isFinished ? '' : ' so far'}`,
        dollars(period.forecast),
        dollars(period.budget),
        ...(isCarried ? [dollars(now(period.id))] : []),
        period.isFinished ? signedDollars(period.actual - period.budget) : '',
      ]),
    ),
    comparison && `## ${chosen.label}\n\n${explain(comparison)}`,
    comparison &&
      table(
        ['Group or agent', 'What happened', 'Compared with the forecast'],
        comparison.reasons
          .filter(({ effect }) => Math.abs(effect) >= 1)
          .map((r) => [r.name, r.plain, signedDollars(r.effect)]),
      ),
  );
}
