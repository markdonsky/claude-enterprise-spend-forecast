# Claude Enterprise Spend Forecast

Enterprise customers can see what Claude costs today, but forecasting what it will cost as adoption grows is much harder. Without a credible forecast, rollout leaders struggle to plan adoption, finance teams struggle to approve budgets, and administrators struggle to set appropriate spend limits.

This prototype connects those decisions in a single workflow: forecast spend, establish a budget, and track actual usage against it.

**[Open the prototype](https://claude.ai/artifact/E9HxqTEaDBYE1y5baQFtH6)**. No installation is required.

## See it in five minutes

The prototype opens with **Already using Claude**, a fictional company with 1,000 people and 13 agents. The sample data is set on February 1, 2027, providing one month of actual usage against which to track the Q1 forecast.

1. **Identify a budget risk.** Open **Q1 2027**, then **Track**. The quarter is projected to exceed its budget by $33,519, largely because one agent performed four times its expected workload in January.
2. **Plan the next quarter.** Open **Q2 2027**. The projected spend is $1,044,185, with agents accounting for approximately two-thirds of the total.
3. **Explore a change.** Select **Add a change** and describe a planned change in natural language, such as “10 people join Engineering in April.” See how it affects the forecast.
4. **Establish a budget.** Open **Budget** and choose a buffer. Tests on past periods show how often that buffer would have been enough. They use the actual number of people, so they test usage and costs, not a hiring plan. If the proposed budget is below the forecast, the prototype identifies who could run out of budget and requires confirmation before approval.

Then switch to **New to Claude** to explore how an organization without usage history can establish its first forecast and budget.

## What’s real, and what’s simulated

The prototype is designed to demonstrate the customer workflow, forecasting methodology, and budget decisions without requiring access to live customer data.

| Component                         | Implementation                                                                |
| --------------------------------- | ----------------------------------------------------------------------------- |
| Forecast calculations             | Implemented and tested                                                        |
| Model pricing                     | Based on Anthropic’s published prices                                         |
| Seat pricing                      | Based on the $20 seat fee                                                     |
| Organizations and usage history   | Synthetic sample data                                                         |
| Agent usage and costs             | Primarily illustrative assumptions where published benchmarks are unavailable |
| Budget approvals and spend limits | Simulated within the prototype; no changes are made to Claude                 |

For organizations without usage history, forecasts use published estimates where available and explicitly labeled assumptions where they are not. Forecast ranges are wider to reflect the greater uncertainty.

In production, forecasts would be calibrated against each customer’s actual usage and refined as more data becomes available.

### Forecast uncertainty

The prototype deliberately avoids assigning statistical confidence levels that the available data cannot support.

Instead, it reports observed historical performance, such as “enough in 5 of these 6 sample tests.” Six observations are insufficient to establish a reliable probability, and a new customer has no historical observations at all.

With sufficient historical data across customers and quarters, forecast ranges could be empirically calibrated to show how frequently actual spend falls within them.

See [METHOD.md](METHOD.md) for the forecasting methodology, assumptions, and sources.

## Run it yourself

The hosted prototype requires no installation. To run the source code locally, you’ll need [Node.js](https://nodejs.org) 22 or later.

### Download and run

```bash
git clone https://github.com/markdonsky/claude-enterprise-spend-forecast.git
cd claude-enterprise-spend-forecast
npm install
npm start
```

The prototype opens automatically in your browser.

Alternatively, select **Code → Download ZIP** on GitHub, extract the archive, and run `npm install` and `npm start` from the extracted directory.

### Build and preview

```bash
npm run build
npm run preview
```

### Run the tests

```bash
npm test
```

The automated tests check forecast calculations against an independent calculation across 5,000 planning questions.

See [CASES.md](CASES.md) for test results, supported scenarios, and known limitations.

These tests establish computational correctness for the scenarios tested. They do not establish predictive accuracy against real customer spend.

## What I’d build next

### Within six months

1. **Validate forecast accuracy against real customer spend.** Work with customers to forecast completed quarters using only the information available before each quarter began. Target forecasts within 15% of actual spend while outperforming customers’ existing forecasting methods.

2. **Support organizational planning at scale.** Enable individual teams and business units to own their forecasts and budgets while automatically rolling them up into an organization-wide view. Changes at the team level should be reflected in the aggregate forecast.

### Beyond six months

3. **Measure ROI.** Connect the cost of Claude usage to the outcomes generated by individual teams and agents, helping customers understand where their AI investments deliver value.

4. **Optimize spend.** Compare cost and outcomes across models to identify opportunities to achieve equivalent results at lower cost. The objective is not simply to reduce spending, but to redirect investment toward higher-value uses of Claude.

## What I’d validate further

With more time, I would focus on four areas:

- **Customer workflow.** Test the end-to-end experience with rollout leaders and finance teams, from forecasting through budget approval and spend limit management.
- **Agent cost assumptions.** Replace illustrative agent costs with benchmarks derived from actual customer usage.
- **Natural-language planning.** The current implementation has been tested against 4,500 generated questions and 101 sentences generated with Claude, using the prototype’s own parser. I would extend testing to real customer language and evaluate Claude-based interpretation, which has not yet been tested.
- **Spend limit integration.** Connect approved budgets to Claude’s existing spend limit capabilities, with explicit administrator approval before changes are applied.

## About this prototype

I built this prototype with Claude, initially in the Claude app and subsequently in Claude Code.

It is an independent product exploration, not an official Anthropic product.
