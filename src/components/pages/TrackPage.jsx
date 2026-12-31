// Actual spend against the approved budget: where it's heading, then each month. Before there's anything to
// track, it says what has to happen first.
import {
  budgetParts,
  budgetSum,
  difference as less,
  forecastParts,
  listOf,
  monthRows,
} from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo } from 'react';
import { dollars } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { monthName, rangeLabel } from '../../model/time.js';
import { pastRows, trackedRows } from '../../model/breakdown.js';
import { trackBudget } from '../../model/tracking.js';
import BudgetProgress from '../forecast/BudgetProgress.jsx';
import SpendChart from '../forecast/SpendChart.jsx';
import CopyChart from '../shared/CopyChart.jsx';

export default function TrackPage({
  company,
  active,
  view,
  budget: shown,
  updateActive,
  onTab,
  onLimits,
  onPlanBusy,
}) {
  const { budget, status, plan, isPast } = active;
  const result = isPast ? undefined : view.result;
  const tracked = useMemo(
    () => budget && trackBudget({ company, budget, result, carries: active.carries }),
    [company, budget, result, active.carries],
  );
  // Before there's spend to track, show what tracking will compare it with: the budget, month by month.
  const preview = !isPast && shown && (
    <SpendChart
      company={company}
      period={active.period}
      result={view.result}
      usual={view.usual}
      range={view.range}
      budgets={[shown]}
    />
  );
  if (!budget || status !== 'approved')
    return (
      <Nothing>
        <p>
          Once the budget is approved, actual spend appears here as each month ends, next to its
          budget. Until then, the chart below shows the draft budget: the forecast plus its buffer.
        </p>
        {preview}
        <button type="button" className="button primary" onClick={() => onTab('budget')}>
          Go to budget
        </button>
      </Nothing>
    );
  if (!tracked.hasStarted)
    return (
      <Nothing>
        <p>
          The budget covers {rangeLabel(budget.from, budget.to)}. When {monthName(budget.from)}{' '}
          ends, its actual spend appears here. The chart below shows the budget it will be compared
          with.
          {company.isNew && ' To see an example, switch to “Already using Claude” above.'}
        </p>
        {preview}
      </Nothing>
    );
  return (
    <>
      <Heading {...{ budget, tracked }} />
      <ByType
        rows={
          isPast
            ? pastRows(company, budget)
                .flatMap(({ rows }) => rows)
                .map((row) => ({
                  ...row,
                  parts: listOf(
                    row.items.map(({ name, amount }) => ({ label: name, value: amount })),
                  ),
                }))
            : trackedRows({ company, plan, result, weights: view.weights, budget }).map((row) => ({
                ...row,
                parts: forecastParts({ company, plan, result, weights: view.weights })[row.id],
              }))
        }
        budgetOf={(id) => budgetParts(budget).type(id, company)}
        isFinal={isPast}
      />
      <BudgetProgress
        {...{ company, active }}
        view={isPast ? undefined : view}
        onCarry={(carries) => updateActive({ carries })}
        {...{ onLimits, onTab, onPlanBusy }}
      />
    </>
  );
}

const Nothing = ({ children }) => (
  <section className="card nothing-yet" aria-label="Track">
    <h2>Nothing to track yet</h2>
    {children}
  </section>
);

/** Where spend is likely to end up: what's been spent, then the rest of the forecast, against the budget. */
function Heading({ budget, tracked: { total, rows, isPartway } }) {
  const spent = rows.filter(({ isActual }) => isActual).reduce((sum, { spend }) => sum + spend, 0);
  const gap = total - budget.amount;
  const widest = Math.max(total, budget.amount);
  const share = (value) => `${(value / widest) * 100}%`;
  // Blue up to the budget line, red past it. Solid for actual spend, lighter for the forecast.
  const line = budget.amount;
  const rest = isPartway ? total - spent : 0;
  const pieces = [
    { key: 'spent', className: '', value: Math.min(spent, line) },
    { key: 'spent-over', className: 'over', value: Math.max(0, spent - line) },
    { key: 'rest', className: 'rest', value: Math.max(0, Math.min(spent + rest, line) - spent) },
    {
      key: 'rest-over',
      className: 'rest over',
      value: Math.max(0, spent + rest - Math.max(spent, line)),
    },
  ].filter(({ value }) => value > 0.5);
  const difference =
    Math.abs(gap) < 0.5
      ? 'On budget'
      : `${dollars(Math.abs(gap))} ${gap > 0 ? 'over' : 'under'} budget`;
  return (
    <CopyChart name="spend against budget" className="on-card">
      <section className="card num" aria-label="Track">
        <h2>
          {isPartway ? 'Where spend is heading' : 'Final result'}{' '}
          <span className="muted">{rangeLabel(budget.from, budget.to)}</span>
        </h2>
        <p className={gap > 0.5 ? 'big over' : 'big'}>
          <Calc of={less(isPartway ? 'Expected spend' : 'Spend', total, 'Budget', budget.amount)}>
            {difference}
          </Calc>
        </p>
        <div className="track-bar" aria-hidden="true">
          {pieces.map(({ key, className, value }) => (
            <i key={key} className={className} style={{ width: share(value) }} />
          ))}
          <span style={{ left: share(budget.amount) }} />
        </div>
        <dl className="track-key">
          <div>
            <dt>
              <i aria-hidden="true" />
              {isPartway ? 'Actual spend so far' : 'Actual spend'}
            </dt>
            <dd>
              <Calc of={() => monthRows(rows.filter(({ isActual }) => isActual))}>
                {dollars(spent)}
              </Calc>
            </dd>
          </div>
          {isPartway && (
            <div>
              <dt>
                <i className="rest" aria-hidden="true" />
                Forecast for the rest
              </dt>
              <dd>
                <Calc of={() => monthRows(rows.filter(({ isActual }) => !isActual))}>
                  {dollars(total - spent)}
                </Calc>
              </dd>
            </div>
          )}
          {gap > 0.5 && (
            <div>
              <dt>
                <i className={isPartway ? 'rest over' : 'over'} aria-hidden="true" />
                Over budget
              </dt>
              <dd>
                <Calc
                  of={less(isPartway ? 'Expected spend' : 'Spend', total, 'Budget', budget.amount)}
                >
                  {dollars(gap)}
                </Calc>
              </dd>
            </div>
          )}
          <div>
            <dt>
              <i className="mark" aria-hidden="true" />
              Approved budget
            </dt>
            <dd>
              <Calc of={budgetSum(budget)}>{dollars(budget.amount)}</Calc>
            </dd>
          </div>
        </dl>
      </section>
    </CopyChart>
  );
}

/** The same comparison for seats, usage, and agents. */
function ByType({ rows, budgetOf, isFinal }) {
  const add = (field) => sum(rows.map((row) => row[field]));
  const total = { id: 'total', title: 'Total', budget: add('budget'), amount: add('amount') };
  const each = (field) => listOf(rows.map((row) => ({ label: row.title, value: row[field] })));
  return (
    <section className="card" aria-label="Budget by type">
      <h2>Budget by type</h2>
      <div className="partway by-type num">
        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Budget</th>
              <th>{isFinal ? 'Spend' : 'Expected spend'}</th>
              <th>Difference</th>
            </tr>
          </thead>
          <tbody>
            {[...rows, { ...total, parts: each('amount') }].map(
              ({ id, title, budget, amount, parts }) => {
                const gap = Math.round(amount) - Math.round(budget);
                return (
                  <tr key={id} className={id === 'total' ? 'total' : ''}>
                    <td>{title}</td>
                    <td>
                      {budget ? (
                        <Calc of={() => (id === 'total' ? each('budget') : budgetOf(id))}>
                          {dollars(budget)}
                        </Calc>
                      ) : (
                        'None'
                      )}
                    </td>
                    <td>
                      <Calc of={parts}>{dollars(amount)}</Calc>
                    </td>
                    <td className={gap > 0 ? 'over' : ''}>
                      {gap ? (
                        <Calc
                          of={less(isFinal ? 'Spend' : 'Expected spend', amount, 'Budget', budget)}
                        >
                          {dollars(Math.abs(gap))} {gap > 0 ? 'over' : 'under'}
                        </Calc>
                      ) : (
                        'On budget'
                      )}
                    </td>
                  </tr>
                );
              },
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
