// Turns a forecast into a budget, records its approval, and hands it to spend limits. The page explains the
// difference first: a forecast is what someone expects to spend, and a budget is what they ask for.
import { budgetSum, difference, overBy, rangeParts } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { useMemo, useState } from 'react';
import { count, dollars, roundEstimate, signedDollars } from '../../lib/format.js';
import { sum } from '../../lib/math.js';
import { largestVariances, spendInMonth, varianceDetail } from '../../model/actuals.js';
import { changeBudget, limitsByPart } from '../../model/budgets.js';
import { budgetChoices, closestChoice } from '../../model/range.js';
import { monthLabel, periodMonths, rangeLabel, todayFor } from '../../model/time.js';
import { trackBudget } from '../../model/tracking.js';
import ApprovedMessage from '../budget/ApprovedMessage.jsx';
import BudgetPicture from '../budget/BudgetPicture.jsx';
import BudgetStatus from '../budget/BudgetStatus.jsx';
import BudgetTable from '../budget/BudgetTable.jsx';
import Drivers, { atLevel, growthParts } from '../forecast/Drivers.jsx';
import { growthDrivers } from '../../model/drivers.js';
import BufferCheck from '../budget/BufferCheck.jsx';
import { NumberField, Slider } from '../shared/ui.jsx';

export default function BudgetPage({
  company,
  active,
  view,
  budget,
  updateActive,
  onLimits,
  onPlanBusy,
  onTab,
}) {
  const onForecast = () => onTab('forecast');
  const isDraft = active.status === 'draft';
  const { range, weights } = view;
  const change = (what) => updateActive({ draft: changeBudget(active.draft, budget, what) });
  const [from, to] = periodMonths(active.period);
  const isSamePeriod = budget.from === from && budget.to === to;
  const hasMoved =
    !active.isPast && isSamePeriod && Math.abs(range.estimate - budget.forecast) >= 0.5;
  // Only an approved budget has something to compare: actual spend, or a forecast that has changed.
  const compared = useMemo(() => {
    if (isDraft || !active.budget) return null;
    const { budget, carries } = active;
    const tracked = trackBudget({ company, budget, result: view.result, carries });
    return tracked.hasStarted || hasMoved ? tracked : null;
  }, [company, active.budget, active.carries, view.result, isDraft, hasMoved]);
  const variances = company.isNew || active.isPast ? null : largestVariances(company);
  const drivers = useMemo(
    () => (isDraft ? growthDrivers(company, active.plan, view.result, weights) : null),
    [company, active.plan, view.result, weights, isDraft],
  );
  return (
    <>
      {active.isNews && !active.limitsSetOn && (
        <ApprovedMessage
          {...{ company, active, onLimits }}
          onDismiss={() => updateActive({ isNews: false })}
        />
      )}
      <section className="card" aria-label="Budget">
        <h2>
          Budget <span className="muted">{rangeLabel(budget.from, budget.to)}</span>
        </h2>
        <p className="big num">
          <Calc of={budgetSum(budget)}>{dollars(budget.amount)}</Calc>
        </p>
        <p className="budget-story">
          <b>
            The forecast is what you expect to spend. The budget is what{' '}
            {active.status === 'approved' ? 'was approved' : 'you ask to have approved'}.
          </b>{' '}
          {budget.amount < budget.forecast
            ? 'This budget is less than the forecast, so it doesn’t cover the spend you expect. The difference is the shortfall. See below for who could run short.'
            : 'The difference is the buffer: room for spend that’s higher than expected, such as a busy month or a new agent that catches on.'}
        </p>
        {budget.to > budget.from && !active.isPast && (
          <p className="budget-story">
            Quiet months can make up for busy ones in the total. Spend limits still apply each
            month, so plan for busy months ahead of time.{' '}
            <button type="button" className="link" onClick={onPlanBusy}>
              Plan a busy month
            </button>
          </p>
        )}
        <BudgetPicture
          budget={budget}
          approved={isDraft ? null : active.budget}
          most={isDraft ? budgetChoices(range).at(-1)?.amount : null}
          isOriginal={!isDraft && hasMoved}
        />
        <WhoseBuffer {...{ company, budget, variances }} />
        {isDraft ? (
          <div className="buffer-columns">
            <Buffer
              {...{ budget, range }}
              onAmount={(amount) => change({ amount })}
              onChoose={({ share, amount }) =>
                updateActive({
                  confidence: share,
                  // Edits to its months or groups stay.
                  draft:
                    active.draft?.split || active.draft?.monthly
                      ? changeBudget(active.draft, budget, { amount })
                      : null,
                })
              }
            />
            <BufferCheck
              {...{ company, range, weights, budget }}
              plan={active.plan}
              amount={budget.amount}
            />
          </div>
        ) : (
          compared && (
            <p className="num">
              {compared.hasStarted ? (
                <>
                  With actual spend through {monthLabel(company.lastActual)} and the latest forecast
                  after that, {rangeLabel(budget.from, budget.to)} is heading{' '}
                  <b>
                    <Calc
                      of={difference(
                        'Actual and forecast',
                        compared.total,
                        'Budget',
                        budget.amount,
                      )}
                    >
                      {dollars(Math.abs(compared.total - budget.amount))}{' '}
                      {compared.total > budget.amount ? 'over' : 'under'} budget
                    </Calc>
                  </b>
                  .
                </>
              ) : (
                <>
                  The forecast has changed since this budget was approved. It’s now{' '}
                  <b>
                    <Calc of={difference('Forecast', range.estimate, 'Budget', budget.amount)}>
                      {dollars(Math.abs(range.estimate - budget.amount))}{' '}
                      {range.estimate > budget.amount ? 'over' : 'under'} budget
                    </Calc>
                  </b>
                  .
                </>
              )}{' '}
              <button type="button" className="link" onClick={() => onTab('track')}>
                See how it’s tracking
              </button>
            </p>
          )
        )}
        {isDraft && drivers ? (
          <details className="assumptions">
            <summary>Forecast assumptions</summary>
            <p className="muted small">
              {dollars(drivers.baseline)} for {atLevel(drivers)}, then what’s{' '}
              {drivers.total < -0.5 ? 'changing spend' : 'driving growth'}.{' '}
              <button type="button" className="link" onClick={onForecast}>
                Change these on the Forecast tab
              </button>
            </p>
            <Drivers
              company={company}
              plan={active.plan}
              drivers={drivers}
              readOnly
              title="Growth"
            />
            <div className="assumptions-total">
              <b>Forecast</b>
              <b>
                <Calc of={growthParts(drivers)}>{dollars(drivers.baseline + drivers.total)}</Calc>
              </b>
            </div>
          </details>
        ) : (
          !company.isNew &&
          budget.changes.length > 0 && (
            <Inputs company={company} budget={budget} usage={monthLabel(company.lastActual)} />
          )
        )}
      </section>
      <BudgetStatus
        {...{ company, active, updateActive, onLimits }}
        today={todayFor(company)}
        draft={budget}
      />
      <BudgetTable
        key={`${active.id} ${active.status}`}
        budget={budget}
        limits={limitsByPart(budget)}
        variances={variances}
        overageOf={(name) => overage(company, name)}
        onPart={isDraft ? (name, value) => change({ name, value }) : null}
        onMonth={isDraft ? (month, value) => change({ month, value }) : null}
        onReset={
          isDraft && (active.draft?.split || active.draft?.monthly)
            ? () => updateActive({ draft: null })
            : null
        }
        onOwner={
          isDraft
            ? (name, owner) => updateActive({ owners: { ...active.owners, [name]: owner } })
            : null
        }
      />
    </>
  );
}

/** The month a group or agent went furthest over its forecast. */
function overage(company, name) {
  const found = varianceDetail(company, name);
  if (!found) return null;
  const { share, when, actual, forecast } = found;
  const result = `${Math.round(share * 100)}% ${share < 0 ? 'under' : 'over'}`;
  return overBy(`${when} spend`, actual, `${when} forecast`, forecast, result);
}

/** Says so when most of the buffer is for one agent, because it's both large and hard to predict. */
function WhoseBuffer({ company, budget: { parts, split, amount, forecast }, variances }) {
  const buffer = amount - forecast;
  const part = parts.find(({ name, forecast: own }) => split[name] - own > buffer / 2);
  if (!variances?.[part?.name] || buffer <= 0) return null;
  return (
    <p>
      Most of the buffer is for {part.name}, because it’s a large cost that’s hard to predict. In
      one recent month, it spent{' '}
      <Calc of={overage(company, part.name)}>
        {count(Math.round(variances[part.name] * 100))}% more
      </Calc>{' '}
      than expected.
    </p>
  );
}

/** What the forecast is made of: the same months at the latest actual level, then everything that changes it. */
function Inputs({ company, budget: { changes, forecast, madeAfter, from, to }, usage }) {
  const month = madeAfter == null ? company.lastActual : madeAfter - 12;
  const months = to - from + 1;
  const latest = spendInMonth(company.past[month + 12]);
  const other = forecast - latest * months - sum(changes.map(({ effect }) => effect));
  const label = madeAfter == null ? usage : monthLabel(month);
  return (
    <details className="included num">
      <summary>Forecast assumptions</summary>
      <div>
        <span>Baseline: {label} spend for each month</span>
        <span>
          <Calc
            of={{
              lines: [
                { label: `${label} spend`, value: latest },
                { label: 'Months', value: count(months) },
              ],
              label: 'Spend × months',
              result: dollars(latest * months),
            }}
          >
            {dollars(latest * months)}
          </Calc>
        </span>
      </div>
      {[
        ...changes,
        ...(Math.abs(other) >= 1
          ? [{ title: `Agents: forecast cost per run instead of ${label}’s`, effect: other }]
          : []),
      ].map(({ title, effect }) => (
        <div key={title}>
          <span>{title}</span>
          <span>
            <Calc
              of={{
                lines: [],
                note: 'How much the forecast changed when this was added. Changes are added in order, so together they equal the forecast.',
              }}
            >
              {signedDollars(effect)}
            </Calc>
          </span>
        </div>
      ))}
      <div>
        <b>Forecast</b>
        <b>{dollars(forecast)}</b>
      </div>
    </details>
  );
}

/** How much to add to the forecast: a slider with the recommended amount marked, or an exact budget. */
function Buffer({ budget, range, onChoose, onAmount }) {
  const [isTyping, setTyping] = useState(false);
  const choices = budgetChoices(range);
  const most = choices.length - 1;
  const recommended = choices.indexOf(closestChoice(choices));
  const { amount, forecast } = budget;
  const nearest = choices.reduce(
    (best, choice, i) =>
      Math.abs(choice.amount - amount) < Math.abs(choices[best].amount - amount) ? i : best,
    0,
  );
  // With no forecast, there's nothing for the budget to be a percentage of.
  const isZero = forecast < 0.5;
  const share = isZero ? 0 : Math.round((amount / forecast - 1) * 100);
  const text = isZero
    ? amount < 0.5
      ? 'No spend is forecast, so there’s no budget yet.'
      : 'No spend is forecast, so all of this is set aside in case plans change.'
    : share < 0
      ? `This budget is ${count(-share)}% less than the forecast.`
      : share === 0
        ? 'With no buffer, any extra spend goes over budget.'
        : share >= 100
          ? `This budget is about ${count(Math.round((amount / forecast) * 10) / 10)} times the forecast.`
          : `Covers spend up to ${count(share)}% over the forecast.`;
  const shareText = text.match(/\d[\d.,]*%?/)?.[0];
  const [before, after] = shareText ? text.split(shareText) : [text];
  const isRecommended = choices[recommended]?.amount === amount;
  return (
    <div className="buffer-choice num">
      <h3>How much buffer do you want?</h3>
      <p className="muted">This sets the budget and the chart above, and the breakdown below.</p>
      {range.tests?.length > 0 && (
        <p className="muted">
          The forecast’s high estimate is{' '}
          <Calc of={() => rangeParts(range)}>{dollars(roundEstimate(range.high, 'up'))}</Calc>, if
          spend runs as far over as the worst past forecast. Choose how much of that to cover.
        </p>
      )}
      {most > 0 && (
        <>
          <Slider
            label="Buffer"
            text={`${dollars(Math.max(0, amount - forecast))}. ${text}`}
            value={nearest}
            today={recommended}
            max={most}
            onChange={(i) => onChoose(choices[i])}
          />
          <div className="buffer-ends" aria-hidden="true">
            <span>Smaller</span>
            <span style={{ left: `calc(9px + (100% - 18px) * ${recommended / most})` }}>
              Recommended
            </span>
            <span>Larger</span>
          </div>
        </>
      )}
      <p aria-live="polite">
        {before}
        {shareText && (
          <Calc
            of={
              share >= 100
                ? {
                    lines: [
                      { label: 'Budget', value: amount },
                      { label: 'Forecast', value: forecast },
                    ],
                    label: 'Budget ÷ forecast',
                    result: shareText,
                  }
                : overBy('Budget', amount, 'Forecast', forecast, shareText)
            }
          >
            {shareText}
          </Calc>
        )}
        {after}{' '}
        {isRecommended &&
          !isZero &&
          range.isUntested &&
          'The high estimate is recommended until there’s usage of your own.'}
        {range.tests.length > 0 && most > 0 && (
          <span className="block">
            The recommendation comes from the past tests below. They show past results, not a
            promise.
          </span>
        )}
      </p>
      {isTyping ? (
        <label className="stacked level-exact">
          Total budget
          <NumberField
            waitUntilDone
            value={amount}
            format={dollars}
            onChange={(value) => onAmount(Math.round(value))}
          />
          <small>
            {amount < forecast
              ? `Your forecast is ${dollars(forecast)}, so this leaves a shortfall of ${dollars(forecast - amount)}.`
              : `Include your ${dollars(forecast)} forecast. Anything above it is your buffer.`}
          </small>
        </label>
      ) : (
        <button type="button" className="link" onClick={() => setTyping(true)}>
          Enter an exact budget
        </button>
      )}
      {choices.length > 0 && !isRecommended && (
        <button
          type="button"
          className="link buffer-reset"
          onClick={() => {
            setTyping(false);
            onChoose(choices[recommended]);
          }}
        >
          Reset to {dollars(choices[recommended].amount)}
        </button>
      )}
    </div>
  );
}
