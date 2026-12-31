// One page for every forecast: the total, the chart, what it's made of, and what someone changed. A budget and
// actual spend appear in the same places once there are any.
import { forecastParts } from '../../model/explain.js';
import { useEffect, useMemo, useState } from 'react';
import { EVERYONE } from '../../model/constants.js';
import { withPeriod } from '../../model/forecasts.js';
import { monthLabel, periodLabel, todayFor } from '../../model/time.js';
import BudgetLine from '../forecast/BudgetLine.jsx';
import Drivers, { ChangesSoFar } from '../forecast/Drivers.jsx';
import { changesSoFar, growthDrivers, monthReasons } from '../../model/drivers.js';
import Calculation from '../forecast/Calculation.jsx';
import ForecastHeadline from '../forecast/ForecastHeadline.jsx';
import ItemDrawer from '../drawer/ItemDrawer.jsx';
import Rows from '../forecast/Rows.jsx';
import { trackedAmounts } from '../../model/breakdown.js';
import SpendChart from '../forecast/SpendChart.jsx';
import SpendTable from '../forecast/SpendTable.jsx';
import { changePlace } from '../changes/ChangePanels.jsx';

const BUSY_MONTH = changePlace('times', { kind: 'everything', name: null }, 'Change usage');

export default function ForecastPage({
  company,
  state,
  active,
  view,
  budget,
  update,
  updateActive,
  onTab,
}) {
  const { plan, period } = active;
  const isApproved = Boolean(active.budget);
  const setPlan = (next) => updateActive({ plan: next });
  const setPeriod = (next, continues) => updateActive(withPeriod(company, active, next, continues));
  const [place, setPlace] = useState(state.openAt === 'busy month' ? BUSY_MONTH : null); // what the drawer shows
  const [row, setRow] = useState(null);
  const open = (next, id = null) => {
    setPlace(next);
    setRow(id);
  };
  // The About dialog's tour can open Add a change. Closing the drawer forgets where it was asked to open.
  useEffect(() => {
    if (state.openAt === 'add') open({ view: 'add' });
  }, [state.openAt]);
  const drivers = useMemo(
    () => growthDrivers(company, plan, view.result, view.weights),
    [company, plan, view],
  );
  const changes = useMemo(() => changesSoFar(company, plan, view.weights), [company, plan, view]);
  const reasons = useMemo(() => monthReasons(company, plan, view.result), [company, plan, view]);
  const close = () => {
    open(null);
    if (state.openAt) update({ openAt: null });
  };
  const [showing, setShowing] = useState(false);

  // Only an approved budget shows on the chart. Choosing one is the next step.
  const shownBudgets = useMemo(
    () => (active.budget && budget ? [budget] : []),
    [active.budget, budget],
  );
  const tracked = useMemo(
    () => trackedAmounts({ company, plan, budget, isApproved }),
    [company, plan, budget, isApproved],
  );
  const shared = { company, active, plan, period, budget, ...view };
  return (
    <div className={place ? 'with-drawer' : ''}>
      <section className="card" aria-label="Forecast">
        <ForecastHeadline
          {...shared}
          parts={forecastParts({ company, plan, ...view }).total}
          tracked={tracked}
          onTrack={() => onTab('track')}
          amount={view.range.estimate}
          drivers={drivers}
          onDates={isApproved ? null : () => open({ view: 'dates' })}
        />
        <SpendChart {...shared} budgets={shownBudgets} reasons={reasons} />
        <p className="muted small as-of">
          As of {todayFor(company).label}.{' '}
          {company.isNew
            ? 'There’s no usage yet. Seat fees are set prices, and everything else is an estimate.'
            : `Includes actual usage through ${monthLabel(company.lastActual)}.`}
        </p>
        <Drivers company={company} plan={plan} drivers={drivers} onOpen={open} onPlan={setPlan} />
        <ChangesSoFar {...{ plan, changes }} onOpen={open} onPlan={setPlan} />
        <div className="forecast-actions">
          <button type="button" className="button primary" onClick={() => open({ view: 'add' })}>
            Add a change
          </button>
          <BudgetLine {...shared} budget={active.budget} />
        </div>
      </section>
      <button
        type="button"
        className="link methodology"
        aria-expanded={showing}
        onClick={() => setShowing(!showing)}
      >
        {showing ? 'Hide how it’s calculated' : 'View how it’s calculated'}
      </button>
      {showing && (
        <>
          <section className="card breakdown" aria-label="Breakdown">
            <h3>What the forecast is made of</h3>
            <Rows {...shared} place={row} onOpen={open} changes={changes} />
          </section>
          <Calculation
            company={company}
            range={view.range}
            parts={forecastParts({ company, plan, ...view }).total}
          />
          <SpendTable
            {...shared}
            group={EVERYONE}
            onOpen={(kind, name) =>
              open(kind === 'new' ? { view: 'expected' } : { view: kind, name })
            }
          />
        </>
      )}
      {place && (
        <ItemDrawer
          {...shared}
          place={place}
          onPlace={setPlace}
          onClose={close}
          onPlan={setPlan}
          onPeriod={setPeriod}
        />
      )}
      <span className="visually-hidden" aria-live="polite">
        {periodLabel(period)}
      </span>
    </div>
  );
}
