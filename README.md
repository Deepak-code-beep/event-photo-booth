# Event Photo Booth

A self-service photo kiosk built for an event. It pairs a touch-friendly React frontend with a local Node.js service to capture, customize, prepare and deliver photos. This portfolio edition replaces event-specific artwork with generic original demo frames, removes all private configuration and excludes all captured photos and payment credentials.

## Features
- Live camera preview, capture and countdown.
- Eight example frames, drag/zoom positioning and eight photo filter modes.
- Canvas composition at 1800 × 1200 pixels (6 × 4 in at 300 DPI).
- Soft-copy and hard-copy selection, with a manual payment acknowledgement screen.
- Email delivery (SMTP or configured provider) and Windows printing; dry-run printing is enabled by default.
- Local storage, configurable retention, session resets and a PIN-protected staff panel.
- Optional Electron kiosk wrapper.

**Important:** the QR workflow is trust-based, not a UPI payment gateway or automated transaction verification. The public edition contains no real payment QR. The demo can continue without payment; staff must independently check payments before using this workflow at a paid event. The application is intended for a trusted, loopback-only kiosk, not public Internet hosting.

## Architecture
```text
Camera → Customize → Preview → Copy type → Manual acknowledgement
     ↳ Soft copy → Email delivery
     ↳ Hard copy → Windows print / dry run
React + TypeScript + Canvas | local Express service | Nodemailer
```

## Getting started
Requirements: Node.js 18.17+ (a supported LTS release recommended), npm, a camera for live capture, and Windows for physical printing.

```bash
npm ci
npm ci --prefix frontend
npm ci --prefix server
npm run build
npm start
```
Open http://127.0.0.1:4242 in your browser. Camera access requires your permission. Printing uses dry-run mode and remote delivery is disabled unless configured.

To configure a local test, copy `server/.env.example` to `server/.env` and fill in only the settings you need. Keep it private. Set a unique admin PIN to enable the staff panel and only enable physical printing after checking your printer. Add an authorized static payment QR privately as `frontend/public/payment/upi-qr.png` (ignored by Git); no live QR or payment account is included.

```bash
node tools/verify-project.mjs
npm run build
```

## Scope and limitations
- The public snapshot contains application source, sample frames and safe configuration templates, not client/event data.
- The manual acknowledgement is a UI workflow only. Backend routes are not a payment gateway.
- Actual email delivery, physical printing and camera behavior depend on local hardware and provider configuration; use test accounts and dry-run mode first.
- No license to third-party event branding or artwork is granted. Original event-specific assets and real payment QR have been omitted.
