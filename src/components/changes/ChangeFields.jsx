// The fields for one planned change. Which ones depends on what it applies to, and what kind of change it is. Every
// kind has the same dates.
import { useMemo } from 'react';
import { NEW_AGENTS } from '../../data/agents.js';
import { WORK } from '../../data/levels.js';
import { count, exactDollars, plural } from '../../lib/format.js';
import { agentCost, agentInfo, agentNames } from '../../model/agentPlan.js';
import { EVERYONE, MODELS } from '../../model/constants.js';
import { averageTimes, mostDays } from '../../model/expected.js';
import { mixDuring, sharesNow } from '../../model/mix.js';
import { groupNames } from '../../model/plan.js';
import {
  NOTHING,
  addChanges,
  agentTypes,
  isComplete,
  newGroupOf,
  kindOf,
  typicalTasks,
  percentOf,
} from '../../model/planned.js';
import { monthName } from '../../model/time.js';
import ChangeDates from './ChangeDates.jsx';
import { Choose } from '../shared/Choose.jsx';
import LevelSlider from '../shared/LevelSlider.jsx';
import { ModelFields } from '../drawer/ModelChoice.jsx';
import { NumberField, Slider } from '../shared/ui.jsx';

const [LEAST, MOST] = [-100, 200]; // percent, at the ends of the slider

const A_WEEK = 7;

const signedPercent = (times) => {
  const percent = percentOf(times);
  return `${percent < 0 ? '−' : '+'}${count(Math.abs(percent))}%`;
};

/** The kinds of change that fit a group, an agent, or everything. */
function kindsFor(company, plan, about) {
  const usage = { id: 'times', title: 'Usage' };
  const models = { id: 'models', title: 'Models' };
  if (about?.kind === 'group') return [usage, { id: 'add', title: 'People' }, models];
  if (about?.kind === 'agent')
    return [
      usage,
      { id: 'work', title: 'Amount' },
      agentInfo(company, plan, about.name).model != null && { id: 'model', title: 'Model' },
      { id: 'cost', title: 'Cost' },
    ].filter(Boolean);
  return [usage, models];
}

/** Drag for more or less usage than usual, or type an exact change. The mark is usual usage. */
function UsageChange({ item, onChange }) {
  const now = item.times ?? 1;
  const change = (times) => onChange({ times });
  const percent = percentOf(now);
  const words =
    percent === 0
      ? 'Same as usual'
      : now === 0
        ? 'No usage'
        : `${count(Math.abs(percent))}% ${percent < 0 ? 'less' : 'more'} than usual`;
  return (
    <div className="choose usage-change" role="group" aria-label="Usage">
      <p aria-hidden="true">
        Usage: <b>{words}</b>
      </p>
      <div className="volume">
        <Slider
          label="Usage compared with usual, percent"
          text={words}
          value={Math.min(percent, MOST)}
          today={0}
          min={LEAST}
          max={MOST}
          step={5}
          onChange={(value) => change(1 + value / 100)}
        />
        <NumberField
          waitUntilDone
          signed
          aria-label="Exact change in usage, percent"
          value={now}
          format={(value) => (value === 1 ? '0%' : signedPercent(value))}
          onChange={(value) => change(Math.max(0, Math.min(1000, 1 + value / 100)))}
        />
      </div>
      <div className="slider-ends" aria-hidden="true">
        <span>Less</span>
        <span>Usual</span>
        <span>More</span>
      </div>
      <Duration {...{ item, onChange }} />
    </div>
  );
}

/** All of its months, or some days in each. */
function Duration({ item, onChange }) {
  const { times, days, from, to } = item;
  const most = mostDays(item);
  const isOneMonth = from == null || to == null || from === to;
  const month = from == null ? 'the month' : monthName(from);
  const change = percentOf(averageTimes({ ...item, from: from ?? 0, to: to ?? from ?? 0 }));
  return (
    <Choose
      label="How long will it last?"
      options={[
        { id: 'all', title: isOneMonth ? `All of ${month}` : 'All of each month' },
        { id: 'part', title: isOneMonth ? `Part of ${month}` : 'Part of each month' },
      ]}
      value={days ? 'part' : 'all'}
      onChange={(id) => onChange({ days: id === 'part' ? A_WEEK : null })}
    >
      {days && (
        <>
          <label className="days">
            <NumberField
              waitUntilDone
              aria-label={isOneMonth ? `Days in ${month}` : 'Days in each month'}
              value={Math.min(most, Math.round(days))}
              onChange={(value) =>
                onChange({ days: Math.min(most, Math.max(1, Math.round(value))) })
              }
            />
            {isOneMonth ? `of ${most} days` : `days in each month, up to ${most}`}
          </label>
          {times != null && times !== 1 && (
            <p className="muted">
              {count(Math.abs(percentOf(times)))}% {times < 1 ? 'less' : 'more'} usage for{' '}
              {plural(Math.round(days), 'day')} is {count(Math.abs(change))}%{' '}
              {times < 1 ? 'less' : 'more'} for {isOneMonth ? month : 'these months'}.
            </p>
          )}
        </>
      )}
    </Choose>
  );
}

export function Fields({ company, plan, item, only, onChange }) {
  const { about, work, add, every, from, to, newGroup } = item;
  const [first, last] = [Math.max(plan.span[0], company.lastActual + 1), plan.span[1]];
  const kind = kindOf(item);
  if (kind === 'agent') return <NewAgentFields {...{ company, plan, item, onChange }} />;
  const groups = groupNames(company, plan);
  const agents = agentNames(company, plan).filter((name) => name !== NEW_AGENTS);
  const kinds = kindsFor(company, plan, about);
  const chooseAbout = (id) => {
    const [next, ...name] = id.split(':');
    if (next === 'newGroup')
      return onChange({
        about: null,
        every: false,
        add: Math.abs(add),
        newGroup: newGroupOf(),
      });
    const chosen = { kind: next, name: name.join(':') || null };
    const fits = kindsFor(company, plan, chosen).some(({ id }) => id === (newGroup ? 'add' : kind));
    // An agent's own volume, model, and cost don't carry over to another.
    const isOwn = ['work', 'model', 'cost'].includes(kind);
    onChange({
      about: chosen,
      newGroup: null,
      ...(!fits || isOwn ? { ...NOTHING, times: 1 } : {}),
    });
  };
  const chooseKind = (id) => {
    const info = about?.kind === 'agent' && agentInfo(company, plan, about.name);
    onChange({
      ...NOTHING,
      ...(id === 'times' && { times: 1 }),
      ...(id === 'add' && { add: 10 }),
      ...(id === 'work' && { work: info.tasks || 1000 }),
      ...(id === 'models' && { access: 0 }),
      ...(id === 'model' && { model: info.model }),
      ...(id === 'cost' && { cost: agentCost(company, plan, about.name) }),
      // Usage can be one busy month. Models and costs usually change for good.
      ...(['models', 'model', 'cost'].includes(id) && {
        from: from ?? first,
        to: to ?? last,
      }),
    });
  };
  const peopleField = (
    <label className="stacked">
      {every ? 'People each month' : 'People'}
      <NumberField
        value={Math.abs(add)}
        onChange={(value) =>
          value >= 1 && onChange({ add: Math.round(value) * (add < 0 ? -1 : 1) })
        }
      />
    </label>
  );
  const hasAgents = only !== 'add' && only !== 'models' && agents.length > 0;
  return (
    <div className="change-fields num">
      <label className="stacked">
        {only === 'add' ? 'Group' : 'Applies to'}
        <select
          className={about || newGroup ? '' : 'missing'}
          value={newGroup ? 'newGroup:' : about ? `${about.kind}:${about.name ?? ''}` : ''}
          onChange={(event) => chooseAbout(event.target.value)}
        >
          {!about && !newGroup && <option value="">Select…</option>}
          {only !== 'add' && (
            <option value="everything:">{kind === 'models' ? 'All groups' : 'All usage'}</option>
          )}
          <optgroup label="Groups">
            {groups.map((name) => (
              <option key={name} value={`group:${name}`}>
                {name}
              </option>
            ))}
          </optgroup>
          {only === 'add' && <option value="newGroup:">New group…</option>}
          {hasAgents && (
            <optgroup label="Agents">
              {agents.map((name) => (
                <option key={name} value={`agent:${name}`}>
                  {name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      {newGroup && (
        <NewGroupFields
          {...{ company, newGroup }}
          onChange={(edits) => onChange({ newGroup: { ...newGroup, ...edits } })}
        />
      )}
      {!only && kinds.length > 1 && (
        <Choose label="Type of change" options={kinds} value={kind} onChange={chooseKind} />
      )}
      {kind === 'times' && (
        <UsageChange
          item={item}
          onChange={(edits) =>
            onChange({ ...NOTHING, times: item.times, days: item.days, ...edits })
          }
        />
      )}
      {kind === 'add' && (
        <>
          <div className="people-change">
            <Choose
              label="Change"
              options={[
                { id: 'add', title: 'Add' },
                { id: 'remove', title: 'Remove' },
              ]}
              value={add < 0 ? 'remove' : 'add'}
              onChange={(id) => onChange({ add: Math.abs(add) * (id === 'remove' ? -1 : 1) })}
            />
            {peopleField}
          </div>
          <Choose
            label="How often"
            options={[
              { id: 'once', title: 'Once' },
              { id: 'every', title: 'Every month' },
            ]}
            value={every ? 'every' : 'once'}
            onChange={(id) => onChange({ every: id === 'every' })}
          />
        </>
      )}
      {newGroup && peopleField}
      {kind === 'work' && (
        <label className="stacked">
          {`Number of ${agentInfo(company, plan, about.name).items} per month`}
          <NumberField value={work} onChange={(value) => onChange({ work: Math.round(value) })} />
        </label>
      )}
      {kind === 'models' && <ModelsChange {...{ company, plan, item, onChange }} />}
      {kind === 'model' && (
        <Choose
          label="Model"
          options={MODELS.map(({ short }, id) => ({ id, title: short }))}
          value={item.model}
          onChange={(model) => onChange({ model })}
        />
      )}
      {kind === 'cost' && (
        <label className="stacked">
          Cost per {agentInfo(company, plan, about.name).item}
          <NumberField
            waitUntilDone
            value={item.cost}
            format={exactDollars}
            onChange={(cost) => onChange({ cost: Math.max(0, cost) })}
          />
        </label>
      )}
      <ChangeDates
        span={[first, last]}
        from={from}
        to={to}
        onlyFirst={Boolean(newGroup)}
        onChange={onChange}
      />
    </div>
  );
}

const LIKE = 'like';
const short = (amount) => exactDollars(amount);

/** A group that doesn't use Claude yet: what it will use Claude for, and how much. */
function NewGroupFields({ company, newGroup, onChange }) {
  const { name, work, perUser, like } = newGroup;
  const kind = WORK.find(({ id }) => id === work);
  return (
    <>
      <label className="stacked">
        Name
        <input
          type="text"
          autoFocus
          maxLength={40}
          placeholder="For example, Legal"
          value={name}
          onChange={(event) => onChange({ name: event.target.value })}
        />
      </label>
      <Choose
        label="What will this group use Claude for?"
        options={[
          ...WORK,
          ...(company.groupNames.length ? [{ id: LIKE, title: 'Same as another group' }] : []),
        ]}
        value={like ? LIKE : work}
        onChange={(id) =>
          onChange(
            id === LIKE
              ? { like: company.groupNames[0] }
              : { ...newGroupOf(WORK.find((option) => option.id === id)), name },
          )
        }
      >
        {!like && <p className="muted work-text">{kind.text}</p>}
      </Choose>
      {like ? (
        <label className="stacked">
          Group to match
          <select value={like} onChange={(event) => onChange({ like: event.target.value })}>
            {company.groupNames.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </label>
      ) : (
        <div className="choose">
          <p>How much will they use it?</p>
          <LevelSlider
            key={work}
            label="How much they’ll use Claude"
            levels={kind.levels}
            value={perUser}
            exact="Usage per person per month"
            format={short}
            onChange={(value) => value > 0 && onChange({ perUser: Math.round(value * 100) / 100 })}
          >
            About <b>{short(perUser)}</b> of usage per person per month
          </LevelSlider>
        </div>
      )}
    </>
  );
}

/** The mix of models, or a limit, for a group or all of them. */
function ModelsChange({ company, plan, item, onChange }) {
  const name = item.about?.name ?? EVERYONE;
  const isNew = company.isNew || (name !== EVERYONE && !company.groups[name]);
  const isDone = isComplete(company, plan, item);
  const mix = useMemo(
    () => mixDuring(company, isDone ? addChanges(company, plan, [item]) : plan, name),
    [company, plan, item, isDone, name],
  );
  return (
    <div className="model-choice">
      <ModelFields
        {...{ company, mix }}
        access={item.access ?? 0}
        now={isNew ? null : sharesNow(company, name, 'models')}
        onMix={(mix) => onChange({ mix, access: item.access })}
        onAccess={(access) => onChange({ mix: null, access })}
      />
    </div>
  );
}

/** What a new agent will do, how much, and when it starts. */
function NewAgentFields({ company, plan, item, onChange }) {
  const { type, name, tasks, cost } = item.agent;
  const edit = (change) => onChange({ agent: { ...item.agent, ...change } });
  const types = agentTypes(company, plan);
  const {
    items,
    item: one,
    costPerTask,
  } = agentInfo(company, { ...plan, newAgents: { ...plan.newAgents, [type]: type } }, type);
  const [first, last] = [Math.max(plan.span[0], company.lastActual + 1), plan.span[1]];
  return (
    <div className="change-fields num">
      <label className="stacked">
        New agent
        <select
          value={type}
          onChange={(event) =>
            onChange({
              agent: {
                type: event.target.value,
                tasks: typicalTasks(company, plan, event.target.value),
              },
            })
          }
        >
          {types.map(({ name }) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      {type === 'Other agent' && (
        <label className="stacked">
          Name
          <input
            type="text"
            maxLength={40}
            value={name ?? ''}
            placeholder={type}
            onChange={(event) => edit({ name: event.target.value })}
          />
        </label>
      )}
      <div className="new-agent-fields">
        <label className="stacked">
          Typical {items} per month
          <NumberField value={tasks} onChange={(value) => edit({ tasks: Math.round(value) })} />
        </label>
        <label className="stacked">
          Cost per {one}
          <NumberField
            waitUntilDone
            value={cost ?? costPerTask}
            format={exactDollars}
            onChange={(value) => edit({ cost: Math.max(0, value) })}
          />
        </label>
      </div>
      <ChangeDates span={[first, last]} from={item.from} to={item.to} onChange={onChange} />
    </div>
  );
}
