// Creating a forecast, one question at a time: dates, people, usage, agents, then a name. Every organization
// gets the same steps. One that already uses Claude starts from its actual usage, and a new one from estimates.
import { difference, forecastParts, listOf, perPerson } from '../../model/explain.js';
import { agentEdits, resetAgent } from '../../model/edits.js';
import Drawer from '../drawer/Drawer.jsx';
import Calc from '../shared/Calc.jsx';
import { percent } from '../shared/Choose.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { companyFor, getCompany } from '../../data/companies.js';
import { AGENT_TYPES } from '../../data/agentCatalog.js';
import { NEW_AGENTS } from '../../data/agents.js';
import { NEW_CUSTOMER, STARTER_AGENTS } from '../../data/newCustomer.js';
import { count, dollars, dollarsAndCents, plural } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { EVERYONE } from '../../model/constants.js';
import { freeName, scopeLabel, withPeriod } from '../../model/forecasts.js';
import { agentSpendInMonth, forecast } from '../../model/forecast.js';
import { growthRate } from '../../model/growth.js';
import { addUsers, usersIn, usersToday } from '../../model/people.js';
import { agentInfo, expectedStarts, removeNewAgent } from '../../model/agentPlan.js';
import { groupNames, planFor } from '../../model/plan.js';
import { plannedAgents, resizeAgents } from '../../model/rollout.js';
import { monthLabel, monthName, periodLabel, periodWeights } from '../../model/time.js';
import AgentSettings from '../drawer/AgentSettings.jsx';
import Adoption, { beyondForecast } from '../shared/Adoption.jsx';
import AgentRamp from '../shared/AgentRamp.jsx';
import { AgentTiles, Icon, iconFor } from '../shared/AgentPicker.jsx';
import { AboutAgent, AboutPeople } from '../shared/AboutBenchmarks.jsx';
import AgentWork from '../shared/AgentWork.jsx';
import UsePerPerson from '../shared/UsePerPerson.jsx';
import Dates from '../shared/Dates.jsx';
import { PastUsage } from '../shared/Source.jsx';
import Scope from '../shared/GroupChecklist.jsx';
import { planAgent } from '../shared/NewAgents.jsx';
import { rate } from '../../model/breakdown.js';
import Trend from '../drawer/Trend.jsx';
import { NumberField } from '../shared/ui.jsx';

/** Each question, with a note for an organization that's new to Claude and one that isn't. */
const stepsFor = (company) => [
  {
    name: 'Dates',
    title: 'Which months do you want to forecast?',
    note: company.isNew
      ? 'Start with the first month your organization will use Claude.'
      : 'The forecast starts from your past usage. Spend limits reset each month, so it covers whole months.',
  },
  {
    name: 'People',
    title: 'How many people will use Claude?',
    note: company.isNew
      ? 'Developers are listed separately because they usually use more. To plan by department, add groups after you create the forecast.'
      : 'Update a number if you expect people to join or leave. The forecast spreads the change evenly over its months.',
  },
  {
    name: 'Usage',
    title: company.isNew
      ? 'How much will people use Claude?'
      : 'How much will each person use Claude?',
    note: company.isNew
      ? 'Move each slider to the description that fits best. We’ll estimate the cost from there. If you already have your own estimate, you can enter it instead.'
      : `Each amount is per month. For ${monthLabel(company.lastActual)}, it’s what the group spent on usage, divided by its number of people. Seat fees are separate.`,
  },
  {
    name: 'Agents',
    title: company.isNew ? 'Which agents will you use?' : 'What will your agents do?',
    note: company.isNew
      ? 'Agent spend is separate from people’s spend. You can plan more agents later.'
      : 'Start from the agents you already run, change any you expect to do more or less, then add any you plan to start. Agent spend is separate from people’s spend.',
  },
  {
    name: 'Name',
    title: 'Name your forecast',
    note: 'Review your answers, then create the forecast. You can change them later.',
  },
];

/** `setup` is the forecast so far, with the `step` someone is on. */
export default function SetupSteps({ state, setup, onChange, onCreate, onCancel }) {
  const { companyId, forecasts } = state;
  const isNew = companyId === 'new';
  const company = isNew
    ? NEW_CUSTOMER
    : companyFor(companyId, setup.scope?.length ? setup.scope : null);
  const { plan, period, scope, step } = setup;
  const steps = stepsFor(company);
  const people = usersIn(company, plan, EVERYONE);
  const update = (change) => onChange({ ...setup, ...change });
  const setPlan = (next) => update({ plan: next });
  const isLast = step === steps.length - 1;
  const name = setup.typed ?? freeName(forecasts, period);
  const heading = useRef(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    heading.current.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [step]);
  const shared = { company, plan, onPlan: setPlan };
  const isStuck = (step === 1 && (!people || scope?.length === 0)) || (isLast && !name.trim());
  return (
    <form
      className="card setup num"
      aria-labelledby="setup-title"
      onSubmit={(event) => {
        event.preventDefault();
        if (isStuck) return;
        if (isLast) onCreate(name.trim());
        else update({ step: step + 1 });
      }}
    >
      <ol className="setup-steps" aria-label="Steps">
        {steps.map((item, i) => (
          <li key={item.name} aria-current={i === step ? 'step' : undefined}>
            <button type="button" disabled={i > step} onClick={() => update({ step: i })}>
              {item.name}
            </button>
          </li>
        ))}
      </ol>
      <h2 id="setup-title" ref={heading} tabIndex={-1}>
        {steps[step].title}
      </h2>
      <p className="muted">{steps[step].note}</p>
      <div className="setup-body">
        {step === 0 && (
          <>
            <Dates
              company={company}
              period={period}
              onChange={(next) => update(withPeriod(company, setup, next))}
            />
            {!isNew && <PastUsage company={company} />}
          </>
        )}
        {step === 1 &&
          (isNew ? (
            <NewPeople {...shared} people={people} />
          ) : (
            <>
              <Scope
                groupNames={getCompany(companyId).groupNames}
                scope={scope}
                onChange={(next) =>
                  update({
                    scope: next,
                    plan: planFor(companyFor(companyId, next?.length ? next : null), plan),
                  })
                }
              />
              {scope?.length !== 0 && <Headcount {...shared} people={people} />}
            </>
          ))}
        {step === 2 && (isNew ? <NewUsage {...shared} /> : <Usage {...shared} />)}
        {step === 3 && <Agents {...shared} period={period} />}
        {isLast && (
          <>
            <label className="stacked">
              Name
              <input
                type="text"
                maxLength={60}
                value={name}
                onChange={(event) => update({ typed: event.target.value })}
              />
            </label>
            <Answers
              {...{ company, plan, period, scope, people }}
              onStep={(i) => update({ step: i })}
            />
          </>
        )}
      </div>
      <div className="fields">
        {step > 0 && (
          <button type="button" className="button" onClick={() => update({ step: step - 1 })}>
            Back
          </button>
        )}
        <button type="submit" className="button primary" disabled={isStuck}>
          {isLast ? 'Create forecast' : 'Next'}
        </button>
        <button type="button" className="link setup-cancel" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

const NewPeople = ({ company, plan, people, onPlan }) => (
  <>
    <div className="side-by-side">
      {groupNames(company, plan).map((name) => (
        <label key={name} className="stacked">
          {name}
          <NumberField
            value={usersIn(company, plan, name)}
            onChange={(value) =>
              onPlan(resizeAgents(company, plan, addUsers(company, plan, name, value)))
            }
          />
        </label>
      ))}
    </div>
    <p>{plural(people, 'person', 'people')} in total. These numbers are examples.</p>
  </>
);

function Headcount({ company, plan, people, onPlan }) {
  const names = groupNames(company, plan);
  const now = (name) => usersToday(company, plan, name);
  return (
    <table className="headcount">
      <thead>
        <tr>
          <th>Group</th>
          <th>People in {monthLabel(company.lastActual)}</th>
          <th>People by {monthLabel(plan.span[1])}</th>
        </tr>
      </thead>
      <tbody>
        {names.map((name) => (
          <tr key={name}>
            <td>{name}</td>
            <td>{plural(now(name), 'person', 'people')}</td>
            <td>
              <NumberField
                aria-label={`${name}, people by ${monthLabel(plan.span[1])}`}
                value={usersIn(company, plan, name)}
                onChange={(value) => onPlan(addUsers(company, plan, name, value - now(name)))}
              />
              <span className="unit"> people</span>
            </td>
          </tr>
        ))}
        <tr>
          <td>Total</td>
          <td>{plural(sum(names.map(now)), 'person', 'people')}</td>
          <td>{plural(people, 'person', 'people')}</td>
        </tr>
      </tbody>
    </table>
  );
}

function NewUsage({ company, plan, onPlan }) {
  const names = groupNames(company, plan).filter((name) => usersIn(company, plan, name));
  return (
    <>
      {names.map((name) => (
        <section key={name} className="setup-item" aria-label={name}>
          <h3>{name}</h3>
          <UsePerPerson
            plan={plan}
            name={name}
            people={usersIn(company, plan, name)}
            onPlan={onPlan}
          />
          {name === names.at(-1) && <AboutPeople />}
        </section>
      ))}
      <section className="setup-item" aria-label="Getting started">
        <h3>How long until people reach typical usage?</h3>
        <Adoption plan={plan} onPlan={onPlan} />
      </section>
    </>
  );
}

/** What someone will use later, as growth from what they use now. */
function laterUse(company, now, later, last) {
  const months = last - company.lastActual;
  const growth = (later / now) ** (1 / months) - 1;
  return {
    lines: [
      { label: monthLabel(company.lastActual), value: dollars(now) },
      { label: 'Growth per month', value: percent(growth) },
      { label: 'Months', value: count(months) },
    ],
    label: 'Growing each month',
    result: dollars(later),
  };
}

/** What each chosen group's people use now, and where that's heading. */
function Usage({ company, plan, onPlan }) {
  const result = useMemo(() => forecast(company, plan), [company, plan]);
  const last = plan.span[1];
  const now = company.past.at(-1).groups;
  return (
    <>
      <table className="headcount no-total">
        <thead>
          <tr>
            <th>Group</th>
            <th>Per person in {monthLabel(company.lastActual)}</th>
            <th>Per person in {monthLabel(last)}</th>
          </tr>
        </thead>
        <tbody>
          {groupNames(company, plan).map((name) => (
            <tr key={name}>
              <td>{name}</td>
              <td>
                <Calc
                  of={perPerson(
                    now[name].users * now[name].perUser,
                    now[name].users,
                    monthName(company.lastActual),
                  )}
                >
                  {dollars(now[name].perUser)}
                </Calc>
              </td>
              <td>
                <Calc
                  of={laterUse(company, now[name].perUser, result.groups[name].perUser[last], last)}
                >
                  {dollars(result.groups[name].perUser[last])}
                </Calc>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Trend {...{ company, plan, onPlan }} kind="people" />
    </>
  );
}

function Agents({ company, plan, period, onPlan }) {
  const chosen = plannedAgents(plan);
  const idOf = ({ name }) => chosen.find((id) => plan.newAgents[id] === name);
  const active = Object.keys(company.agents);
  const types = (company.isNew ? STARTER_AGENTS : AGENT_TYPES).filter(
    ({ name }) => !company.agents[name],
  );
  const others = expectedStarts(company, plan);
  return (
    <>
      {active.length > 0 && (
        <section className="setup-item" aria-label="Active agents">
          <h3>Active agents</h3>
          <ActiveSpend {...{ company, plan, active }} />
          {/* Each agent follows its own recent trend, and changes one at a time, so there's no overall setting. */}
          <ActiveAgents {...{ company, plan, period, active, onPlan }} />
        </section>
      )}
      <section className="setup-item compact-tiles" aria-label="New agents">
        {active.length > 0 && <h3>New agents</h3>}
        <AgentTiles
          types={types}
          isChosen={(type) => Boolean(idOf(type))}
          onSelect={(type) =>
            onPlan(idOf(type) ? removeNewAgent(plan, idOf(type)) : planAgent(company, plan, type))
          }
        />
        {others > 0 && <LikelyAgents {...{ company, plan, others }} />}
      </section>
      {chosen.map((name) => (
        <NewAgent key={name} {...{ company, plan, name, onPlan }} />
      ))}
    </>
  );
}

/**
 * A tile for each active agent, with its cost by month: actual, then forecast. Select one to change it in a drawer;
 * a changed tile says what changed, and what it does to the last month.
 */
function ActiveAgents({ company, plan, period, active, onPlan }) {
  const [open, setOpen] = useState(null);
  const result = useMemo(() => forecast(company, plan), [company, plan]);
  const last = plan.span[1];
  // In order of what each cost in the latest month, so a change doesn't move its tile.
  const now = company.past.at(-1).agents;
  const names = active.toSorted((a, b) => (now[b]?.cost ?? 0) - (now[a]?.cost ?? 0));
  const changed = names.filter((name) => agentEdits(company, plan, name).length);
  /** What a change to one agent adds to the last month, or takes away. */
  const effectOf = (name) =>
    result.agents[name].total[last] -
    forecast(company, resetAgent(company, plan, name)).agents[name].total[last];
  const effect = sum(changed.map(effectOf));
  return (
    <>
      <p className="muted">
        Select an agent to change how much work it does, what it costs, or which model it uses.
      </p>
      <p className="agent-key muted">
        <span>
          <i className="solid" /> Actual cost each month
        </span>
        <span>
          <i className="light" /> Forecast
        </span>
        <span>
          <i className="was" /> Recent trend, when you’ve changed an agent
        </span>
      </p>
      {changed.length > 0 && (
        <p className="agent-changes" role="status">
          <b>You changed {changed.length > 1 ? plural(changed.length, 'agent') : changed[0]}</b>,
          which{' '}
          {Math.abs(effect) < 0.5 ? (
            `doesn’t change ${monthName(last)}. `
          ) : (
            <>
              {effect > 0 ? 'adds' : 'takes'}{' '}
              <Calc
                of={() => listOf(changed.map((name) => ({ label: name, value: effectOf(name) })))}
              >
                {dollars(Math.abs(effect))}
              </Calc>{' '}
              {effect > 0 ? 'to' : 'off'} {monthName(last)}.{' '}
            </>
          )}
          <button
            type="button"
            className="link"
            onClick={() =>
              onPlan(changed.reduce((some, name) => resetAgent(company, some, name), plan))
            }
          >
            Reset {changed.length > 1 ? 'all' : 'it'} to recent trend
          </button>
        </p>
      )}
      <ul className="active-agents">
        {names.map((name) => (
          <ActiveAgent
            key={name}
            {...{ company, plan, result, name, last, onPlan }}
            isOpen={open === name}
            onOpen={() => setOpen(open === name ? null : name)}
          />
        ))}
      </ul>
      {open && (
        <Drawer
          path={[{ title: open }]}
          onClose={() => setOpen(null)}
          footer={
            <button type="button" className="button primary" onClick={() => setOpen(null)}>
              Done
            </button>
          }
        >
          <AgentSettings
            {...{ company, plan, period, onPlan }}
            name={open}
            weights={periodWeights(period)}
          />
        </Drawer>
      )}
    </>
  );
}

/** One active agent: its icon and name, a small chart of its cost by month, and any change to it. */
function ActiveAgent({ company, plan, result, name, last, isOpen, onOpen, onPlan }) {
  const edits = agentEdits(company, plan, name);
  const isChanged = edits.length > 0;
  const usual = useMemo(
    () => isChanged && forecast(company, resetAgent(company, plan, name)).agents[name].total,
    [company, plan, name, isChanged],
  );
  const { past, lastActual, history } = company;
  const first = lastActual - past.length + 1;
  const months = Array.from(
    { length: last - (lastActual - history) + 1 },
    (_, i) => lastActual - history + i,
  );
  const amountIn = (month) =>
    month <= lastActual
      ? (past[month - first].agents[name]?.cost ?? 0)
      : result.agents[name].total[month];
  const later = result.agents[name].total[last];
  const highest = Math.max(
    ...months.map(amountIn),
    ...(usual ? months.filter((m) => m > lastActual).map((m) => usual[m]) : []),
    1,
  );
  const height = (amount) => Math.max(1, (amount / highest) * 32);
  // A maximum raised to match the work someone entered says so, in place of a second change.
  const raised =
    name in plan.most && plan.work[name] != null && plan.most[name] === plan.work[name];
  const what = edits
    .filter(({ id }) => !(raised && id === `most ${name}`))
    .map(({ title }) => title.replace(`${name}: `, ''))
    .map((text) =>
      raised && text.endsWith(' per month') ? `${text}, above its usual maximum` : text,
    );
  // A maximum, such as the pull requests there are to review, can hold the forecast down.
  const { tasks, most } = result.agents[name];
  const isCapped =
    !(name in plan.most) && Number.isFinite(most?.[last]) && tasks[last] >= most[last] - 0.5;
  // The change itself says when it's held at the maximum, so the card doesn't say it twice.
  const saysMost = what.some((text) => text.endsWith(', the maximum'));
  const isSame = isChanged && Math.abs(later - usual[last]) < 0.5;
  return (
    <li className={[isOpen && 'is-open', isChanged && 'is-changed'].filter(Boolean).join(' ')}>
      <button type="button" aria-expanded={isOpen} onClick={onOpen}>
        <span className="agent-icon">
          <Icon id={iconFor(name)} />
        </span>
        <span className="agent-name">{name}</span>
      </button>
      <svg
        className="agent-spark"
        viewBox={`0 0 ${months.length * 10} 34`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {months.map((month, i) => (
          <g key={month}>
            {usual && month > lastActual && (
              <rect
                className="was"
                x={i * 10 + 1}
                width={8}
                y={34 - height(usual[month])}
                height={height(usual[month])}
              />
            )}
            <rect
              className={month > lastActual ? 'is-forecast' : ''}
              x={i * 10 + 1}
              width={8}
              y={34 - height(amountIn(month))}
              height={height(amountIn(month))}
            />
          </g>
        ))}
      </svg>
      <div className="agent-stats">
        <span>
          <small>{monthName(lastActual).slice(0, 3)}, actual</small>
          <Calc of={() => listOf([{ label: monthLabel(lastActual), value: amountIn(lastActual) }])}>
            {dollars(amountIn(lastActual))}
          </Calc>
        </span>
        <span>
          <small>{monthName(last).slice(0, 3)}, forecast</small>
          <Calc
            of={() =>
              forecastParts({ company, plan, result, weights: onlyMonth(last) }).agent(name)
            }
          >
            {dollars(later)}
          </Calc>
        </span>
      </div>
      {isCapped && !saysMost && (
        <p className="agent-cap">
          Capped at {count(most[last])} {agentInfo(company, plan, name).items} a month
        </p>
      )}
      {isChanged && (
        <div className="agent-change">
          <p>
            <span className="changed-tag">Changed</span> {what.join('. ')}
          </p>
          <p>
            {isSame ? (
              `No change in ${monthName(last)}${isCapped ? ', because it’s already at its maximum' : ''}. `
            ) : (
              <>
                <Calc
                  of={difference(`${monthName(last)}, changed`, later, 'Recent trend', usual[last])}
                >
                  {dollars(Math.abs(later - usual[last]))}
                </Calc>{' '}
                {later >= usual[last] ? 'more' : 'less'} in {monthName(last)} than its recent
                trend.{' '}
              </>
            )}
            <button
              type="button"
              className="link"
              onClick={() => onPlan(resetAgent(company, plan, name))}
            >
              Reset
            </button>
          </p>
        </div>
      )}
    </li>
  );
}

/** Weights for one month only, so a total is that month's amount. */
const onlyMonth = (month) => periodWeights({ from: month, to: month });

/** The agents nobody has planned yet, which the forecast includes because teams keep starting new ones. */
function LikelyAgents({ company, plan, others }) {
  const result = useMemo(() => forecast(company, plan), [company, plan]);
  const last = plan.span[1];
  return (
    <p className="muted setup-others">
      Your teams have been starting new agents every month, so the forecast also includes{' '}
      {plural(others, 'likely agent')} by {monthName(last)}, which would cost{' '}
      <Calc
        of={() =>
          forecastParts({ company, plan, result, weights: onlyMonth(last) }).agent(NEW_AGENTS)
        }
      >
        {dollars(result.agents[NEW_AGENTS].total[last])}
      </Calc>{' '}
      that month. If you know what one will be, choose it above.
    </p>
  );
}

/** What the agents that are running cost now, and where that's heading. */
function ActiveSpend({ company, plan, active }) {
  const result = useMemo(() => forecast(company, plan), [company, plan]);
  // The same forecast with every change to an active agent undone: their recent trend.
  const trend = useMemo(
    () =>
      forecast(
        company,
        active.reduce((some, name) => resetAgent(company, some, name), plan),
      ),
    [company, plan, active],
  );
  const last = plan.span[1];
  const inLast = (some) => sum(active.map((name) => some.agents[name].total[last]));
  const later = inLast(result);
  const usual = inLast(trend);
  const isChanged = Math.abs(later - usual) >= 1;
  return (
    <p>
      Your {plural(active.length, 'active agent')} cost{' '}
      <b>
        <Calc
          of={() =>
            listOf(
              active.map((name) => ({ label: name, value: company.past.at(-1).agents[name].cost })),
            )
          }
        >
          {dollars(agentSpendInMonth(company.past.at(-1)))}
        </Calc>
      </b>{' '}
      in {monthLabel(company.lastActual)}. At their recent pace, they’ll cost{' '}
      <b>
        <Calc
          of={() =>
            listOf(active.map((name) => ({ label: name, value: trend.agents[name].total[last] })))
          }
        >
          {dollars(usual)}
        </Calc>
      </b>{' '}
      in {monthLabel(last)}
      {isChanged ? (
        <>
          , or{' '}
          <b>
            <Calc
              of={() =>
                listOf(
                  active.map((name) => ({ label: name, value: result.agents[name].total[last] })),
                )
              }
            >
              {dollars(later)}
            </Calc>
          </b>{' '}
          with your changes.
        </>
      ) : (
        '.'
      )}
    </p>
  );
}

/** How much an agent will do, and how soon. */
function NewAgent({ company, plan, name, onPlan }) {
  const { buildUp = 1, start } = plan.agents[name];
  const beyond = beyondForecast({ start, months: buildUp, last: plan.span[1] });
  return (
    <section className="setup-item" aria-label={name}>
      <h3>{name}</h3>
      <AgentWork {...{ company, plan, name, onPlan }} />
      <AgentRamp {...{ company, plan, name, onPlan }} last={plan.span[1]} />
      {beyond && <p className="beyond">{beyond}</p>}
      <AboutAgent {...{ company, plan, name }} />
    </section>
  );
}

const adoptionWords = ({ adoption }) =>
  adoption && adoption.months > 1 ? [`${adoption.months}-month ramp-up`] : [];

/** Every answer, and a way back to the question. */
function Answers({ company, plan, period, scope, people, onStep }) {
  const names = plannedAgents(plan);
  const active = Object.keys(company.agents).length;
  const answers = [
    ['Dates', periodLabel(period)],
    [
      'People',
      `${plural(people, 'person', 'people')}${company.isNew ? '' : `, ${scopeLabel(scope).toLowerCase()}`}`,
    ],
    [
      'Usage',
      company.isNew
        ? groupNames(company, plan)
            .filter((name) => usersIn(company, plan, name))
            .map((name) => `${name}: ${dollarsAndCents(plan.newGroups[name].perUser)} per month`)
            .concat(adoptionWords(plan))
            .join('. ')
        : `Per person, ${rate(growthRate(company, plan, 'people'))}`,
    ],
    [
      'Agents',
      [active && `${count(active)} active`, names.length && `New: ${names.join(', ')}`]
        .filter(Boolean)
        .join('. ') || 'None yet',
    ],
  ];
  return (
    <dl className="answers">
      {answers.map(([label, value], i) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
          <button
            type="button"
            className="link"
            aria-label={`Edit ${label.toLowerCase()}`}
            onClick={() => onStep(i)}
          >
            Edit
          </button>
        </div>
      ))}
    </dl>
  );
}
