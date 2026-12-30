import { dollarsAndCents } from '../../lib/format.js';
import { confirmCost, costToCheck, setAgentCost } from '../../model/agentPlan.js';

/** Asks whether a change in an agent's cost will last, right where that cost is. */
export function CostQuestion({ company, plan, name, onPlan }) {
  const change = costToCheck(company, plan, name);
  if (!change) return null;
  const { what, date, before, now, share } = change;
  const percent = `${share > 0 ? 'increased' : 'decreased'} ${Math.round(Math.abs(share) * 100)}%`;
  return (
    <div className="agent-question num">
      <span>
        The average cost {percent} on {date.split(',')[0]} ({what.toLowerCase()}). Which cost do you
        want to use?
      </span>
      <span className="quick">
        <button
          type="button"
          className="button small-button"
          onClick={() => onPlan(confirmCost(plan, name))}
        >
          Current: {dollarsAndCents(now)}
        </button>
        <button
          type="button"
          className="button small-button"
          onClick={() => onPlan(setAgentCost(plan, name, before))}
        >
          Previous: {dollarsAndCents(before)}
        </button>
      </span>
    </div>
  );
}
