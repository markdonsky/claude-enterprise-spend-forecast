// What one run of each sample agent covers: a short name for it, then what the agent does with it. Claude
// doesn't record this. In the product, it would come from the description a company gives its agent.
const LIST = `
Issue resolution | issue | One support issue, looked into and answered
Ticket triage | ticket | One support ticket, sorted and sent to the right team
Refund requests | refund | One refund request, checked against the policy and answered
Order status | question | One customer question about where an order is
Returns | return | One return, checked and set up for the customer
Escalation summaries | escalation | One escalated case, summed up for the person taking over
Chat replies | chat | One customer chat, from the first message to the last
Email replies | email | One customer email, read and answered
Knowledge base updates | article | One help article, written or updated
Call summaries | call | One support call, summed up with next steps
Warranty claims | claim | One warranty claim, checked and approved or declined
Account recovery | account | One locked account, checked and restored
Billing questions | question | One question about a bill, looked up and answered
Outage updates | update | One outage update, written for customers
Survey analysis | survey | One customer survey, sorted into themes
Quality review | conversation | One support conversation, scored for quality
Translation | message | One message, translated for a customer or a support agent
Onboarding help | customer | One new customer, helped through setup
Renewal reminders | reminder | One renewal reminder, written and sent
Feedback tagging | comment | One piece of customer feedback, labeled by topic
Invoice processing | invoice | One invoice, read, checked, and entered for payment
Expense review | expense report | One expense report, checked against the policy
Account reconciliation | account | One account, matched against bank and ledger records
Month-end close | task | One task on the month-end checklist, finished and checked
Vendor onboarding | vendor | One new vendor, checked and set up for payment
Payment matching | payment | One payment, matched to its invoice
Tax research | question | One tax question, researched with sources
Audit evidence | request | One auditor request, with the records to support it
Budget variance | budget line | One budget line, compared with actual spend and explained
Cash forecasting | forecast | One cash forecast, updated with the latest balances
Contract terms | contract | One contract, read for payment terms and dates
Credit review | customer | One customer, checked before getting credit
Collections | overdue invoice | One overdue invoice, followed up with the customer
Purchase orders | order | One purchase order, checked and sent for approval
Journal entries | entry | One journal entry, drafted with its support
Revenue schedules | contract | One contract, turned into a revenue schedule
Fixed assets | asset | One asset, recorded with its depreciation
Travel policy | trip | One trip request, checked against the policy
Board reports | section | One section of a board report, drafted from the latest numbers
Fraud review | transaction | One unusual transaction, looked into
Lead research | lead | One sales lead, researched and summed up
Lead scoring | lead | One sales lead, scored on how likely it is to buy
Account plans | account | One account plan, drafted from past activity
Call prep | call | One sales call, with a summary of the customer beforehand
Call notes | call | One sales call, turned into notes and next steps
Proposal drafts | proposal | One sales proposal, drafted for a customer
Pricing requests | request | One pricing request, checked and answered
Contract redlines | contract | One contract, marked up with suggested changes
CRM updates | record | One customer record, brought up to date
Renewal risk | customer | One customer, checked for signs they may not renew
Pipeline review | deal | One open deal, reviewed for what could hold it up
Territory planning | territory | One sales territory, analyzed and planned
Competitor research | competitor | One competitor, researched and compared
Demo setup | demo | One product demo, set up for a customer
Security questionnaires | questionnaire | One customer security questionnaire, filled in
Order entry | order | One signed order, entered and checked
Partner matching | deal | One deal, matched with a partner who can help
Win-loss analysis | deal | One closed deal, reviewed for why it was won or lost
Quote approval | quote | One quote, checked against pricing rules
Forecast notes | update | One weekly sales update, drafted for a manager
Campaign reports | report | One campaign report, from pulling the results to writing them up
Content drafts | draft | One first draft, such as a blog post or a web page
Image requests | request | One image request, turned into a brief
Search research | topic | One topic, researched for what people search for
Social posts | post | One social post, drafted for review
Email campaigns | email | One marketing email, drafted with subject lines
Event follow-up | attendee | One event attendee, sent a follow-up message
Audience research | audience | One audience, researched and described
Brand review | piece | One piece of content, checked against brand guidelines
Press monitoring | summary | One daily summary of press coverage
Product launches | launch task | One task in a product launch plan
Webinar recaps | webinar | One webinar, turned into a recap
Case studies | case study | One case study, drafted from a customer interview
Ad copy | ad | One ad, drafted in a few versions
Landing pages | page | One landing page, drafted for a campaign
Survey reports | survey | One survey, analyzed and written up
Localization | page | One page, adapted for another country
Newsletter | issue | One newsletter issue, drafted from recent news
Analyst research | report | One analyst report, summed up for the team
Asset tagging | file | One image or file, labeled so people can find it
Supplier checks | supplier | One supplier, checked for risk and paperwork
Inventory planning | product | One product, with how much to stock and when
Shipment tracking | shipment | One shipment, tracked with any delays flagged
Demand planning | product | One product, with a forecast of how much will sell
Maintenance schedules | machine | One machine, with its next maintenance planned
Incident reports | incident | One incident, looked into and written up
Safety reviews | review | One safety review, with issues flagged
Purchase requests | request | One purchase request, checked and sent for approval
Quality checks | batch | One batch, checked against quality standards
Route planning | route | One delivery route, planned
Facilities requests | request | One facilities request, sorted and assigned
Compliance checks | check | One rule, checked against current records
Site inspections | site | One site inspection, turned into a report
Returns processing | return | One returned item, logged and sent to the right place
Capacity planning | site | One site, with how much work it can take on
Staff scheduling | schedule | One weekly staff schedule, drafted
Vendor scorecards | vendor | One vendor, scored on recent performance
Permit tracking | permit | One permit, tracked until it’s approved or renewed
Energy reports | report | One energy report for a site
Process documentation | process | One process, written up step by step
Customer outreach | customer | One customer, sent a message written for them
Contract review | contract | One contract, read with risks flagged
Data analysis | question | One question, answered from the company’s data
Other agent | | One job, from start to finish`;

const JOBS = Object.fromEntries(
  LIST.trim()
    .split('\n')
    .map((line) => line.split('|').map((part) => part.trim()))
    .map(([name, unit, run]) => [name, { unit, run }]),
);
export const jobOf = (name) => JOBS[name];
