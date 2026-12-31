// Actual spend against the budget: where it's heading and why, each month, then where the difference comes from.
// Before there's anything to track, it says what has to happen first.
import { budgetSum, difference as less, monthRows } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo } from 'react';
import { dollars } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { monthName, rangeLabel } from '../../model/time.js';
import { trackBudget, trackParts } from '../../model/tracking.js';
import TrackTable from '../track/TrackTable.jsx';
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
      <Heading {...{ budget, tracked, company, result }} />
      {!isPast && (
        <section className="card" aria-label="Monthly spend">
          <SpendChart
            company={company}
            period={active.period}
            result={view.result}
            usual={view.usual}
            range={view.range}
            budgets={[budget]}
          />
        </section>
      )}
      <BudgetProgress
        {...{ company, active }}
        view={isPast ? undefined : view}
        onCarry={(carries) => updateActive({ carries })}
        {...{ onLimits, onTab, onPlanBusy }}
      />
      <TrackTable
        {...{ company, budget, result }}
        isPartway={tracked.isPartway}
        periods={tracked.periods}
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
function Heading({ budget, tracked: { total, rows, isPartway }, company, result }) {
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
          <Calc of={less(isPartway ? 'Projected' : 'Actual', total, 'Budget', budget.amount)}>
            {difference}
          </Calc>
        </p>
        <MainReason {...{ budget, company, result, isPartway, gap }} />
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
              {isPartway ? 'Actual so far' : 'Actual'}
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
                <Calc of={less(isPartway ? 'Projected' : 'Actual', total, 'Budget', budget.amount)}>
                  {dollars(gap)}
                </Calc>
              </dd>
            </div>
          )}
          <div>
            <dt>
              <i className="mark" aria-hidden="true" />
              Budget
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

/**
 * The one group or agent that explains the most, such as “Issue resolution is heading $54,508 over its own budget.”
 * It's the same amount as its row in the table below.
 */
function MainReason({ budget, company, result, isPartway, gap }) {
  if (Math.abs(gap) < 0.5) return null;
  const isOver = gap > 0;
  const rows = trackParts({ company, budget, result }).map((row) => ({
    ...row,
    gap: row.projected - row.budget,
  }));
  const main = rows.toSorted((a, b) => (isOver ? b.gap - a.gap : a.gap - b.gap))[0];
  if (!main || (isOver ? main.gap : -main.gap) < 0.5) return null;
  const amount = (
    <Calc of={less(isPartway ? 'Projected' : 'Actual', main.projected, 'Budget', main.budget)}>
      {dollars(Math.abs(main.gap))}
    </Calc>
  );
  const verb = isPartway ? 'is heading' : 'went';
  return (
    <p className="track-reason">
      {main.hasBudget ? (
        <>
          The biggest reason: {main.name} {verb} {amount} {isOver ? 'over' : 'under'} its own
          budget.
        </>
      ) : (
        <>
          The biggest reason: {main.name} started after the budget was made, and{' '}
          {isPartway ? 'is heading for' : 'spent'} {amount}.
        </>
      )}{' '}
      To see why, select it under “Where the difference comes from.”
    </p>
  );
}
