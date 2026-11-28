# Saathi — build brief for Claude Code

This file is the complete brief for this project. Read it fully before writing code, then build it in the order given in "Build order". Commit after each working step.

## 1. What we are building

**Saathi** is a voice guide that helps older people (60+) in India learn everyday phone and laptop tasks at their own pace: talking to family on WhatsApp, paying with UPI, paying bills, health and government tasks, booking tickets, joining online classes, basic phone settings, and staying safe from fraud calls. The full task list is in section 7.

Core principle: **Saathi never does the task for the user.** It speaks one step, lets them do it with their own hands, and waits. It never rushes, never sounds annoyed, and never uses words like "galat" (wrong).

Users: age 60+, keen to learn, usually dependent on their children or grandchildren for tech help. They speak Hindi, English or Hinglish (mixing mid-sentence), with regional accents. They speak slowly, pause, use vague words ("woh hara button"). Weak eyesight. Often in noisy homes.

This is a hackathon prototype (India Runs on Voice, Round 2), not a full product. It must be reliable, simple, and demo well.

## 2. Hard requirements from the hackathon (must all pass)

1. Public GitHub repo.
2. `docker-compose.yml` at the repo root. `docker compose up --build` must start the app with one command.
3. App served on **port 3000** (`ports: - "3000:3000"`). Opening http://localhost:3000 must show the Saathi home screen, not a default server page.
4. App must start and show its main screen **without any secret keys**. This app uses no keys at all.
5. `.env.example` with placeholder values. App must start **without** a `.env` file.
6. At least ~300 lines of our own code (we will be well above this).

## 3. Tech stack (keep it simple)

- **Server:** Node.js 20 + Express. Serves the static frontend and a `/api/health` route. Nothing else.
- **Frontend:** plain HTML, CSS and JavaScript (no framework, no build step). One page, multiple screens shown/hidden with JS.
- **Voice in:** browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`). Default language `hi-IN`, toggle to `en-IN`. Works best in Chrome/Edge. Needs `localhost` or HTTPS for the mic.
- **Voice out:** browser `speechSynthesis`, rate 0.85. Prefer a Hindi voice (`hi-IN`) when available, else any Indian English voice, else default.
- **No paid services, no API keys, no AI APIs.** Everything runs free in the browser.
- **Storage:** browser `localStorage` only. No database, no login.

## 4. File structure

```
saathi/
├── CLAUDE.md
├── README.md
├── docker-compose.yml
├── Dockerfile
├── .dockerignore
├── .gitignore            # includes .env, node_modules
├── .env.example
├── package.json
├── server.js             # Express: static files, /api/health
└── public/
    ├── index.html
    ├── styles.css
    ├── app.js            # screens, state machine, flow
    ├── voice.js          # speech recognition + speech synthesis wrapper
    ├── matcher.js        # keyword matching, normalization, command detection
    └── tasks.json        # task content (steps)
```

## 5. The voice flow (core feature — works with no key)

Every spoken line from Saathi is also shown on screen in large text. The live transcript of what the user said is always shown: "Aapne kaha: ...".

**Step 1 — Home.** Large mic button at the top, text and speech: "Namaste! Boliye, aapko kya karna hai?" User taps the mic (or presses Space on laptop). No wake word. Below the mic: "Ya yahan se chuniye" and the 7 category buttons (section 7) with large emoji icons. Tapping a category shows its tasks as large buttons; tapping a task goes straight to Step 5.

**Step 2 — Request.** User speaks, e.g. "Mujhe beti ki Zoom class join karni hai." Show live transcript.

**Step 3 — Understand.** `matcher.js` matches the transcript to one of the tasks using keywords (see section 7). 

**Step 4 — Confirm.** "Aap Zoom class join karna chahte hain, sahi?" Big "Haan" and "Nahi" buttons; user can also say haan/nahi. "Nahi" → "Koi baat nahi, dobara boliye." → back to Step 2.

**Step 5 — Device.** "Aap phone pe hain ya laptop pe?" User says "phone"/"mobile" or "laptop"/"computer", or taps a button. If the task was already learned before (see Step 7), ask first: "Pichli baar aapne yeh kiya tha. Chhota hint sunenge ya poore steps?"

**Step 6 — Guide.** For each step: speak the instruction and show "Step 2 / 5" plus the instruction in very large text. Then **wait with no timer and no auto-advance**. The mic listens for commands (tap mic again if recognition stopped). Commands:
- "ho gaya" / "done" / "haan" / "ok" → "Bahut badhiya. Ab agla step..." → next step
- "phir se bolo" / "phir se" / "repeat" → repeat same step, same calm wording
- "samajh nahi aaya" / "nahi samjha" / "didn't understand" → speak the `simple` version of the step
- "ruko" / "stop" / "wait" → pause: "Jab tayyar hon, mic dabaiye."
- "peeche" / "back" → previous step
Large on-screen buttons for the same actions: **Ho gaya**, **Phir se**, **Samajh nahi aaya**, **Peeche**. Laptop shortcuts: Enter = Ho gaya, R = Phir se, Space = mic.

**Step 7 — Done.** "Aapne khud kar liya! Bahut badhiya." Save task as learned in localStorage (with count and date). Offer "Kuch aur seekhna hai?" → Home.

**Money tasks** (`isMoney: true` — GPay, train ticket): at the start of the task and again at the step marked `paymentStep: true`, say: "Apna OTP ya PIN kabhi kisi ko mat bataiye, chahe woh bank ka naam le." At the payment step: "Screen pe jo amount aur naam likha hai, zor se padhiye. Agar sahi hai, tabhi Pay dabaiye." Show a yellow safety banner. The app never asks for or stores OTPs, PINs, passwords or bank details.

## 6. When things go wrong (must handle every case)

- **Nothing heard** (no result within ~8 seconds, or `no-speech` error): "Mujhe kuch sunai nahi diya. Mic dabaake phir se boliye." No error sounds, no red colors.
- **Noise / low confidence** (best result confidence < 0.6 when the browser provides it, or transcript under 2 characters): "Thoda shor lag raha hai. Phone ko muh ke paas laakar boliye." Keep transcript visible.
- **Misheard request:** Step 4 confirmation always runs before guidance, so a wrong match is caught with "Nahi".
- **No task matched:** "Maaf kijiye, main samajh nahi paayi. Kya aap inmein se kuch karna chahte hain?" Show the 7 category buttons; user can tap one or say a category or task name.
- **Ambiguous** (two or more tasks score equally, e.g. "class join karni hai" with no app named, or "video" which fits WhatsApp video call, YouTube and Zoom): ask a choice question naming the top 2–3 tasks ("WhatsApp video call, YouTube, ya Zoom class?") with large buttons for each.
- **Mixed language / accents:** normalize transcript (lowercase, strip punctuation, collapse spaces), match against Roman Hindi, English and Devanagari keywords. Use `maxAlternatives = 3` and check all alternatives.
- **Unknown command during a step:** "Kya yeh step ho gaya? 'Ho gaya' boliye ya button dabaiye."
- **Stuck:** on the 3rd "samajh nahi aaya" for the same step, offer "Ghar walon ko bulao": opens `https://wa.me/<number>?text=<encoded message>` with "Mujhe [task name] mein madad chahiye, step [n] pe atka hoon." Family number is set in Settings; if not set, ask them to add it there.
- **Mic denied or SpeechRecognition unsupported** (e.g. Firefox): show a large calm message and switch to **tap-only mode** — the whole flow works with buttons, and steps are still read aloud.
- **speechSynthesis unavailable:** text-only, flow still works.

## 7. Tasks and matching (`matcher.js`)

17 tasks in 7 categories. Each task in `tasks.json` has a `keywords` array (Roman Hindi, English, common mis-transcriptions, Devanagari). Starting keywords below; expand them.

**👨‍👩‍👧 Baat-cheet (family)**
- `whatsapp_video` — WhatsApp video call: video call, whatsapp call, video kol, वीडियो कॉल
- `voice_note` — Send a WhatsApp voice note: voice note, bolke message, awaaz bhejni, recording bhejni, वॉइस नोट
- `send_photo` — Send a photo on WhatsApp: photo bhejni, photo, tasveer, फोटो, तस्वीर

**💰 Paise (money)** — all `isMoney: true`
- `upi_scan_pay` — Scan a QR code and pay with UPI: scan, qr, qr code, dukaan, paise dene, स्कैन, क्यूआर
- `bill_recharge` — Pay a bill or recharge a phone: bill, bijli, light bill, recharge, richarge, बिल, बिजली, रिचार्ज
- `gpay_setup` — Set up GPay for the first time: gpay, g pay, google pay, jeepay, gpay chalu, गूगल पे, जीपे

**🩺 Sehat (health)**
- `medicine_alarm` — Set a medicine reminder alarm: alarm, dawai, dawa, medicine, goli, yaad, अलार्म, दवाई, दवा
- `doctor_online` — Free online doctor consultation via eSanjeevani (government service): doctor, daktar, esanjeevani, sanjeevani, doctor se baat, डॉक्टर, संजीवनी

**🏛️ Sarkari kaam (government)**
- `life_certificate` — Digital life certificate for pensioners (Jeevan Pramaan): jeevan pramaan, life certificate, pension, pension certificate, जीवन प्रमाण, पेंशन

**🚆 Safar (travel)** — `isMoney: true`
- `train_ticket` — Book a train ticket: train, ticket, irctc, railway, rail, ट्रेन, टिकट, रेल

**📚 Seekhna (learning)**
- `zoom` — Join a Zoom class: zoom, zum, joom, ज़ूम, जूम
- `meet` — Join a Google Meet class: meet, google meet, gmeet, मीट
- `classroom` — Upload to Google Classroom: classroom, class room, homework, assignment, upload, क्लासरूम, होमवर्क
- `youtube` — Search and watch on YouTube: youtube, you tube, bhajan, recipe, gaana, video dekhna, यूट्यूब, भजन

**📱 Phone ki madad (phone help)**
- `bigger_text` — Make text bigger on the phone: akshar bade, text bada, font, chhota likha, dikhta nahi, अक्षर बड़े, बड़ा
- `download_file` — Download and open a file: download, pdf, file, khol, open, डाउनलोड, फाइल

**🛡️ Suraksha (safety)**
- `fraud_call` — What to do after a suspicious call: fraud, otp maanga, bank wala call, kyc, police wala call, dhokha, फ्रॉड, धोखा, ओटीपी. Steps: do not share OTP/PIN, hang up, block the number, call your family, report on the national cybercrime helpline 1930 or cybercrime.gov.in. This task starts with a calm, reassuring line ("Ghabraiye mat, aap sahi jagah aaye hain").

Matching rules:
- Normalize the transcript (lowercase, strip punctuation, collapse spaces). Check all `maxAlternatives` results.
- Score each task: specific keywords (e.g. "zoom", "jeevan pramaan", "qr") count 2; generic words ("video", "class", "paise", "call", "file") count 1. Mark generic keywords with a `generic` list per task.
- Highest score wins if it is clearly ahead; ties → ambiguous question (section 6); zero → no-match screen.
- Generic class words (class, online class, क्लास) without zoom/meet → "Zoom ya Google Meet?".
- Saying a category name ("paise wala kaam", "sarkari kaam") opens that category's task list.
- Command detection (ho gaya, phir se, etc.) also lives here with Hindi, English and Devanagari variants (हो गया, फिर से, समझ नहीं आया, रुको, पीछे).
- `matcher.test.js` must cover at least 30 sample phrases across all categories, including Hinglish, Devanagari and ambiguous cases.

## 8. `tasks.json` content

All 17 tasks from section 7. Top level: `categories` array (id, name, icon, taskIds) and `tasks` array. Each task:

```json
{
  "id": "zoom",
  "category": "seekhna",
  "name": "Zoom class join karna",
  "icon": "🎥",
  "isMoney": false,
  "keywords": ["..."],
  "generic": ["..."],
  "steps": {
    "phone": [ { "normal": "...", "simple": "...", "short": "...", "paymentStep": false } ],
    "laptop": [ { "normal": "...", "simple": "...", "short": "..." } ]
  }
}
```

- 4–7 steps per device. If a task only makes sense on phone (e.g. `bigger_text`, `upi_scan_pay`, `medicine_alarm`), give only `phone` steps and skip the device question. `normal` = clear instruction; `simple` = same step explained even more simply, with what the thing looks like (color, position); `short` = 3–6 word hint used for learned tasks.
- Write in simple Hinglish (Roman script). Add an English version under `en` keys or a parallel field if time allows; Hindi first.
- Government and safety tasks (`doctor_online`, `life_certificate`, `fraud_call`): keep steps general and accurate; name only the official service (eSanjeevani, Jeevan Pramaan, helpline 1930, cybercrime.gov.in) and do not invent URLs, fees or eligibility rules.
- Write realistic steps based on how these apps generally work, but add a top-level `"note": "Sample content — verify steps against current app versions"` and do not claim exact button labels you are unsure of; describe them generally ("neeche jo Join button hai").

## 9. Screens and design

Screens: Home (mic + 7 categories), Category (its tasks), Confirm, Device, Step, Done, Choose task (no-match), Maine seekha (learned tasks list with counts), Settings (language Hindi/English, family WhatsApp number, speech speed slow/normal).

Design for older eyes:
- Body text ≥ 24px, step instruction ≥ 32px, buttons ≥ 64px tall with large labels and icons.
- High contrast, warm calm colors (e.g. cream background, deep blue text, green for "Ho gaya"). No red. No small grey text.
- One main action per screen. Hindi labels by default.
- Responsive: single column on phones; on laptops a centered layout max ~640px wide.
- Visible mic state: idle / listening (pulsing) / thinking. Always show what Saathi heard.
- Respect `prefers-reduced-motion`.

## 10. Docker and config

- `Dockerfile`: `node:20-alpine`, `WORKDIR /app`, copy package files, `npm ci --omit=dev` (or `npm install --omit=dev` if no lockfile), copy source, `EXPOSE 3000`, `CMD ["node", "server.js"]`.
- `docker-compose.yml`:
  ```yaml
  services:
    saathi:
      build: .
      ports:
        - "3000:3000"
      environment:
        - PORT=3000
      restart: unless-stopped
  ```
  Do not use `env_file` (it fails when `.env` is missing).
- `.env.example`:
  ```
  # Optional. The app runs without a .env file and defaults to port 3000.
  PORT=3000
  ```
- `server.js` listens on `process.env.PORT || 3000`, host `0.0.0.0`. `GET /api/health` returns `{ ok: true }`.
- `.gitignore`: `node_modules`, `.env`.

## 11. README.md

Short and clear: what Saathi is (2–3 lines), how to run (`docker compose up --build`, open http://localhost:3000 in **Chrome**), note that the mic needs localhost or HTTPS, the voice commands list, tech used (all free, browser-based, no API keys), privacy notes (no data leaves the device except what the browser speech service needs; no OTP/PIN ever asked), and future plans (screen help on laptop, Android app with floating assistant).

## 12. Build order

1. Scaffold: package.json, server.js serving `public/`, Dockerfile, docker-compose.yml, .env.example, .gitignore. Verify `docker compose up --build` shows a page on port 3000.
2. Static UI: all screens, styles, navigation by buttons only (tap-only mode works end to end).
3. tasks.json with all 17 tasks in 7 categories.
4. voice.js: speech synthesis, then speech recognition with alternatives, confidence, errors, timeouts.
5. matcher.js: normalization, task matching, ambiguity, commands. Add a small self-test (e.g. `node matcher.test.js` or a test function) with 30+ sample phrases (see section 7).
6. Wire the full voice flow (section 5) and all error cases (section 6).
7. localStorage: learned tasks, short-hint mode, settings, family WhatsApp button.
8. README, final check against section 2. Run `docker compose up --build` from a clean clone and confirm the home screen loads with no `.env`.

## 13. Rules for working on this project

- Keep the app working after every step; make local git commits with clear messages.
- **Do NOT push to GitHub, create a remote, or publish anything.** I will test everything on my own system first and suggest changes. I will push myself when I'm ready.
- Do not add any paid service, API key, or AI API.
- Never commit `.env` or any key.
- Do not add features not described here without asking.
- Prefer clear, readable code with comments over clever code — judges may read it.
- If something in this brief is not possible in the browser, say so and propose the closest honest alternative rather than faking it.

## 14. Changes after first review (these override earlier sections)

- **Languages:** Hinglish is the default (no language screen); the header switch changes to हिन्दी (Devanagari) or English any time. Interface words and spoken lines live in `public/i18n.js`; step content in `tasks.json` (Hinglish + keywords), `tasks.hi.json` and `tasks.en.json`.
- **Layout:** a calm website layout for laptops (header with navigation and a language switch, two columns, max ~1160px wide), single column on phones. This replaces "centered layout max ~640px" in section 9.
- **Categories:** 8 (one "Phone" category holds phone settings and phone help); **50 tasks** (Zoom, Google Meet and WhatsApp split into sub-tasks shown under one group button each via `groups` in tasks.json; added: voice typing, phone silent, missed call back, block spam, cab booking, "Kya yeh fraud hai?"). The list is only a shortcut: requests not in the list go to two general guides (`settings_search` = phone Settings search with the user's own topic, `ask_google` = ask Google by voice). Still no AI and no keys.
- **Floating window:** `public/float.js` keeps the current step on top of other apps/tabs. Laptop: Document Picture-in-Picture with buttons. Phone: a website cannot draw over other apps, so it uses video Picture-in-Picture (canvas drawn as video; ⏭/⏮/⏯ via Media Session). A native Android floating app remains a future plan.
- **Text size:** A / A+ / A++ switch in the header.
- **Mood (latest):** joyful and energetic, not sad or clinical: festive colour per category (`.cat-*` in styles.css), sunrise-gradient mic and "Ho gaya", rangoli strip under the header, Saathi waves hello, time-of-day greeting, varied praise, confetti and a soft chime on every step (`public/joy.js`, chime can be turned off in Settings, confetti off with reduced motion), trophy and "N kaam seekhe" count. Text contrast stays at WCAG AA or better; still no red.
- **Usability + journey (latest round):** mic permission warning before the browser box; double "Ho gaya" ignored within 1.2s; phone bottom bar for step buttons; min 20px text, 56px buttons, 16px gaps; leave-task confirm; offline message; learning stages in `public/journey.js` (resume card, "Sirf yaad dilao", 90-day rule); family setup (pension, up to 4 pinned tasks); "Ghar walon ko batayein" share; fraud-sign check in `public/fraud.js`; installable web app (`manifest.webmanifest`, `sw.js`).
- **Design (Part B):** "warm and trustworthy". Off-white #FBF7F0, deep indigo #1E2A4A text, one marigold accent #E8A33D (mic + Done), soft green only for success, no red. Hind font self-hosted in `public/fonts` (OFL). Lucide line icons bundled in `public/icons/sprite.svg` (ISC), no emoji in the UI. Original avatar `public/avatar.svg` (pulses while speaking, marigold ring while listening). Header: logo, 112, language, text size, menu (Home / Maine seekha / Settings). Step screen is one column: instruction hero, one marigold "Ho gaya", quiet row Repeat · Didn't understand · Back.
