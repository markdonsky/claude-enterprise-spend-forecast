// One form for every planned change: usage, people, models, an agent's model or cost, or a new agent. It's the
// same whether it starts from a card, from a sentence, or from a change someone wants to edit. Each kind has the
// same dates. Nothing reaches the forecast until they choose to add it.
import { difference } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo, useState } from 'react';
import { dollars, signedDollars } from '../../lib/format.js';
import { forecast } from '../../model/forecast.js';
import { addChanges, describe, isComplete } from '../../model/planned.js';
import { periodLabel, periodName, totalFor } from '../../model/time.js';
import { Fields } from './ChangeFields.jsx';
import { Notes } from './ChangeNotes.jsx';

/** What a change does to the forecast, in the same place as the amount in any other panel. */
const Effect = ({ amount, total, period, isOutside }) => (
  <div className="drawer-amount" aria-live="polite">
    <p>
      {amount == null ? (
        <span className="muted">Enter a change to see how it affects the forecast.</span>
      ) : (
        <>
          <b>
            <Calc
              of={difference(
                'Forecast with this change',
                total,
                'Forecast without it',
                total - amount,
              )}
            >
              {Math.abs(amount) < 0.5 ? dollars(0) : signedDollars(amount)}
            </Calc>
          </b>{' '}
          <span className="muted">
            {amount < 0 ? 'from' : 'to'} the {periodName(period)} forecast
          </span>
        </>
      )}
    </p>
    {isOutside && (
      <small>
        This is outside {periodLabel(period)}. To include it, extend the forecast below.
      </small>
    )}
  </div>
);

/**
 * `items` is what to start from. `base` is the plan without them. With `only`, the form is for one kind of
 * change: "add" for people, "times" for usage, or "models". With `summaryFirst`, each change shows as one
 * line, and its fields open only when someone chooses Edit details.
 */
export default function ChangeForm(props) {
  const { company, base, weights, period, only, action, onSave, onCancel, onPeriod } = props;
  const [items, setItems] = useState(props.items);
  const [open, setOpen] = useState(null); // which of several changes someone is editing
  const isReady = items.every((item) => isComplete(company, base, item));
  const { amount, result, before, next } = useMemo(() => {
    if (!isReady) return {};
    const next = addChanges(company, base, items);
    const [before, after] = [base, next].map((plan) => forecast(company, plan));
    return {
      next,
      result: after,
      before,
      amount: totalFor(after.total, weights) - totalFor(before.total, weights),
    };
  }, [company, base, items, weights, isReady]);
  const change = (i, edits) =>
    setItems(items.map((item, at) => (at === i ? { ...item, ...edits, isEdited: true } : item)));
  const isOnly = items.length === 1;
  const fields = (item, i) => (
    <Fields {...{ company, item, only }} plan={base} onChange={(edits) => change(i, edits)} />
  );
  const notes = (item) =>
    isReady && (
      <Notes
        {...{ company, item, period, result, before, next, weights, onPeriod, isOnly }}
        plan={base}
      />
    );
  return (
    <div className="change-panel">
      <Effect
        amount={amount}
        total={result && totalFor(result.total, weights)}
        period={period}
        isOutside={isReady && items.every(({ from }) => from > base.span[1])}
      />
      {isOnly && !props.summaryFirst ? (
        <>
          {fields(items[0], 0)}
          {isReady && (
            <div className="outcome">
              <p>{describe(company, base, items[0])}</p>
              {notes(items[0])}
            </div>
          )}
        </>
      ) : (
        <ul className="change-list num">
          {items.map((item, i) => {
            const isDone = isComplete(company, base, item);
            const isOpen = open === i || !isDone;
            return (
              <li key={i}>
                <div className="change-summary">
                  <span>
                    {isDone ? describe(company, base, item) : 'Complete this change'}
                    {isDone && !isOpen && !isOnly && <small>{notes(item)}</small>}
                  </span>
                  <span className="fields">
                    {isDone && (
                      <button
                        type="button"
                        className="link"
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? null : i)}
                      >
                        {isOpen ? 'Done' : isOnly ? 'Edit details' : 'Edit'}
                      </button>
                    )}
                    {!isOnly && (
                      <button
                        type="button"
                        className="link"
                        onClick={() => {
                          setItems(items.filter((_, at) => at !== i));
                          setOpen(null);
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </span>
                </div>
                {isOpen && fields(item, i)}
                {isOpen && isOnly && isDone && <div className="outcome">{notes(item)}</div>}
              </li>
            );
          })}
        </ul>
      )}
      <div className="fields">
        <button
          type="button"
          className="button primary"
          disabled={!isReady}
          onClick={() =>
            onSave(
              items.map(({ isEdited, ...item }) => ({
                ...item,
                // Someone's own words stay until they no longer match.
                text:
                  item.text && !isEdited && props.items.length === 1
                    ? item.text
                    : describe(company, base, item),
              })),
            )
          }
        >
          {isOnly ? action : `Add ${items.length} changes`}
        </button>
        <button type="button" className="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
