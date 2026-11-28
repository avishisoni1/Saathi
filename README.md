# Saathi 🙏

**Saathi** is a calm, cheerful voice guide that helps older people (60+) in India learn everyday phone and laptop tasks: WhatsApp, UPI payments, bills, medicine alarms, eSanjeevani, Jeevan Pramaan, train tickets, online classes, phone settings and staying safe from fraud calls. It speaks Hinglish, हिन्दी and English.

Saathi **never does the task for you**. It says one step, waits while you do it with your own hands, and moves on when you say *"ho gaya"*. No timers, no rushing.

Built for *India Runs on Voice* (Round 2) as a prototype.

## Try it in 1 minute

```bash
docker compose up --build
```

1. Open **http://localhost:3000** in **Chrome** (or Edge).
2. Tap the big mic and allow the microphone, or tap **"Likh kar poochhein"** under the mic and type.
3. Try **"Zoom class join karni hai"**, then follow the steps (say or press **Ho gaya**).
4. Try **"bank wale ne OTP maanga"** to see the calm safety guide.

No `.env` file and no API keys are needed (`.env.example` only shows the optional `PORT`). The mic works on `localhost` or HTTPS.

## What's unique

- **Helps at the moment you're stuck:** one step at a time, by voice, in your language. Saathi checks what it understood before it starts, and says honestly when it doesn't know a task.
- **Gets quieter as you learn:** full steps first, then short hints, then just a reminder checklist.
- **Safety first:** never asks for an OTP, PIN or bank details; money tasks warn you at the payment step; fraud help points only to **1930** and **cybercrime.gov.in**.
- **Made for older eyes and hands:** big text (A / A+ / A++), big buttons, a moving friendly avatar, a 112 button on every screen, and a small always-on-top step window on laptops.
- **No API keys, no paid or AI services.** Steps are written in advance; everything runs in the browser.

## Voice commands during a step

| Say | What happens |
|---|---|
| ho gaya / done / हो गया | Next step |
| phir se / repeat / फिर से | Repeat the step |
| samajh nahi aaya / didn't understand / समझ नहीं आया | Explain it more simply |
| ruko / stop / रुको | Pause |
| peeche / back / पीछे | Previous step |

After reading a step, Saathi listens by itself for 10 seconds and reacts only to these commands (can be turned off in Settings). Every command also has a big button. Laptop keys: Enter = Ho gaya, R = Phir se, Space = mic.

## Privacy

- Chrome turns your speech into text using Google's speech service (needs internet). Saathi stores no recordings.
- Settings and progress stay in your browser (`localStorage`). There is no login and no database.
- Saathi never asks for or stores OTPs, PINs, passwords or bank details.

Task steps are sample content written from how these apps generally work; verify them against current app versions.

## Known limits

- Voice works in **Chrome or Edge**. Other browsers use the same flow with buttons.
- On a phone, a website cannot float over other apps.
- Voice quality depends on the browser's voices and the internet connection.

## Run without Docker

```bash
npm install
npm start      # http://localhost:3000
npm test       # matching, learning journey, fraud signs and task content tests
```

**Code map:** `server.js` (Express, static files, `/api/health`) · `public/app.js` (screens and flow) · `public/voice.js` (speech in/out) · `public/matcher.js` (understanding requests) · `public/i18n.js` (all wording in 3 languages) · `public/tasks*.json` (task steps).

## Future plans

- Screen help on laptop (showing where to click)
- Android app with a floating assistant over other apps
- More Indian languages
