// In the drawer: active agents, and new ones.
import { forecastParts, likelyStarts } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { NEW_AGENTS } from '../../data/agents.js';
import { count, dollars, plural } from '../../lib/format.js';
import { averageOver } from '../../model/forecast.js';
import { openSpan } from '../../model/plan.js';
import {
  agentInfo,
  expectedStarts,
  jumpIn,
  ownCostReady,
  setStarts,
} from '../../model/agentPlan.js';
import { plannedAgents } from '../../model/rollout.js';
import { monthLabel, monthName, rangeLabel, totalFor } from '../../model/time.js';
import { ChooseOrEnter, Exact } from '../shared/Choose.jsx';
import { DrawerRow, Setting } from './Drawer.jsx';
import NewAgents from '../shared/NewAgents.jsx';
import { BudgetNote } from '../forecast/SpendRows.jsx';
import { SourceNote } from '../shared/Source.jsx';
import Trend from './Trend.jsx';

export function Agents(props) {
  const { company, plan, result, weights, tracked, go } = props;
  const names = Object.keys(company.agents).sort(
    (a, b) => totalFor(result.agents[b].total, weights) - totalFor(result.agents[a].total, weights),
  );
  return (
    <>
      {!company.isNew && (
        <Setting title="Agent usage">
          <Trend {...props} kind="agents" />
        </Setting>
      )}
      <Setting title="Agents">
        <DrawerRow
          title="New agent"
          note="Plan an agent that hasn’t started yet"
          onOpen={go('expected')}
        />
        {names.map((name) => {
          const amount = totalFor(result.agents[name].total, weights);
          const { items } = agentInfo(company, plan, name);
          const work = averageOver(result.agents[name].tasks, openSpan(company, plan));
          const isReady = ownCostReady(company, plan, name);
          return (
            <DrawerRow
              key={name}
              title={name}
              value={dollars(amount)}
              parts={() => forecastParts({ company, plan, result, weights }).agent(name)}
              note={
                <>
                  {tracked ? (
                    <BudgetNote amount={amount} {...tracked.of(name)} months={tracked.months} />
                  ) : (
                    `About ${count(Math.round(work))} ${items} per month`
                  )}
                  {isReady && <span className="attention"> Has an actual cost</span>}
                  {jumpIn(company, name) && (
                    <span className="attention"> Jumped in {monthName(company.lastActual)}</span>
                  )}
                </>
              }
              onOpen={go('agent', name)}
            />
          );
        })}
      </Setting>
    </>
  );
}

/** Agents that haven't started: the ones someone has planned, and how many others are likely. */
export function Expected(props) {
  const { company, plan, result, weights, onPlan, go } = props;
  const { launches } = company;
  const planned = plannedAgents(plan);
  const others = result.agents[NEW_AGENTS];
  const usual = expectedStarts(company, setStarts(plan, null));
  return (
    <>
      {planned.length > 0 && (
        <Setting title="Planned agents">
          {planned.map((name) => {
            const { tasks, start, end = null } = plan.agents[name];
            const when = end == null ? `from ${monthLabel(start)}` : `${rangeLabel(start, end)}`;
            return (
              <DrawerRow
                key={name}
                title={name}
                value={dollars(totalFor(result.agents[name].total, weights))}
                parts={() => forecastParts({ company, plan, result, weights }).agent(name)}
                note={`${count(tasks)} ${agentInfo(company, plan, name).items} per month, ${when}`}
                onOpen={go('agent', name)}
              />
            );
          })}
        </Setting>
      )}
      <Setting title="Plan an agent">
        <p className="muted">
          {company.isNew
            ? 'Select what the agent will do. Usage and cost start from estimates that you can change.'
            : `If you know what a new agent will do, select it.${others ? ' It’s added to the likely agents below.' : ''}`}
        </p>
        <NewAgents {...props} />
      </Setting>
      {others && (
        <Setting
          title="Likely agents"
          value={dollars(totalFor(others.total, weights))}
          parts={() => forecastParts({ company, plan, result, weights }).agent(NEW_AGENTS)}
        >
          <p className="muted">
            Agents that will probably start, even if you haven’t planned them yet.
          </p>
          <ChooseOrEnter
            label={`New agents by ${monthName(plan.span[1])}`}
            options={[
              {
                id: 'trend',
                title: (
                  <Calc quiet of={() => likelyStarts(company, setStarts(plan, null))}>
                    Recent trend: {count(usual)}
                  </Calc>
                ),
              },
              { id: 0, title: 'None: 0' },
            ]}
            value={plan.starts ?? 'trend'}
            onChange={(id) => onPlan(setStarts(plan, id === 'trend' ? null : Number(id)))}
            resetLabel="Reset to recent trend"
            fields={
              <Exact
                title="New agents"
                label="Likely agents"
                value={expectedStarts(company, plan)}
                onChange={(value) => onPlan(setStarts(plan, value))}
              />
            }
          >
            <SourceNote
              kind="estimate"
              text={`${plural(launches.recent, 'agent')} started in the last ${plural(launches.months, 'month')}. The forecast assumes each new agent costs what a typical one did in its first months.`}
            />
          </ChooseOrEnter>
        </Setting>
      )}
    </>
  );
}
