# Net worth dashboard

One-page dark dashboard for net worth. Static site on GitHub Pages. Your numbers live in a separate private repo and load in the browser with a fine-grained token.

## Setup

1. Push `index.html`, `style.css`, `app.js`, `README.md` to this public repo. Enable Pages (Settings, Pages, deploy from `main`).
2. Create a private repo for data, for example `networth-data`. It can start empty.
3. Create a fine-grained token (Settings, Developer settings, Personal access tokens). Repository access: only the private data repo. Permission: Contents, read and write.
4. Open the site, press Connect, enter username, repo name, file path (`data.json`) and token.

The token is kept in your browser's localStorage. It never goes into this repo. Use a token limited to the data repo and set an expiry.

## Using it

- Add accounts: bank, cash, stocks, mutual funds, fixed income, gold, property, crypto, liability.
- Add a snapshot on the first day of the month (opening) and the last day (closing), straight from your statements.
- Liabilities are entered as the amount owed and subtracted from net worth.
- Hide values blurs every number and chart. Export CSV downloads all snapshots.
- Until you connect a repo the page shows demo data and nothing is saved.

## Data file

```json
{
  "goal": 5000000,
  "accounts": [{ "id": "hdfc1ab", "name": "HDFC Savings", "type": "bank" }],
  "entries": [{ "date": "2026-11-01", "v": { "hdfc1ab": 240000 } }]
}
```

## Notes

- Each save is a commit in the private repo, so history is your backup.
- Charts use Chart.js from cdnjs. Font from Google Fonts.

## More features

- Projection extends the net worth line 12 months at the average monthly trend. The goal card shows an ETA from the same trend.
- Annualised return is XIRR. Enter "money added since previous snapshot" when you add a snapshot so savings are not counted as returns.
- Account history shows one account over time. Month by month compares opening, closing and the previous closing.
- Import CSV reads a file shaped like the export: `date`, then one column per account, optionally `Name|type` (types: bank, cash, equity, mf, debt, gold, property, crypto, liability). Unknown accounts are created, existing dates are overwritten. Commas inside account names are not supported.
- Edit account (or click a row in the Accounts table) changes the name, type and status. Closed accounts drop out of the snapshot form and the table once their balance is zero. History is kept. Changing an account to or from Liability changes the net worth of every past snapshot.
