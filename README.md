# Review notes for Lampese/codex-switcher#259

These files are separate from the application branch. They use three fictional accounts. The browser route serves the local build and mock responses only. No credentials or live services are needed.

| Upstream c6d3e5d | English 1f8e075 | Simplified Chinese 1f8e075 |
| --- | --- | --- |
| ![Upstream](before.png) | ![English](english.png) | ![Simplified Chinese](simplified.png) |

[Settings in the browser dashboard](settings.png)

## What I checked

The runs used Microsoft Edge on Windows, a 1050 × 840 viewport, UTC and a fixed clock. With en-US and de-DE browser locales the English dashboard text matched the upstream build. The two English full-page PNG files from the en-US run had the same SHA-256 hash.

    36b4763d4f7e71df66a77cbd6d1dc07333903faae279a0f61ea1783fcd03007b

For each locale the script changes the picker five times. On each change it compares the email addresses, percentages, reset times and token figures against the initial dashboard. It also checks that no /api/invoke/ request occurred between opening the picker and closing Settings, then reloads to check persistence. The December label stayed December in en-US and Dezember in de-DE even when the UI was switched to Chinese.

These checks cover the browser dashboard in one mock scenario. They do not exercise native menus, live account switching, every screen, or scheduled activity over longer periods. Font rendering and browser versions can change PNG bytes across machines.

## Reproduce

Build the two revisions in separate working directories with pnpm install --frozen-lockfile and pnpm build. From a directory containing a copy of review.mjs, run the commands below. The script writes four PNGs to the current directory. It defaults to the msedge channel. Set CHANNEL to chrome if needed.

    npm install --no-save playwright-core@1.66.1
    node review.mjs /path/to/c6d3e5d/dist /path/to/1f8e075/dist
