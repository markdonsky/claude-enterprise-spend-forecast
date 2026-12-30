// Keeps the prototype's forecasts in this browser, so closing the page doesn't lose them. Some places don't
// allow it. There, changes last until the page closes, and the page says so.
const KEY = 'spend-forecast';

export const canStore = (() => {
  try {
    localStorage.setItem(`${KEY}-test`, '1');
    localStorage.removeItem(`${KEY}-test`);
    return true;
  } catch {
    return false;
  }
})();

export function readStored() {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function store(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Nothing to do. The page still works without it.
  }
}

export function clearStored() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}
