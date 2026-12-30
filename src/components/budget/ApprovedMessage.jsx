import { budgetSum } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { dollars } from '../../lib/format.js';
import { monthName } from '../../model/time.js';

/** Says that a budget was approved, what that changes, and what's next. */
export default function ApprovedMessage({ company, active, onLimits, onDismiss }) {
  const { name, budget } = active;
  const next = Math.max(budget.from, company.lastActual + 1);
  return (
    <section className="approved-message num" role="status">
      <div>
        <p>
          <b>Your {name} budget is approved.</b>
        </p>
        <p>
          It’s locked at <Calc of={budgetSum(budget)}>{dollars(budget.amount)}</Calc>, and you can
          still change the forecast.
          {next <= budget.to &&
            ` When ${monthName(next)} ends, you’ll see actual spend against it in Track.`}{' '}
          Next, you can set spend limits.
        </p>
      </div>
      <div className="fields">
        <button type="button" className="button" onClick={onLimits}>
          Set spend limits
        </button>
        <button type="button" className="link" onClick={onDismiss}>
          Dismiss
        </button>
      </div>
    </section>
  );
}
