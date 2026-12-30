import { useState } from 'react';

const SEARCH_ABOVE = 10;

function GroupChecklist({ groupNames, chosen, onChange }) {
  const [search, setSearch] = useState('');
  const shown = groupNames.filter((name) =>
    name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const toggle = (name) =>
    onChange(chosen.includes(name) ? chosen.filter((item) => item !== name) : [...chosen, name]);
  const allShown = shown.every((name) => chosen.includes(name));
  return (
    <div className="checklist">
      {groupNames.length > SEARCH_ABOVE && (
        <input
          type="text"
          placeholder="Search groups"
          aria-label="Search groups"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}
      <div className="options">
        {shown.map((name) => (
          <label key={name}>
            <input type="checkbox" checked={chosen.includes(name)} onChange={() => toggle(name)} />
            {name}
          </label>
        ))}
        {!shown.length && <p className="muted">No matching groups</p>}
      </div>
      <div className="row">
        <small>{chosen.length} selected</small>
        <button
          type="button"
          className="link"
          onClick={() =>
            onChange(
              allShown
                ? chosen.filter((name) => !shown.includes(name))
                : [...new Set([...chosen, ...shown])],
            )
          }
        >
          {allShown ? 'Clear all' : 'Select all'}
        </button>
      </div>
    </div>
  );
}

/** What a forecast covers: null for everyone, or some groups. */
export default function Scope({ groupNames, scope, onChange }) {
  return (
    <>
      <label className="stacked">
        Forecast for
        <select
          value={scope ? 'some' : 'all'}
          onChange={(event) => onChange(event.target.value === 'some' ? [] : null)}
        >
          <option value="all">Entire organization</option>
          <option value="some">Specific groups</option>
        </select>
      </label>
      {scope && (
        <GroupChecklist
          groupNames={groupNames}
          chosen={scope}
          onChange={(chosen) => onChange(groupNames.filter((name) => chosen.includes(name)))}
        />
      )}
    </>
  );
}
