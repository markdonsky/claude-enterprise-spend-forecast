// How much usage grows each month: a slider from no growth to twice the recent trend, with the recent trend in the
// middle. People and agents use the same one. Someone with their own rate can enter it instead.
import { useState } from 'react';
import { growth } from '../../model/explain.js';
import Calc from '../shared/Calc.jsx';
import { GROWTH_STEPS, TREND_STEP, growthRate, setGrowth, setRate } from '../../model/growth.js';
import { agentsTrendRecord, trendsRecord } from '../../model/records.js';
import { GrowthField, percent } from '../shared/Choose.jsx';
import { Slider } from '../shared/ui.jsx';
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
  const isCustom = level < 0;
  const current = growthRate(company, plan, kind);
  const distance = rates.map((rate) => Math.abs(rate - current));
  const nearest = isCustom ? distance.indexOf(Math.min(...distance)) : level;
  const [isTyping, setTyping] = useState(isCustom);
  const step = GROWTH_STEPS[level];
  const text = isCustom
    ? `Your own rate: ${percent(current)} per month.`
    : `${step.name}: ${percent(rates[level])} per month. ${step.note}`;
  const trends = kind === 'people' ? trendsRecord(company) : agentsTrendRecord(company);
  return (
    <div className="level-slider growth-slider" role="group" aria-label={label}>
      <p className="growth-label">{label}</p>
      <Slider
        label={label}
        text={text}
        value={nearest}
        today={TREND_STEP}
        max={GROWTH_STEPS.length - 1}
        onChange={(next) => {
          setTyping(false);
          onPlan(at(GROWTH_STEPS[next].share));
        }}
      />
      <div className="level-names" aria-hidden="true">
        <span>{GROWTH_STEPS[0].name}</span>
        <span>{GROWTH_STEPS[TREND_STEP].name}</span>
        <span>{GROWTH_STEPS.at(-1).name}</span>
      </div>
      <p className="level-text" aria-live="polite">
        {isCustom ? (
          text
        ) : (
          <>
            <b>{step.name}:</b>{' '}
            <Calc
              of={() => growth(company, at(step.share), kind, `${percent(rates[level])} per month`)}
            >
              {percent(rates[level])} per month
            </Calc>
            . <span className="muted">{step.note}</span>
          </>
        )}
      </p>
      {isTyping || isCustom ? (
        <div className="custom-fields">
          <GrowthField value={current} onChange={(rate) => onPlan(setRate(plan, kind, rate))} />
        </div>
      ) : (
        <button type="button" className="link" onClick={() => setTyping(true)}>
          Enter your own rate
        </button>
      )}
      {level !== TREND_STEP && (
        <button
          type="button"
          className="link"
          onClick={() => {
            setTyping(false);
            onPlan(at(1));
          }}
        >
          Reset to recent trend
        </button>
      )}
      <SourceNote kind="actual" text={basis(trends.range)} />
      {kind === 'people' ? <TrendData {...trends} /> : <AgentTrendData {...trends} />}
    </div>
  );
}
