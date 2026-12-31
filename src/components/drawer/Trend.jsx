// How much usage grows each month, for people or for active agents, on the same slider.
import { growth } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { GROWTH_STEPS, growthRate, setGrowth, setRate } from '../../model/growth.js';
import { agentsTrendRecord, trendsRecord } from '../../model/records.js';
import { GrowthField, percent } from '../shared/Choose.jsx';
import GrowthSlider from '../shared/GrowthSlider.jsx';
import { AgentTrendData, SourceNote, TrendData } from '../shared/Source.jsx';

const ABOUT = {
  people: {
    label: 'How much will usage per person grow each month?',
    basis: (range) =>
      `The recent trend is based on how much people used Claude, and which models they used, from ${range}.`,
  },
  agents: {
    label: 'How much will active agents’ usage grow each month?',
    basis: (range) =>
      `The recent trend is based on how much work each active agent did from ${range}. New agents are planned separately.`,
  },
};

export default function Trend({ company, plan, kind, onPlan }) {
  const { label, basis } = ABOUT[kind];
  const at = (share) => setGrowth(plan, kind, share);
  const rates = GROWTH_STEPS.map(({ share }) => growthRate(company, at(share), kind));
  const isOwn = plan.rates?.[kind] != null;
  const level = isOwn ? -1 : GROWTH_STEPS.findIndex(({ share }) => share === plan.growth[kind]);
  const current = growthRate(company, plan, kind);
  const distance = rates.map((rate) => Math.abs(rate - current));
  const trends = kind === 'people' ? trendsRecord(company) : agentsTrendRecord(company);
  return (
    <GrowthSlider
      label={label}
      amounts={GROWTH_STEPS.map(({ share }, i) => ({
        text: `${percent(rates[i])} per month`,
        shown: (
          <Calc of={() => growth(company, at(share), kind, `${percent(rates[i])} per month`)}>
            {percent(rates[i])} per month
          </Calc>
        ),
      }))}
      level={level}
      nearest={distance.indexOf(Math.min(...distance))}
      own={`Your own rate: ${percent(current)} per month.`}
      fields={
        <GrowthField value={current} onChange={(rate) => onPlan(setRate(plan, kind, rate))} />
      }
      onStep={(i) => onPlan(at(GROWTH_STEPS[i].share))}
      onReset={() => onPlan(at(1))}
    >
      <SourceNote kind="actual" text={basis(trends.range)} />
      {kind === 'people' ? <TrendData {...trends} /> : <AgentTrendData {...trends} />}
    </GrowthSlider>
  );
}
