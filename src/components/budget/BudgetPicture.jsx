// What a budget is made of: a total, then a column for each month. Once there's spend to compare, or the forecast has
// changed, it also shows which months are over or under, and whether they cancel out.
import CopyChart from '../shared/CopyChart.jsx';
import {
  budgetParts,
  budgetSum,
  difference as less,
  quarterOf,
  sumOf,
} from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { LegendItem } from '../shared/ui.jsx';
import { dollarLabels, dollars } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { CHART_COLORS } from '../../lib/chart.js';
import { monthLabel, monthName, monthsBetween } from '../../model/time.js';

const TYPES = [
  { id: 'seats', name: 'Seats', color: 'light-dark(#3266ad, #3f6c9c)' },
  { id: 'usage', name: 'Usage', color: CHART_COLORS.total },
  { id: 'agents', name: 'Agents', color: CHART_COLORS.agents },
  { id: 'buffer', name: 'Buffer' },
];
const MANY = 12; // with more months than this, each column is a quarter
const FEW = 6; // with more columns than this, the comparison has a row for each

/** Seats, usage, agents, and the buffer in each month, or quarter. They add up to its budget. */
function columnsOf({ parts, from, to, monthly }) {
  const months = monthsBetween(from, to);
  const isLong = months.length > MANY;
  const columns = [];
  months.forEach((month, i) => {
    const people = parts.filter(({ kind }) => kind === 'group');
    const all = sum(people.map((part) => part.months[i]));
    const seats = sum(people.map((part) => part.seats?.[i] ?? 0));
    const forecast = sum(parts.map((part) => part.months[i]));
    const values = { seats, usage: all - seats, agents: forecast - all, forecast };
    const label = isLong ? quarterOf(month) : monthLabel(month);
    if (columns.at(-1)?.label !== label)
      columns.push({ label, short: isLong ? label : monthName(month).slice(0, 3), months: [] });
    const column = columns.at(-1);
    column.months.push(month);
    for (const [id, value] of Object.entries({ ...values, budget: monthly[i] }))
      column[id] = (column[id] ?? 0) + value;
  });
  return columns.map((column) => ({
    ...column,
    buffer: Math.max(0, column.budget - column.forecast),
  }));
}

/** Spend in each column, with the total so far: { spend, gap, running, isActual }. */
function compare(columns, rows) {
  let running = 0;
  return columns.map(({ months, budget }) => {
    const own = rows.filter(({ id }) => months.includes(id));
    const spend = sum(own.map((row) => row.spend));
    running += spend - budget;
    return { spend, gap: spend - budget, running, isActual: own.every((row) => row.isActual) };
  });
}
const overOrUnder = (gap) =>
  Math.abs(gap) < 0.5 ? 'On budget' : `${dollars(Math.abs(gap))} ${gap > 0 ? 'over' : 'under'}`;

/**
 * `most` is the largest budget someone can choose, so the columns grow as they move the slider. `rows` is spend in each
 * month, once there's something to compare with the budget. `approved` is the budget before any difference so far was
 * moved between months.
 */
export default function BudgetPicture({ budget, approved, most, rows, isOriginal }) {
  const { forecast, amount } = budget;
  const columns = columnsOf(budget);
  const totals = Object.fromEntries(TYPES.map(({ id }) => [id, sum(columns.map((c) => c[id]))]));
  const compared = rows && compare(columns, rows);
  const explain = budgetParts(budget);
  const buffer = less('Budget', amount, 'Forecast', forecast);
  const madeOf = { seats: explain.seats, usage: explain.usage, agents: explain.agents, buffer };
  const forecastOf = sumOf(
    TYPES.slice(0, 3).map(({ id, name }) => ({ label: name, value: totals[id] })),
  );
  const isMoved = approved?.monthly.some((value, i) => Math.abs(value - budget.monthly[i]) >= 0.5);
  const top =
    Math.max(
      1,
      ...columns.map((c, i) => Math.max(c.budget, c.forecast, compared?.[i].spend ?? 0)),
    ) * Math.max(1, (most ?? 0) / (amount || 1));
  const short = dollarLabels(columns.map((column) => column.budget));
  const height = (value) => `${(Math.max(0, value) / top) * 100}%`;
  return (
    <CopyChart name="budget by month" className="budget-picture num">
      <p className="budget-sum">
        <span>
          {isOriginal ? 'Original forecast' : 'Forecast'}{' '}
          <b>
            <Calc of={forecastOf}>{dollars(forecast)}</Calc>
          </b>
        </span>
        <span aria-hidden="true">{amount < forecast ? '−' : '+'}</span>
        <span>
          {amount < forecast ? 'Less than the forecast' : 'Buffer'}{' '}
          <b>
            <Calc of={buffer}>{dollars(Math.abs(amount - forecast))}</Calc>
          </b>
        </span>
        <span aria-hidden="true">=</span>
        <span>
          Budget{' '}
          <b>
            <Calc of={budgetSum(budget)}>{dollars(amount)}</Calc>
          </b>
        </span>
      </p>
      <dl>
        {TYPES.map(({ id, name, color }) => (
          <div key={id}>
            <dt>
              <i className={id} style={{ background: color }} aria-hidden="true" />
              {name}
            </dt>
            <dd>
              <Calc of={madeOf[id]}>
                {dollars(id === 'buffer' ? Math.max(0, amount - forecast) : totals[id])}
              </Calc>
            </dd>
          </div>
        ))}
      </dl>
      <div
        className={columns.length > FEW ? 'budget-columns many' : 'budget-columns'}
        role="group"
        aria-label="Budget by month"
      >
        {columns.map((column, i) => (
          <div key={column.label}>
            <div className="column">
              {/* With spend to compare, the table below has the amounts, and the line needs the room. */}
              {!compared && (
                <span style={{ bottom: height(Math.max(column.budget, column.forecast)) }}>
                  <Calc
                    of={sumOf(
                      TYPES.map(({ id, name }) => ({
                        label: name,
                        value: id === 'buffer' ? column.budget - column.forecast : column[id],
                      })),
                    )}
                  >
                    {columns.length > FEW ? short(column.budget) : dollars(column.budget)}
                  </Calc>
                </span>
              )}
              <div style={{ height: height(Math.max(column.budget, column.forecast)) }}>
                {TYPES.toReversed().map(
                  ({ id, color }) =>
                    column[id] > 0 && (
                      <i
                        key={id}
                        className={id}
                        style={{ flexGrow: column[id], background: color }}
                      />
                    ),
                )}
              </div>
              {compared && (
                <em
                  className={compared[i].gap > 0.5 ? 'over' : ''}
                  style={{ bottom: height(compared[i].spend) }}
                />
              )}
            </div>
            <small>{column.short}</small>
          </div>
        ))}
      </div>
      {isMoved && (
        <p className="budget-key">
          These months include the change you made in Track. The approved amounts were{' '}
          {approved.monthly
            .map((value, i) => `${dollars(value)} for ${monthName(approved.from + i)}`)
            .join(', ')
            .replace(/, ([^,]*,\d{3} for \w+)$/, ', and $1')}
          .
        </p>
      )}
      {budget.madeAfter + budget.from >= -24 && budget.from < 0 && compared && (
        <p className="budget-key">
          This budget was made at the end of {monthLabel(budget.madeAfter - 12)}. Earlier months
          show what they had already cost, so the buffer is only for the months after.
        </p>
      )}
      {compared && (
        <>
          <p className="budget-key">
            <LegendItem kind="spend-line">
              {compared.every(({ isActual }) => isActual)
                ? 'Actual spend'
                : compared.some(({ isActual }) => isActual)
                  ? 'Actual spend, then the latest forecast'
                  : 'Latest forecast'}
              {compared.some(({ gap }) => gap > 0.5) && '. Red is over budget.'}
            </LegendItem>
          </p>
          <Comparison {...{ columns, compared }} />
        </>
      )}
    </CopyChart>
  );
}

/** Each month over or under, then the running total. A few months go across, under their columns. */
function Comparison({ columns, compared }) {
  const upTo = (i, list, field) => sum(list.slice(0, i + 1).map((item) => item[field]));
  const lines = [
    { title: 'Budget', cell: (i) => dollars(columns[i].budget) },
    {
      title: 'Spend',
      cell: (i) => (
        <>
          {dollars(compared[i].spend)}
          {!compared[i].isActual && <small>Forecast</small>}
        </>
      ),
    },
    {
      title: 'Over or under',
      gap: (i) => compared[i].gap,
      of: (i) => less('Spend', compared[i].spend, 'Budget', columns[i].budget),
    },
    {
      title: 'Running total',
      gap: (i) => compared[i].running,
      of: (i) =>
        less(
          'Spend so far',
          upTo(i, compared, 'spend'),
          'Budget so far',
          upTo(i, columns, 'budget'),
        ),
    },
  ];
  const cell = ({ title, cell, gap, of }, i) => (
    <td key={`${title} ${i}`} className={gap?.(i) > 0.5 ? 'over' : ''}>
      {gap ? <Calc of={of(i)}>{overOrUnder(gap(i))}</Calc> : cell(i)}
    </td>
  );
  const isAcross = columns.length <= FEW;
  return (
    <div className="table-scroll">
      <table className={isAcross ? 'comparison across' : 'comparison'}>
        <thead>
          <tr>
            <th>{isAcross ? <span className="visually-hidden">Amount</span> : 'Month'}</th>
            {(isAcross ? columns : lines).map(({ short, title }) => (
              <th key={short ?? title}>{short ?? title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {isAcross
            ? lines.map((line) => (
                <tr key={line.title}>
                  <th>{line.title}</th>
                  {columns.map((_, i) => cell(line, i))}
                </tr>
              ))
            : columns.map(({ label }, i) => (
                <tr key={label}>
                  <th>{label}</th>
                  {lines.map((line) => cell(line, i))}
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  );
}
