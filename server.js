'use strict';
/*
 * CCN Music Ratings App — standalone version of the Muse artifact
 * "It's a Beautiful Day — Album with Song Ratings".
 *
 * Storage:
 *  - If DATABASE_URL is set  -> Postgres (Render). Table is created on boot.
 *  - If DATABASE_URL is unset -> local JSON file at data/ratings.json,
 *    so the app runs anywhere with zero setup. Data survives restarts.
 *
 * Ratings are keyed by (song_id, voter_token). The voter token is a random
 * per-browser cookie, so re-rating from the same browser REPLACES the old
 * vote instead of double-counting. No accounts, no comments, numbers only.
 *
 * Play counts live alongside ratings (Postgres `plays` table, or
 * data/plays.json in the fallback) as a simple per-song counter. They
 * start at zero and only ever count plays on this page.
 */

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const archiver = require('archiver');
const { buildBlueprintEmail } = require('./blueprint_email');
const { buildAlbumEmail, albumDownloadUrl, albumZipUrl, ALBUM_SONGS, ALBUM_TOKEN } = require('./album_email');

const PORT = process.env.PORT || 3000;
const DATABASE_URL = process.env.DATABASE_URL || '';

const SONGS = [
  { id: 'joy-in-the-morning',    title: 'Joy In the Morning' },
  { id: 'im-a-winner',           title: "I'm a Winner" },
  { id: 'get-up',                title: 'Get Up' },
  { id: 'where-were-you',        title: 'Where Were You' },
  { id: 'take-the-limits-off',   title: 'Take the Limits Off' },
  { id: 'its-a-beautiful-day',   title: "It's a Beautiful Day" },
  { id: 'church-hurt',           title: 'Church Hurt' },
  { id: 'the-weekend',           title: 'The Weekend' },
  { id: 'hold-on',               title: 'Hold On' },
  { id: 'its-gonna-get-better',  title: "It's Gonna Get Better" },
];
const SONG_IDS = new Set(SONGS.map((s) => s.id));

/* ---------------- storage backends ---------------- */

let pgPool = null;
const usePg = Boolean(DATABASE_URL);

if (usePg) {
  const { Pool } = require('pg');
  const needsSsl =
    /render\.com|sslmode=require/i.test(DATABASE_URL) ||
    process.env.NODE_ENV === 'production';
  pgPool = new Pool({
    connectionString: DATABASE_URL,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  });
}

async function pgInit() {
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS ratings (
      song_id     TEXT NOT NULL,
      voter_token TEXT NOT NULL,
      stars       INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (song_id, voter_token)
    );
  `);
  await pgPool.query(`
    CREATE TABLE IF NOT EXISTS plays (
      song_id TEXT PRIMARY KEY,
      plays   INTEGER NOT NULL DEFAULT 0
    );
  `);
}

async function pgIncrementPlay(songId) {
  const r = await pgPool.query(
    `INSERT INTO plays (song_id, plays) VALUES ($1, 1)
     ON CONFLICT (song_id) DO UPDATE SET plays = plays.plays + 1
     RETURNING plays`,
    [songId]
  );
  return Number(r.rows[0].plays);
}

async function pgGetPlays() {
  const r = await pgPool.query('SELECT song_id, plays FROM plays');
  const map = {};
  for (const row of r.rows) map[row.song_id] = Number(row.plays);
  return map;
}

async function pgSetRating(songId, voterToken, stars) {
  await pgPool.query(
    `INSERT INTO ratings (song_id, voter_token, stars, updated_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (song_id, voter_token)
     DO UPDATE SET stars = EXCLUDED.stars, updated_at = now()`,
    [songId, voterToken, stars]
  );
}

async function pgGetAll(voterToken) {
  const agg = await pgPool.query(
    `SELECT song_id, COUNT(*)::int AS votes, AVG(stars)::float AS average
       FROM ratings GROUP BY song_id`
  );
  const mine = voterToken
    ? await pgPool.query('SELECT song_id, stars FROM ratings WHERE voter_token = $1', [voterToken])
    : { rows: [] };
  return { aggRows: agg.rows, myRows: mine.rows };
}

/* ---- JSON file fallback ---- */
const DATA_FILE = path.join(__dirname, 'data', 'ratings.json');

function jsonLoad() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return {}; // { songId: { voterToken: stars } }
  }
}

function jsonSave(store) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

async function jsonSetRating(songId, voterToken, stars) {
  const store = jsonLoad();
  if (!store[songId]) store[songId] = {};
  store[songId][voterToken] = stars;
  jsonSave(store);
}

async function jsonGetAll(voterToken) {
  const store = jsonLoad();
  const aggRows = [];
  const myRows = [];
  for (const [songId, votes] of Object.entries(store)) {
    const values = Object.values(votes);
    if (!values.length) continue;
    aggRows.push({
      song_id: songId,
      votes: values.length,
      average: values.reduce((a, b) => a + b, 0) / values.length,
    });
    if (voterToken && votes[voterToken]) {
      myRows.push({ song_id: songId, stars: votes[voterToken] });
    }
  }
  return { aggRows, myRows };
}

/* ---- JSON file fallback: play counts ---- */
const PLAYS_FILE = path.join(__dirname, 'data', 'plays.json');

function jsonLoadPlays() {
  try {
    return JSON.parse(fs.readFileSync(PLAYS_FILE, 'utf8'));
  } catch {
    return {}; // { songId: playCount }
  }
}

function jsonSavePlays(store) {
  fs.mkdirSync(path.dirname(PLAYS_FILE), { recursive: true });
  const tmp = PLAYS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
  fs.renameSync(tmp, PLAYS_FILE);
}

async function jsonIncrementPlay(songId) {
  const store = jsonLoadPlays();
  store[songId] = (Number(store[songId]) || 0) + 1;
  jsonSavePlays(store);
  return store[songId];
}

async function jsonGetPlays() {
  const store = jsonLoadPlays();
  const map = {};
  for (const [songId, n] of Object.entries(store)) map[songId] = Number(n) || 0;
  return map;
}

const setRating = usePg ? pgSetRating : jsonSetRating;
const getAll = usePg ? pgGetAll : jsonGetAll;
const incrementPlay = usePg ? pgIncrementPlay : jsonIncrementPlay;
const getPlays = usePg ? pgGetPlays : jsonGetPlays;

/* ---------------- helpers ---------------- */

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function getOrSetVoter(req, res) {
  const cookies = parseCookies(req);
  let token = cookies.ccn_voter;
  if (!token || !/^[a-f0-9-]{16,64}$/i.test(token)) {
    token = crypto.randomUUID();
    res.setHeader(
      'Set-Cookie',
      `ccn_voter=${token}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax`
    );
  }
  return token;
}

function summarize(aggRows, myRows, playMap) {
  const agg = {};
  for (const r of aggRows) {
    agg[r.song_id] = {
      votes: Number(r.votes),
      average: Math.round(Number(r.average) * 10) / 10,
    };
  }
  const mine = {};
  for (const r of myRows) mine[r.song_id] = Number(r.stars);
  const plays = playMap || {};

  const songs = SONGS.map((s) => ({
    id: s.id,
    title: s.title,
    votes: agg[s.id] ? agg[s.id].votes : 0,
    average: agg[s.id] ? agg[s.id].average : 0,
    myRating: mine[s.id] || 0,
    plays: plays[s.id] || 0,
  }));
  const hottest = [...songs]
    .filter((s) => s.votes > 0)
    .sort((a, b) => b.average - a.average || b.votes - a.votes);
  return { songs, hottest };
}

/* ---------------- app ---------------- */

const app = express();

/* ---- Blueprint post-payment return email (Stripe webhook) ----
 *
 * Stripe sends checkout.session.completed here after a buyer pays on the
 * Blueprint Payment Link. If (and only if) the session is the $39.00
 * Blueprint purchase, the buyer gets the return email through Brevo with
 * one big button back to the buyer page.
 *
 * Required env vars on Render:
 *   BREVO_API_KEY        Brevo API key (full access key already on the
 *                        CCN account) — used only to send this one email.
 *   STRIPE_WEBHOOK_SECRET  Signing secret (whsec_...) shown when the
 *                        webhook endpoint is created in Stripe. If unset,
 *                        signatures are not checked (test mode only —
 *                        set it before going live).
 * Optional:
 *   BREVO_DRY_RUN=1      Verify and log, but do not actually send.
 */
const BLUEPRINT_PAYMENT_LINK = 'plink_1UiUa2H2GHyWfvolYXgsbBHQ';
const BLUEPRINT_AMOUNT_TOTAL = 3900; // $39.00 in cents
const BREVO_API_KEY = process.env.BREVO_API_KEY || '';
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
const blueprintEmailedSessions = new Set(); // in-process duplicate guard

function stripeSignatureValid(rawBody, sigHeader, secret) {
  if (!secret) return true; // test mode only; see note above
  if (!sigHeader) return false;
  let timestamp = null;
  const v1s = [];
  for (const part of String(sigHeader).split(',')) {
    const [k, v] = part.split('=');
    if (k === 't') timestamp = v;
    if (k === 'v1') v1s.push(v);
  }
  if (!timestamp || !v1s.length) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody.toString('utf8')}`)
    .digest('hex');
  const expBuf = Buffer.from(expected);
  return v1s.some((v1) => {
    const b = Buffer.from(v1);
    return b.length === expBuf.length && crypto.timingSafeEqual(b, expBuf);
  });
}

async function sendBlueprintReturnEmail(toEmail) {
  if (process.env.BREVO_DRY_RUN === '1') {
    console.log(`[blueprint-webhook] DRY RUN — would email ${toEmail}`);
    return { dryRun: true };
  }
  if (!BREVO_API_KEY) {
    throw new Error('BREVO_API_KEY is not set on this service.');
  }
  const { subject, htmlContent } = buildBlueprintEmail();
  const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': BREVO_API_KEY,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: 'CCN Entertainments', email: 'ccnentertainments@gmail.com' },
      to: [{ email: toEmail }],
      subject,
      htmlContent,
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(`Brevo send failed (${resp.status}): ${JSON.stringify(data)}`);
  }
  return data; // { messageId }
}

// This route MUST be registered before express.json() — Stripe's
// signature is computed over the exact raw request body.
app.post(
  '/webhooks/stripe-blueprint',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    try {
      const rawBody = req.body;
      if (!stripeSignatureValid(rawBody, req.headers['stripe-signature'], STRIPE_WEBHOOK_SECRET)) {
        console.warn('[blueprint-webhook] Bad Stripe signature — rejected.');
        return res.status(400).json({ error: 'Invalid signature.' });
      }
      const event = JSON.parse(rawBody.toString('utf8'));
      if (event.type !== 'checkout.session.completed') {
        return res.json({ received: true, ignored: event.type });
      }
      const session = event.data && event.data.object ? event.data.object : {};
      const isBlueprint =
        session.payment_link === BLUEPRINT_PAYMENT_LINK &&
        Number(session.amount_total) === BLUEPRINT_AMOUNT_TOTAL &&
        session.currency === 'usd' &&
        session.payment_status === 'paid';
      if (!isBlueprint) {
        console.log('[blueprint-webhook] Checkout completed, but not the Blueprint link — ignored.');
        return res.json({ received: true, ignored: 'not-blueprint' });
      }
      const buyerEmail =
        (session.customer_details && session.customer_details.email) ||
        session.customer_email ||
        '';
      if (!buyerEmail) {
        console.warn('[blueprint-webhook] Blueprint session has no buyer email.');
        return res.json({ received: true, ignored: 'no-email' });
      }
      if (blueprintEmailedSessions.has(session.id)) {
        return res.json({ received: true, duplicate: session.id });
      }
      const result = await sendBlueprintReturnEmail(buyerEmail);
      blueprintEmailedSessions.add(session.id);
      console.log(
        `[blueprint-webhook] Return email sent to ${buyerEmail} for session ${session.id}: ${JSON.stringify(result)}`
      );
      return res.json({ received: true, emailed: buyerEmail });
    } catch (err) {
      console.error('[blueprint-webhook] Failed:', err);
      return res.status(500).json({ error: 'Webhook handling failed.' });
    }
  }
);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

/* ---- Booth album delivery (QR code at the vendor booth) ----
 *
 * Antonio's design (Dec 4, 2026): after a customer pays in person at the
 * booth, they scan a QR code to /booth, enter their email, and the album
 * comes to their phone. Antonio was clear: "I just want all of the songs
 * to come to them. The whole album." So delivery is ONE button — a ZIP
 * of all 10 songs — on the page and in the email, never song by song.
 * POST /api/booth-album validates the email, sends the album email
 * through Brevo (same sender and BREVO_API_KEY as the Blueprint return
 * email), best-effort adds the contact to the CCN Music list (#10), and
 * returns the whole-album ZIP URL so the page can show its one big
 * download button right away.
 */
const CCN_MUSIC_LIST_ID = 10;

async function brevoPost(pathname, body) {
  if (!BREVO_API_KEY) {
    throw new Error('BREVO_API_KEY is not set on this service.');
  }
  const resp = await fetch(`https://api.brevo.com/v3${pathname}`, {
    method: 'POST',
    headers: {
      'api-key': BREVO_API_KEY,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(`Brevo ${pathname} failed (${resp.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

async function sendBoothAlbumEmail(toEmail) {
  const { subject, htmlContent, textContent } = buildAlbumEmail();
  return brevoPost('/smtp/email', {
    sender: { name: 'CCN Entertainments', email: 'ccnentertainments@gmail.com' },
    to: [{ email: toEmail }],
    subject,
    htmlContent,
    textContent,
  });
}

async function addToCcnMusicList(email) {
  // Best effort only — a list failure must never block album delivery.
  try {
    await brevoPost('/contacts', {
      email,
      listIds: [CCN_MUSIC_LIST_ID],
      updateEnabled: false,
    });
  } catch (err) {
    console.warn(`[booth] CCN Music list add skipped for ${email}: ${err.message}`);
  }
}

app.get('/booth', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'booth.html'));
});

app.post('/api/booth-album', async (req, res) => {
  try {
    const email = String((req.body && req.body.email) || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    const result = await sendBoothAlbumEmail(email);
    console.log(`[booth] Album email sent to ${email}: ${JSON.stringify(result)}`);
    const response = res.json({
      ok: true,
      emailed: email,
      albumZipUrl: albumZipUrl(),
      songs: ALBUM_SONGS.map((s) => ({ id: s.id, title: s.title, url: albumDownloadUrl(s.id) })),
    });
    // Best effort, AFTER the response is on its way — the mailing-list
    // add used to be awaited here and roughly doubled the customer's
    // wait on the booth page (Antonio reported Dec 5 that the page
    // "seems like it's having an issue" — it was just slow).
    addToCcnMusicList(email);
    return response;
  } catch (err) {
    console.error('[booth] Album email failed:', err);
    return res.status(502).json({ error: 'Could not send your album email. Please try again.' });
  }
});

/* ---- Whole-album ZIP download (the booth's ONE download button) ----
 *
 * Streams a ZIP of all 10 full-length MP3s from the token folder as a
 * single attachment download. MP3s are already compressed, so entries
 * are stored (no compression) — fast to build and fast to send. The
 * token path keeps the URL unguessable from the public site, same as
 * the individual song files.
 */
const ALBUM_DL_DIR = path.join(__dirname, 'public', 'album-dl', ALBUM_TOKEN);

app.get(`/album-dl/${ALBUM_TOKEN}/its-a-beautiful-day-album.zip`, (req, res) => {
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="Its a Beautiful Day - Tony K.zip"'
  );
  const archive = archiver('zip', { store: true });
  archive.on('error', (err) => {
    console.error('[album-zip] Failed:', err);
    if (!res.headersSent) res.status(500).end();
    else res.destroy(err);
  });
  archive.pipe(res);
  ALBUM_SONGS.forEach((s, i) => {
    const num = String(i + 1).padStart(2, '0');
    archive.file(path.join(ALBUM_DL_DIR, `${s.id}.mp3`), {
      name: `${num} - ${s.title}.mp3`,
    });
  });
  archive.finalize();
});

app.get('/api/ratings', async (req, res) => {
  try {
    const voter = getOrSetVoter(req, res);
    const { aggRows, myRows } = await getAll(voter);
    const playMap = await getPlays();
    res.json(summarize(aggRows, myRows, playMap));
  } catch (err) {
    console.error('GET /api/ratings failed:', err);
    res.status(500).json({ error: 'Could not load ratings.' });
  }
});

app.post('/api/play', async (req, res) => {
  try {
    const { song } = req.body || {};
    if (!SONG_IDS.has(song)) {
      return res.status(400).json({ error: 'Unknown song.' });
    }
    const plays = await incrementPlay(song);
    res.json({ song, plays });
  } catch (err) {
    console.error('POST /api/play failed:', err);
    res.status(500).json({ error: 'Could not count that play.' });
  }
});

app.post('/api/rate', async (req, res) => {
  try {
    const { songId, stars } = req.body || {};
    if (!SONG_IDS.has(songId)) {
      return res.status(400).json({ error: 'Unknown song.' });
    }
    const n = Number(stars);
    if (!Number.isInteger(n) || n < 1 || n > 5) {
      return res.status(400).json({ error: 'Stars must be a whole number from 1 to 5.' });
    }
    const voter = getOrSetVoter(req, res);
    await setRating(songId, voter, n);
    const { aggRows, myRows } = await getAll(voter);
    const playMap = await getPlays();
    res.json(summarize(aggRows, myRows, playMap));
  } catch (err) {
    console.error('POST /api/rate failed:', err);
    res.status(500).json({ error: 'Could not save your rating.' });
  }
});

app.get('/healthz', (req, res) => res.json({ ok: true, storage: usePg ? 'postgres' : 'json-file' }));

async function start() {
  if (usePg) {
    await pgInit();
    console.log('Storage: Postgres (DATABASE_URL set)');
  } else {
    console.log(`Storage: local JSON file (${DATA_FILE}) — set DATABASE_URL to use Postgres`);
  }
  app.listen(PORT, () => console.log(`CCN Music Ratings App listening on port ${PORT}`));
}

start().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
