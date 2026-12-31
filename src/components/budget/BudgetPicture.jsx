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
/**
 * `most` is the largest budget someone can choose, so the columns grow as they move the slider. `approved` is the
 * budget before any difference so far was moved between months. Actual spend is on the Track tab, not here.
 */
export default function BudgetPicture({ budget, approved, most, isOriginal }) {
  const { forecast, amount } = budget;
  const columns = columnsOf(budget);
  const totals = Object.fromEntries(TYPES.map(({ id }) => [id, sum(columns.map((c) => c[id]))]));
  const explain = budgetParts(budget);
  const buffer =
    amount < forecast
      ? less('Forecast', forecast, 'Budget', amount)
      : less('Budget', amount, 'Forecast', forecast);
  const madeOf = { seats: explain.seats, usage: explain.usage, agents: explain.agents, buffer };
  const forecastOf = sumOf(
    TYPES.slice(0, 3).map(({ id, name }) => ({ label: name, value: totals[id] })),
  );
  const isMoved = approved?.monthly.some((value, i) => Math.abs(value - budget.monthly[i]) >= 0.5);
  const top =
    Math.max(1, ...columns.map((c) => Math.max(c.budget, c.forecast))) *
    Math.max(1, (most ?? 0) / (amount || 1));
  /** What a column's budget is made of: the forecast for each kind of spend, then the buffer. */
  const columnParts = (column) => ({
    ...sumOf(
      TYPES.map(({ id, name }) => ({
        label: name,
        value: id === 'buffer' ? column.budget - column.forecast : column[id],
      })),
    ),
    label: `${column.label} budget`,
  });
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
          {amount < forecast ? 'Shortfall' : 'Buffer'}{' '}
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
        {TYPES.filter(({ id }) => id !== 'buffer' || amount >= forecast).map(
          ({ id, name, color }) => (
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
          ),
        )}
      </dl>
      <div
        className={columns.length > FEW ? 'budget-columns many' : 'budget-columns'}
        role="group"
        aria-label="Budget by month"
      >
        {columns.map((column) => (
          <div key={column.label}>
            <div className="column">
              <span style={{ bottom: height(Math.max(column.budget, column.forecast)) }}>
                <Calc of={() => columnParts(column)}>
                  {columns.length > FEW ? short(column.budget) : dollars(column.budget)}
                </Calc>
              </span>
              <div style={{ height: height(Math.max(column.budget, column.forecast)) }}>
                <Calc className="bar-calc" of={() => columnParts(column)}>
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
                </Calc>
              </div>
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
      {budget.madeAfter + budget.from >= -24 && budget.from < 0 && approved && (
        <p className="budget-key">
          This budget was made at the end of {monthLabel(budget.madeAfter - 12)}. Earlier months
          show what they had already cost, so the buffer is only for the months after.
        </p>
      )}
    </CopyChart>
  );
}
