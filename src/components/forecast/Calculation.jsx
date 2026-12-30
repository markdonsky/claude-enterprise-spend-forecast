import { newModelParts, overBy, testActual, testForecast } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { BENCHMARKS } from '../../data/benchmarks.js';
import { dollars, missPercent, plural } from '../../lib/format.js';
import { pastTests } from '../../model/actuals.js';
import { MONTH_NAMES } from '../../model/time.js';

const monthsText = (months) => {
  const names = [months[0], months.at(-1)].map((month) => MONTH_NAMES[month % 12]);
  return names[0] === names[1] ? names[0] : `${names[0]} to ${names[1]}`;
};

/** Where the budget comes from: the forecast this page would have made in the past, and what was spent. */
export default function Calculation({ company, range, parts }) {
  if (range.isUntested) return <UntestedCalculation {...{ range, parts }} />;
  const { tests } = range;
  return (
    <section className="card num" aria-label="How it’s calculated">
      <h2>How it’s calculated</h2>
      <ol className="steps">
        <li>
          <b>Forecast:</b> Continues recent trends in usage per person, agent usage, and new agents,
          at recent average costs. The number of people stays the same unless you change it. Total:{' '}
          <Calc of={parts}>{dollars(range.estimate)}</Calc>.
        </li>
        {tests.length > 0 ? (
          <li>
            <b>Accuracy:</b> Past forecasts are recreated using only the data available at the time,
            then compared with actual spend. The results set the high estimate and how likely a
            budget is to cover your spend. Each one uses the actual number of people.
          </li>
        ) : (
          <li>
            <b>High estimate:</b> Spend has usually been higher than past forecasts, especially for
            later months. The high estimate allows for the same difference. There isn’t enough
            history to show how likely a budget is to cover your spend.
          </li>
        )}
        {range.added > 0 && (
          <li>
            <b>Model changes:</b> The cost of an agent on a new model is estimated from list prices,
            so the high estimate includes another{' '}
            <Calc of={newModelParts(range)}>{dollars(range.added)}</Calc> until there’s an actual
            cost.
          </li>
        )}
      </ol>
      {tests.length > 0 && <PastForecasts {...{ company, tests }} />}
    </section>
  );
}

const GOAL = 0.15;
const isClose = ({ miss }) => Math.abs(miss) <= GOAL;
/** How far actual spend was from a forecast, such as "29% over". */
const missText = ({ miss }) => {
  const text = `${missPercent(miss)} ${miss < 0 ? 'under' : 'over'}`;
  return text[0].toUpperCase() + text.slice(1);
};

/** Past forecasts made as far ahead as this one, next to ones made just before the same months. */
function PastForecasts({ company, tests }) {
  const { madeAfter, months } = tests[0];
  const early = months[0] - madeAfter - 1;
  const justBefore = pastTests(company, 1, months.length);
  const rows = tests.map((test) => ({
    test,
    late: justBefore.find((other) => other.months[0] === test.months[0]),
  }));
  const forecastCell = (test) => (
    <td>
      <Calc of={() => testForecast(company, test)}>{dollars(test.forecast)}</Calc>
      <small>
        <Calc of={overBy('Actual spend', test.actual, 'Forecast', test.forecast, missText(test))}>
          {missText(test)}
        </Calc>
      </small>
    </td>
  );
  return (
    <>
      <div className="table-scroll">
        <table className="accuracy">
          <thead>
            <tr>
              <th>Period</th>
              <th>Actual spend</th>
              {early > 0 && <th>Forecast {plural(early, 'month')} before</th>}
              <th>Forecast just before</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ test, late }) => (
              <tr key={test.madeAfter}>
                <td>{monthsText(test.months)}</td>
                <td>
                  <Calc of={() => testActual(company, test)}>{dollars(test.actual)}</Calc>
                </td>
                {early > 0 && forecastCell(test)}
                {forecastCell(late)}
              </tr>
            ))}
            <tr>
              <th scope="row">Within {GOAL * 100}%</th>
              <td />
              {early > 0 && (
                <td>
                  {tests.filter(isClose).length} of {tests.length}
                </td>
              )}
              <td>
                {rows.filter(({ late }) => isClose(late)).length} of {rows.length}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="muted">
        Percentages show how far actual spend was over or under each forecast.
        {early > 0 &&
          ' A forecast made earlier is less certain, which is one reason to add a buffer.'}
      </p>
    </>
  );
}

/** On day one there's no past to learn from, so this says where each number came from instead. */
function UntestedCalculation({ range, parts }) {
  const everyday = BENCHMARKS['People who don’t use Claude Code'];
  const developers = BENCHMARKS['Developers who use Claude Code'];
  return (
    <section className="card num" aria-label="How it’s calculated">
      <h2>How it’s calculated</h2>
      <ol className="steps">
        <li>
          <b>Forecast:</b> The people and agents you entered, at the costs shown, plus $20 per seat
          per month. Total: <Calc of={parts}>{dollars(range.estimate)}</Calc>.
        </li>
        <li>
          <b>Usage per person:</b> The level you chose, from light to heavy, or an amount you
          entered. Typical is {dollars(developers.perUser)} a month for developers, the middle of
          the range in{' '}
          <a href={developers.link} target="_blank" rel="noreferrer">
            {developers.source}
          </a>
          , and {dollars(everyday.perUser)} for everyone else, from July 2026 planning estimates
          reported by{' '}
          <a href={everyday.link} target="_blank" rel="noreferrer">
            {everyday.source}
          </a>
          . Agent costs are estimates until your agents have run.
        </li>
        <li>
          <b>Range:</b> Usage per person could be 25% higher or lower, which matches Anthropic’s
          range for developers. Each agent’s cost could be 45% higher or lower, which is the typical
          difference between a benchmark and a team’s own cost. The range assumes they don’t all
          differ in the same direction. It doesn’t cover changes to the number of people or how much
          agents do. After a few months, it uses your own history instead.
        </li>
      </ol>
    </section>
  );
}
