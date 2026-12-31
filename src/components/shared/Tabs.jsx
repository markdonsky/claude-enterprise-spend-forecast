// The three parts of every forecast, in order. Each tab shows where its part stands, so the whole flow reads at a
// glance: the forecast, whether its budget is approved, and how spend is tracking.
import { dollars } from '../../lib/format.js';
import { stageOf } from '../../model/forecasts.js';
import { monthName } from '../../model/time.js';
import { trackBudget } from '../../model/tracking.js';

/** [{ id, title, status, isOver }] for a forecast, its budget, and tracking. */
export function tabStatus({ company, active, forecast: estimate, result }) {
  // A finished period shows what was actually spent, as the list of forecasts does.
  const forecast = active.isPast
    ? trackBudget({ company, budget: active.budget, result }, 'months').total
    : estimate;
  const approved = active.status === 'approved' && active.budget;
  const stage = stageOf(company, active);
  const gap = approved ? forecast - approved.amount : 0;
  const size = `${dollars(Math.abs(gap))} ${gap > 0 ? 'over' : 'under'}`;
  const track = !approved
    ? { status: 'After the budget is approved', isWaiting: true }
    : stage.id === 'approved'
      ? { status: `Starts in ${monthName(approved.from)}`, isWaiting: true }
      : stage.id === 'progress'
        ? {
            status: Math.abs(gap) < 0.5 ? 'On pace for the budget' : `${size} at the current pace`,
            isOver: gap > 0.5,
          }
        : { status: Math.abs(gap) < 0.5 ? 'On budget' : size, isOver: gap > 0.5 };
  return [
    {
      id: 'forecast',
      title: 'Forecast',
      status: active.isPast ? `${dollars(forecast)} spent` : dollars(forecast),
    },
    {
      id: 'budget',
      title: 'Budget',
      status: approved ? `${dollars(approved.amount)} approved` : 'Not approved yet',
      isWaiting: !approved,
    },
    { id: 'track', title: 'Track', ...track },
  ];
}

export default function Tabs({ tab, onTab, tabs }) {
  return (
    <div className="tabs" role="group" aria-label="Forecast, budget, and tracking">
      {tabs.map(({ id, title, status, isOver, isWaiting }) => (
        <button
          key={id}
          type="button"
          aria-current={tab === id ? 'page' : undefined}
          onClick={() => onTab(id)}
        >
          <span className="tab-title">{title}</span>
          <span className={`tab-status${isOver ? ' over' : ''}${isWaiting ? ' waiting' : ''}`}>
            {status}
          </span>
        </button>
      ))}
    </div>
  );
}
