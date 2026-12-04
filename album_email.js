'use strict';
/*
 * Booth album delivery email — shared by server.js (live sends from the
 * /api/booth-album endpoint) and test_album_email.js (proof sends through
 * the Brevo connector helper), so the test email is the email a real
 * booth customer receives.
 *
 * Antonio's design (Dec 4, 2026): at the vendor booth, after a customer
 * pays in person, they scan a QR code, enter their email on the page,
 * and the album comes to their phone. This email carries one big
 * download button per song. The download URLs live under a
 * hard-to-guess token path so the links are not discoverable from the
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

const SUBJECT = "Your Album — It's a Beautiful Day by Tony K";

function buildAlbumEmail() {
  const buttons = ALBUM_SONGS.map(
    (s) => `
    <div style="text-align:center;margin:14px 0;">
      <a href="${albumDownloadUrl(s.id)}"
         style="display:inline-block;background:#1a1a1a;color:#f3c969;font-size:22px;font-weight:bold;text-decoration:none;padding:16px 28px;border-radius:10px;border:2px solid #d4af37;min-width:280px;">
        &#11015; ${s.title}
      </a>
    </div>`
  ).join('');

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
      Thank you for your purchase! Tap a song below to save it to your
      phone. Take your time — these links stay in this email, so you can
      come back and download any song again whenever you like.
    </p>
    ${buttons}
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
    'Thank you for your purchase! Open a link below to save that song to your phone. These links stay in this email, so you can come back any time.',
    '',
    ...ALBUM_SONGS.map((s) => `${s.title}: ${albumDownloadUrl(s.id)}`),
    '',
    'Every download supports the Christian Comedy Network. God bless you!',
    '— Tony K, CCN Inspirational Music Group',
  ].join('\n');

  return { subject: SUBJECT, htmlContent, textContent };
}

module.exports = { buildAlbumEmail, albumDownloadUrl, ALBUM_SONGS, ALBUM_TOKEN, SITE_BASE, SUBJECT };
