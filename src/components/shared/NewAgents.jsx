// The kinds of agents someone can plan. Choosing one fills in a draft, with the same settings as any agent.
import { agentTypes, addAgentOfType } from '../../model/planned.js';
import { openSpan } from '../../model/plan.js';
import { AgentTiles } from './AgentPicker.jsx';

/** Adds an agent with a suggested volume, starting as soon as it can. */
export const planAgent = (company, plan, type) =>
  addAgentOfType(company, plan, { type: type.name, start: openSpan(company, plan)[0] });

/** Agents that are already running aren't offered. They have a row of their own. */
export default function NewAgents({ company, plan, onPlan, onPlace }) {
  const types = agentTypes(company, plan);
  const choose = (type) => {
    const next = planAgent(company, plan, type);
    onPlan(next);
    onPlace({
      view: 'agent',
      name: Object.keys(next.newAgents).find((id) => !plan.newAgents[id]),
    });
  };
  return <AgentTiles types={types} isChosen={() => false} onSelect={choose} />;
}
