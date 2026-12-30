const TABS = [
  ['forecast', 'Forecast'],
  ['budget', 'Budget'],
  ['track', 'Track'],
];

/** The three parts of every forecast, in order. */
export default function Tabs({ tab, onTab }) {
  return (
    <div className="tabs" role="group" aria-label="Forecast, budget, and tracking">
      {TABS.map(([id, title]) => (
        <button
          key={id}
          type="button"
          aria-current={tab === id ? 'page' : undefined}
          onClick={() => onTab(id)}
        >
          {title}
        </button>
      ))}
    </div>
  );
}
