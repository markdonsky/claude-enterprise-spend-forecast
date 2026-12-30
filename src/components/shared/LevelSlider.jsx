import { useState } from 'react';
import { TYPICAL } from '../../data/levels.js';
import { NumberField, Slider } from './ui.jsx';

/**
 * Nobody knows the number on day one, so this asks which description fits, from light to heavy, and works the
 * number out. `levels` is [amount, description]. Someone with their own estimate can enter it instead.
 */
export default function LevelSlider({ label, levels, value, exact, format, onChange, children }) {
  const amounts = levels.map(([amount]) => amount);
  const level = amounts.indexOf(value);
  const isCustom = level < 0;
  const [isTyping, setTyping] = useState(isCustom);
  const distance = amounts.map((amount) => Math.abs(amount - value));
  const nearest = isCustom ? distance.indexOf(Math.min(...distance)) : level;
  const text = isCustom ? 'Your own estimate.' : levels[level][1];
  return (
    <div className="level-slider">
      <Slider
        label={label}
        text={text}
        value={nearest}
        today={TYPICAL}
        max={levels.length - 1}
        onChange={(next) => onChange(amounts[next])}
      />
      <div className="level-names" aria-hidden="true">
        <span>Light</span>
        <span>Typical</span>
        <span>Heavy</span>
      </div>
      <div aria-live="polite">
        <p className="level-text">{text}</p>
        <p className="level-result">{children}</p>
      </div>
      {isTyping || isCustom ? (
        <label className="stacked level-exact">
          {exact}
          <NumberField waitUntilDone value={value} format={format} onChange={onChange} />
        </label>
      ) : (
        <button type="button" className="link" onClick={() => setTyping(true)}>
          Enter your own estimate
        </button>
      )}
      {level !== TYPICAL && (
        <button
          type="button"
          className="link level-reset"
          onClick={() => {
            setTyping(false);
            onChange(amounts[TYPICAL]);
          }}
        >
          Reset to typical
        </button>
      )}
    </div>
  );
}
