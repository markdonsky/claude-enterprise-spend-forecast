// A slider from no growth to much faster, with the recent trend in the middle. Usage per person, agents' usage, and
// one agent's work all use it. Someone with their own number can enter it instead, and reset to the recent trend.
import { useState } from 'react';
import { GROWTH_STEPS, TREND_STEP } from '../../model/growth.js';
import { Slider } from './ui.jsx';

/**
 * `amounts` has what each step gives, as text, and `parts` how it's worked out. `level` is the step chosen, or -1
 * when someone entered their own, and `nearest` is the step closest to it.
 */
export default function GrowthSlider({
  label,
  amounts,
  level,
  nearest,
  own,
  fields,
  onStep,
  onReset,
  children,
}) {
  const isCustom = level < 0;
  const [isTyping, setTyping] = useState(isCustom);
  const step = GROWTH_STEPS[level];
  const text = isCustom ? own : `${step.name}: ${amounts[level].text}. ${step.note}`;
  return (
    <div className="level-slider growth-slider" role="group" aria-label={label}>
      <p className="growth-label">{label}</p>
      <Slider
        label={label}
        text={text}
        value={isCustom ? nearest : level}
        today={TREND_STEP}
        max={GROWTH_STEPS.length - 1}
        onChange={(next) => {
          setTyping(false);
          onStep(next);
        }}
      />
      <div className="level-names" aria-hidden="true">
        <span>{GROWTH_STEPS[0].name}</span>
        <span>{GROWTH_STEPS[TREND_STEP].name}</span>
        <span>{GROWTH_STEPS.at(-1).name}</span>
      </div>
      <p className="level-text" aria-live="polite">
        {isCustom ? (
          own
        ) : (
          <>
            <b>{step.name}:</b> {amounts[level].shown}. <span className="muted">{step.note}</span>
          </>
        )}
      </p>
      {isTyping || isCustom ? (
        <div className="custom-fields">{fields}</div>
      ) : (
        <button type="button" className="link" onClick={() => setTyping(true)}>
          Enter your own
        </button>
      )}
      {level !== TREND_STEP && (
        <button
          type="button"
          className="link"
          onClick={() => {
            setTyping(false);
            onReset();
          }}
        >
          Reset to recent trend
        </button>
      )}
      {children}
    </div>
  );
}
