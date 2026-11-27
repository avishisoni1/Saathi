# Saathi 🙏

**Saathi** is a calm voice guide that helps older people (60+) in India learn everyday phone and laptop tasks at their own pace: WhatsApp video calls, UPI payments, bills, medicine alarms, eSanjeevani, Jeevan Pramaan, train tickets, online classes, YouTube, bigger text and staying safe from fraud calls.

Saathi **never does the task for you**. It says one step in Hindi / Hinglish, waits while you do it with your own hands, and moves on only when you say *"ho gaya"*. No timers, no rushing, never "galat".

Built for *India Runs on Voice* (Round 2) as a prototype.

## Run it

```bash
docker compose up --build
```

Then open **http://localhost:3000** in **Google Chrome** (or Edge).

- No `.env` file and no API keys are needed. (`.env.example` only shows the optional `PORT`.)
- The microphone works only on `http://localhost` or HTTPS. Allow the mic when Chrome asks.
- Firefox and other browsers without speech recognition: the app switches to **tap-only mode**. Everything works with big buttons, and steps are still read aloud where the browser can speak.

Without Docker (Node.js 20+):

```bash
npm install
npm start          # http://localhost:3000
npm test           # matcher self-test (66 checks)
```

## How to use

1. Tap the big mic (or press **Space**) and say what you want, e.g. *"Mujhe beti ki Zoom class join karni hai"*, or tap a category.
2. Saathi checks: *"Aap Zoom class join karna chahte hain, sahi?"*. Say **haan** or **nahi**.
3. Choose **phone** or **laptop** (phone-only tasks skip this).
4. Follow one step at a time.

### Voice commands during a step

| Say | What happens | Button / key |
|---|---|---|
| ho gaya / done / haan / ok / हो गया | Next step | **Ho gaya** / Enter |
| phir se / repeat / फिर से | Repeat this step | **Phir se** / R |
| samajh nahi aaya / didn't understand / समझ नहीं आया | Explain it more simply | **Samajh nahi aaya** |
| ruko / stop / wait / रुको | Pause until you tap the mic | — |
| peeche / back / पीछे | Previous step | **Peeche** |

Space = mic on a laptop. After the 3rd *"samajh nahi aaya"* on the same step, a **Ghar walon ko bulao** button opens WhatsApp with a ready message to the family number saved in Settings.

## What's inside

| File | Purpose |
|---|---|
| `server.js` | Tiny Express server: serves `public/`, `GET /api/health` → `{ "ok": true }` |
| `public/index.html`, `styles.css` | All screens; large text, big buttons, warm calm colours, no red |
| `public/app.js` | Screens, guide state machine, voice + button flow, error handling, localStorage |
| `public/voice.js` | Wrapper for browser `speechSynthesis` and `SpeechRecognition` (hi-IN / en-IN, 3 alternatives, 8 s timeout) |
| `public/matcher.js` | Keyword matching for Hinglish, English and Devanagari; ambiguity; commands |
| `public/tasks.json` | 17 tasks in 8 categories, each step in normal / simple / short wording |
| `matcher.test.js` | 66 checks across all categories, Hinglish, Devanagari and ambiguous phrases |

## Tech (all free, all in the browser)

- Node.js 20 + Express (static files only)
- Plain HTML, CSS and JavaScript: no framework, no build step
- Browser Web Speech API for listening and speaking
- `localStorage` for learned tasks and settings
- **No paid services, no API keys, no AI APIs, no database, no login**

## Privacy and safety

- Nothing is sent to our server. Learned tasks and settings stay in the browser's `localStorage` on this device.
- Speech recognition is done by the browser's own speech service (in Chrome this uses Google's servers). Nothing else leaves the device.
- Saathi **never asks for or stores** OTPs, PINs, passwords or bank details. Money tasks show a yellow safety banner and remind you, at the start and at the payment step, never to share your OTP or PIN and to read the amount and name aloud before paying.
- The fraud-call guide points only to the official national cybercrime helpline **1930** and **cybercrime.gov.in**.

Task steps are sample content written from how these apps generally work. Verify them against current app versions.

## Known limits

- Speech recognition quality depends on the browser and the internet connection (Chrome's recognition is online).
- Saathi's lines are in Roman Hinglish. A Hindi voice reads them well in Chrome ("Google हिन्दी"). Other voices may sound less natural.
- The English setting changes the listening language and voice. The step text is still Hinglish for now.

## Future plans

- Screen help on laptop (highlighting where to click)
- Android app with a floating assistant that stays on top of other apps
- Full English (and more Indian languages) for all steps
