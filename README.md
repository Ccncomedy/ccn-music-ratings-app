# CCN Music Ratings App

Standalone version of Antonio's **"It's a Beautiful Day — Album with Song Ratings"**
page (originally built as a Muse fullstack artifact). Same look and content —
album cover, all 12 songs, LISTEN / BUY buttons to Bandzoogle, big gold 1–5 star
ratings saved server-side, average + vote count per song, and a "Your Hottest
Songs" ranked board. **No comment box and no written reviews — numbers only.**

## Run it locally

```bash
npm install
npm start
# open http://localhost:3000
```

With no `DATABASE_URL` set, ratings are saved to `data/ratings.json`
(created automatically) and survive restarts. Set `PORT` to change the port.

## How ratings work

- Every visitor's browser gets a random cookie (`ccn_voter`).
- A rating is stored per (song, browser). Tapping stars again from the same
  browser **replaces** that browser's earlier vote — no double-counting.
- The board orders songs by average rating, then by number of votes.

## Deploy to Render (when approved — do not deploy without Antonio's OK)

Costs (Render list prices, checked Dec 2026): web service Starter **$7/mo** +
Postgres Basic 256MB **$6/mo** = **~$13/mo**. This app can also share the box
office's Postgres later if both live in the same Render account.

1. Put this folder in a Git repo Antonio controls (or use Render's manual
   deploy options) — the `render.yaml` in this folder is a Render Blueprint.
2. In the Render dashboard: **New → Blueprint**, pick the repo, and Render
   creates the `ccn-music-ratings` web service and the `ccn-music-ratings-db`
   Postgres from `render.yaml`, wiring `DATABASE_URL` automatically.
   (Alternative: create the Postgres and the web service by hand and set
   `DATABASE_URL` on the web service to the database's *Internal Database URL*.)
3. Wait for the first deploy to go green, open the service URL, tap a star,
   and confirm the average/count and the Hottest Songs board update.
4. Point the chosen address at it (Render → service → Settings → Custom
   Domains), e.g. `music.ccnboxoffice.com`, and add the matching CNAME record
   at GoDaddy: host `music`, value = the Render target Render shows.
5. Add a big **RATE THE SONGS** button on Bandzoogle (homepage + footer, like
   the JOIN and SHARE buttons) linking to the new address.

The app creates its `ratings` table by itself on first boot — no migrations
to run by hand.

## Files

- `server.js` — Express server, ratings API (`GET /api/ratings`, `POST /api/rate`), Postgres-or-JSON storage.
- `public/index.html` — the whole page (design + client JS in one file).
- `render.yaml` — Render Blueprint (service + database, names and plans).
- `data/ratings.json` — local fallback data (only used without `DATABASE_URL`).
