// What's in the drawer. Every row opens the same kind of panel: what it costs, what it's based on, and the
// settings behind it. Edits are drafts until someone saves them, and the amount at the top follows them.
//   A place is { view, name, back }: people > group, agents > agent, expected, add, change, dates. `back` is the
//   place someone came from, so going back always returns there.
import { difference, forecastParts } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo, useState } from 'react';
import { dollars, signedDollars } from '../../lib/format.js';
import { forecast } from '../../model/forecast.js';
import { periodName, totalFor } from '../../model/time.js';
import ActualCost from './ActualCost.jsx';
import { Agents, Expected } from './AgentPanels.jsx';
import AgentSettings from './AgentSettings.jsx';
import { Add, Change, PlanFor } from '../changes/ChangePanels.jsx';
import DatesPanel from './DatesPanel.jsx';
import Drawer from './Drawer.jsx';
import { Group, People } from './PeoplePanels.jsx';
import { BudgetNote } from '../forecast/SpendRows.jsx';
import { agentRows } from '../../model/breakdown.js';

const TITLES = {
  people: 'People',
  agents: 'Agents',
  expected: 'New agents',
  add: 'Add a change',
  dates: 'Forecast dates',
};

const PARENTS = {
  group: 'people',
  agent: 'agents',
};

const HAS_SETTINGS = ['people', 'group', 'agents', 'agent', 'expected', 'dates'];

export default function ItemDrawer({ place, onPlace, onClose, ...props }) {
  const { company, plan, period, result, weights, tracked, onPlan, onPeriod } = props;
  const { view, name } = place;
  const [draft, setDraft] = useState(null);
  const [dates, setDates] = useState(null);
  const [continues, setContinues] = useState(true);
  const now = draft ?? plan;
  const latest = useMemo(
    () => (draft ? forecast(company, draft) : result),
    [company, draft, result],
  );
  const open = (next) => onPlace({ ...next, back: place });
  const go = (next, title) => () => open({ view: next, name: title });

  // Opened straight from the page, a group or an agent still leads up to the rest of them. An agent someone is
  // planning belongs with the new ones.
  const isPlanned = view === 'agent' && !company.agents[name];
  const parent = isPlanned ? 'expected' : PARENTS[view];
  const back = place.back ?? (parent && { view: parent });
  const titleOf = ({ view, name, title }) => title ?? name ?? TITLES[view];
  const path = [{ title: titleOf(place) }];
  for (let step = back; step; step = step.back) {
    const to = step;
    path.unshift({ title: titleOf(to), onOpen: () => onPlace(to) });
  }

  const isNewAgent = draft && Object.keys(draft.newAgents).some((id) => !plan.newAgents[id]);
  const isChanged = draft ? draft !== plan : Boolean(dates);
  const clear = () => {
    setDraft(null);
    setDates(null);
  };
  const cancel = () => {
    clear();
    if (place.back) onPlace(place.back);
    else onClose();
  };
  const save = () => {
    if (dates) onPeriod(dates, continues);
    else onPlan(draft);
    clear();
    // A new agent goes back to the list it joined, to add another. Anything else is done.
    if (isNewAgent) onPlace(back);
    else onClose();
  };
  // A planned change has its own buttons, which save any other edits too.
  const footer = HAS_SETTINGS.includes(view) && (
    <div className="fields">
      {isChanged ? (
        <>
          <button type="button" className="button primary" onClick={save}>
            {isNewAgent ? 'Add agent' : 'Save'}
          </button>
          <button type="button" className="button" onClick={cancel}>
            Cancel
          </button>
        </>
      ) : (
        <>
          <button type="button" className="button" onClick={cancel}>
            Done
          </button>
          <span className="muted">
            {isPlanned ? 'Already in your forecast. No changes to save.' : 'No changes to save.'}
          </span>
        </>
      )}
    </div>
  );

  const shared = {
    ...props,
    plan: now,
    saved: plan,
    result: latest,
    onPlan: setDraft,
    onPlace: open,
    onReturn: onPlace,
    go,
    onClose,
    // A dated change is saved from its own form, along with any other edits.
    onSaveNow: (next, to) => {
      onPlan(next);
      setDraft(null);
      if (to) onPlace(to);
      else onClose();
    },
  };
  const amountOf = (list) => totalFor(list, weights);
  // `pick` takes this item's monthly spend from a forecast, so the draft can be compared with what's saved.
  const explain = forecastParts({ company, plan: now, result: latest, weights });
  const summary = (pick, row, parts) => {
    const amount = pick(latest);
    const effect = isNewAgent ? 0 : amount - pick(result);
    return (
      <div className="drawer-amount">
        <p>
          <b>
            <Calc of={parts}>{dollars(amount)}</Calc>
          </b>{' '}
          <span className="muted">for {periodName(period)}</span>
          <span className="drawer-effect" aria-live="polite">
            {Math.abs(effect) >= 0.5 && (
              <Calc of={difference('With your edits', amount, 'Saved forecast', amount - effect)}>
                {signedDollars(effect)}
              </Calc>
            )}
          </span>
        </p>
        {tracked && row && (
          <small>
            <BudgetNote amount={amount} {...row} months={tracked.months} />
          </small>
        )}
      </div>
    );
  };
  const { active: activeSpend, expected: expectedSpend } = agentRows(company);
  const ofGroup = ({ groups }) => amountOf(groups[name]?.total ?? []);
  const ofAgent = ({ agents }) => amountOf(agents[name]?.total ?? []);
  return (
    <Drawer
      path={path}
      footer={footer}
      onClose={onClose}
      onBack={place.back ? () => onPlace(place.back) : null}
    >
      {view === 'people' && (
        <>
          {summary(
            (some) => amountOf(some.seatFees) + amountOf(some.userSpend),
            tracked?.rows.people,
            explain.people,
          )}
          <People {...shared} />
        </>
      )}
      {view === 'group' && latest.groups[name] && (
        <>
          {summary(ofGroup, tracked?.of(name), () => explain.group(name))}
          <Group key={name} {...shared} name={name} />
        </>
      )}
      {view === 'agents' && (
        <>
          {summary((some) => activeSpend(some, weights), tracked?.rows.active, explain.active)}
          <Agents {...shared} />
        </>
      )}
      {view === 'agent' && latest.agents[name] && (
        <>
          {summary(ofAgent, tracked?.of(name), () => explain.agent(name))}
          <ActualCost {...shared} name={name} />
          <AgentSettings
            key={name}
            {...shared}
            name={name}
            onPlan={(next, renamed) => {
              setDraft(next);
              if (renamed && renamed !== name) onPlace({ ...place, name: renamed });
            }}
            onRemove={
              plan.newAgents[name] &&
              ((next) => {
                onPlan(next);
                setDraft(null);
                onPlace(back);
              })
            }
          />
          {!isNewAgent && (
            <PlanFor
              {...shared}
              about={{ kind: 'agent', name }}
              title="Plan a busy or quiet period"
              kind="times"
            />
          )}
        </>
      )}
      {view === 'expected' && (
        <>
          {summary(
            (some) => expectedSpend(some, weights),
            tracked?.rows.expected,
            explain.expected,
          )}
          <Expected {...shared} />
        </>
      )}
      {view === 'add' && <Add {...shared} />}
      {view === 'change' && <Change key={place.key} {...shared} place={place} />}
      {view === 'dates' && (
        <DatesPanel
          {...{ company, dates, continues }}
          active={props.active}
          onDates={setDates}
          onContinues={setContinues}
        />
      )}
    </Drawer>
  );
}
