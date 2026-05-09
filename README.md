# Training Tracker

A static web app for tracking BJJ and gym sessions. No backend, no build step — your data lives in the browser's `localStorage`.

## Features

- Log sessions: pick activity (BJJ / Gym), date, duration in minutes, optional notes
- Stats: this week / month / year totals (overall, BJJ, Gym)
- Streaks: current and longest consecutive-day streaks per activity
- Calendar heatmap of the last 12 months (BJJ blue, Gym orange, both purple)
- History list with delete
- Export / import JSON for backup or transferring between devices

## Run it

Open `index.html` in any modern browser. That's it.

If you want it on the web, host the three files (`index.html`, `styles.css`, `app.js`) anywhere static — GitHub Pages, Netlify, an S3 bucket, etc.

## Data

Stored under the `localStorage` key `training-tracker.sessions.v1` as a JSON array. Use the **Export** button to download a backup; **Import** replaces current data with the contents of a previously exported file.

## File layout

```
index.html   markup
styles.css   styling (auto light/dark via prefers-color-scheme)
app.js       all logic — storage, stats, streaks, heatmap, history
```
