import { useState } from 'react';
import { limitRate } from '../../model/growth.js';
import { NumberField } from './ui.jsx';

const MANY = 7; // with more options than this, a menu is easier than a row of buttons
/** One question, with its answers as buttons, or as a menu when there are many. */
export function Choose({ label, options, value, onChange, children }) {
  return (
    <div className="choose" role="group" aria-label={label}>
      <p aria-hidden="true">{label}</p>
      {options.length > MANY ? (
        <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map(({ id, title }) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      ) : (
        <div className={options.length === 2 ? 'choices either' : 'choices'}>
          {options.map(({ id, title }) => (
            <button
              key={id}
              type="button"
              aria-pressed={String(id) === String(value)}
              onClick={() => onChange(id)}
            >
              {title}
            </button>
          ))}
        </div>
      )}
      {children}
    </div>
  );
}
/**
 * The same question, with "Custom" as the last answer. Its fields appear when someone selects it, with a way back to
 * the first answer. `value` isn't one of the answers when someone has already entered their own.
 */
export function ChooseOrEnter({
  options,
  value,
  onChange,
  resetLabel,
  fields,
  children,
  ...props
}) {
  const [isOpen, setOpen] = useState(false);
  const isCustom = isOpen || !options.some(({ id }) => String(id) === String(value));
  const choose = (id) => {
    setOpen(id === 'custom');
    if (id !== 'custom') onChange(id);
  };
  return (
    <Choose
      {...props}
      options={[...options, { id: 'custom', title: 'Custom' }]}
      value={isCustom ? 'custom' : value}
      onChange={choose}
    >
      {isCustom && (
        <div className="custom-fields">
          {fields}
          <button type="button" className="link" onClick={() => choose(options[0].id)}>
            {resetLabel}
          </button>
        </div>
      )}
      {children}
    </Choose>
  );
}

export const Exact = ({ label, title, ...props }) => (
  <label className="exact">
    {title}
    <NumberField aria-label={label} waitUntilDone {...props} />
  </label>
);

export const percent = (value) =>
  `${value < -0.0005 ? '-' : ''}${Number((Math.abs(value) * 100).toFixed(1)).toLocaleString('en-US')}%`;

/** Says so when a growth rate isn't what someone typed, or is unusually high. */
export function RateNote({ rate, isTooHigh }) {
  if (isTooHigh)
    return (
      <p className="field-note" role="status">
        {rate < 0
          ? 'Usage can’t fall more than 100% per month, so this uses -100%.'
          : 'This can’t be more than 1,000% per month, so it uses 1,000%.'}
      </p>
    );
  if (!(rate > 1)) return null;
  return (
    <p className="muted" role="status">
      Usage would more than double every month.
    </p>
  );
}

/** Growth a month. It says so if someone enters more than it can use. */
export function GrowthField({ title = 'Growth per month', value, onChange, ...props }) {
  const [isTooHigh, setTooHigh] = useState(false); // or too low
  return (
    <>
      <Exact
        title={title}
        label="Growth, percent per month"
        signed
        value={value}
        format={(rate) => (rate == null ? '' : percent(rate))}
        onChange={(entered) => {
          setTooHigh(limitRate(entered / 100) !== entered / 100);
          onChange(limitRate(entered / 100));
        }}
        {...props}
      />
      <RateNote rate={value} {...{ isTooHigh }} />
    </>
  );
}
