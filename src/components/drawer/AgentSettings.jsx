// One agent's settings. A new agent and an active one have the same ones, in the same order: how much work,
// when it starts, then what it costs. Everything has a value already, so someone who isn't sure can leave it.
import ModelNote from '../shared/ModelNote.jsx';
import Calc from '../shared/Calc.jsx';
import { agentRange } from '../../model/explain.js';
import { useMemo, useState } from 'react';
import { costSource } from '../../data/costSources.js';
import { departmentOf } from '../../data/companies.js';
import { AGENTS } from '../../data/agents.js';
import {
  count,
  dollars,
  dollarsAndCents,
  exactDollars,
  plural,
  roundEstimate,
} from '../../lib/format.js';
import { SHARED } from '../../model/budgets.js';
import { MODELS } from '../../model/constants.js';
import { withoutExpected } from '../../model/expected.js';
import { averageOver, forecastAgent } from '../../model/forecast.js';
import {
  agentCost,
  agentInfo,
  clearWork,
  removeNewAgent,
  renameNewAgent,
  setAgentCost,
  setAgentDates,
  setAgentModel,
  setMaxWork,
  setNewAgent,
  setPace,
  setSwitched,
  setWork,
  jumpIn,
} from '../../model/agentPlan.js';
import { monthsOf, openSpan } from '../../model/plan.js';
import { agentSpendRange } from '../../model/range.js';
import {
  historyLabel,
  monthLabel,
  monthsBetween,
  periodName,
  rangeLabel,
  totalFor,
  monthName,
} from '../../model/time.js';
import { agentCostRecord, agentTrendRecord } from '../../model/records.js';
import { beyondForecast } from '../shared/Adoption.jsx';
import AgentRamp from '../shared/AgentRamp.jsx';
import ChangeDates from '../changes/ChangeDates.jsx';
import { CostQuestion } from './CostQuestion.jsx';
import { ChooseOrEnter, Exact, GrowthField, percent } from '../shared/Choose.jsx';
import GrowthSlider from '../shared/GrowthSlider.jsx';
import { GROWTH_STEPS, TREND_STEP } from '../../model/growth.js';
import { AboutAgent } from '../shared/AboutBenchmarks.jsx';
import AgentWork from '../shared/AgentWork.jsx';
import { SourceNote } from '../shared/Source.jsx';
import { NumberField, Segmented } from '../shared/ui.jsx';

export default function AgentSettings({ company, plan, period, weights, name, onPlan, onRemove }) {
  const [open, setOpen] = useState(false);
  const info = agentInfo(company, plan, name);
  const { isNew, item, items, startedWith } = info;
  const span = openSpan(company, plan);
  const start = isNew ? Math.max(span[0], plan.agents[name].start) : span[0];
  const end = Math.min(span[1], (isNew && plan.agents[name].end) ?? span[1]);
  const months = end - start + 1;
  const averageWork = (some) =>
    Math.round(
      averageOver(forecastAgent(company, withoutExpected(some), name).tasks, [start, end]),
    );
  const [work, trend, spend] = useMemo(
    () => [
      averageWork(plan),
      isNew ? null : averageWork(clearWork(plan, [name])),
      totalFor(forecastAgent(company, plan, name).total, weights),
    ],
    [company, plan, name, weights],
  );
  const cost = agentCost(company, plan, name);
  // On a different model, or while it still uses an example, the cost isn't its own average.
  const hasOwnCost =
    !isNew && plan.agentModels[name] == null && !(startedWith && !plan.switched[name]);
  // A new cost or model can apply to some of the months.
  const dates = plan.agentDates?.[name];
  const isRepriced = plan.agentCosts[name] != null || plan.agentModels[name] != null;
  const changeMonths = monthsOf(company, plan, dates);
  const usualCost =
    dates &&
    agentCost(
      company,
      setAgentCost(setAgentModel(company, plan, name, info.model), name, null),
      name,
    );
  // Months of this forecast that are already complete.
  const spent = isNew
    ? 0
    : company.past
        .slice(plan.span[0] + 12)
        .reduce((total, { agents }) => total + (agents[name]?.cost ?? 0), 0);
  const source = costSource(company, plan, name);
  /** What one item costs on each model: the same usage, at that model's price. */
  const costOn = (model) => agentCost(company, setAgentModel(company, plan, name, model), name);
  const modelParts = (model) => ({
    lines: [
      {
        label: `Cost per ${item} on ${MODELS[info.model].short}`,
        value: dollarsAndCents(costOn(info.model)),
      },
      {
        label: `× ${MODELS[model].short} ÷ ${MODELS[info.model].short} price per million input tokens`,
        value: `$${MODELS[model].inputPrice} ÷ $${MODELS[info.model].inputPrice}`,
      },
    ],
    label: `Cost per ${item} on ${MODELS[model].short}`,
    result: dollarsAndCents(costOn(model)),
  });
  const trendData = !isNew && { ...agentTrendRecord(company, name), items };
  const setVolume = (value) => onPlan(setWork(plan, name, value));
  /** The work in each month of the recent trend, which the number on the button averages. */
  const trendParts = () => {
    const { tasks } = forecastAgent(company, withoutExpected(clearWork(plan, [name])), name);
    const all = monthsBetween(start, end);
    const shown = all.length > 8 ? [all[0], all.at(-1)] : all;
    return {
      lines: shown.map((month) => ({ label: monthLabel(month), value: count(tasks[month]) })),
      label: `Average over ${plural(all.length, 'month')}`,
      result: count(trend),
      note: `${monthLabel(company.lastActual)} was ${count(info.tasks)}.`,
    };
  };
  const costParts = () => {
    const { total, range } = agentCostRecord(company, name);
    return {
      lines: [
        { label: `Cost, ${range}`, value: total.cost },
        { label: `${items[0].toUpperCase()}${items.slice(1)}`, value: count(total.amount) },
      ],
      label: `Cost ÷ ${items}`,
      result: dollarsAndCents(total.cost / total.amount),
    };
  };
  const pace = plan.pace?.[name];
  const jump = plan.work[name] == null && pace == null && jumpIn(company, name);
  // Each step from no growth to much faster: from the latest month's work toward the recent trend, and past it.
  const steps = isNew
    ? []
    : GROWTH_STEPS.map(({ share }) => Math.round(info.tasks + share * (trend - info.tasks)));
  const level =
    pace != null
      ? -1
      : plan.work[name] == null
        ? TREND_STEP
        : steps.findIndex((amount, i) => i !== TREND_STEP && amount === plan.work[name]);
  const distance = steps.map((amount) => Math.abs(amount - work));
  /** How a step's amount is worked out: the latest month, and part of the way to the recent trend or past it. */
  const stepParts = (i, amount) => ({
    lines: [
      { label: `${monthLabel(company.lastActual)}, actual`, value: count(info.tasks) },
      { label: 'Recent trend, on average', value: count(trend) },
    ],
    label: i
      ? `${monthName(company.lastActual)}, plus ${GROWTH_STEPS[i].share * 100}% of the difference`
      : `Stays at ${monthName(company.lastActual)}’s level`,
    result: count(amount),
  });
  const buildUp = (isNew && plan.agents[name].buildUp) || 1;
  const grows = isNew && Boolean(plan.agents[name].growth);
  const most = plan.most[name] !== undefined ? plan.most[name] : usualMost(company, plan, name);
  // Whether the maximum holds the forecast down in any month, and where the maximum comes from.
  const isCapped =
    !isNew &&
    most != null &&
    (Math.max(...steps) > most ||
      monthsBetween(start, end).some(
        (month) => forecastAgent(company, plan, name).tasks[month] >= most - 0.5,
      ));
  const perPerson = company.most?.[name];
  const capText =
    plan.most[name] !== undefined || !perPerson
      ? `At most ${count(most)} ${items} a month, the maximum you set.`
      : `At most ${count(most)} ${items} a month: ${count(perPerson)} for each of the ${count(company.agents[name].users)} people in ${AGENTS[name]?.department ?? 'the group it serves'}. This is a sample assumption.`;
  const teams = [...new Set(company.groupNames.map(departmentOf))];
  const title = `${items[0].toUpperCase()}${items.slice(1)} per month`;
  return (
    <div className="agent-settings">
      {isNew ? (
        <>
          <AgentWork {...{ company, plan, name, onPlan }} />
          <AgentRamp {...{ company, plan, name, onPlan }} last={end} />
          <AboutAgent {...{ company, plan, name }} />
        </>
      ) : (
        <GrowthSlider
          label={title}
          amounts={steps.map((amount, i) => {
            // Above the maximum, the forecast uses the maximum, so the step says so.
            const isOver = most != null && amount > most;
            const used = isOver ? most : amount;
            return {
              text: `${count(used)} per month${isOver ? ', the maximum' : ''}`,
              shown: (
                <>
                  <Calc of={i === TREND_STEP ? trendParts : () => stepParts(i, amount)}>
                    {count(used)} per month
                  </Calc>
                  {isOver && ', the maximum'}
                </>
              ),
            };
          })}
          level={level}
          nearest={distance.indexOf(Math.min(...distance))}
          own={
            pace != null
              ? `Your own growth: ${percent(pace)} per month.`
              : `Your own amount: ${count(Math.min(plan.work[name] ?? work, most ?? Infinity))} per month${most != null && plan.work[name] > most ? ', the maximum' : ''}.`
          }
          fields={
            <>
              <Exact
                title={title}
                label={`${title}, custom amount`}
                value={work}
                onChange={(value) => {
                  // Entering more than the maximum means the maximum is too low, so it rises to match.
                  const tasks = Math.round(value);
                  const next = setWork(plan, name, tasks);
                  onPlan(most != null && tasks > most ? setMaxWork(next, name, tasks) : next);
                }}
              />
              <GrowthField
                title="Or growth per month"
                placeholder="0%"
                value={pace ?? null}
                onEmpty={() => onPlan(clearWork(plan, [name]))}
                onChange={(rate) => onPlan(setPace(plan, name, rate))}
              />
            </>
          }
          onStep={(i) => (i === TREND_STEP ? onPlan(clearWork(plan, [name])) : setVolume(steps[i]))}
          onReset={() => onPlan(clearWork(plan, [name]))}
        >
          <SourceNote
            kind="actual"
            text={`${count(info.tasks)} in ${monthLabel(company.lastActual)}. The recent trend continues the trend from ${trendData.range}.`}
            data={trendData}
          />
          {isCapped && (
            <p className="cap-note">
              {capText}{' '}
              <button type="button" className="link" onClick={() => setOpen(true)}>
                Change the maximum
              </button>
            </p>
          )}
        </GrowthSlider>
      )}
      {isNew && (
        <ChangeDates
          span={span}
          from={start}
          to={end}
          onChange={({ from, to }) =>
            onPlan(setNewAgent(plan, name, { start: from, end: to >= span[1] ? null : to }))
          }
        />
      )}
      {!isNew && info.model != null && (
        <div className="choose" role="group" aria-label="Model">
          <p aria-hidden="true">Model</p>
          <div className="model-list">
            {MODELS.map(({ short, tags }, i) => {
              const isChosen = i === (plan.agentModels[name] ?? info.model);
              const change = costOn(i) / costOn(info.model) - 1;
              return (
                <button
                  key={short}
                  type="button"
                  aria-pressed={isChosen}
                  onClick={() => onPlan(setAgentModel(company, plan, name, i))}
                >
                  <span className="model-name">
                    <b>{short}</b>
                    {i === info.model && <span className="model-now">Now</span>}
                    <small>{tags[0]}</small>
                  </span>
                  <span className="model-cost">
                    <Calc quiet of={() => modelParts(i)}>
                      {dollarsAndCents(costOn(i))}
                    </Calc>
                    <small>
                      {i === info.model
                        ? `per ${item}`
                        : `${Math.round(Math.abs(change) * 100).toLocaleString('en-US')}% ${change < 0 ? 'less' : 'more'}`}
                    </small>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="muted">
            Cost per {item} on each model, from its price per million input tokens.
          </p>
          {plan.agentModels[name] != null && (
            <>
              <ModelNote />
              {MODELS[plan.agentModels[name]].short === 'Haiku' && (
                <p className="muted">
                  Haiku costs five times more for prompts over 100,000 tokens, so this is the lowest
                  it could cost.
                </p>
              )}
              <button
                type="button"
                className="link"
                onClick={() => onPlan(setAgentModel(company, plan, name, info.model))}
              >
                Reset to {MODELS[info.model].short}
              </button>
            </>
          )}
        </div>
      )}
      <CostQuestion {...{ company, plan, name, onPlan }} />
      {!isNew && (
        <ChooseOrEnter
          label={`Cost per ${item}`}
          options={[
            {
              id: 'usual',
              title: (
                <Calc quiet of={hasOwnCost && costParts}>
                  {plan.agentModels[name] == null ? 'Recent average' : 'Estimate'}:{' '}
                  {dollarsAndCents(agentCost(company, setAgentCost(plan, name, null), name))}
                </Calc>
              ),
            },
          ]}
          value={plan.agentCosts[name] == null ? 'usual' : 'custom'}
          onChange={() => onPlan(setAgentCost(plan, name, null))}
          resetLabel="Reset"
          fields={
            <Exact
              title={`Cost per ${item}`}
              label={`Cost per ${item}, custom amount`}
              value={cost}
              format={exactDollars}
              onChange={(value) => onPlan(setAgentCost(plan, name, value))}
            />
          }
        />
      )}
      {!isNew && isRepriced && (
        <div className="agent-dates">
          <ChangeDates
            span={span}
            from={changeMonths[0]}
            to={changeMonths[1]}
            onChange={({ from, to }) => onPlan(setAgentDates(company, plan, name, [from, to]))}
          />
          <p className="muted">The new cost applies to {rangeLabel(...changeMonths)}.</p>
        </div>
      )}
      <button
        type="button"
        className="link more-options"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Fewer options' : 'More options'}
      </button>
      {open && (
        <div className="new-agent-fields">
          <label className="stacked">
            Monthly maximum
            <NumberField
              waitUntilDone
              placeholder="None"
              value={most}
              format={(value) => (value == null ? '' : count(value))}
              onEmpty={() => onPlan(setMaxWork(plan, name, null))}
              onChange={(value) => onPlan(setMaxWork(plan, name, value))}
            />
          </label>
          {isNew && teams.length > 0 && (
            <label className="stacked">
              Group
              <select
                value={info.department ?? ''}
                onChange={(event) =>
                  onPlan(setNewAgent(plan, name, { department: event.target.value || null }))
                }
              >
                {teams.map((option) => (
                  <option key={option}>{option}</option>
                ))}
                <option value="">{SHARED}</option>
              </select>
            </label>
          )}
          {isNew && <NameField {...{ company, plan, name, onPlan }} />}
          {startedWith && (
            <div className="stacked">
              Cost basis
              <Segmented
                label="Cost basis"
                options={[
                  { id: 'example', label: `Estimate: ${dollarsAndCents(startedWith)}` },
                  { id: 'own', label: `Actual: ${dollarsAndCents(info.costPerTask)}` },
                ]}
                value={plan.switched[name] ? 'own' : 'example'}
                onChange={(id) =>
                  onPlan(setSwitched(setAgentCost(plan, name, null), name, id === 'own'))
                }
              />
            </div>
          )}
        </div>
      )}
      <div className="outcome num" aria-live="polite">
        <p>
          {count(work)} {items}{' '}
          {buildUp > 1 || grows || pace != null ? 'per month on average ' : ''}×{' '}
          {dates
            ? `${dollarsAndCents(cost)} each from ${rangeLabel(...changeMonths)}, and ${dollarsAndCents(usualCost)} each in other months`
            : `${dollarsAndCents(cost)} each × ${plural(months, 'month')}`}
          {spent > 0 && `, plus ${dollars(spent)} of actual spend so far`}
        </p>
        {buildUp > 1 && (
          <p>
            {beyondForecast({ start, months: buildUp, last: end }) ??
              `Ramps up to ${count(plan.agents[name].tasks)} per month by ${monthLabel(start + buildUp - 1)}.`}
          </p>
        )}
        {jump && (
          <p>
            It did {count(jump.to)} {items} in {monthName(company.lastActual)}, up from{' '}
            {count(jump.from)} the month before. The forecast assumes that continues. If{' '}
            {monthName(company.lastActual)} was unusual, enter a lower number.
          </p>
        )}
        {pace != null && (
          <p>
            Grows from {count(info.tasks)} in {monthLabel(company.lastActual)} to{' '}
            {count(forecastAgent(company, withoutExpected(plan), name).tasks[span[1]])} in{' '}
            {monthLabel(span[1])}.
          </p>
        )}
        {!isNew && <SourceNote {...source} />}
      </div>
      <About {...{ company, plan, period, name, info, spend }} />
      {onRemove && (
        <button type="button" className="link" onClick={() => onRemove(removeNewAgent(plan, name))}>
          Remove agent
        </button>
      )}
    </div>
  );
}

/** Its own maximum, if the page knows one, such as the pull requests there are to review. */
function usualMost(company, plan, name) {
  const { most } = forecastAgent(company, plan, name);
  const last = most?.[plan.span[1]];
  return Number.isFinite(last) ? last : null;
}

function NameField({ company, plan, name, onPlan }) {
  const [text, setText] = useState(name);
  return (
    <label className="stacked">
      Name
      <input
        type="text"
        maxLength={40}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          const renamed = renameNewAgent(company, plan, name, text);
          setText(renamed.name);
          if (renamed.name !== name) onPlan(renamed.plan, renamed.name);
        }}
      />
    </label>
  );
}

/** What stands behind the numbers, for someone who wants to check them. */
function About({ company, plan, period, name, info, spend }) {
  const { costRange, monthsKnown, changed, costPerTask, isNew, item, run } = info;
  const range = !isNew && agentSpendRange(company, plan, name, spend);
  const roughly = (value) => dollars(roundEstimate(value));
  const facts = [
    [`What counts as one ${item}`, run],
    !isNew &&
      monthsKnown > 1 && [
        `Average cost per ${item}, by month`,
        `${dollarsAndCents(costRange[0])} to ${dollarsAndCents(costRange[1])}, ${historyLabel(company)}`,
      ],
    changed && [
      changed.what,
      `${changed.date}. Average cost changed from ${dollarsAndCents(changed.before)} to ${dollarsAndCents(costPerTask)}.`,
    ],
    range && [
      `Estimated range for ${periodName(period)}`,
      `${roughly(range[0])} to ${roughly(range[1])}`,
      agentRange(range, spend, `${roughly(range[0])} to ${roughly(range[1])}`),
    ],
  ].filter(Boolean);
  return (
    <details className="about-agent">
      <summary>About this agent</summary>
      <dl className="agent-facts">
        {facts.map(([label, value, parts]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <Calc of={parts}>{value}</Calc>
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
