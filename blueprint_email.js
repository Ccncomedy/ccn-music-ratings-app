'use strict';
/*
 * Blueprint post-payment return email — shared by server.js (live sends
 * from the Stripe webhook endpoint) and test_blueprint_email.js (proof
 * sends through the Brevo connector helper), so the test email is byte
 * for byte the email a real buyer receives.
 *
 * Antonio's rules for this email:
 *  - The buyer-page link appears ONLY as one big button, never as a long
 *    raw URL (people are shy about clicking long links).
 *  - Button text is exactly: DOWNLOAD THE EVENTS PROMOTERS BLUEPRINT
 *  - No per-buyer personal links, no login, no security gate.
 *  - Big print, plain words, warm CCN tone.
 */

const BUYER_PAGE_URL =
  'https://muse.ai/s/blueprint-start-page-xlxn6xmxy2apxv6xz/Gdj4kdPg0r2R7R4Et7XHinaMMrIFWIEVHMnNsWoABo0';

const SUBJECT = "Your Christian Comedy Network Blueprint — here's your link";

function buildBlueprintEmail() {
  const htmlContent = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#0b1e3a;">
  <div style="max-width:640px;margin:0 auto;padding:32px 20px;font-family:Arial,Helvetica,sans-serif;color:#ffffff;">
    <h1 style="font-size:30px;line-height:1.25;color:#f5c542;margin:0 0 16px;">
      Thank you for purchasing the Events Promoters Blueprint!
    </h1>
    <p style="font-size:20px;line-height:1.5;margin:0 0 16px;">
      From all of us at The Christian Comedy Network — thank you. Your
      Blueprint page is ready for you right now. Every video lesson, the
      Blueprint book, and the Costs and Accounts Sheet are all right on
      that one page. Just tap the big button below to open it.
    </p>
    <div style="text-align:center;margin:32px 0;">
      <a href="${BUYER_PAGE_URL}"
         style="display:inline-block;background:#c8102e;color:#ffffff;font-size:24px;font-weight:bold;text-decoration:none;padding:20px 36px;border-radius:10px;border:3px solid #f5c542;">
        DOWNLOAD THE EVENTS PROMOTERS BLUEPRINT
      </a>
    </div>
    <p style="font-size:20px;line-height:1.5;margin:0 0 16px;">
      Please save this email. If you close the page, you can always come
      back here and tap that button again to get right back to your
      Blueprint — any time, as often as you like.
    </p>
    <p style="font-size:20px;line-height:1.5;margin:0 0 4px;">
      God bless you, and we pray these lessons help your events grow.
    </p>
    <p style="font-size:20px;line-height:1.5;margin:0;">
      — The Christian Comedy Network<br/>Tony K, Founder
    </p>
  </div>
</body>
</html>`;

  const textContent = [
    'Thank you for purchasing the Events Promoters Blueprint!',
    '',
    'From all of us at The Christian Comedy Network — thank you. Your Blueprint page is ready for you right now. Every video lesson, the Blueprint book, and the Costs and Accounts Sheet are all right on that one page.',
    '',
    'Open your Blueprint here:',
    BUYER_PAGE_URL,
    '',
    'Please save this email. If you close the page, you can always come back here and open that link again to get right back to your Blueprint — any time, as often as you like.',
    '',
    'God bless you, and we pray these lessons help your events grow.',
    '— The Christian Comedy Network, Tony K, Founder',
  ].join('\n');

  return { subject: SUBJECT, htmlContent, textContent };
}

module.exports = { buildBlueprintEmail, BUYER_PAGE_URL, SUBJECT };
