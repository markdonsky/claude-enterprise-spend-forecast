import { periodMonths, rangeLabel } from '../../model/time.js';

/** The next step after a forecast: its budget. */
export default function BudgetLine({ period, budget, onOpen }) {
  const [from, to] = periodMonths(period);
  const covers = budget && budget.from === from && budget.to === to;
  return (
    <div className="budget-line num">
      {budget && !covers && (
        <span>The approved budget covers {rangeLabel(budget.from, budget.to)}.</span>
      )}
      {!budget && (
        <button type="button" className="button" onClick={onOpen}>
          Create budget
        </button>
      )}
    </div>
  );
}
