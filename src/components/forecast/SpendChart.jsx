import { useMemo, useState } from 'react';
import { CHART_COLORS as COLORS, barParts, chartData, ticksFor } from '../../lib/chart.js';
import {
  axisDollars,
  dollarLabels,
  dollars,
  roundEstimate,
  shortDollars,
  signedDollars,
} from '../../lib/format.js';
import { clamp } from '../../lib/math.js';
import { isUpward } from '../../model/range.js';
import { LegendItem } from '../shared/ui.jsx';
import CopyChart from '../shared/CopyChart.jsx';
import { monthLabel, monthName } from '../../model/time.js';

export default function SpendChart({ company, period, result, usual, range, budgets, reasons }) {
  const [hovered, setHovered] = useState(null);
  const chart = useMemo(
    () => chartData({ company, period, result, usual, range, budgets }),
    [company, period, result, usual, range, budgets],
  );
  const { points, top, ticks, showBudget } = chart;
  const x = (i) => ((i + 0.5) / points.length) * 100; // the middle of each month
  const y = (value) => 100 - (value / top) * 100;

  const pointAt = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    return clamp(Math.floor(share * points.length), 0, points.length - 1);
  };
  const isFinished = points.every(({ isActual }) => isActual);
  const upward = points.every((point) => !point.range || isUpward(point.total, point.range[0]));
  // The samples are set at the end of a month, so today is the line between two months.
  const today = points.filter(({ month }) => month <= Math.max(company.lastActual, -1)).length;
  const split = (today / points.length) * 100;
  const hasValues = points.length <= 12;
  const ahead = points.filter(({ isActual }) => !isActual).map(({ total }) => total);
  const label = dollarLabels(ahead.length ? ahead : [0]);
  const isComing = points.some((point) => barParts(point).coming > 0);
  const isLower = points.some((point) => barParts(point).was > point.total + 0.5);
  const shown = hovered != null && points[hovered];

  return (
    <CopyChart name="monthly spend" className="chart">
      <div className="row">
        <b>Monthly spend</b>
        <div className="legend">
          <LegendItem kind="agents-bar">Agents</LegendItem>
          <LegendItem kind="users-bar">People</LegendItem>
          {!isFinished && points.some(({ isActual }) => isActual) && (
            <span>Solid bars are actual spend. Lighter bars are forecast.</span>
          )}
          {isComing && <LegendItem kind="coming-bar">Planned changes</LegendItem>}
          {isLower && <span>Dashed lines show spend before planned changes.</span>}
          {showBudget && <LegendItem kind="buffer-bar">Buffer</LegendItem>}
          {points.some(({ isOver }) => isOver) && <LegendItem kind="budget">Budget</LegendItem>}
          {!isFinished && (
            <LegendItem kind={upward ? 'whisker upward' : 'whisker'}>
              {upward ? 'High estimate' : 'Estimated range'}
            </LegendItem>
          )}
        </div>
      </div>

      <div className="plot">
        {ticks.map((tick) => (
          <div key={tick} className="grid-line" style={{ bottom: `${100 - y(tick)}%` }}>
            <span>{axisDollars(tick)}</span>
          </div>
        ))}
        <div
          className="plot-area"
          role="img"
          aria-label="Actual and forecast spend by month"
          onPointerMove={(event) => setHovered(pointAt(event))}
          onPointerLeave={() => setHovered(null)}
        >
          {today > 0 && !isFinished && (
            <div className="chart-sides" aria-hidden="true">
              <span style={{ width: `${split}%` }}>Today</span>
              <i style={{ left: `${split}%` }} />
            </div>
          )}
          {points.map((point, i) => {
            const starts = reasons?.[point.month]?.starts;
            if (!starts?.length) return null;
            const edge = (i / points.length) * 100;
            return (
              <div
                key={`start-${point.month}`}
                className={edge > 50 ? 'start-line before' : 'start-line'}
                style={{ left: `${edge}%` }}
              >
                <button
                  type="button"
                  className="start-flag"
                  aria-label={startText(starts, point.month)}
                  onPointerMove={(event) => {
                    event.stopPropagation();
                    setHovered(null);
                  }}
                />
                <span className="start-tip" role="tooltip">
                  <b>Starting in {monthLabel(point.month)}</b>
                  {starts.map(({ type, change }) => (
                    <span key={change} className="start-item">
                      <small>{type}</small>
                      {change}
                    </span>
                  ))}
                </span>
              </div>
            );
          })}
          {points.map((point, i) => (
            <Bar
              key={point.month}
              point={point}
              left={x(i)}
              width={60 / points.length}
              y={y}
              upward={upward}
              label={label}
              rangeLabel={i === points.length - 1 ? 'last' : points.length <= 15 && 'other'}
              hasValue={hasValues && upward && !point.isActual && !point.budget}
            />
          ))}
          {shown && (
            <Tooltip point={shown} left={x(hovered)} upward={upward} why={reasons?.[shown.month]} />
          )}
        </div>
      </div>
      <AxisLabels ticks={ticksFor(points)} />
      {range?.isUntested && (range.hasUsage || range.hasAgents) && (
        <p className="chart-note">
          An assumed range:{' '}
          {[
            range.hasUsage && 'usage per person could be 25% higher or lower',
            range.hasAgents &&
              `each agent’s cost ${range.hasUsage ? '' : 'could be '}45% higher or lower`,
          ]
            .filter(Boolean)
            .join(', and ')}
          .
          {range.together &&
            ` If ${range.hasUsage ? 'both' : 'they all'} ran high at once, spend could go above it.`}
        </p>
      )}
      {upward && !isFinished && (
        <p className="chart-note">
          The high estimate is based on how much spend went over past forecasts.
        </p>
      )}
    </CopyChart>
  );
}

/** One month: agents at the bottom, then people, then any buffer. Forecast months are lighter. */
function Bar({ point, left, width, y, upward, label, hasValue, rangeLabel }) {
  const { total, budget, range, isActual } = point;
  // Changes that add spend are their own part of the bar. If they lower it, a dashed line shows the amount before.
  const { agents, people, coming, was } = barParts(point);
  const buffer = Math.max(0, (budget ?? 0) - total);
  const { isOver } = point;
  const from = range && (upward ? total : range[0]);
  const height = (value) => `${100 - y(value)}%`;
  return (
    <>
      <div
        className={isActual ? 'spend-bar' : 'spend-bar expected'}
        style={{ left: `${left}%`, width: `${width}%`, height: height(total + buffer) }}
      >
        {buffer > 0 && <i className="buffer" style={{ flexGrow: buffer }} />}
        {coming > 0 && (
          <i className="coming" style={{ flexGrow: coming, background: COLORS.comingUp }} />
        )}
        <i style={{ flexGrow: people, background: COLORS.total }} />
        <i style={{ flexGrow: agents, background: COLORS.agents }} />
      </div>
      {hasValue && (
        <span className="bar-value num" style={{ left: `${left}%`, bottom: height(total) }}>
          {label(total)}
        </span>
      )}
      {was > total + 0.5 && (
        <span
          className="usual-mark"
          style={{ left: `${left}%`, width: `${width}%`, bottom: height(was) }}
        />
      )}
      {isOver && (
        <span
          className="budget-mark"
          style={{ left: `${left}%`, width: `${width}%`, bottom: height(budget) }}
        />
      )}
      {range && (
        <span
          className={upward ? 'whisker upward' : 'whisker'}
          style={{
            left: `${left}%`,
            bottom: height(from),
            height: `${y(from) - y(range[1])}%`,
          }}
        />
      )}
      {range && rangeLabel && (
        <span
          className={`range-value num ${rangeLabel}`}
          style={{ left: `${left}%`, bottom: height(Math.max(range[1], budget ?? 0)) }}
        >
          {label(roundEstimate(range[1], 'up'), 'up')}
        </span>
      )}
    </>
  );
}

/**
 * The parts come first and add up to the total below them. Each part is rounded from the rounded totals, so the
 * dollars shown always add up.
 */
function Tooltip({ point, left, upward, why }) {
  const estimate = (value, way) => shortDollars(roundEstimate(value, way));
  const { coming, was, ...bar } = barParts(point);
  const [total, agents] = [point.total, bar.agents].map(Math.round);
  const shown = Math.round(bar.agents + bar.people);
  const parts = [
    ['Agents', dollars(agents)],
    ['People', dollars(shown - agents)],
    ...(coming ? [['Planned changes', signedDollars(total - shown)]] : []),
  ];
  const others = [];
  if (was != null) others.push(['Before planned changes', dollars(was)]);
  if (point.budget) others.push(['Budget', dollars(point.budget)]);
  if (point.range)
    others.push(
      upward
        ? ['High estimate', estimate(point.range[1], 'up')]
        : [
            'Estimated range',
            `${estimate(point.range[0], 'down')} to ${estimate(point.range[1], 'up')}`,
          ],
    );
  const row = ([name, value], className) => (
    <div key={name} className={className}>
      <span>{name}</span>
      <span>{value}</span>
    </div>
  );
  return (
    <>
      <span className="hover-line" style={{ left: `${left}%` }} />
      <div className={`tooltip num ${left > 50 ? 'to-left' : ''}`} style={{ left: `${left}%` }}>
        <b>{point.label}</b>
        {parts.map((part) => row(part))}
        {row([point.type, dollars(total)], 'tooltip-total')}
        {others.map((other, i) => row(other, i ? '' : 'tooltip-after'))}
        {why && (
          <div className="tooltip-why">
            {row(
              [
                `${why.change >= 0 ? 'Up' : 'Down'} from ${monthName(point.month - 1)}`,
                signedDollars(why.change),
              ],
              'tooltip-change',
            )}
            {[
              ['From your past usage', why.history],
              ['Your changes', why.yours],
            ]
              .filter(([, { total }]) => Math.abs(total) >= 0.5)
              .map(([title, { total, reasons }]) => (
                <div key={title} className="tooltip-group">
                  {row([title, signedDollars(total)], 'tooltip-group-head')}
                  {reasons.map(({ label, amount }) =>
                    row([label, signedDollars(amount)], 'tooltip-reason'),
                  )}
                </div>
              ))}
          </div>
        )}
      </div>
    </>
  );
}

function AxisLabels({ ticks }) {
  return (
    <div className="month-labels" aria-hidden="true">
      {ticks.map(({ name, label, year }, i) => (
        <span key={name} style={{ left: `${((i + 0.5) / ticks.length) * 100}%` }}>
          {label}
          {year && <small>{year}</small>}
        </span>
      ))}
    </div>
  );
}

/** "Starting in April 2027: Customer outreach, a new agent. Sales: 100 people added by June." */
const startText = (starts, month) =>
  `Starting in ${monthLabel(month)}: ${starts.map(({ type, change }) => `${type}, ${change}`).join('. ')}.`;
