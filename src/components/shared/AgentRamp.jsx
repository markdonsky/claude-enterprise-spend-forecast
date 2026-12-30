// How quickly a new agent gets to its typical usage, and how much it grows after that.
import { useState } from 'react';
import { setNewAgent } from '../../model/agentPlan.js';
import { growthRate, limitRate, setGrowth } from '../../model/growth.js';
import { buildUpLabel, buildUpsWith } from './Adoption.jsx';
import { RateNote, percent } from './Choose.jsx';
import { NumberField } from './ui.jsx';

/** `last` is the last month it runs in this forecast. Growth only matters if it's typical before then. */
export default function AgentRamp({ company, plan, name, last, onPlan }) {
  const { buildUp = 1, start, growth = 0 } = plan.agents[name];
  const [isTooHigh, setTooHigh] = useState(false); // or too low
  const change = (edits) => onPlan(setNewAgent(plan, name, edits));
  const usual = company.isNew ? null : growthRate(company, setGrowth(plan, 'agents', 1), 'agents');
  return (
    <div className="agent-ramp">
      <label className="stacked">
        Time to typical usage
        <select
          value={buildUp}
          onChange={(event) => change({ buildUp: Number(event.target.value) })}
        >
          {buildUpsWith(buildUp).map((option) => (
            <option key={option} value={option}>
              {buildUpLabel(option)}
            </option>
          ))}
        </select>
      </label>
      {start + buildUp - 1 < last && (
        <>
          <label className="stacked">
            How much will usage grow each month after that?
            <NumberField
              waitUntilDone
              signed
              value={growth}
              format={percent}
              onChange={(value) => {
                setTooHigh(limitRate(value / 100) !== value / 100);
                change({ growth: limitRate(value / 100) });
              }}
            />
          </label>
          <RateNote rate={growth} {...{ isTooHigh }} />
          {usual > 0.0005 && Math.abs(growth - usual) > 0.0005 && (
            <button
              type="button"
              className="link"
              onClick={() => change({ growth: Math.round(usual * 1000) / 1000 })}
            >
              Same as your other agents: {percent(usual)}
            </button>
          )}
          {growth !== 0 && (
            <button type="button" className="link" onClick={() => change({ growth: 0 })}>
              Reset to 0%
            </button>
          )}
          <p className="muted">
            {growth === 0
              ? 'This starts at 0%, because there’s no history for this agent yet.'
              : 'This is your estimate. Update it once the agent has actual usage.'}
          </p>
        </>
      )}
    </div>
  );
}
