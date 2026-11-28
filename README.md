# Saathi 🙏

## Try it in 1 minute

```bash
docker compose up --build
```

1. Open **http://localhost:3000** in **Chrome** (or Edge).
2. Tap the big mic and allow the microphone, or tap **"Likh kar poochhein"** under the mic and type.
3. Try **"Zoom class join karni hai"**, then follow the steps (say or press **Ho gaya**).
4. Try **"bank wale ne OTP maanga"** to see the calm safety guide.

**What's unique**
- Helps at the moment you're stuck: one step at a time, by voice, in Hinglish, हिन्दी or English. Saathi never does the task for you.
- Gets quieter as you learn: full steps first, then short hints, then just a reminder checklist.
- Safety first: never asks for an OTP, PIN or bank details; money tasks remind you at the payment step; fraud help points only to 1930 and cybercrime.gov.in.
- Works with **no API keys** and no paid or AI services. Everything runs in the browser.

**Known limits**
- Voice works in **Chrome or Edge**. Other browsers use the same flow with buttons.
- Chrome sends what you say to Google's speech service to turn it into text (needs internet).
- On a phone, a website cannot float over other apps. On a laptop, Chrome's small always-on-top window keeps the step visible.

**Saathi** is a calm voice guide that helps older people (60+) in India learn everyday phone and laptop tasks at their own pace: WhatsApp video calls, UPI payments, bills, medicine alarms, eSanjeevani, Jeevan Pramaan, train tickets, online classes, YouTube, bigger text and staying safe from fraud calls.

Saathi starts in **Hinglish** (Hindi in Roman letters). The switch in the top bar changes it to **हिन्दी** (Devanagari) or **English** at any time, even in the middle of a task.

Saathi **never does the task for you**. It says one step in your language, waits while you do it with your own hands, and moves on only when you say *"ho gaya"*. No timers, no rushing, never "galat".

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
npm test           # matcher, learning-journey and fraud-sign self-tests
```

## How to use

1. Tap the big mic (or press **Space**) and say what you want, e.g. *"Mujhe beti ki Zoom class join karni hai"*, or tap a category.
2. Saathi checks: *"Aap Zoom class join karna chahte hain, sahi?"*. Say **haan** or **nahi**.
3. Choose **phone** or **laptop** (phone-only tasks skip this).
4. Follow one step at a time.

### Ask for anything

The 50 tasks in 8 categories are only a shortcut. Zoom, Google Meet and WhatsApp are split into small tasks (join, mic, camera, share screen, leave; video call, voice note, photo, location, voice typing, forward, unread group messages), shown as one button per app that opens its own short list. You can **say anything**:
- If it matches a task ("phone ki ghanti badalni hai"), Saathi guides you step by step.
- If it is a phone setting that is not in the list ("dark mode chalu karna hai"), Saathi guides you through your phone's own **Settings search** and tells you exactly what to type ("dark mode").
- For anything else ("aaj mausam kaisa rahega"), Saathi offers two general guides: **search in Settings**, or **ask Google by voice** with your own question.

No AI and no keys are used. Steps are written in advance, not generated live by AI.

### Floating step window (stays on top of other apps)

On the step screen, press **"Chhoti khidki mein upar rakhein"** (Keep on top in a small window):
- **Laptop (Chrome / Edge):** a compact always-on-top card (about 360 × 200) shows "Step X of Y", the step in short, and one row of buttons: **Ho gaya / Phir se / Samajh nahi aaya**. **⤢** shows the full step text. It stays in sync with the main window and closes when the task ends. Open IRCTC or any website next to it; you never have to switch tabs.
- **Phone (Android Chrome):** a website cannot draw over other apps. Saathi uses the browser's floating video window instead, the same kind a video uses when you leave YouTube. It shows the step in big letters, and its ⏭ / ⏮ / ⏯ buttons mean Ho gaya / Peeche / Phir se. How many of those buttons appear depends on the phone's browser. A real Android app with a floating bubble is the next step.

### Emergency 112

A **112** button sits in the top bar on every screen. Saying *emergency, madad, ambulance, police, 112* or *आपातकाल* at any moment skips every question and shows one huge **Call 112** button (a `tel:112` link), spoken aloud. On a laptop, Saathi asks you to dial 112 from your phone.

### Official websites

Steps that use a website say "Type <official address> at the top and press Enter" and show a big **Open <address>** button: irctc.co.in, esanjeevani.mohfw.gov.in, jeevanpramaan.gov.in, cybercrime.gov.in.

### Learning journey

Each task moves through three stages: **Seekh rahe hain** (learning), **Abhyaas** (practising) and **Seekh liya** (learned, after doing it alone without "samajh nahi aaya"). Learned tasks start with "Sirf yaad dilao" (a short checklist) and go back to full steps after 90 days or if the user gets confused. Home shows an unfinished task first ("Wahin se shuru karein?"), then pinned and recent tasks. In November, pensioners see a Jeevan Pramaan card.

### Kya yeh fraud hai?

In **Suraksha**, describe a call or message by voice or typing. Saathi looks for common fraud signs (OTP/PIN asked, KYC threat, electricity cut, prize, parcel held, "police" video call, screen-sharing app, unknown link) and gives calm advice with **1930** and **cybercrime.gov.in**. It never says a call is "safe".

### Family setup and sharing

**Menu → Parents ke liye set up karein**: language, text size, speech speed, family WhatsApp number, pension yes/no and up to 4 pinned tasks. After a task, **Ghar walon ko batayein** sends a proud WhatsApp message.

### Add to home screen

**Menu → Saathi ko home screen pe jodein** installs Saathi like an app (web app manifest + a small service worker that keeps the app shell available offline). If the browser has no install box, Saathi speaks the steps.

### Text size

**A / A+ / A++** in the top bar makes everything bigger, like on government websites.

### Voice commands during a step

| Say | What happens | Button / key |
|---|---|---|
| ho gaya / done / haan / ok / हो गया | Next step | **Ho gaya** / Enter |
| phir se / repeat / फिर से | Repeat this step | **Phir se** / R |
| samajh nahi aaya / didn't understand / समझ नहीं आया | Explain it more simply | **Samajh nahi aaya** |
| ruko / stop / wait / रुको | Pause until you tap the mic | — |
| peeche / back / पीछे | Previous step | **Peeche** |
| kaam band karo / rehne do / cancel / छोड़ दो | Stop the task (asks once; Home then offers to continue later) | **Kaam band karein** |

Space = mic on a laptop. After the 3rd *"samajh nahi aaya"* on the same step, a **Ghar walon ko bulao** button opens WhatsApp with a ready message to the family number saved in Settings.

## What's inside

| File | Purpose |
|---|---|
| `server.js` | Tiny Express server: serves `public/`, `GET /api/health` → `{ "ok": true }` |
| `public/index.html`, `styles.css` | All screens as a calm website layout (two columns on laptop, one on phone); large text, big buttons, no red |
| `public/i18n.js` | Every interface word and spoken line in हिन्दी, English and Hinglish |
| `public/app.js` | Screens, guide state machine, voice + button flow, language switching, error handling, localStorage |
| `public/voice.js` | Wrapper for browser `speechSynthesis` and `SpeechRecognition` (hi-IN / en-IN, 3 alternatives, 8 s timeout) |
| `public/matcher.js` | Keyword matching for Hinglish, English and Devanagari; ambiguity; commands |
| `public/fonts/`, `public/icons/sprite.svg`, `public/avatar.svg` | Hind font (OFL, self-hosted), Lucide line icons (ISC, bundled locally), and Saathi's original avatar. No external requests. |
| `public/joy.js` | Small celebrations: colourful confetti and a soft chime (Web Audio, no files) on every step done. Chime can be turned off in Settings; confetti is skipped for reduced-motion users. |
| `public/float.js` | The floating always-on-top step window (Document Picture-in-Picture on laptop, video Picture-in-Picture on phone) |
| `public/journey.js`, `public/fraud.js` | Learning stages / reminders, and fraud-sign checks (both tested in Node) |
| `public/manifest.webmanifest`, `public/sw.js`, `public/icons/app/` | Install as an app, offline app shell, app icons |
| `public/tasks.json` | 50 tasks in 8 categories (plus 3 app groups): keywords + Hinglish steps (normal / simple / short wording), incl. two general guides for anything not listed |
| `public/tasks.hi.json`, `tasks.en.json` | The same steps in हिन्दी and English |
| `journey.test.js`, `fraud.test.js` | 24 learning-journey checks and 20 fraud-sign checks (`npm test` runs all three) |
| `matcher.test.js` | 185 checks across all categories, Hinglish, English, Devanagari, ambiguous, not-in-the-list and emergency phrases |

## Tech (all free, all in the browser)

- Node.js 20 + Express (static files only)
- Plain HTML, CSS and JavaScript: no framework, no build step
- Browser Web Speech API for listening and speaking
- `localStorage` for learned tasks and settings
- **No paid services, no API keys, no AI APIs, no database, no login**

## Privacy and safety

- **Voice recognition uses Chrome's built-in speech service.** Chrome sends the audio of what you say to Google to turn it into text, so it **needs an internet connection**. Saathi itself has no server-side voice processing and stores no recordings.
- **Settings and progress stay on this device**, in the browser's `localStorage` (language, speed, text size, family number, the "Maine seekha" list, and "Saathi ko yeh seekhna hai": the words of requests Saathi did not know, with the date, never audio; Menu → "Sab mitaayein" deletes them). Saathi's own server never receives them.
- The "Open website" buttons and the family WhatsApp button open those services directly; what you do there is between you and that service.
- Saathi **never asks for or stores** OTPs, PINs, passwords or bank details. Money tasks show a yellow safety banner and remind you, at the start and at the payment step, never to share your OTP or PIN and to read the amount and name aloud before paying.
- The fraud-call guide points only to the official national cybercrime helpline **1930** and **cybercrime.gov.in**.

Task steps are sample content written from how these apps generally work. Verify them against current app versions.

## Known limits

- Speech recognition quality depends on the browser and the internet connection (Chrome's recognition is online).
- Voices: हिन्दी uses a Hindi voice (Chrome has "Google हिन्दी"). English uses an Indian English voice. Hinglish (Roman letters) also uses an Indian English voice, because it reads Roman letters more naturally. If a voice is missing, the browser's default voice is used.
- Listening uses hi-IN for हिन्दी and Hinglish (it copes with mixed English words) and en-IN for English.

## Future plans

- Screen help on laptop (highlighting where to click)
- Android app with a floating assistant that stays on top of other apps
- More Indian languages (Tamil, Bengali, Marathi, ...)
