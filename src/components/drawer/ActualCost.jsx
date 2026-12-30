// A note in an agent's drawer, once it has run enough to have its own cost. The forecast keeps the typical
// cost until someone chooses, because switching changes the total.
import { count, dollarsAndCents } from '../../lib/format.js';
import { agentInfo, ownCostReady, setSwitched } from '../../model/agentPlan.js';

export default function ActualCost({ company, plan, name, onPlan }) {
  const ready = ownCostReady(company, plan, name);
  if (!ready) return null;
  const { example, own, ranIn, ran } = ready;
  const { items, item } = agentInfo(company, plan, name);
  return (
    <section className="actual-cost" aria-label="Actual cost">
      <h3>This agent has an actual cost</h3>
      <p>
        It averaged {dollarsAndCents(own)} per {item} across {count(ran)} {items} in {ranIn}. The
        forecast still uses the {dollarsAndCents(example)} estimate from before it started.
      </p>
      <button
        type="button"
        className="button small-button"
        onClick={() => onPlan(setSwitched(plan, name, true))}
      >
        Use actual cost
      </button>
    </section>
  );
}
