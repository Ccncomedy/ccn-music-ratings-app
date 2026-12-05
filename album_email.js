'use strict';
/*
 * Booth album delivery email — shared by server.js (live sends from the
 * /api/booth-album endpoint) and test_album_email.js (proof sends through
 * the Brevo connector helper), so the test email is the email a real
 * booth customer receives.
 *
 * Antonio's design (Dec 4, 2026): at the vendor booth, after a customer
 * pays in person, they scan a QR code, enter their email on the page,
 * and the album comes to their phone. Antonio was clear: "I just want
 * all of the songs to come to them. The whole album." So this email
 * carries ONE big download button for the whole album at once (a ZIP
 * of all 10 songs) — never song-by-song links. The download URL lives
 * under a hard-to-guess token path so it is not discoverable from the
 * public site.
 *
 * Big print, plain words, warm CCN tone — same rules as the Blueprint
 * return email.
 */

const SITE_BASE = 'https://ccnmusic.com';
const ALBUM_TOKEN = '5ebffde613fe8619da3d9c26';

const ALBUM_SONGS = [
  { id: 'joy-in-the-morning',   title: 'Joy In the Morning' },
  { id: 'im-a-winner',          title: "I'm a Winner" },
  { id: 'get-up',               title: 'Get Up' },
  { id: 'where-were-you',       title: 'Where Were You' },
  { id: 'take-the-limits-off',  title: 'Take the Limits Off' },
  { id: 'its-a-beautiful-day',  title: "It's a Beautiful Day" },
  { id: 'church-hurt',          title: 'Church Hurt' },
  { id: 'the-weekend',          title: 'The Weekend' },
  { id: 'hold-on',              title: 'Hold On' },
  { id: 'its-gonna-get-better', title: "It's Gonna Get Better" },
];

function albumDownloadUrl(songId) {
  return `${SITE_BASE}/album-dl/${ALBUM_TOKEN}/${songId}.mp3`;
}

function albumZipUrl() {
  return `${SITE_BASE}/album-dl/${ALBUM_TOKEN}/its-a-beautiful-day-album.zip`;
}

const SUBJECT = "Your Album — It's a Beautiful Day by Tony K";

function buildAlbumEmail() {
  const songButtons = ALBUM_SONGS.map((s, i) => `
    <div style="text-align:center;margin:10px 0;">
      <a href="${albumDownloadUrl(s.id)}"
         style="display:block;width:100%;box-sizing:border-box;background:#1a1a1a;color:#f3c969;font-size:21px;line-height:1.3;font-weight:bold;text-decoration:none;padding:18px 14px;border-radius:12px;border:2px solid #d4af37;">
        &#11015; SAVE SONG ${i + 1} — ${s.title.toUpperCase()}
      </a>
    </div>`).join('');

  const button = `
    <div style="text-align:center;margin:22px 0;">
      <a href="${albumZipUrl()}"
         style="display:block;width:100%;box-sizing:border-box;background:#d4af37;color:#111111;font-size:26px;line-height:1.3;font-weight:bold;text-decoration:none;padding:24px 16px;border-radius:12px;border:2px solid #f3c969;">
        &#11015; DOWNLOAD THE WHOLE ALBUM
      </a>
    </div>`;

  const htmlContent = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#0d0d0d;">
  <div style="max-width:640px;margin:0 auto;padding:32px 20px;font-family:Arial,Helvetica,sans-serif;color:#f7f3e8;">
    <p style="color:#d4af37;letter-spacing:3px;font-size:15px;font-weight:bold;text-transform:uppercase;margin:0 0 6px;text-align:center;">
      CCN Inspirational Music Group
    </p>
    <h1 style="font-size:32px;line-height:1.25;color:#f3c969;margin:0 0 16px;text-align:center;">
      Thank You! Here Is Your Album
    </h1>
    <p style="font-size:20px;line-height:1.5;margin:0 0 8px;text-align:center;">
      <strong>It's a Beautiful Day — Tony K</strong>
    </p>
    <p style="font-size:20px;line-height:1.5;margin:0 0 16px;">
      Thanks for purchasing It's a Beautiful Day, written and produced by Tony K.
    </p>
    <p style="font-size:20px;line-height:1.5;margin:0 0 16px;">
      Thank you for your purchase! Tap the big button below to save the
      whole album — all 10 songs together — to your phone. Take your
      time — this button stays in this email, so you can come back and
      download the album again whenever you like.
    </p>
    ${button}
    <p style="font-size:22px;line-height:1.4;margin:28px 0 6px;text-align:center;color:#f3c969;">
      <strong>Easier way — save one song at a time</strong>
    </p>
    <p style="font-size:19px;line-height:1.5;margin:0 0 14px;text-align:center;">
      If the whole-album file is hard to open, tap a song below instead.
      Each song saves by itself — nothing to unzip.
    </p>
    ${songButtons}
    <p style="font-size:18px;line-height:1.5;margin:24px 0 4px;color:#cfc7ae;text-align:center;">
      Every download supports the Christian Comedy Network to continue to
      bring clean comedy to the community. God bless you!
    </p>
    <p style="font-size:18px;line-height:1.5;margin:0;text-align:center;">
      — Tony K, CCN Inspirational Music Group
    </p>
  </div>
</body>
</html>`;

  const textContent = [
    "Thank You! Here Is Your Album — It's a Beautiful Day by Tony K",
    '',
    "Thanks for purchasing It's a Beautiful Day, written and produced by Tony K.",
    '',
    'Thank you for your purchase! Open the link below to save the whole album — all 10 songs together — to your phone. This link stays in this email, so you can come back any time.',
    '',
    `DOWNLOAD THE WHOLE ALBUM: ${albumZipUrl()}`,
    '',
    'Easier way — save one song at a time (nothing to unzip):',
    ...ALBUM_SONGS.map((s, i) => `Song ${i + 1} — ${s.title}: ${albumDownloadUrl(s.id)}`),
    '',
    'Every download supports the Christian Comedy Network. God bless you!',
    '— Tony K, CCN Inspirational Music Group',
  ].join('\n');

  return { subject: SUBJECT, htmlContent, textContent };
}

module.exports = { buildAlbumEmail, albumDownloadUrl, albumZipUrl, ALBUM_SONGS, ALBUM_TOKEN, SITE_BASE, SUBJECT };
