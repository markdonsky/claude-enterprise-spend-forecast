// On the forecast page: why the forecast is higher than the latest month, in two groups. First what past usage
// predicts, then the changes someone added. A prediction someone adjusted says so and can be reset, and each
// change can be opened or removed. A removed change stays listed until the page closes, so it can be added back.
import { useState } from 'react';
import Calc from '../shared/Calc.jsx';
import { dollars, signedDollars } from '../../lib/format.js';
import { difference } from '../../model/explain.js';
import { removedChange, restoreEdit, undoEdits } from '../../model/drivers.js';

const shown = (amount) => (Math.abs(amount) < 0.5 ? dollars(0) : signedDollars(amount));

const HISTORY_NOTE =
  'Predicted from the last 13 months of usage. Each part is measured on top of the ones before it, so together they add up to the subtotal.';
const YOURS_NOTE =
  'How much this change adds. Changes are measured one after another, so together they add up to the subtotal.';

export default function Drivers({ company, plan, drivers, onOpen, onPlan, readOnly, title }) {
  if (!drivers) return null;
  const { history, yours, total } = drivers;
  return (
    <section className="drivers num" aria-labelledby="drivers-title">
      <div className="drivers-head">
        <h3 id="drivers-title">{title ?? 'What’s driving growth'}</h3>
        <Calc of={growthParts(drivers)}>{signedDollars(total)}</Calc>
        <span className="driver-action" />
      </div>

      <div className="drivers-group">
        <h4>From your past usage</h4>
        <Calc quiet of={{ lines: [], note: HISTORY_NOTE }}>
          {shown(history.total)}
        </Calc>
        <span className="driver-action" />
      </div>
      {history.rows.map(({ id, label, note, amount, place, adjusted }) => (
        <div key={id} className="driver">
          <button type="button" disabled={readOnly || !place} onClick={() => onOpen(place)}>
            <span>
              {label}
              <small>{note}</small>
              {adjusted && <small className="adjusted-note">{adjusted.note}</small>}
            </span>
            <span>
              <Calc quiet of={{ lines: [], note: HISTORY_NOTE }}>
                {shown(amount)}
              </Calc>
            </span>
          </button>
          {adjusted && !readOnly ? (
            <button
              type="button"
              className="link driver-action"
              aria-label={`Reset ${label} to your history`}
              onClick={() => onPlan(undoEdits(company, plan, adjusted.ids))}
            >
              Reset
            </button>
          ) : (
            <span className="driver-action" />
          )}
        </div>
      ))}

      <YourChanges {...{ plan, yours, onOpen, onPlan, readOnly }} />
    </section>
  );
}

/** For a new customer, who has no past usage to explain: only the changes, once there's one to show. */
export function ChangesSoFar({ plan, changes, onOpen, onPlan }) {
  return (
    changes && (
      <section className="drivers num" aria-label="Your changes">
        <YourChanges {...{ plan, onOpen, onPlan }} yours={changes} hideEmpty />
      </section>
    )
  );
}

function YourChanges({ plan, yours, onOpen, onPlan, readOnly, hideEmpty }) {
  const [removed, setRemoved] = useState([]); // [{ id, title, before, after }]
  const remove = (edit) => {
    setRemoved([...removed.filter(({ id }) => id !== edit.id), removedChange(plan, edit)]);
    onPlan(edit.undo);
  };
  const addBack = ({ id, before, after }) => {
    setRemoved(removed.filter((item) => item.id !== id));
    onPlan(restoreEdit(plan, before, after));
  };
  // Once a change is back, by Add back or by adding it again, it isn't listed as removed.
  const gone = removed.filter(({ id }) => !yours.rows.some((row) => row.id === id));
  const openChange = ({ row, item }) =>
    onOpen(
      row ?? {
        view: 'change',
        kind: item.add != null ? 'add' : undefined,
        title: 'Edit change',
        item,
        key: `edit ${item.id}`,
      },
    );
  if (hideEmpty && !yours.rows.length && !gone.length) return null;
  return (
    <>
      <div className="drivers-group">
        <h4>Your changes</h4>
        <Calc quiet of={{ lines: [], note: YOURS_NOTE }}>
          {shown(yours.total)}
        </Calc>
        <span className="driver-action" />
      </div>
      {yours.before != null && yours.rows.length > 0 && (
        <p className="muted drivers-before">
          <Calc
            quiet
            of={difference(
              'Forecast',
              yours.before + yours.total,
              'Your changes',
              yours.total,
              'The forecast before any of your changes.',
            )}
          >
            {dollars(yours.before)}
          </Calc>{' '}
          before your changes
        </p>
      )}
      {!yours.rows.length && !gone.length && (
        <p className="muted drivers-empty">
          None yet. Add a change you expect, such as new hires, a busy month, or a new agent.
        </p>
      )}
      {yours.rows.length > 0 && (
        <div className="yours-head" aria-hidden="true">
          <span>Type</span>
          <span>Change</span>
          <span>When</span>
          <span />
        </div>
      )}
      {yours.rows.map((edit) => {
        const { id, title, type, change, when, amount } = edit;
        return (
          <div key={id} className="driver yours">
            <button type="button" disabled={readOnly} onClick={() => openChange(edit)}>
              <span className="yours-type">{type}</span>
              <span className="yours-change">{change}</span>
              <span className="yours-when">{when}</span>
              <span>
                <Calc quiet of={{ lines: [], note: YOURS_NOTE }}>
                  {shown(amount)}
                </Calc>
              </span>
            </button>
            {readOnly ? (
              <span className="driver-action" />
            ) : (
              <button
                type="button"
                className="link driver-action"
                aria-label={`Remove: ${title}`}
                onClick={() => remove(edit)}
              >
                Remove
              </button>
            )}
          </div>
        );
      })}
      {gone.map((item) => (
        <div key={item.id} className="driver removed">
          <span className="driver-removed">
            <s>{item.title}</s>
            <small>Removed</small>
          </span>
          <button
            type="button"
            className="link driver-action"
            aria-label={`Add back: ${item.title}`}
            onClick={() => addBack(item)}
          >
            Add back
          </button>
        </div>
      ))}
    </>
  );
}

const MONTHS = ['one month', 'two months', 'three months'];
/** "three months at January 2027’s level" */
export const atLevel = ({ months, label }) =>
  `${MONTHS[months - 1] ?? `${months} months`} at ${label}’s level`;

/** The forecast, minus the same months at the latest actual level. */
export const growthParts = (drivers) =>
  difference(
    'Forecast',
    drivers.baseline + drivers.total,
    atLevel(drivers)[0].toUpperCase() + atLevel(drivers).slice(1),
    drivers.baseline,
    `${drivers.label} cost ${dollars(drivers.latest)}.`,
  );
