// Saathi - matcher.js
// ===================
// Turns what the user said into something the app can act on:
//   - which task they want   (matchRequest)
//   - a command during steps (detectCommand: ho gaya, phir se, ...)
//   - haan / nahi, phone / laptop, hint / poore steps
//
// It is plain keyword matching - no AI, no network. It understands Roman
// Hindi, English, Hinglish and Devanagari, plus common mis-hearings.
//
// Works in the browser (window.Matcher) and in Node (require) so that
// `node matcher.test.js` can test it.

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Matcher = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------
  //  Normalising text
  // ---------------------------------------------------------------

  // Lowercase, remove punctuation, collapse spaces, and smooth over small
  // Devanagari differences (nukta: ज़ = ज, chandrabindu: हाँ = हां).
  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .normalize('NFC')                 // splits ज़ into ज + ़ (nukta)
      .replace(/़/g, '')           // drop nukta
      .replace(/ँ/g, 'ं')     // chandrabindu -> anusvara
      .replace(/[।॥]/g, ' ')  // । and ॥
      .replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Roman spellings of Hindi vary a lot ("awaaz"/"awaz", "zoom"/"joom",
  // "phir"/"fir"). Fold both the keyword and the transcript the same way so
  // these count as equal. Only affects Latin letters.
  function fold(text) {
    return normalize(text)
      .replace(/ph/g, 'f')
      .replace(/sh/g, 's')
      .replace(/w/g, 'v')
      .replace(/z/g, 'j')
      .replace(/aa+/g, 'a')
      .replace(/ee+/g, 'i')
      .replace(/ii+/g, 'i')
      .replace(/oo+/g, 'u')
      .replace(/uu+/g, 'u');
  }

  // Does `text` contain `phrase` as whole word(s)? Both already folded.
  function has(text, phrase) {
    return phrase.length > 0 && (' ' + text + ' ').includes(' ' + phrase + ' ');
  }

  // Accepts a string, an array of strings, or speech alternatives
  // [{ transcript }]. Returns an array of folded, non-empty strings.
  function toTexts(input) {
    const list = Array.isArray(input) ? input : [input];
    return list
      .map((x) => (x && typeof x === 'object' ? x.transcript : x))
      .map(fold)
      .filter((t) => t.length > 0);
  }

  function hasAny(texts, phrases) {
    return texts.some((t) => phrases.some((p) => has(t, p)));
  }

  // ---------------------------------------------------------------
  //  Task data (set once with init)
  // ---------------------------------------------------------------

  let tasks = [];        // [{ id, terms: [{ phrase, weight }] }]
  let categories = [];   // [{ id, phrases: [...] }]
  const groupOf = {};    // task id -> group id ("zoom_mic" -> "zoom_all")

  // Specific keywords count 2, generic words count 1.
  function init(data) {
    tasks = data.tasks.map((t) => {
      const generic = new Set((t.generic || []).map(fold));
      const terms = [];
      const seen = new Set();
      (t.keywords || []).concat(t.generic || []).forEach((k) => {
        const phrase = fold(k);
        if (!phrase || seen.has(phrase)) return;
        seen.add(phrase);
        terms.push({ phrase, weight: generic.has(phrase) ? 1 : 2 });
      });
      return { id: t.id, terms };
    });
    // Groups (Zoom, Google Meet, WhatsApp): the app's name counts for every
    // task in the group, so "zoom" alone ties them all and opens the group,
    // while "zoom pe mute" picks the mic task.
    Object.keys(groupOf).forEach((k) => delete groupOf[k]);
    (data.groups || []).forEach((g) => {
      const phrases = (g.keywords || []).map(fold).filter(Boolean);
      g.taskIds.forEach((id) => {
        groupOf[id] = g.id;
        const task = tasks.find((t) => t.id === id);
        if (!task) return;
        phrases.forEach((phrase) => {
          if (!task.terms.some((term) => term.phrase === phrase)) task.terms.push({ phrase, weight: 2 });
        });
      });
    });
    categories = data.categories.map((c) => ({
      id: c.id,
      phrases: (c.keywords || []).map(fold).filter(Boolean),   // names are listed in keywords
    }));
  }

  // Score every task. Uses the best score across all alternatives
  // (the browser gives up to 3 guesses of what was said).
  function scoreTasks(input, onlyIds) {
    const texts = toTexts(input);
    const pool = onlyIds ? tasks.filter((t) => onlyIds.includes(t.id)) : tasks;
    return pool.map((t) => {
      let best = 0;
      let specific = false;
      texts.forEach((text) => {
        let score = 0;
        t.terms.forEach((term) => {
          if (has(text, term.phrase)) {
            score += term.weight;
            if (term.weight === 2) specific = true;
          }
        });
        best = Math.max(best, score);
      });
      return { id: t.id, score: best, specific };
    }).sort((a, b) => b.score - a.score);   // stable: ties keep tasks.json order
  }

  function matchCategory(texts) {
    // Longest phrase wins ("paise wala kaam" before "paise")
    let found = null;
    let longest = 0;
    categories.forEach((c) => {
      c.phrases.forEach((p) => {
        if (p.length > longest && texts.some((t) => has(t, p))) {
          found = c.id;
          longest = p.length;
        }
      });
    });
    return found;
  }

  // Main entry: what does the user want to do?
  // Returns one of:
  //   { type: 'task', taskId }
  //   { type: 'ambiguous', taskIds: [2-3 ids] }
  //   { type: 'group', groupId }       (e.g. just "zoom": show the Zoom list)
  //   { type: 'category', categoryId }
  //   { type: 'none' }
  function matchRequest(input) {
    const texts = toTexts(input);
    if (!texts.length) return { type: 'none' };

    const scores = scoreTasks(texts);
    const top = scores[0];
    const anySpecific = scores.some((s) => s.specific);

    // A category name with no specific task word -> open that category.
    const cat = matchCategory(texts);
    if (cat && !anySpecific) return { type: 'category', categoryId: cat };

    if (!top || top.score === 0) return { type: 'none' };

    const tied = scores.filter((s) => s.score === top.score);
    // One weak generic word alone ("chalu", "app") is not enough to pick a task.
    // Only weak, general words ("message bhejna", "chalu karna") are not
    // enough to name one task - better to say "I don't know this yet" than
    // to guess a nearby task.
    if (tied.length === 1 && !top.specific) return { type: 'none' };
    if (tied.length === 1) return { type: 'task', taskId: top.id };
    // Every tied task is in the same group -> show that group's short list.
    const g = groupOf[tied[0].id];
    if (g && tied.every((s) => groupOf[s.id] === g)) return { type: 'group', groupId: g };
    return { type: 'ambiguous', taskIds: tied.slice(0, 3).map((s) => s.id) };
  }

  // On a choice screen: which of these options did they pick?
  // Understands names ("zoom") and order ("pehla", "doosra", "teesra").
  const ORDINALS = [
    // (Plain "ek"/"do" are left out: they appear in normal Hindi sentences.)
    ['pehla', 'pehle', 'pahla', 'pahle', 'pehli', 'first', '1', 'पहला', 'पहले', 'पहली'],
    ['dusra', 'doosra', 'dusre', 'doosre', 'dusri', 'second', '2', 'दूसरा', 'दूसरे', 'दूसरी'],
    ['tisra', 'teesra', 'tisre', 'teesre', 'tisri', 'third', '3', 'तीसरा', 'तीसरे', 'तीसरी'],
  ].map((list) => list.map(fold));

  function matchAmong(input, ids) {
    const texts = toTexts(input);
    if (!texts.length || !ids || !ids.length) return null;

    const scores = scoreTasks(texts, ids);
    if (scores[0] && scores[0].score > 0 && (!scores[1] || scores[0].score > scores[1].score)) {
      return scores[0].id;
    }
    for (let i = 0; i < Math.min(ids.length, ORDINALS.length); i++) {
      if (hasAny(texts, ORDINALS[i])) return ids[i];
    }
    return null;
  }

  // On the "Yeh kaam main abhi nahi jaanti" screen: family message, Google,
  // or (for phone settings) Settings? Names or order ("pehla", "doosra").
  const NM_FAMILY = ['ghar', 'ghar vale', 'ghar valon', 'family', 'message', 'msg', 'beta', 'beti', 'bete', 'bachche', 'bachchon', 'घर', 'घरवाले', 'घरवालों', 'मैसेज', 'संदेश', 'बेटा', 'बेटी'].map(fold);
  const NM_GOOGLE = ['google', 'gugal', 'gogle', 'poochhna', 'puchna', 'search', 'गूगल', 'पूछना'].map(fold);
  const NM_SETTINGS = ['settings', 'setting', 'setings', 'सेटिंग', 'सेटिंग्स'].map(fold);
  function detectNoMatchChoice(input, withSettings) {
    const texts = toTexts(input);
    if (!texts.length) return null;
    if (withSettings && hasAny(texts, NM_SETTINGS)) return 'settings';
    if (hasAny(texts, NM_GOOGLE)) return 'google';
    if (hasAny(texts, NM_FAMILY)) return 'family';
    const order = ['family', 'google', 'settings'];
    for (let i = 0; i < (withSettings ? 3 : 2); i++) {
      if (hasAny(texts, ORDINALS[i])) return order[i];
    }
    return null;
  }

  // ---------------------------------------------------------------
  //  Commands and short answers
  // ---------------------------------------------------------------

  const f = (list) => list.map(fold);

  // Checked in this order. "samajh nahi aaya" must be tested before "haan"/"nahi" style words.
  const COMMANDS = [
    // Checked first: "kaam band karo" must not be read as anything else.
    ['quit', f(['cancel', 'cancel karo', 'kaam band', 'kaam band karo', 'band karo', 'band kar do', 'chhod do', 'chhodo', 'kaam chhodo',
      'chhodna hai', 'nahi seekhna', 'nahi karna', 'rehne do', 'rehne dijiye', 'quit', 'exit', 'stop the task', 'leave this',
      'रद्द', 'कैंसल', 'छोड़ दो', 'छोड़ो', 'काम छोड़ो', 'काम बंद', 'बंद करो', 'बंद कर दो', 'रहने दो', 'रहने दीजिए', 'नहीं करना', 'नहीं सीखना'])],
    ['simple', f(['samajh nahi aaya', 'samajh nahi aya', 'samajh nahi', 'samjh nahi', 'samjha nahi', 'nahi samjha', 'nahi samjhi',
      'nahi samajh', 'samjhao', 'samjhaiye', 'samjha do', 'aasaan karo', 'didn\'t understand', 'didnt understand', 'did not understand',
      'not understood', 'don\'t understand', 'dont understand', 'explain', 'समझ नहीं आया', 'समझ नही आया', 'समझ नहीं', 'समझ नही', 'नहीं समझा',
      'नहीं समझी', 'समझाओ', 'समझाइए', 'समझाइये'])],
    ['repeat', f(['phir se', 'phirse', 'fir se', 'firse', 'phir se bolo', 'dobara', 'dubara', 'repeat', 'again', 'once more', 'one more time',
      'फिर से', 'फिरसे', 'दोबारा', 'रिपीट'])],
    ['back', f(['peeche', 'piche', 'pichhe', 'peechhe', 'pichla', 'pichhla', 'back', 'go back', 'previous', 'पीछे', 'पिछला', 'बैक'])],
    ['stop', f(['ruko', 'ruk jao', 'rukiye', 'ruk', 'thehro', 'stop', 'wait', 'pause', 'ek minute', 'ek minat', 'रुको', 'रुकिए', 'रुकिये',
      'रुक जाओ', 'ठहरो', 'स्टॉप', 'एक मिनट'])],
    ['done', f(['ho gaya', 'ho gya', 'hogaya', 'ho gai', 'ho gayi', 'ho gaye', 'kar liya', 'kar diya', 'done', 'haan', 'han', 'ha', 'ji haan',
      'ok', 'okay', 'theek hai', 'thik hai', 'next', 'agla', 'aage', 'हो गया', 'हो गई', 'हो गयी', 'कर लिया', 'कर दिया', 'हाँ', 'हां', 'हा',
      'ठीक है', 'ओके', 'अगला', 'आगे', 'डन'])],
  ];

  // Returns 'quit' | 'simple' | 'repeat' | 'back' | 'stop' | 'done' | null
  function detectCommand(input) {
    const texts = toTexts(input);
    for (const [name, phrases] of COMMANDS) {
      if (hasAny(texts, phrases)) return name;
    }
    return null;
  }

  // Plain "na" is left out on purpose: "sahi hai na" means yes.
  const NO = f(['nahi', 'nahin', 'nai', 'no', 'nope', 'galat', 'ji nahi', 'नहीं', 'नही', 'नो', 'गलत']);
  const YES = f(['haan', 'han', 'ha', 'haa', 'ji', 'ji haan', 'sahi', 'sahi hai', 'yes', 'yeah', 'yep', 'ok', 'okay', 'theek', 'thik',
    'bilkul', 'zaroor', 'हाँ', 'हां', 'हा', 'जी', 'जी हाँ', 'सही', 'ठीक', 'बिल्कुल', 'यस', 'ओके', 'जरूर']);

  // Returns 'yes' | 'no' | null. "Nahi" wins if both appear ("ji nahi").
  function detectYesNo(input) {
    const texts = toTexts(input);
    if (hasAny(texts, NO)) return 'no';
    if (hasAny(texts, YES)) return 'yes';
    return null;
  }

  const PHONE = f(['phone', 'fon', 'mobile', 'mobail', 'smartphone', 'फोन', 'फ़ोन', 'मोबाइल', 'मोबाईल']);
  const LAPTOP = f(['laptop', 'leptop', 'labtop', 'computer', 'computar', 'kampyutar', 'pc', 'desktop', 'लैपटॉप', 'लैपटाप', 'लेपटॉप',
    'कंप्यूटर', 'कम्प्यूटर']);

  // Returns 'phone' | 'laptop' | null
  function detectDevice(input) {
    const texts = toTexts(input);
    const p = hasAny(texts, PHONE);
    const l = hasAny(texts, LAPTOP);
    if (p && !l) return 'phone';
    if (l && !p) return 'laptop';
    return null;
  }

  const SHORT = f(['chhota', 'chota', 'chhota hint', 'hint', 'short', 'thoda', 'yaad', 'sirf', 'remind', 'reminder', 'just remind',
    'छोटा', 'हिंट', 'थोड़ा', 'याद', 'सिर्फ']);
  const FULL = f(['poore', 'pure', 'poora', 'pura', 'poore steps', 'full', 'saare', 'sare', 'sab', 'all', 'पूरे', 'पूरा', 'सारे', 'सब']);

  // Returns 'short' | 'full' | null
  function detectMode(input) {
    const texts = toTexts(input);
    const s = hasAny(texts, SHORT);
    const full = hasAny(texts, FULL);
    if (s && !full) return 'short';
    if (full && !s) return 'full';
    return null;
  }

  // ---------------------------------------------------------------
  //  Requests that are not in the task list
  // ---------------------------------------------------------------

  // Words that mean "I want to change something on my phone". When nothing in
  // the list matches but these appear, Saathi guides through the phone's own
  // Settings search, which works for ANY setting.
  const SETTING_WORDS = f(['setting', 'settings', 'badalna', 'badalni', 'badalne', 'badlo', 'change', 'chalu karna', 'chalu karni',
    'band karna', 'band karni', 'on karna', 'on karni', 'off karna', 'off karni', 'turn on', 'turn off', 'enable', 'disable',
    'सेटिंग', 'सेटिंग्स', 'बदलना', 'बदलनी', 'बदलने', 'चालू करना', 'चालू करनी', 'बंद करना', 'बंद करनी']);

  function isSettingsIntent(input) {
    return hasAny(toTexts(input), SETTING_WORDS);
  }

  // Filler words we drop to find the topic: "mujhe phone mein dark mode
  // chalu karna hai" -> "dark mode".
  const FILLER = new Set(f(['mujhe', 'mujhko', 'muje', 'mera', 'meri', 'mere', 'apna', 'apni', 'phone', 'mobile', 'fon', 'mein', 'me',
    'pe', 'par', 'ka', 'ki', 'ke', 'ko', 'se', 'kaise', 'kese', 'kya', 'karna', 'karni', 'karne', 'karo', 'kar', 'hai', 'hain', 'ho',
    'chahiye', 'chahta', 'chahti', 'hoon', 'hu', 'setting', 'settings', 'badalna', 'badalni', 'badalne', 'badlo', 'change', 'chalu',
    'band', 'on', 'off', 'turn', 'enable', 'disable', 'batao', 'bataiye', 'please', 'plz', 'ji', 'wala', 'wali', 'wale', 'i', 'want',
    'to', 'how', 'do', 'my', 'the', 'a', 'an', 'in', 'of', 'on', 'can', 'you', 'me', 'help', 'with', 'is', 'it', 'and',
    'मुझे', 'मेरा', 'मेरी', 'मेरे', 'फोन', 'मोबाइल', 'में', 'पे', 'पर', 'का', 'की', 'के', 'को', 'से', 'कैसे', 'क्या', 'करना', 'करनी',
    'करने', 'करो', 'है', 'हैं', 'चाहिए', 'सेटिंग', 'सेटिंग्स', 'बदलना', 'बदलनी', 'चालू', 'बंद', 'बताओ', 'बताइए', 'जी', 'वाला', 'वाली']));

  // Pull the meaningful words out of a sentence (keeps the user's own spelling).
  function extractTopic(text, maxWords) {
    const words = normalize(text).split(' ').filter(Boolean);
    const kept = words.filter((w) => !FILLER.has(fold(w)));
    return kept.slice(0, maxWords || 4).join(' ');
  }

  // ---------------------------------------------------------------
  //  Emergency
  // ---------------------------------------------------------------

  const EMERGENCY = f(['emergency', 'emergancy', 'emerjency', 'madad', 'ambulance', 'embulance', 'ambulence', 'police', 'polis',
    '112', 'one one two', 'ek ek do', 'आपातकाल', 'आपात', 'इमरजेंसी', 'एमरजेंसी', 'मदद', 'एम्बुलेंस', 'एंबुलेंस', 'पुलिस']);

  // True when the user asks for urgent help. Checked before anything else.
  function isEmergency(input) {
    return hasAny(toTexts(input), EMERGENCY);
  }

  return {
    init,
    isEmergency,
    isSettingsIntent,
    extractTopic,
    normalize,
    fold,
    scoreTasks,
    matchRequest,
    matchAmong,
    detectNoMatchChoice,
    detectCommand,
    detectYesNo,
    detectDevice,
    detectMode,
  };
});
