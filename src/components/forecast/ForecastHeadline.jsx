import { budgetSum, difference, rangeParts } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { dollars, roundEstimate } from '../../lib/format.js';
import { isUpward } from '../../model/range.js';
import { periodLabel } from '../../model/time.js';

const estimate = (value) => dollars(roundEstimate(value));

/** What Claude is likely to cost, for which dates, and how that compares with the budget if there is one. */
export default function ForecastHeadline({
  active,
  period,
  amount,
  range,
  tracked,
  onDates,
  onTrack,
  parts,
}) {
  const approved = active.budget?.amount;
  const gap = amount - approved;
  const { isPast } = active;
  return (
    <div className="forecast-headline num">
      <p className="forecast-dates">
        <span>
          {isPast ? 'Spend' : 'Forecast'} for {periodLabel(period)}
        </span>
        {onDates && (
          <button type="button" className="link" onClick={onDates}>
            Change dates
          </button>
        )}
      </p>
      <p className="big" aria-live="polite">
        <Calc of={parts}>{dollars(amount)}</Calc>
      </p>
      {approved && (
        <p>
          <b className={gap > 0.5 ? 'over' : ''}>
            {Math.abs(gap) < 0.5 ? (
              'On budget'
            ) : (
              <Calc
                of={difference(isPast ? 'Spend' : 'Forecast', amount, 'Budget', approved)}
              >{`${dollars(Math.abs(gap))} ${gap > 0 ? 'over' : 'under'} budget`}</Calc>
            )}
          </b>
          . The approved budget is <Calc of={budgetSum(active.budget)}>{dollars(approved)}</Calc>.
          {isPast
            ? tracked.ranOutIn && ` The full-year budget ran out in ${tracked.ranOutIn}.`
            : tracked?.months && (
                <>
                  {' '}
                  <button type="button" className="link" onClick={onTrack}>
                    View in Track
                  </button>
                </>
              )}
        </p>
      )}
      {range && (
        <p className="muted">
          {range.isUntested || !isUpward(range.estimate, range.low) ? (
            <>
              Estimated range:{' '}
              <Calc of={() => rangeParts(range, true)}>
                {estimate(range.low)} to {estimate(range.high)}
              </Calc>
            </>
          ) : (
            <>
              High estimate: <Calc of={() => rangeParts(range)}>{estimate(range.high)}</Calc>
            </>
          )}
        </p>
      )}
    </div>
  );
}
