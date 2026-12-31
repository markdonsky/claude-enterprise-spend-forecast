import { budgetSum, difference, rangeParts, worstMiss } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { atLevel, growthParts } from './Drivers.jsx';
import { dollars, missPercent, roundEstimate } from '../../lib/format.js';
import { isUpward } from '../../model/range.js';
import { periodLabel } from '../../model/time.js';

const estimate = (value, way) => dollars(roundEstimate(value, way));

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
  drivers,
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
      {drivers && Math.abs(drivers.total) >= 0.5 && (
        <p className="growth-line">
          <Calc of={growthParts(drivers)}>{dollars(Math.abs(drivers.total))}</Calc>{' '}
          {drivers.total > 0 ? 'more' : 'less'} than {atLevel(drivers)}
        </p>
      )}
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
                {estimate(range.low, 'down')} to {estimate(range.high, 'up')}
              </Calc>
            </>
          ) : (
            <>
              High estimate: <Calc of={() => rangeParts(range)}>{estimate(range.high, 'up')}</Calc>
              {worstMiss(range) != null &&
                `, if ${range.spent ? 'the months left run' : 'spend runs'} about ${missPercent(worstMiss(range))} over, like the worst past forecast`}
              {range.added > 0 &&
                `, plus room for ${[range.addedNew > 0 && 'new agents', range.addedModel > 0 && 'agents on a new model'].filter(Boolean).join(' and ')}`}
              .
            </>
          )}
        </p>
      )}
    </div>
  );
}
