// How each month compares with the budget, what to do about a difference while there are months left, and what
// caused it.
import { budgetParts, difference, monthRows, monthSpend, sumOf } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo, useState } from 'react';
import { dollars, plural } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { NEW_AGENTS } from '../../data/agents.js';
import { monthName } from '../../model/time.js';
import { trackBudget } from '../../model/tracking.js';

export default function BudgetProgress({
  company,
  active,
  view,
  onCarry,
  onLimits,
  onTab,
  onPlanBusy,
}) {
  const [chosen, setChosen] = useState(null);
  const result = view?.result;
  const tracked = useMemo(
    () => trackBudget({ company, budget: active.budget, result, carries: active.carries }),
    [company, active.budget, result, active.carries],
  );
  if (!tracked.hasStarted) return null;
  const finished = tracked.periods.filter(({ isFinished }) => isFinished);
  const shown = finished.find(({ id }) => id === chosen) ?? finished.at(-1);
  const reasons = (shown.comparison?.reasons ?? []).filter(({ effect }) => Math.abs(effect) >= 1);
  const rest = reasons.slice(MOST);
  return (
    <section className="card" aria-label="Budget by month">
      <h2>Budget by month</h2>
      {tracked.isPartway && (
        <p className="muted">
          Quiet months can make up for busy ones in the total. Spend limits still apply each month.
        </p>
      )}
      <Months
        {...tracked}
        {...{ company, result }}
        onCarry={onCarry}
        {...{ onLimits, onTab, onPlanBusy }}
        limitsCarried={active.limitsCarried}
        limitsSetOn={active.limitsSetOn}
        chosen={shown.id}
        onChoose={finished.length > 1 ? setChosen : null}
      >
        <div className="reasons num" aria-live="polite">
          <h3>
            {shown.isForecast ? `Why ${shown.label} differed from its forecast` : shown.label}
          </h3>
          <p>
            {shown.isForecast ? (
              <Summary {...shown} />
            ) : (
              'This budget was made after the month ended, so there’s no forecast to compare.'
            )}
            {finished.length > 1 && ' To view another month, select it in the table.'}
          </p>
          {reasons.slice(0, MOST).map(({ name, plain, effect, actual, forecast }) => (
            <Reason
              key={name}
              name={name}
              note={plain}
              effect={effect}
              parts={difference('Actual', actual, 'Forecast', forecast)}
            />
          ))}
          {rest.length > 0 && (
            <Reason
              name={plural(rest.length, 'smaller difference')}
              effect={sum(rest.map(({ effect }) => effect))}
              parts={{
                ...sumOf(
                  rest.map(({ name, plain, effect }) => ({
                    label: `${name}: ${plain}`,
                    value: effect,
                  })),
                ),
                note: 'A minus sign means less than the forecast.',
              }}
            />
          )}
        </div>
      </Months>
    </section>
  );
}
const MOST = 5;
const moreOrLess = (effect) => `${dollars(Math.abs(effect))} ${effect > 0 ? 'more' : 'less'}`;
/** Ties the reasons below, which compare with the forecast, to the table above, which compares with the budget. */
function Summary({ label, budget, comparison }) {
  const { actual, forecast } = comparison;
  const gap = actual - forecast;
  const buffer = budget - forecast;
  const over = actual - budget;
  const amount = (
    <Calc of={difference('Actual', actual, 'Forecast', forecast)}>{dollars(Math.abs(gap))}</Calc>
  );
  return (
    <>
      {label} cost {dollars(actual)}. That’s {amount} {gap >= 0 ? 'more' : 'less'} than the{' '}
      {dollars(forecast)} forecast.
      {gap > 0.5 && buffer > 0.5 && (
        <>
          {' '}
          The <Calc of={difference('Budget', budget, 'Forecast', forecast)}>
            {dollars(buffer)}
          </Calc>{' '}
          buffer covered {over > 0.5 ? 'part of that, which left' : 'all of it.'}
          {over > 0.5 && (
            <>
              {' '}
              <Calc of={difference('Actual', actual, 'Budget', budget)}>{dollars(over)}</Calc> over
              its budget.
            </>
          )}
        </>
      )}
    </>
  );
}

const Reason = ({ name, note, effect, parts }) => (
  <div className="input-row">
    <div>
      <span>{name}</span>
      {note && <small>{note}</small>}
    </div>
    <span>
      <Calc of={parts}>{moreOrLess(effect)}</Calc>
    </span>
  </div>
);

/** Each month's budget and spend, and what happens to a difference so far. */
function Months(props) {
  const { budget, rows, gap, total, isPartway, chosen, onChoose, children } = props;
  const open = rows.filter(({ isActual }) => !isActual).map(({ label }) => label);
  const left = open.length > 2 ? 'the remaining months' : open.join(' and ');
  const { company, result } = props;
  const explain = budgetParts(budget);
  /** A total from the first month through this one. */
  const through = (i, field) => sum(rows.slice(0, i + 1).map((row) => row[field]));
  const running = rows.map((_, i) => through(i, 'spend') - through(i, 'budget'));
  return (
    <div className="partway num">
      <table>
        <thead>
          <tr>
            <th>Month</th>
            <th>Budget</th>
            <th>{isPartway ? 'Actual or forecast' : 'Actual'}</th>
            {isPartway && <th>Running total</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, label, before, budget: given, spend, isActual }, i) => (
            <tr key={label}>
              <td>
                {isActual && onChoose ? (
                  <button
                    type="button"
                    className="link"
                    aria-pressed={chosen === id}
                    onClick={() => onChoose(id)}
                  >
                    {label}
                  </button>
                ) : (
                  label
                )}
              </td>
              <td>
                <Calc
                  of={() =>
                    given !== before
                      ? sumOf([
                          { label: 'Approved for this month', value: before },
                          { label: 'Change to stay within budget', value: given - before },
                        ])
                      : explain.monthBudget(i)
                  }
                >
                  {dollars(given)}
                </Calc>
                {given !== before && <small>Approved: {dollars(before)}</small>}
              </td>
              <td>
                <Calc of={() => monthSpend(company, result, id, spend)}>{dollars(spend)}</Calc>
                {isPartway && <small>{isActual ? 'Actual' : 'Forecast'}</small>}
              </td>
              {isPartway && (
                <td className={running[i] > 0.5 ? 'over' : ''}>
                  <Calc
                    of={difference(
                      `Spend through ${label}`,
                      through(i, 'spend'),
                      `Budget through ${label}`,
                      through(i, 'budget'),
                    )}
                  >
                    {overOrUnder(running[i])}
                  </Calc>
                </td>
              )}
            </tr>
          ))}
          <tr className="total">
            <td>Total</td>
            <td>
              <Calc of={() => monthRows(rows, 'budget')}>
                {dollars(sum(rows.map((row) => row.budget)))}
              </Calc>
            </td>
            <td>
              <Calc of={() => monthRows(rows)}>{dollars(total)}</Calc>
            </td>
            {isPartway && <td />}
          </tr>
        </tbody>
      </table>
      {children}
      {isPartway && <Adjust {...props} {...{ rows, gap, open: left }} />}
    </div>
  );
}

const overOrUnder = (gap) =>
  Math.abs(gap) < 0.5 ? 'On budget' : `${dollars(Math.abs(gap))} ${gap > 0 ? 'over' : 'under'}`;
const listNames = (rows) =>
  rows.length > 2 ? `${rows.length} later months` : rows.map(({ label }) => label).join(' and ');

/**
 * What to do about a difference so far. The budget is one total, but limits apply each month, so a later month can run
 * into its limits even when there's budget left.
 */
function Adjust(props) {
  const { budget, rows, gap, open, short: parts, isCarried, onCarry } = props;
  const { limitsCarried, limitsSetOn, onLimits, onTab, onPlanBusy } = props;
  const later = rows.filter(({ isActual }) => !isActual);
  const done = rows.filter(({ isActual }) => isActual);
  const toDate = (field) => sum(done.map((row) => row[field]));
  // What unspent budget could cover, from the approved amounts. What's left to cover is from the budgets in the table.
  const moved = gap > 0 ? 0 : sum(later.map(({ carried, before }) => carried - before));
  const busy = later.filter(({ spend, budget }) => spend - budget >= 1);
  const needed = sum(busy.map(({ spend, budget }) => spend - budget));
  const covers = isCarried ? 0 : moved; // once it's moved, the budgets already include it
  const isOver = gap >= 0.5;
  // Quieter months that will end before the last busy one.
  const quiet = later.filter(
    ({ id, spend, budget }) => budget - spend >= 1 && id < (busy.at(-1)?.id ?? 0),
  );
  const spare = isOver ? 0 : sum(quiet.map(({ spend, budget }) => budget - spend));
  const isUnder = gap <= -1;
  const isOut = isOver && later.every(({ carried }) => carried <= 0);
  // Under budget, there's only something to adjust if a later month needs it.
  const canAdjust = isOver || (isUnder && moved >= 1);
  const isAdjusted = isCarried && canAdjust;
  const names = listNames(busy);
  const raised = listNames(later.filter(({ carried, before }) => carried - before >= 1));
  return (
    <div className="carry">
      <h3>What to do next</h3>
      <p>
        <Calc
          of={difference('Actual to date', toDate('spend'), 'Budget to date', toDate('before'))}
        >
          {overOrUnder(gap)}
        </Calc>
        {(isOver || isUnder) && (isAdjusted ? ' the approved budget' : ' budget')} so far.{' '}
        {isAdjusted && isOver && !isOut && `The budget for ${open} is lower to make up for it. `}
        {isAdjusted && isUnder && `${dollars(moved)} of that now goes to ${raised}. `}
        {busy.length === 0 && !isOver && 'No later month is forecast to go over its budget.'}
      </p>
      {busy.length > 0 && (
        <p>
          {busy.length > 1 ? `The forecasts for ${names} are` : `The forecast for ${names} is`}{' '}
          <Calc
            of={sumOf(busy.map(({ label, spend, budget }) => ({ label, value: spend - budget })))}
          >
            {dollars(needed)}
          </Calc>{' '}
          over {busy.length > 1 ? 'their monthly budgets' : 'its monthly budget'}, so some people or
          agents could reach their limits.{' '}
          {isUnder
            ? covers >= 1 &&
              covers < needed - 1 && (
                <>
                  Unspent budget covers{' '}
                  <Calc
                    of={sumOf(
                      busy.map(({ label, carried, before }) => ({
                        label,
                        value: carried - before,
                      })),
                      'Unspent budget added to each month’s budget.',
                    )}
                  >
                    {dollars(covers)}
                  </Calc>{' '}
                  of it.
                </>
              )
            : !isAdjusted && 'There’s no unspent budget to cover it.'}
          {spare >= 1 && (
            <>
              {` ${listNames(quiet)} ${quiet.length > 1 ? 'are' : 'is'} forecast to leave `}
              <Calc
                of={sumOf(
                  quiet.map(({ label, spend, budget }) => ({ label, value: budget - spend })),
                  'Each month’s budget, less its forecast.',
                )}
              >
                {dollars(spare)}
              </Calc>
              {`${isUnder ? ' more' : ''}, which you can use once ${quiet.length > 1 ? 'they end' : 'it ends'}.`}
            </>
          )}
          {needed - covers - spare >= 1 &&
            ` ${covers || spare ? 'For what’s left, plan' : 'Plan'} less usage, or ask for more budget.`}
        </p>
      )}
      {busy.length > 0 && covers < needed - 1 && (
        <p className="carry-links">
          <button type="button" className="link" onClick={onPlanBusy}>
            Change planned usage
          </button>
          <button type="button" className="link" onClick={() => onTab('budget')}>
            Go to the budget
          </button>
        </p>
      )}
      {parts.length > 0 && (
        <div className="short-parts">
          <p>
            <b>Most likely to reach {parts.length === 1 ? 'its limit' : 'their limits'}:</b>
          </p>
          <ul>
            {parts.slice(0, MOST).map(({ name, over }) => (
              <li key={name}>
                {name === NEW_AGENTS ? 'New agents' : name}:{' '}
                {over.map((item, i) => (
                  <span key={item.month}>
                    {i > 0 && (i === over.length - 1 ? ' and ' : ', ')}
                    <Calc of={difference('Forecast', item.spend, 'Budget', item.budget)}>
                      {dollars(item.over)}
                    </Calc>{' '}
                    over in {monthName(item.month)}
                  </span>
                ))}
              </li>
            ))}
          </ul>
          <p className="muted">
            Each group and agent has its own limit, so one can run out while others have budget
            left.
          </p>
        </div>
      )}
      {canAdjust && (
        <label>
          <input
            type="checkbox"
            checked={isAdjusted}
            onChange={(event) => onCarry(event.target.checked)}
          />
          <span>
            {isOver
              ? `Lower the budget for ${open} to make up the difference`
              : `Use ${dollars(moved)} of unspent budget for ${raised}`}
          </span>
        </label>
      )}
      {(canAdjust || limitsCarried) && (
        <small aria-live="polite">
          {isAdjusted && isOut
            ? 'There’s no budget left for the remaining months.'
            : isAdjusted
              ? `The total stays at ${dollars(budget.amount)}. ${
                  limitsCarried
                    ? `Your spend limits were updated on ${limitsSetOn}.`
                    : `This takes effect when you ${limitsSetOn ? 'update' : 'set'} your spend limits.`
                }`
              : limitsCarried
                ? 'Each month is back to its approved budget, but your spend limits aren’t.'
                : 'Each month keeps its approved budget.'}
        </small>
      )}
      {isAdjusted !== Boolean(limitsCarried) && !(isAdjusted && isOut) && (
        <button type="button" className="button" onClick={onLimits}>
          {limitsSetOn ? 'Update spend limits' : 'Set spend limits'}
        </button>
      )}
    </div>
  );
}
