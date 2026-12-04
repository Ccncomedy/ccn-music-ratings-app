'use strict';
/*
 * Proof send of the booth album email through the Brevo connector
 * helper, to Antonio's own inbox ONLY. Writes the exact Brevo request
 * body (same HTML the /api/booth-album endpoint sends live) to a JSON
 * file and prints the path; send it with:
 *
 *   python3 ~/workspace/custom-connectors/custom.brevo/bin/brevo_api.py \
 *     POST /v3/smtp/email --json-file /tmp/album-test-email.json
 */
const fs = require('fs');
const { buildAlbumEmail } = require('./album_email');

const TEST_TO = 'christiancomedynetwork@gmail.com';
const { subject, htmlContent, textContent } = buildAlbumEmail();

const body = {
  sender: { name: 'CCN Entertainments', email: 'ccnentertainments@gmail.com' },
  to: [{ email: TEST_TO }],
  subject,
  htmlContent,
  textContent,
};

const out = process.argv[2] || '/tmp/album-test-email.json';
fs.writeFileSync(out, JSON.stringify(body, null, 2));
console.log(`Wrote Brevo test body for ${TEST_TO} to ${out}`);
console.log(`Subject: ${subject}`);
