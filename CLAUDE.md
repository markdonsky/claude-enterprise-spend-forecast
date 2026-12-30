# Claude Enterprise Spend Forecast

A working prototype, built with React and Vite. README.md says what it does, and METHOD.md explains the math.

## Commands

- `npm start` runs it, `npm test` runs every test, `npm run build` writes one file to `dist/index.html`
- `npm run format` formats everything. Run it, and the tests, before each commit

## Where things are

- `src/model/`: the math. No React here. `forecast.js` makes a forecast, `budgets.js` a budget, `tracking.js` compares it with spend, and `explain.js` says how each number was worked out
- `src/data/`: the made-up organization, benchmarks, and their sources
- `src/components/pages/`: one file for each page. `shared/` has the pieces that several pages use
- `tests/`: the tests. They write `CASES.md`, at the top of the project, so don't edit it by hand

Months are numbers: 0 is January 2027, and -1 is December 2026. If saved data changes shape, raise `STATE_VERSION`, which clears what people have saved in their browser.

## Rules

- Ask before adding a feature or changing the design. Show options first for bigger changes
- Every calculated number gets a tooltip with its calculation: wrap it in `Calc`, with an explanation from `explain.js`
- Anything someone can override needs a way back to the original, such as “Reset to $4,288”
- Never invent a number without saying what it is. Benchmarks need a source, or are labeled as placeholders
- Never change the number of people unless the user does

## Wording

- Plain, short, and professional. Curly quotes, Oxford commas, no em dashes
- Forecast + buffer = budget. Say “people,” not “members” or “users”
- Light, typical, and heavy are the levels of use. “Likely agents” are ones nobody has planned yet
- Show cents only for amounts under $10
