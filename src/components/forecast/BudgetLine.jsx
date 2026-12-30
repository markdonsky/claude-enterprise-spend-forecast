import { periodMonths, rangeLabel } from '../../model/time.js';

/** Below a forecast, when its approved budget covers different months. The Budget tab is the way to a budget. */
export default function BudgetLine({ period, budget }) {
  const [from, to] = periodMonths(period);
  const covers = budget && budget.from === from && budget.to === to;
  return (
    <div className="budget-line num">
      {budget && !covers && (
        <span>The approved budget covers {rangeLabel(budget.from, budget.to)}.</span>
      )}
    </div>
  );
}
