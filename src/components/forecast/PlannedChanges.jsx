// Everything someone changed, in one list. Each change can be opened where it was made, or removed.
import { difference } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo } from 'react';
import { dollars, signedDollars } from '../../lib/format.js';
import { listEdits } from '../../model/edits.js';
import { forecast } from '../../model/forecast.js';
import { totalFor } from '../../model/time.js';
import { describe } from '../../model/planned.js';

export default function PlannedChanges({ company, plan, result, weights, onPlan, onPlace }) {
  const edits = useMemo(() => {
    const total = totalFor(result.total, weights);
    return listEdits(company, plan).map((edit) => ({
      ...edit,
      total,
      amount: total - totalFor(forecast(company, edit.undo).total, weights),
    }));
  }, [company, plan, result, weights]);
  const open = ({ row, item }) =>
    onPlace(
      row ?? {
        view: 'change',
        kind: item.add != null ? 'add' : undefined,
        title: 'Edit change',
        item,
        key: `edit ${item.id}`,
      },
    );
  return (
    <section className="planned-changes num" aria-labelledby="planned-changes">
      <h3 id="planned-changes">Planned changes</h3>
      {!edits.length && (
        <p className="muted">
          None yet. Add a change you expect, such as new hires, a busy month, or a new agent.
        </p>
      )}
      {edits.map((edit) => {
        const { id, title, item, amount, total, undo } = edit;
        const summary = item && describe(company, undo, item);
        return (
          <div key={id} className="planned-change">
            <button type="button" onClick={() => open(edit)}>
              <span>
                {title}
                {summary && summary !== title && <small>{summary}</small>}
              </span>
              <span>
                <Calc
                  quiet
                  of={difference(
                    'Forecast with this change',
                    total,
                    'Forecast without it',
                    total - amount,
                  )}
                >
                  {Math.abs(amount) < 0.5 ? dollars(0) : signedDollars(amount)}
                </Calc>
              </span>
            </button>
            <button
              type="button"
              className="link"
              aria-label={`Remove: ${title}`}
              onClick={() => onPlan(undo)}
            >
              Remove
            </button>
          </div>
        );
      })}
    </section>
  );
}
