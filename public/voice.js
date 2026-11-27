// Saathi - voice.js
// =================
// A small, careful wrapper around the browser's free speech features:
//   - speechSynthesis      -> Saathi speaks (Voice.speak)
//   - SpeechRecognition    -> Saathi listens (Voice.listen)
// No API keys, no paid services. Works best in Chrome / Edge.
// The mic only works on http://localhost or HTTPS.
//
// Everything here fails gently: if a feature is missing, the app keeps
// working with text and buttons.

(function (root) {
  'use strict';

  const synth = root.speechSynthesis || null;
  const Recognition = root.SpeechRecognition || root.webkitSpeechRecognition || null;

  const NO_RESULT_MS = 8000;   // "nothing heard" if no final result in ~8 s

  const settings = {
    lang: 'hinglish',          // 'hi' (हिन्दी), 'en' (English) or 'hinglish'
    rate: 0.85,                // calm, slow speech
  };

  // Listening language: Hindi and Hinglish speakers -> hi-IN (it also
  // understands mixed English words); English -> en-IN.
  const recognitionLang = () => (settings.lang === 'en' ? 'en-IN' : 'hi-IN');

  // ---------------------------------------------------------------
  //  Speaking
  // ---------------------------------------------------------------

  let voices = [];
  let speakId = 0;             // lets a newer speak() cancel an older one
  let keepAlive = null;

  function loadVoices() {
    if (!synth) return;
    voices = synth.getVoices() || [];
  }
  if (synth) {
    loadVoices();
    // Chrome loads voices asynchronously.
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', loadVoices);
    else synth.onvoiceschanged = loadVoices;
  }

  // Pick the best voice for the text we are about to say:
  //   हिन्दी (Devanagari) -> Hindi voice, else Indian English, else default
  //   English             -> Indian English voice, else any English, else default
  //   Hinglish (Roman)    -> Indian English voice first, because it reads Roman
  //                          letters naturally; else Hindi voice, else default
  function pickVoice() {
    if (!voices.length) loadVoices();
    const byLang = (prefix) => voices.find((v) => v.lang && v.lang.replace('_', '-').toLowerCase().startsWith(prefix));
    const hindi = byLang('hi-in') || byLang('hi');
    const indianEnglish = byLang('en-in');
    if (settings.lang === 'hi') return hindi || indianEnglish || null;
    if (settings.lang === 'en') return indianEnglish || byLang('en') || null;
    return indianEnglish || hindi || null;
  }

  // Speak text. Resolves when finished (or right away if speech is not
  // available). Resolves { interrupted: true } if something newer took over,
  // so the app knows not to start listening.
  function speak(text) {
    const id = ++speakId;
    if (!synth || !text) return Promise.resolve({ spoken: false });

    synth.cancel();
    clearInterval(keepAlive);

    return new Promise((resolve) => {
      let finished = false;
      const finish = (result) => {
        if (finished) return;
        finished = true;
        clearInterval(keepAlive);
        clearTimeout(safety);
        resolve(id === speakId ? result : { interrupted: true });
      };

      const u = new SpeechSynthesisUtterance(text);
      const voice = pickVoice();
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      else u.lang = settings.lang === 'hi' ? 'hi-IN' : 'en-IN';
      u.rate = settings.rate;
      u.pitch = 1;
      u.onend = () => finish({ spoken: true });
      u.onerror = (e) => finish({ spoken: false, error: e && e.error });

      // Safety net: some browsers never fire onend. Estimate a generous time.
      const estimateMs = 4000 + (text.length * 110) / settings.rate;
      const safety = setTimeout(() => finish({ spoken: true }), estimateMs);

      // Chrome sometimes stops long speech after ~15 s; a gentle nudge keeps it going.
      keepAlive = setInterval(() => {
        if (synth.speaking && !synth.paused) { synth.pause(); synth.resume(); }
      }, 10000);

      synth.speak(u);
    });
  }

  function stopSpeaking() {
    speakId++;
    clearInterval(keepAlive);
    if (synth) synth.cancel();
  }

  // ---------------------------------------------------------------
  //  Listening
  // ---------------------------------------------------------------

  let current = null;          // the active recognition session, if any
  let host = null;             // another window to listen from (the floating mini window)

  // While the floating window is open, the main tab may be hidden; listening
  // from the visible mini window keeps the mic working.
  function setHost(win) { host = win || null; }
  function RecognitionCtor() {
    try {
      const R = host && !host.closed && (host.SpeechRecognition || host.webkitSpeechRecognition);
      if (R) return R;
    } catch (e) { /* window gone */ }
    return Recognition;
  }

  // Listen once. Resolves with one of:
  //   { ok: true, alternatives: [{ transcript, confidence }, ...] }
  //   { ok: false, reason: 'no-speech' | 'denied' | 'unsupported' | 'no-mic' | 'network' | 'aborted' | 'error' }
  // options.onInterim(text) is called with live words while the user speaks.
  function listen(options) {
    const opts = options || {};
    if (!Recognition) return Promise.resolve({ ok: false, reason: 'unsupported' });

    stopListening();           // only one session at a time

    return new Promise((resolve) => {
      const Ctor = RecognitionCtor();
      const rec = new Ctor();
      rec.lang = recognitionLang();
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 3;

      let done = false;
      let finalAlternatives = null;
      let lastInterim = '';

      const finish = (result) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (current === session) current = null;
        try { rec.abort(); } catch (e) { /* already stopped */ }
        resolve(result);
      };

      // Nothing heard within ~8 seconds -> stop and report "no-speech".
      const timer = setTimeout(() => {
        if (lastInterim) {
          // The user was speaking; use what we have rather than throw it away.
          finish({ ok: true, alternatives: [{ transcript: lastInterim, confidence: 0 }] });
        } else {
          finish({ ok: false, reason: 'no-speech' });
        }
      }, NO_RESULT_MS);

      rec.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) {
            finalAlternatives = [];
            for (let j = 0; j < result.length; j++) {
              finalAlternatives.push({
                transcript: (result[j].transcript || '').trim(),
                confidence: typeof result[j].confidence === 'number' ? result[j].confidence : 0,
              });
            }
            finish({ ok: true, alternatives: finalAlternatives });
            return;
          }
          lastInterim = (result[0] && result[0].transcript || '').trim();
          if (opts.onInterim && lastInterim) opts.onInterim(lastInterim);
        }
      };

      rec.onerror = (event) => {
        const map = {
          'no-speech': 'no-speech',
          'not-allowed': 'denied',
          'service-not-allowed': 'denied',
          'audio-capture': 'no-mic',
          'network': 'network',
          'aborted': 'aborted',
        };
        finish({ ok: false, reason: map[event.error] || 'error' });
      };

      // Recognition ended on its own without a final result.
      rec.onend = () => {
        if (lastInterim) finish({ ok: true, alternatives: [{ transcript: lastInterim, confidence: 0 }] });
        else finish({ ok: false, reason: 'no-speech' });
      };

      const session = { rec, cancel: () => finish({ ok: false, reason: 'aborted' }) };
      current = session;

      try {
        rec.start();
      } catch (err) {
        finish({ ok: false, reason: 'error' });
      }
    });
  }

  // Stop listening now (e.g. the user tapped a button instead).
  function stopListening() {
    if (current) current.cancel();
  }

  function isListening() {
    return !!current;
  }

  // ---------------------------------------------------------------
  //  Settings
  // ---------------------------------------------------------------

  function setLang(lang) { settings.lang = ['hi', 'en', 'hinglish'].includes(lang) ? lang : 'hinglish'; }
  function setRate(rate) { settings.rate = rate; }

  root.Voice = {
    canSpeak: !!synth,
    canListen: !!Recognition,
    speak,
    stopSpeaking,
    listen,
    stopListening,
    isListening,
    setLang,
    setRate,
    setHost,
  };
})(window);
