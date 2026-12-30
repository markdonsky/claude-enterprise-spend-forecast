import { growth } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { growthRate, setGrowth, setRate } from '../../model/growth.js';
import { trendsRecord } from '../../model/records.js';
import { ChooseOrEnter, GrowthField, percent } from '../shared/Choose.jsx';
import { SourceNote, TrendData } from '../shared/Source.jsx';

const ABOUT = {
  people: {
    label: 'How much will usage per person grow each month?',
    basis: (range) =>
      `The recent trend is based on how much people used Claude, and which models they used, from ${range}.`,
  },
  agents: {
    label: 'How much will agent usage grow each month?',
    basis: (range) =>
      `The recent trend is based on how much work each agent did from ${range}. New agents are separate.`,
  },
};

/** The recent trend, no growth, or someone's own rate. */
export default function Trend({ company, plan, kind, onPlan }) {
  const usual = growthRate(company, setGrowth(plan, kind, 1), kind);
  const trends = trendsRecord(company);
  const { label, basis } = ABOUT[kind];
  return (
    <ChooseOrEnter
      label={label}
      options={[
        {
          id: 1,
          title: (
            <Calc
              quiet
              of={() =>
                growth(company, setGrowth(plan, kind, 1), kind, `${percent(usual)} per month`)
              }
            >
              Recent trend: {percent(usual)}
            </Calc>
          ),
        },
        { id: 0, title: 'No growth: 0%' },
      ]}
      value={plan.rates?.[kind] ? 'custom' : plan.growth[kind]}
      onChange={(id) => onPlan(setGrowth(plan, kind, Number(id)))}
      resetLabel="Reset to recent trend"
      fields={
        <GrowthField
          value={growthRate(company, plan, kind)}
          onChange={(rate) => onPlan(setRate(plan, kind, rate))}
        />
      }
    >
      <SourceNote kind="actual" text={basis(trends.range)} />
      <TrendData {...trends} />
    </ChooseOrEnter>
  );
}
