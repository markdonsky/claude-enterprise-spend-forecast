import { useEffect, useMemo, useRef, useState } from 'react';
import { readStored, store } from './lib/storage.js';
import { budgetCsv, budgetPdf, budgetSummary } from './lib/budgetFiles.js';
import { companyFor, getCompany } from './data/companies.js';
import {
  budgetMarkdown,
  forecastMarkdown,
  limitsMarkdown,
  trackingMarkdown,
} from './lib/pageMarkdown.js';
import {
  adjustBudget,
  budgetParts,
  draftBudget,
  limitSchedule,
  withLatest,
} from './model/budgets.js';
import { listChanges } from './model/changes.js';
import { forecast } from './model/forecast.js';
import {
  STARTING_PLAN,
  approvedForecast,
  newForecast,
  nextPeriod,
  nextQuarter,
  pastForecast,
  withActualCosts,
} from './model/forecasts.js';
import { NEW_CUSTOMER } from './data/newCustomer.js';
import { withoutExpected } from './model/expected.js';
import { EMPTY_PLAN } from './model/plan.js';
import { forecastRange } from './model/range.js';
import { firstPlan } from './model/rollout.js';
import { periodWeights } from './model/time.js';
import { spentByMonth, trackBudget } from './model/tracking.js';
import BudgetPage from './components/pages/BudgetPage.jsx';
import ExportMenu from './components/shared/ExportMenu.jsx';
import ForecastBar from './components/forecast/ForecastBar.jsx';
import ForecastList from './components/pages/ForecastList.jsx';
import ForecastPage from './components/pages/ForecastPage.jsx';
import SetupSteps from './components/pages/SetupSteps.jsx';
import SpendLimitsPage, { NO_LIMITS } from './components/pages/SpendLimitsPage.jsx';
import Path from './components/shared/Path.jsx';
import PastPage from './components/pages/PastPage.jsx';
import TrackPage from './components/pages/TrackPage.jsx';
import PrototypeBar from './components/shared/PrototypeBar.jsx';
import Tabs, { tabStatus } from './components/shared/Tabs.jsx';

const STATE_VERSION = 48;

const NOTHING_OPEN = newForecast(0, { name: '' }); // stands in while the list or the steps are showing

/** One sample organization: 'february' already uses Claude, and 'new' hasn't started. */
const startingState = (companyId) => {
  const company = companyId === 'new' ? null : getCompany(companyId);
  return {
    companyId,
    tab: 'forecast', // or 'budget', 'track', or 'limits'
    forecasts: company
      ? [nextQuarter(company, 2), approvedForecast(getCompany('small'), 1), pastForecast(company)]
      : [],
    activeId: null, // the open forecast, or null for the list
    setup: null, // a new forecast, while someone answers its questions
    spendLimits: NO_LIMITS,
  };
};
const startingPoint = () => ({
  version: STATE_VERSION,
  openId: 'february', // it has usage, so all three steps have something to show
  organizations: { february: startingState('february'), new: startingState('new') },
});
const isCurrent = (saved) => saved?.version === STATE_VERSION;

/**
 * Opening the page again starts on the list of forecasts, with every forecast and change kept. A new forecast
 * that wasn't finished is left out. Only a reload for a new version, which passes `saved`, returns to the same screen.
 */
const toList = (stored) => ({
  ...stored,
  organizations: Object.fromEntries(
    Object.entries(stored.organizations).map(([id, organization]) => [
      id,
      { ...organization, activeId: null, setup: null, openAt: null, tab: 'forecast' },
    ]),
  ),
});

/** Keeps both sample organizations, with everything someone did in them, and saves them in the browser. */
export default function App({ saved }) {
  const [all, setAll] = useState(
    () =>
      (isCurrent(saved) && saved) ||
      (isCurrent(readStored()) && toList(readStored())) ||
      startingPoint(),
  );
  const latest = useRef(null);
  latest.current = all;
  useEffect(() => window.claude?.hot?.snapshot?.(() => latest.current), []);
  useEffect(() => store(all), [all]);
  const { openId } = all;
  const change = (id, update) =>
    setAll((now) => ({
      ...now,
      openId: id,
      organizations: { ...now.organizations, [id]: update(now.organizations[id]) },
    }));
  const show = (id, view) => {
    change(id, (now) => ({
      ...now,
      tab: 'forecast',
      setup: null,
      activeId: null,
      openAt: null,
      ...view,
    }));
    window.scrollTo(0, 0);
  };
  useBrowserHistory(all, setAll);
  const state = all.organizations[openId];
  const isHome = !state.setup && !state.forecasts.some(({ id }) => id === state.activeId);
  return (
    <>
      <PrototypeBar
        openId={openId}
        onView={(id) => show(id, {})}
        onHome={() => show(openId, {})}
        forecasts={Object.fromEntries(
          Object.entries(all.organizations).map(([id, { forecasts }]) => [
            id,
            forecasts.map(({ id, name }) => ({ id, name })),
          ]),
        )}
        onGo={({ org, name, tab = 'forecast', openAt = null }) => {
          const forecast = all.organizations[org].forecasts.find((item) => item.name === name);
          show(org, { activeId: forecast?.id ?? null, tab, openAt });
        }}
        onReset={() => setAll({ ...startingPoint(), openId: 'new' })}
      />
      {isHome ? (
        <div className="app">
          <main>
            <Path />
            <ForecastList
              state={state}
              onOpen={(activeId, tab) => show(openId, { activeId, tab })}
              onNew={() => show(openId, { setup: startSetup(openId) })}
              onDelete={(forecastId) =>
                change(openId, (now) => ({
                  ...now,
                  forecasts: now.forecasts.filter((item) => item.id !== forecastId),
                }))
              }
            />
          </main>
        </div>
      ) : (
        <Organization key={openId} state={state} setState={(update) => change(openId, update)} />
      )}
    </>
  );
}

/** The screen someone is on: the organization, the open forecast and its tab, or a new forecast. */
function viewOf({ openId, organizations }) {
  const { forecasts, activeId, tab, setup } = organizations[openId];
  const isOpen = forecasts.some(({ id }) => id === activeId);
  return { openId, activeId: isOpen ? activeId : null, tab: isOpen ? tab : null, setup: !!setup };
}

/**
 * Lets the browser's Back and Forward buttons move between screens. Each new screen adds a step to the browser's
 * history, and going back shows that screen again. Side panels aren't steps. Where a browser doesn't allow this,
 * Back works as it would on any single page.
 */
function useBrowserHistory(all, setAll) {
  const view = viewOf(all);
  const key = JSON.stringify(view);
  const last = useRef(null);
  const restoring = useRef(false);
  useEffect(() => {
    try {
      if (restoring.current) {
        // A screen that can't come back, such as a finished new forecast, takes the place of its step.
        restoring.current = false;
        last.current = key;
        if (JSON.stringify(window.history.state) !== key) window.history.replaceState(view, '');
        return;
      }
      if (key === last.current) return;
      if (last.current === null) window.history.replaceState(view, '');
      else window.history.pushState(view, '');
      last.current = key;
    } catch {
      // Some framed pages can't change the browser's history. Nothing else depends on it.
    }
  });
  useEffect(() => {
    const go = ({ state: to }) => {
      if (!to?.openId) return;
      restoring.current = true;
      setAll((now) => {
        const organization = now.organizations[to.openId];
        if (!organization) return { ...now };
        return {
          ...now,
          openId: to.openId,
          organizations: {
            ...now.organizations,
            [to.openId]: {
              ...organization,
              activeId: to.activeId,
              tab: to.tab ?? 'forecast',
              setup: to.setup ? organization.setup : null,
              openAt: null,
            },
          },
        };
      });
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', go);
    return () => window.removeEventListener('popstate', go);
  }, [setAll]);
}

/** The answers a new forecast starts from: estimates for a new organization, or actual usage for another. */
function startSetup(companyId) {
  const isNew = companyId === 'new';
  const company = isNew ? NEW_CUSTOMER : getCompany(companyId);
  const period = nextPeriod(company);
  const plan = isNew ? firstPlan(period) : withActualCosts(company, STARTING_PLAN);
  return { ...newForecast(0, { plan, period }), step: 0 };
}

function Organization({ state, setState }) {
  const update = (change) => setState((now) => ({ ...now, ...change }));
  const updateActive = (change) =>
    setState((now) => ({
      ...now,
      forecasts: now.forecasts.map((item) =>
        item.id === now.activeId ? { ...item, ...change } : item,
      ),
    }));
  const open = !state.setup && state.forecasts.find((item) => item.id === state.activeId);
  const active = open || NOTHING_OPEN;
  const isNew = state.companyId === 'new';
  const company = isNew ? NEW_CUSTOMER : companyFor(state.companyId, active.scope);
  const { plan, period, owners } = active;

  // Everything the pages show is calculated here, from the open forecast.
  const beforeChanges = useMemo(() => forecast(company, EMPTY_PLAN), [company]);
  const view = useMemo(() => {
    const weights = periodWeights(period);
    const result = forecast(company, plan);
    return {
      weights,
      result,
      usual: plan.expected.length ? forecast(company, withoutExpected(plan)) : result, // before what's coming up
      startingPoint: beforeChanges,
      range: forecastRange(company, result, weights, plan),
      changes: listChanges(company, plan, weights),
      parts: budgetParts({ company, plan, result, weights, owners }),
    };
  }, [company, plan, period, owners, beforeChanges]);

  // The budget to show: approved, or still following the forecast.
  const budget = useMemo(() => {
    if (active.status === 'approved')
      return active.carries && !active.isPast
        ? adjustBudget(active.budget, spentByMonth(company, active.budget), view.result)
        : active.budget;
    return draftBudget(active, view);
  }, [company, active, view]);
  const { isPast } = active;
  const { tab } = state;

  const getMarkdown = () => {
    if (tab === 'limits')
      return limitsMarkdown({
        active,
        schedule: limitSchedule({ ...active, budget: withLatest(budget, view.parts) }),
      });
    if (isPast && tab !== 'budget')
      return trackingMarkdown(active, trackBudget({ company, budget: active.budget }));
    if (tab === 'budget' && budget) return budgetMarkdown({ active, budget });
    if (tab === 'track' && active.budget)
      return trackingMarkdown(
        active,
        trackBudget({
          company,
          budget: active.budget,
          result: view.result,
          carries: active.carries,
        }),
      );
    return forecastMarkdown({ company, active, view });
  };
  const files =
    tab === 'budget' && budget
      ? [
          [
            'Download PDF',
            () =>
              budgetPdf(budgetSummary({ active, budget, spent: spentByMonth(company, budget) })),
          ],
          [
            'Download CSV',
            () =>
              budgetCsv(budgetSummary({ active, budget, spent: spentByMonth(company, budget) })),
          ],
        ]
      : [];

  const onTab = (tab) => update({ tab, openAt: null });
  const onPlanBusy = () => {
    update({ tab: 'forecast', openAt: 'busy month' });
    window.scrollTo(0, 0);
  };
  const onLimits = () => {
    update({ tab: 'limits', limitsFrom: tab }); // so Back returns to the same tab
    window.scrollTo(0, 0);
  };
  const page = {
    company,
    state,
    active,
    view,
    budget,
    update,
    updateActive,
    onTab,
    onLimits,
    onPlanBusy,
  };
  const isLimits = state.tab === 'limits';
  const show = (change) => {
    update({ tab: 'forecast', setup: null, ...change });
    window.scrollTo(0, 0);
  };
  const create = (name) => {
    const { step, typed, ...made } = state.setup;
    const id = Math.max(0, ...state.forecasts.map((item) => item.id)) + 1;
    const plan = { ...made.plan, firstAgents: Object.keys(made.plan.newAgents) };
    show({ forecasts: [{ ...made, plan, id, name }, ...state.forecasts], activeId: id });
  };
  return (
    <div className="app">
      <main>
        <Path
          isSettings={isLimits}
          name={state.setup ? 'New forecast' : active?.name}
          onHome={() => show({ activeId: null })}
        />
        {state.setup && (
          <SetupSteps
            state={state}
            setup={state.setup}
            onChange={(setup) => update({ setup })}
            onCreate={create}
            onCancel={() => show({ activeId: null })}
          />
        )}
        {open && (
          <div className="row">
            {isLimits ? <h1>Usage</h1> : <ForecastBar {...page} />}
            <ExportMenu getMarkdown={getMarkdown} files={files} />
          </div>
        )}
        {open && !isLimits && (
          <Tabs
            tab={tab}
            onTab={onTab}
            tabs={tabStatus({
              company,
              active,
              forecast: view.range.estimate,
              result: view.result,
            })}
          />
        )}
        {open && isPast && tab === 'forecast' && <PastPage key={active.id} {...page} />}
        {open && !isPast && tab === 'forecast' && <ForecastPage key={active.id} {...page} />}
        {open && tab === 'budget' && <BudgetPage key={active.id} {...page} />}
        {open && tab === 'track' && <TrackPage key={active.id} {...page} />}
        {open && isLimits && (
          <SpendLimitsPage {...page} onBack={() => onTab(state.limitsFrom ?? 'budget')} />
        )}
      </main>
    </div>
  );
}
