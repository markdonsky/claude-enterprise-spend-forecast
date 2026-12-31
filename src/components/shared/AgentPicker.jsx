// The agents someone can choose, each as a tile.
import { AGENT_TYPES, KINDS_OF_AGENTS } from '../../data/agentCatalog.js';
import { AGENTS } from '../../data/agents.js';

// An active agent that isn't in the catalog gets its department's icon.
const BY_DEPARTMENT = {
  Engineering: 'code',
  'Customer Support': 'support',
  Finance: 'invoices',
  Sales: 'sales',
  Marketing: 'marketing',
  Operations: 'operations',
};
/** The icon for any agent, by its name. */
export const iconFor = (name) =>
  AGENT_TYPES.find((type) => type.name === name)?.id ??
  BY_DEPARTMENT[AGENTS[name]?.department] ??
  'other';

const ICONS = {
  support:
    'M4 13v-1a8 8 0 0 1 16 0v1M4 13h3v6H5a1 1 0 0 1-1-1zm16 0h-3v6h2a1 1 0 0 0 1-1zm-3 6c0 1.5-2 2-4 2',
  code: 'M6 8.5v7M6 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zm0 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zm12 0a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zm0 0V9a3 3 0 0 0-3-3h-3m2.5-2.5L12 6l2.5 2.5',
  slack: 'M9 4 7 20M17 4l-2 16M4.5 9h16M3.5 15h16',
  invoices: 'M6 3h9l4 4v14H6zM15 3v4h4M9.5 12h6M9.5 16h6',
  sales: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zm4.7-1.8L20 20',
  marketing: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
  outreach: 'M3.5 6h17v12h-17zM3.5 7l8.5 6 8.5-6',
  contracts: 'M6 3h9l4 4v14H6zM15 3v4h4M9.5 15l2 2 4-4.5',
  data: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zm0 0v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  operations: 'M9 3.5h6v3H9zM7.5 5H5.5v16h13V5h-2M9 12h6M9 16h4',
  other: 'M12 5v14M5 12h14',
};
export const Icon = ({ id }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
    <path d={ICONS[id]} />
  </svg>
);

const AgentTile = ({ id, name, note, detail, isChosen, isActive, onClick }) => (
  <button type="button" className="agent-card" aria-pressed={isChosen} onClick={onClick}>
    <Icon id={id} />
    <b>{name}</b>
    <small>{detail ?? note}</small>
    {isActive && <span className="active-tag">Active</span>}
  </button>
);

/** Every kind of agent as a tile, under the same two headings as the spend breakdown. */
export const AgentTiles = ({
  types,
  isChosen,
  isActive = () => false,
  detail = () => null,
  onSelect,
}) =>
  KINDS_OF_AGENTS.map(({ id, title }) => {
    const own = types.filter(({ kind }) => kind === id);
    return (
      own.length > 0 && (
        <section key={id} className="tile-group" aria-label={title}>
          <p>{title}</p>
          <div className="agent-cards">
            {own.map((type) => (
              <AgentTile
                key={type.id}
                {...type}
                isChosen={isChosen(type)}
                isActive={isActive(type)}
                detail={detail(type) || null}
                onClick={() => onSelect(type)}
              />
            ))}
          </div>
        </section>
      )
    );
  });
