# LedgerBook (Daily Expense Book)

Installable PWA with three separate ledgers: **Personal**, **Me & Evrahim**, **Me, Evrahim & Shakil**.
Each ledger has its own serial numbers (#0001...), totals and member breakdown. Data stays on your device.

## Files
```
ledgerbook/
├─ index.html              app UI, filters, forms, exports
├─ ledger.js               accounting logic (serials, totals, splits, settlement, backup merge)
├─ ledger.test.js          Vitest unit tests
├─ sw.js                   offline service worker
├─ manifest.webmanifest    PWA manifest
├─ icon-180/192/512.png
├─ package.json            (only needed for tests)
└─ .github/workflows/deploy.yml   test + deploy to GitHub Pages
```

## Run the tests (optional, needs Node 18+)
```
npm install
npm test
```

## Publish on GitHub Pages
```
git init
git add .
git commit -m "LedgerBook"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/Daily-Expense.git
git push -u origin main
```
Then on GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
The workflow runs the tests, then publishes. Your app will be at `https://YOUR-USERNAME.github.io/Daily-Expense/`.
(If you upload the files by the website instead, the `.github` folder must be created as `.github/workflows/deploy.yml` using **Add file → Create new file**. Or skip the workflow and choose **Source: Deploy from a branch → main / root**.)

## Install
- **Windows (Edge or Chrome):** open the link, click the install icon in the address bar (or the app's **Install app** button), then pin it.
- **Android (Chrome):** open the link, menu ⋮ → **Install app**.

## Notes
- PDF, Image, Excel and Word exports load their libraries from a CDN the first time you use each one, so be online once. After that they are cached for offline use.
- Back up regularly from **Menu → Back up data**. Restore merges and skips duplicates.
- To ship a new version, change `CACHE = 'ledgerbook-v1'` in `sw.js` to `v2`.
