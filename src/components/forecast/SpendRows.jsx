// People, then agents, each with its total. The rows are the same for a forecast and for a finished year.
import Calc from '../shared/Calc.jsx';
import { Fragment } from 'react';
import { dollars } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { difference } from '../../model/explain.js';

/** "Budget $60,000. January actual $20,000. $1,200 under." Empty without a budget. */
export function BudgetNote({ amount, budget, actual, months }) {
  if (budget == null) return null;
  if (!budget && amount) return <span className="over">Not in the budget</span>;
  const gap = Math.round(amount) - Math.round(budget);
  return (
    <>
      Budget {dollars(budget)}. {months && `${months} actual ${dollars(actual)}. `}
      {gap > 0 ? (
        <span className="over">
          <Calc of={difference(months ? 'Expected spend' : 'Forecast', amount, 'Budget', budget)}>
            {dollars(gap)} over
          </Calc>
        </span>
      ) : gap ? (
        <Calc of={difference(months ? 'Expected spend' : 'Forecast', amount, 'Budget', budget)}>
          {dollars(-gap)} under
        </Calc>
      ) : (
        'On budget'
      )}
    </>
  );
}

/** People, then agents, each with its total. Selecting a row opens it in the drawer. */
export function SpendRows({ sections, open, onOpen }) {
  return (
    <section className="spend-rows num" aria-label="What this includes">
      {sections.map(({ title, rows, parts }) => (
        <Fragment key={title}>
          <div className="spend-row heading">
            <span>{title}</span>
            <span>
              <Calc of={parts}>{dollars(sum(rows.map(({ amount }) => amount)))}</Calc>
            </span>
          </div>
          {rows.map((row) => (
            <button
              key={row.id}
              type="button"
              className="spend-row"
              aria-pressed={open === row.id}
              onClick={() => onOpen(row)}
            >
              <span>
                {row.title}
                <small>
                  {row.note}
                  {row.attention && <span className="attention">{row.attention}</span>}
                  {row.includes && <span className="includes">{row.includes}</span>}
                </small>
              </span>
              <span>
                <Calc quiet of={row.parts}>
                  {dollars(row.amount)}
                </Calc>
              </span>
              <i className="chevron" aria-hidden="true" />
            </button>
          ))}
        </Fragment>
      ))}
    </section>
  );
}
