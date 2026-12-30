// Where this page is in Claude, and the way back to the list. In Claude, it would sit in the menu it's named for.
export default function Path({ isSettings, name, onHome }) {
  if (isSettings)
    return (
      <nav className="path" aria-label="Location">
        <span>Organization settings</span>
        <span aria-current="page">Usage</span>
      </nav>
    );
  return (
    <nav className="path" aria-label="Location">
      <span>Analytics</span>
      {name ? (
        <>
          <button type="button" className="back" onClick={onHome}>
            Spend forecasts
          </button>
          <span aria-current="page">{name}</span>
        </>
      ) : (
        <span aria-current="page">Spend forecasts</span>
      )}
    </nav>
  );
}
