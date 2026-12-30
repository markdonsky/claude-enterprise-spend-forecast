// A chart with a Copy button at its top right, which puts a picture of the chart on the clipboard to paste
// elsewhere. The page's Export menu still copies or downloads the whole page.
import { useRef, useState } from 'react';
import { copyChart } from '../../lib/chartImage.js';

const LABELS = { copied: 'Copied', downloaded: 'Downloaded', failed: 'Couldn’t copy' };

export default function CopyChart({ name, className = '', children }) {
  const box = useRef(null);
  const [done, setDone] = useState(null);
  const copy = async () => {
    let result;
    try {
      result = await copyChart(box.current, name);
    } catch {
      result = 'failed';
    }
    setDone(result);
    setTimeout(() => setDone(null), 1800);
  };
  return (
    <div className={`copy-chart ${className}`} ref={box}>
      <button
        type="button"
        className="copy-chart-button"
        data-no-copy
        aria-label={`Copy the ${name} chart as an image`}
        title="Copy chart as an image"
        onClick={copy}
      >
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <rect
            x="5"
            y="5"
            width="9"
            height="9"
            rx="1.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M11 3.5V3a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          />
        </svg>
        <span>{LABELS[done] ?? 'Copy'}</span>
      </button>
      {children}
    </div>
  );
}
