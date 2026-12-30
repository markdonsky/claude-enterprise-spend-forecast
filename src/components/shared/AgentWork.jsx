import { useState } from 'react';
import { TYPICAL } from '../../data/levels.js';
import { aboutDollars, count, dollars, dollarsAndCents, exactDollars } from '../../lib/format.js';
import { agentCost, agentInfo, setAgentCost, setNewAgent } from '../../model/agentPlan.js';
import { agentLevels } from '../../model/rollout.js';
import { NumberField, Slider } from './ui.jsx';

// How far a benchmark typically was from a team's own cost, in the check in METHOD.md. The other two are halfway.
const COSTS = [
  [0.55, 'Much simpler than usual'],
  [0.775, 'Simpler than usual'],
  [1, 'A typical cost'],
  [1.225, 'More complex than usual'],
  [1.45, 'Much more complex than usual'],
];
const toCents = (value) => Math.round(value * 100) / 100;
const nearest = (amounts, value) => {
  const distance = amounts.map((amount) => Math.abs(amount - value));
  return distance.indexOf(Math.min(...distance));
};

/** How much a new agent will do, and what each run costs: a slider for each, or someone's own numbers. */
export default function AgentWork({ company, plan, name, onPlan }) {
  const { items, item } = agentInfo(company, plan, name);
  const { tasks } = plan.agents[name];
  const cost = agentCost(company, plan, name);
  const usualCost = agentCost(company, setAgentCost(plan, name, null), name);
  const { levels } = agentLevels(company, plan, name);
  const amounts = levels.map(([amount]) => amount);
  const costs = COSTS.map(([share]) => (share === 1 ? usualCost : toCents(usualCost * share)));
  const [work, price] = [nearest(amounts, tasks), nearest(costs, cost)];
  const [isOwnWork, isOwnPrice] = [amounts[work] !== tasks, Math.abs(costs[price] - cost) > 0.001];
  const [isTyping, setTyping] = useState(isOwnWork || isOwnPrice);
  const isChanged = tasks !== amounts[TYPICAL] || plan.agentCosts[name] != null;
  const setTasks = (value) => onPlan(setNewAgent(plan, name, { tasks: Math.round(value) }));
  const setCost = (value) => onPlan(setAgentCost(plan, name, value));
  const Items = items[0].toUpperCase() + items.slice(1);
  return (
    <div className="level-slider agent-work">
      <div className="two-sliders">
        <Scale
          title={`${Items} per month`}
          label={`${name}: ${items} per month`}
          ends={['Light', 'Typical', 'Heavy']}
          text={isOwnWork ? `${count(tasks)}, your own estimate.` : levels[work][1]}
          value={work}
          max={amounts.length - 1}
          onChange={(level) => setTasks(amounts[level])}
        />
        <Scale
          title={`Cost per ${item}`}
          label={`${name}: cost per ${item}`}
          ends={['Simple', 'Typical', 'Complex']}
          text={`${dollarsAndCents(cost)}. ${isOwnPrice ? 'Your own estimate' : COSTS[price][1]}.`}
          value={price}
          max={COSTS.length - 1}
          onChange={(level) => setCost(level === TYPICAL ? null : costs[level])}
        />
      </div>
      <p className="level-result" aria-live="polite">
        {count(tasks)} {items} × {aboutDollars(cost)} each ={' '}
        <b>{dollars(tasks * cost)} per month</b>
      </p>
      {isTyping && (
        <div className="side-by-side own-numbers">
          <label className="stacked">
            {Items} per month
            <NumberField waitUntilDone value={tasks} onChange={setTasks} />
          </label>
          <label className="stacked">
            Cost per {item}
            <NumberField
              waitUntilDone
              value={cost}
              format={exactDollars}
              onChange={(value) => setCost(toCents(value))}
            />
          </label>
        </div>
      )}
      <div className="level-links">
        {!isTyping && (
          <button type="button" className="link" onClick={() => setTyping(true)}>
            Enter your own numbers
          </button>
        )}
        {(isTyping || isChanged) && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setTyping(false);
              onPlan(
                setNewAgent(setAgentCost(plan, name, null), name, { tasks: amounts[TYPICAL] }),
              );
            }}
          >
            Reset to typical
          </button>
        )}
      </div>
    </div>
  );
}

const Scale = ({ title, ends, text, ...props }) => (
  <div>
    <h4>{title}</h4>
    <Slider {...props} text={text} today={TYPICAL} />
    <div className="level-names" aria-hidden="true">
      {ends.map((end) => (
        <span key={end}>{end}</span>
      ))}
    </div>
    <p className="level-text">{text}</p>
  </div>
);
