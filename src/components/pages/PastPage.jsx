// A finished year: what was spent, the chart, and what it was made of. There's nothing left to plan, so the panels
// only show amounts. The budget and the comparison with it are in their own tabs, like any forecast's.
import { listOf, pastItem, perPerson, sumOf } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo, useState } from 'react';
import { PAST_PERIOD } from '../../model/forecasts.js';
import { trackBudget } from '../../model/tracking.js';
import Drawer, { DrawerRow } from '../drawer/Drawer.jsx';
import ForecastHeadline from '../forecast/ForecastHeadline.jsx';
import { SpendRows } from '../forecast/SpendRows.jsx';
import { pastRows } from '../../model/breakdown.js';
import SpendChart from '../forecast/SpendChart.jsx';
import { dollars } from '../../lib/format.js';

/** A note such as "$89 per person in December", with where the amount comes from. */
const withParts = ({ note, perPerson: use }, quiet) => {
  if (!use) return note;
  const [amount, ...rest] = note.split(' ');
  return (
    <>
      <Calc quiet={quiet} of={perPerson(use.spend, use.people, 'December')}>
        {amount}
      </Calc>{' '}
      {rest.join(' ')}
    </>
  );
};

export default function PastPage({ company, active, onTab }) {
  const { budget } = active;
  const [open, setOpen] = useState(null);
  const tracked = useMemo(() => trackBudget({ company, budget }), [company, budget]);
  const rows = useMemo(
    () =>
      pastRows(company, budget).map((section) => ({
        ...section,
        parts: listOf(section.rows.map(({ title, amount }) => ({ label: title, value: amount }))),
        rows: section.rows.map((row) => ({
          ...row,
          note: withParts(row, true),
          parts: listOf(row.items.map(({ name, amount }) => ({ label: name, value: amount }))),
        })),
      })),
    [company, budget],
  );
  const all = rows.flatMap(({ rows }) => rows);
  const budgets = useMemo(() => [budget], [budget]);
  const shown = all.find(({ id }) => id === open);
  return (
    <div className={shown ? 'with-drawer' : ''}>
      <section className="card" aria-label="Spend">
        <ForecastHeadline
          active={active}
          period={PAST_PERIOD}
          amount={tracked.spent}
          parts={sumOf(all.map(({ title, amount }) => ({ label: title, value: amount })))}
          tracked={tracked}
          onTrack={() => onTab('track')}
        />
        <SpendChart company={company} period={PAST_PERIOD} budgets={budgets} />
        <SpendRows sections={rows} open={open} onOpen={({ id }) => setOpen(id)} />
      </section>
      {shown && (
        <Drawer path={[{ title: shown.title }]} onClose={() => setOpen(null)}>
          <div className="drawer-amount">
            <p>
              <b>
                <Calc of={shown.parts}>{dollars(shown.amount)}</Calc>
              </b>{' '}
              <span className="muted">for 2026</span>
            </p>
          </div>
          <section className="setting">
            {shown.items.map(({ name, amount, ...item }) => (
              <DrawerRow
                key={name}
                title={name}
                value={dollars(amount)}
                parts={() => pastItem(company, budget, shown.id, name)}
                note={withParts(item)}
              />
            ))}
          </section>
        </Drawer>
      )}
    </div>
  );
}
