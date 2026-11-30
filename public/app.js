// Saathi - app.js
// ===============
// Screens, the guide state machine, and the voice + button flow.
// Core rule: Saathi never does the task. It says ONE step, then waits -
// no timers, no auto-advance - until the user says / taps "Ho gaya".
//
// Flow:  [Choose language] -> Home -> Confirm -> [Hint or full?] -> Device -> Steps -> Done
// Every spoken line is also shown on screen, and every voice action has a
// big button, so the app works fully without a mic ("tap-only mode").
//
// Languages: 'hi' (हिन्दी), 'en' (English), 'hinglish'. All words come from
// i18n.js (interface + spoken lines) and tasks*.json (task steps).

(function () {
  'use strict';

  // Below this browser confidence we ask the user to speak again.
  // (0 means the browser did not report a confidence, so we ignore it.)
  const MIN_CONFIDENCE = 0.6;
  const LANGS = ['hi', 'en', 'hinglish'];

  // ---------- Data ----------
  let DATA = { categories: [], tasks: [] };   // tasks.json (keywords + Hinglish text)
  const TRANSLATIONS = {};                    // { hi: tasks.hi.json, en: tasks.en.json }
  const TASKS = {};                           // task id -> task
  const CATS = {};                            // category id -> category
  const GROUPS = {};                          // group id -> group (Zoom, Google Meet, WhatsApp)
  const GROUP_OF = {};                        // task id -> group id

  // ---------- App state ----------
  const state = {
    lang: 'hinglish',
    screen: null,
    prevScreen: 'home',      // where "Wapas" from Settings / Maine seekha returns
    rerender: null,          // re-draws the current screen (used when the language changes)
    expect: null,            // answer we wait for: request | choice | confirm | mode | device | step | more
    task: null,              // current task object
    device: null,            // 'phone' | 'laptop'
    mode: 'full',            // 'full' | 'short' (short hints for learned tasks)
    stepIndex: 0,
    variant: 'normal',       // which wording of the step is showing
    confused: {},            // step index -> how many times "samajh nahi aaya"
    choices: [],             // task ids offered on the choose / category screen
    tapOnly: false,          // true when the mic cannot be used
    // Microphone permission: 'granted' | 'prompt' | 'denied' | 'unknown'.
    // Saathi never opens the mic (and the browser's permission box) by itself
    // until permission is granted; the first time, the user taps the mic and
    // is told what box will appear.
    mic: 'unknown',
    micWarned: false,
    // For requests not in the list: what the user asked, used inside the
    // general guides ("Settings mein likhiye: dark mode", "Google se poochhiye: ...")
    topics: { setting: '', question: '' },
    run: { confused: 0, familyCalled: false },   // this run: for "done without help"
  };

  let sayGen = 0;            // increases with every new line, so old "listen after" calls are dropped

  const $ = (id) => document.getElementById(id);
  const hasVoice = () => typeof window.Voice !== 'undefined';

  // A Lucide line icon from the local sprite (icons/sprite.svg).
  function icon(name, cls) {
    return `<svg class="icon ${cls || ''}" aria-hidden="true" focusable="false"><use href="icons/sprite.svg#${name}"></use></svg>`;
  }
  // An icon followed by plain text (text is escaped by the browser via a text node).
  function setIconText(el, name, text) {
    el.innerHTML = icon(name);
    el.appendChild(document.createTextNode(' ' + text));
  }

  // =====================================================================
  //  Language helpers
  // =====================================================================

  // Current language pack (interface words + spoken lines)
  function T() {
    return window.I18N[state.lang] || window.I18N.hinglish;
  }

  // A task's name / label / intro in the current language (Hinglish is the base).
  function taskText(task, field) {
    const tr = TRANSLATIONS[state.lang];
    const t = tr && tr.tasks[task.id];
    return (t && t[field]) || task[field] || '';
  }

  // One step's text in the current language.
  function stepText(task, device, index, variant) {
    const tr = TRANSLATIONS[state.lang];
    const steps = tr && tr.tasks[task.id] && tr.tasks[task.id].steps && tr.tasks[task.id].steps[device];
    const step = (steps && steps[index]) || task.steps[device][index];
    return fillTopic(task, step[variant] || step.normal);
  }

  // General guides contain {topic}: put in what the user asked for, or a
  // gentle default ("jo setting chahiye uska naam").
  function fillTopic(task, text) {
    if (!task.fallback || text.indexOf('{topic}') === -1) return text;
    const own = task.fallback === 'setting' ? state.topics.setting : state.topics.question;
    const fallback = task.fallback === 'setting' ? T().topicSetting : T().topicQuestion;
    return text.split('{topic}').join(own ? `"${own}"` : fallback);
  }

  // A group's name / label in the current language.
  function groupText(group, field) {
    const tr = TRANSLATIONS[state.lang];
    const t = tr && tr.groups && tr.groups[group.id];
    return (t && t[field]) || group[field] || '';
  }

  function categoryName(cat) {
    const tr = TRANSLATIONS[state.lang];
    return (tr && tr.categories[cat.id]) || cat.name;
  }

  // Fill every element marked data-t="key" with the word in the current language.
  function applyStaticText() {
    const t = T();
    document.documentElement.lang = state.lang === 'hi' ? 'hi' : 'en';
    document.querySelectorAll('[data-t]').forEach((el) => {
      const value = t[el.dataset.t];
      if (typeof value === 'string') el.textContent = value;
    });
    document.querySelectorAll('[data-t-ph]').forEach((el) => {
      el.placeholder = t[el.dataset.tPh] || '';
    });
    $('mic').setAttribute('aria-label', t.micAria);
    $('text-size').setAttribute('aria-label', t.textSize);
    document.querySelectorAll('.lang-switch [data-lang]').forEach((b) => {
      const on = b.dataset.lang === state.lang;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    fillCategories($('home-categories'), openCategory);
    setMicState('idle');
  }

  // Change language: save it, update every word, and redraw the current screen.
  function setLanguage(lang) {
    if (!LANGS.includes(lang)) return;
    state.lang = lang;
    settings.language = lang;
    save(KEY_SETTINGS, settings);
    if (hasVoice()) Voice.setLang(lang);
    applyStaticText();
    if (!state.rerender) return goHome();
    state.rerender();
  }

  // =====================================================================
  //  Small UI helpers
  // =====================================================================

  // Show one screen, hide the rest, and move the speech bubble and the
  // mic panel into that screen's slots.
  function showScreen(name, rerender) {
    // Remember where we were when opening Settings / Maine seekha,
    // so "Wapas" can return there (even in the middle of a task).
    const isSide = (s) => s === 'learned' || s === 'settings';
    if (isSide(name) && !isSide(state.screen)) state.prevScreen = state.screen;
    state.screen = name;
    state.rerender = rerender || null;
    // The volume hint belongs to Home only (never on step screens).
    if (name !== 'home') $('volume-tip').hidden = true;

    if (hasVoice()) Voice.stopListening();
    // The floating window belongs to a task in progress; close it elsewhere.
    if (name !== 'step' && name !== 'done' && window.FloatGuide && FloatGuide.isOpen()) FloatGuide.close();

    document.querySelectorAll('.screen').forEach((s) => { s.hidden = s.id !== 'screen-' + name; });
    document.querySelectorAll('.menu [data-nav]').forEach((b) => b.classList.toggle('active', b.dataset.nav === name));
    closeMenu();

    const screenEl = $('screen-' + name);
    moveInto(screenEl.querySelector('.say-slot'), $('say'));
    const micSlot = name === 'step' ? $('step-actions').querySelector('.mic-slot') : screenEl.querySelector('.mic-slot');
    moveInto(micSlot, $('mic-panel'));
    placeStepActions();
    setMicState('idle');
    setSay('');
    if (isSide(name) && hasVoice()) Voice.stopSpeaking();
    window.scrollTo(0, 0);
  }

  // Phones: the step buttons go into a bar fixed at the bottom of the screen,
  // so "Ho gaya", "Phir se", "Samajh nahi aaya" and "Ghar walon ko bulao" are
  // always visible without scrolling. Laptops: they stay under the step.
  const phoneMQ = window.matchMedia('(max-width: 600px)');
  function placeStepActions() {
    const toBar = phoneMQ.matches && state.screen === 'step';
    const target = toBar ? $('phone-bar') : $('actions-slot');
    if ($('step-actions').parentElement !== target) target.appendChild($('step-actions'));
    $('phone-bar').hidden = !toBar;
    document.body.classList.toggle('has-bar', toBar);
  }

  // Put a shared element into a slot, or hide it if the screen has no slot.
  function moveInto(slot, el) {
    if (slot) {
      slot.appendChild(el);
      el.classList.remove('parked');
      el.dataset.parked = '';
    } else {
      el.dataset.parked = '1';
    }
    el.hidden = !slot || (el.id === 'say' && !$('say-text').textContent);
  }

  // Show a line in the speech bubble (hidden when empty).
  function setSay(text) {
    $('say-text').textContent = text || '';
    $('say').hidden = !text || $('say').dataset.parked === '1';
    pushFloat();
  }

  // Say something: show it on screen and speak it.
  // `display` lets the screen show different text than what is spoken
  // (on the step screen the instruction already sits in its own big box).
  // Resolves when speaking is finished.
  // `text` may be a function that builds the line from the language
  // files. In Hinglish mode the screen shows Hinglish, but the line is built
  // again in हिन्दी and spoken with the Hindi voice: an English voice cannot
  // pronounce Roman-letter Hindi ("ab" became "A flat", "ho gaya" "higya").
  function inLang(lang, make) {
    const keep = state.lang;
    state.lang = lang;
    try { return make(); } finally { state.lang = keep; }
  }
  function lineOf(text) {
    if (typeof text !== 'function') return { show: text || '', speak: text || '', lang: null };
    const show = text() || '';
    if (state.lang === 'hinglish' && hasVoice() && Voice.hasHindiVoice()) {
      return { show, speak: inLang('hi', text) || show, lang: 'hi' };
    }
    return { show, speak: show, lang: null };
  }
  let lastLine = null;   // for "tap to hear again"
  function say(text, display, opts) {
    sayGen++;
    const line = lineOf(text);
    lastLine = line;
    setSay(display === undefined ? line.show : display);
    if (!hasVoice()) return Promise.resolve({ spoken: false });
    Voice.stopListening();          // never listen to ourselves
    if (!Voice.canSpeak) return Promise.resolve({ spoken: false });
    showVolumeTipOnce();
    // The avatar gently pulses while Saathi is speaking.
    const myGen = sayGen;
    document.body.classList.add('is-speaking');
    document.body.classList.remove('talk-boundary');
    // Word highlight: the step text is the last part of what is spoken.
    // Same language: exact position. Spoken in Hindi while Hinglish is shown:
    // the matching position by share of the sentence.
    let from = -1;
    let len = 0;
    if (opts && typeof opts.stepText === 'function') {
      const spokenStep = line.lang ? inLang(line.lang, opts.stepText) : opts.stepText();
      from = line.speak.length - spokenStep.length;
      len = spokenStep.length;
    }
    return Voice.speak(line.speak, {
      lang: line.lang,
      onBoundary: (charIndex) => {
        if (myGen !== sayGen) return;
        mouthPulse();
        if (from < 0 || charIndex < from) return;
        if (line.lang) highlightWord(-1, (charIndex - from) / Math.max(1, len));
        else highlightWord(charIndex - from);
      },
    }).then((res) => {
      if (myGen === sayGen) {
        document.body.classList.remove('is-speaking', 'talk-boundary');
        highlightWord(-1);
      }
      return res;
    });
  }

  // ---- Moving avatar -------------------------------------------------
  // The avatar's mouth opens at each spoken word (when the voice reports
  // words); otherwise a gentle talking loop runs while speaking (CSS).
  let mouthTimer = null;
  function mouthPulse() {
    document.body.classList.add('talk-boundary', 'mouth-open');
    clearTimeout(mouthTimer);
    mouthTimer = setTimeout(() => document.body.classList.remove('mouth-open'), 140);
  }
  // A small nod and smile when a step is done.
  function avatarNod() {
    document.body.classList.remove('avatar-nod');
    void document.body.offsetWidth;            // restart the animation
    document.body.classList.add('avatar-nod');
    setTimeout(() => document.body.classList.remove('avatar-nod'), 800);
  }
  // Use the avatar drawing inline (not as a picture) so its eyes and mouth can move.
  async function inlineAvatar() {
    const img = document.querySelector('#say .avatar img');
    if (!img) return;
    try {
      const svg = await (await fetch('avatar.svg')).text();
      const box = document.createElement('span');
      box.innerHTML = svg.replace('id="round"', 'id="av-round"').replace('url(#round)', 'url(#av-round)');
      const el = box.querySelector('svg');
      if (!el) return;
      el.setAttribute('aria-hidden', 'true');
      el.classList.add('avatar-svg');
      img.replaceWith(el);
    } catch (e) { /* keep the still picture */ }
  }

  // ---- Highlight the word being spoken in the step text ---------------
  // The step text is split into words; each knows where it starts.
  function setStepWords(text) {
    const box = $('step-text');
    box.textContent = '';
    let pos = 0;
    text.split(/(\s+)/).forEach((part) => {
      if (!part) return;
      if (/^\s+$/.test(part)) box.appendChild(document.createTextNode(part));
      else {
        const w = document.createElement('span');
        w.className = 'w';
        w.dataset.start = pos;
        w.dataset.end = pos + part.length;
        w.textContent = part;
        box.appendChild(w);
      }
      pos += part.length;
    });
  }
  function highlightWord(pos, share) {
    const box = $('step-text');
    const old = box.querySelector('.w.speaking');
    if (old) old.classList.remove('speaking');
    if (state.screen !== 'step') return;
    const words = box.querySelectorAll('.w');
    if (typeof share === 'number') {
      const w = words[Math.min(words.length - 1, Math.floor(share * words.length))];
      if (w) w.classList.add('speaking');
      return;
    }
    if (pos < 0) return;
    for (const w of words) {
      if (pos >= Number(w.dataset.start) && pos < Number(w.dataset.end) + 1) { w.classList.add('speaking'); return; }
    }
  }

  // Read something aloud again without changing the screen (tap to hear).
  function speakAgain(text, lang) {
    if (!text || !hasVoice() || !Voice.canSpeak) return;
    Voice.stopListening();
    sayGen++;
    const myGen = sayGen;
    document.body.classList.add('is-speaking');
    Voice.speak(text, { lang: lang || null }).then(() => { if (myGen === sayGen) document.body.classList.remove('is-speaking'); });
  }
  // Tapped text: Saathi's last message or the step are read in the voice's
  // language; other text as it is shown.
  function speakTapped(el) {
    if (el.id === 'say-text' && lastLine) return speakAgain(lastLine.speak, lastLine.lang);
    if (el.id === 'step-text' && state.task && state.device) {
      const variant = state.mode === 'short' && state.variant === 'normal' ? 'short' : state.variant;
      const line = lineOf(() => stepText(state.task, state.device, state.stepIndex, variant));
      return speakAgain(line.speak, line.lang);
    }
    return speakAgain(el.textContent.trim());
  }

  // "Awaaz nahi aa rahi? Phone ki awaaz badhaiye." - shown the first time only.
  const KEY_TIP = 'saathi.volumeTipSeen';
  function showVolumeTipOnce() {
    if (load(KEY_TIP, false) || !$('volume-tip').hidden || state.screen !== 'home') return;
    $('volume-tip').hidden = false;
  }
  function closeVolumeTip() {
    $('volume-tip').hidden = true;
    save(KEY_TIP, true);
  }

  // Say something and wait for the user.
  // Only on a task step does the mic open by itself: 2 seconds after Saathi
  // finishes speaking, for up to 10 seconds, listening only for step commands.
  // Everywhere else (Home, questions, describing a problem) the mic opens
  // only when the user taps it or presses Space.
  const AUTO_LISTEN_DELAY_MS = 2000;
  const AUTO_LISTEN_WINDOW_MS = 10000;
  function ask(text, display, opts) {
    const myGen = sayGen + 1;
    return say(text, display, opts).then((res) => {
      if (myGen !== sayGen || (res && res.interrupted)) return;
      if (state.expect !== 'step') return;
      if (settings.autoListen === 'off') return;                // turned off in Settings
      if (state.mic !== 'granted') return;   // never pop up the permission box unasked
      setTimeout(() => {
        if (myGen !== sayGen || state.expect !== 'step' || Voice.isListening()) return;
        startListening(false, true);
      }, AUTO_LISTEN_DELAY_MS);
    });
  }

  // Mic look: idle / listening (pulsing) / thinking
  let lastMicState = 'idle';
  function setMicState(micState) {
    const t = T();
    // A soft sound when the mic opens, a different one when it closes.
    if (window.Joy && micState !== lastMicState) {
      if (micState === 'listening') Joy.cue('open');
      else if (lastMicState === 'listening') Joy.cue('close');
    }
    lastMicState = micState;
    $('mic-label').textContent = micState === 'listening' ? t.micListening : t.micShort;
    $('mic-word').textContent = micState === 'listening' ? t.micListening : t.micShort;
    $('mic').dataset.state = micState;
    $('mic-panel').dataset.state = micState;
    document.body.classList.toggle('is-listening', micState === 'listening');
    if (micState === 'listening') document.body.classList.remove('is-speaking');
    let text = t.micIdle;
    if (micState === 'listening') text = t.micListening;
    else if (micState === 'thinking') text = t.micThinking;
    else if (state.screen === 'step') text = state.mic === 'granted' ? t.micStepIdle : t.micIdle;
    $('mic-status').textContent = text;
    pushFloat();
  }

  // "Aapne kaha: ..." - always show what Saathi heard.
  function showHeard(text) {
    $('heard').hidden = !text;
    $('heard-text').textContent = text || '';
    const stepHeard = $('step-heard');
    stepHeard.hidden = !text || state.screen !== 'step';
    stepHeard.textContent = text ? T().heard + ' ' + text : '';
    pushFloat();
  }

  // Build a category tile: soft coloured icon, name, number of tasks.
  function categoryTile(cat, index, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cat-tile cat-' + cat.id;          // each category has its own festive colour
    b.innerHTML = '<span class="cat-ic">' + icon(cat.icon) + '</span><span class="cat-name"></span><span class="cat-count"></span>';
    b.querySelector('.cat-name').textContent = categoryName(cat);
    b.querySelector('.cat-count').textContent = T().tasksCount(cat.taskIds.length);
    b.addEventListener('click', onClick);
    return b;
  }

  // Build a big task button.
  function taskButton(task, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'task-btn cat-' + task.category;
    b.innerHTML = '<span class="task-ic">' + icon(task.icon) + '</span><span class="task-label"></span>' + icon('chevron-right', 'chev');
    b.querySelector('.task-label').textContent = taskText(task, 'label');
    b.addEventListener('click', onClick);
    return b;
  }

  // Big round icon in the task's category colour (confirm / device / mode screens)
  function setDialogIcon(id, task) {
    $(id).className = 'dialog-icon cat-' + task.category;
    $(id).innerHTML = icon(task.icon);
  }

  function fillCategories(container, onPick) {
    container.innerHTML = '';
    DATA.categories.forEach((cat, i) => container.appendChild(categoryTile(cat, i, () => onPick(cat.id))));
  }

  // Join names the way people speak: "A, B, ya C" / "A, B, or C"
  function orList(names) {
    if (names.length <= 1) return names.join('');
    return names.slice(0, -1).join(', ') + ', ' + T().or + ' ' + names[names.length - 1];
  }

  // =====================================================================
  //  Screens
  // =====================================================================

  // Step 1 - Home. The user taps the mic (or presses Space) to speak.
  // `listenAfter` = start listening right away (after "Nahi" or "Kuch aur seekhna hai? Haan").
  function goHome(listenAfter, line) {
    resetTask();
    state.topics = { setting: '', question: '' };
    showScreen('home', () => goHome());
    state.expect = 'request';
    updateLearnedPill();
    renderHomeLists();
    const text = () => (typeof line === 'function' ? line() : line) || greeting();
    return listenAfter ? ask(text) : say(text);
  }

  // "Suprabhat ji!" in the morning, "Shubh sandhya ji!" in the evening.
  function greeting() {
    const h = new Date().getHours();
    if (h >= 4 && h < 12) return T().greetMorning;
    if (h >= 17 && h < 22) return T().greetEvening;
    return T().greetDay;
  }

  // Home, top to bottom: (1) unfinished task, seasonal card, (2) "Aapke kaam"
  // pinned by family, (3) the mic, (4) "Haal hi mein", (5) "Sab kaam dekhein".
  // Learned tasks never appear on Home unless the family pinned them.
  function renderHomeLists() {
    const t = T();
    const progress = getProgress();

    const r = getResume();
    $('resume-card').hidden = !r;
    if (r) $('resume-text').textContent = t.resumeQ(taskText(TASKS[r.taskId], 'label'), r.stepIndex + 1, r.total);

    // November + pension: a gentle reminder about Jeevan Pramaan (no deadlines).
    $('season-card').hidden = !(new Date().getMonth() === 10 && settings.pension === 'yes' && TASKS.life_certificate);

    const pinned = (settings.pinned || []).filter((id) => TASKS[id]).slice(0, 4);
    fillTaskList($('pinned-list'), pinned);
    $('pinned-sec').hidden = pinned.length === 0;

    const recent = Journey.recent(progress, Date.now()).filter((id) => TASKS[id] && !pinned.includes(id));
    fillTaskList($('recent-list'), recent, true);
    $('recent-sec').hidden = recent.length === 0;

    // New users with no history see the whole category grid right away.
    const isNew = Object.keys(progress).length === 0;
    $('home-cats').hidden = !isNew;
    $('all-btn-wrap').hidden = isNew;
  }

  // A list of task buttons, optionally with their stage ("Yaad aa raha hai").
  function fillTaskList(container, ids, withStage) {
    container.innerHTML = '';
    ids.forEach((id) => {
      const b = taskButton(TASKS[id], () => startTask(id));
      if (withStage) {
        const s = stageOf(id);
        const tag = document.createElement('span');
        tag.className = 'stage-tag stage-' + s;
        tag.textContent = stageName(s);
        b.insertBefore(tag, b.querySelector('.chev'));
      }
      container.appendChild(b);
    });
  }
  function stageName(s) {
    const t = T();
    return s === 'learned' ? t.stageLearned : s === 'getting' ? t.stageGetting : t.stageLearning;
  }

  // "Sab kaam dekhein": the full category grid.
  function showAll() {
    showScreen('all', showAll);
    fillCategories($('all-categories'), openCategory);
    state.expect = 'request';
    return ask(t_orPick);
  }
  const t_orPick = () => T().orPick;

  // "Aapne 5 kaam seekhe hain" on Home - a little pride every visit.
  function updateLearnedPill() {
    const n = completedCount();
    const pill = $('learned-pill');
    pill.hidden = n === 0;
    if (n) setIconText(pill, 'star', T().learnedPill(n));
  }

  // A big button for a group ("Zoom - 5 kaam") that opens its short list.
  function groupButton(group) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'task-btn group-btn cat-' + group.category;
    b.innerHTML = '<span class="task-ic">' + icon(group.icon) + '</span><span class="task-label"></span><span class="group-count"></span>' + icon('chevron-right', 'chev');
    b.querySelector('.task-label').textContent = groupText(group, 'label');
    b.querySelector('.group-count').textContent = T().tasksCount(group.taskIds.length);
    b.addEventListener('click', () => openGroup(group.id));
    return b;
  }

  // Category: show its tasks as big buttons. Tasks that belong to a group
  // (Zoom, Google Meet, WhatsApp) are folded into one group button, so the
  // list stays short.
  function openCategory(catId) {
    const cat = CATS[catId];
    if (!cat) return goHome();
    showScreen('category', () => openCategory(catId));
    state.categoryBack = null;
    setIconText($('category-title'), cat.icon, categoryName(cat));
    const list = $('category-tasks');
    list.innerHTML = '';
    const shown = new Set();
    cat.taskIds.forEach((id) => {
      if (!TASKS[id]) return;
      const g = GROUP_OF[id];
      if (g) {
        if (!shown.has(g)) list.appendChild(groupButton(GROUPS[g]));
        shown.add(g);
        return;
      }
      list.appendChild(taskButton(TASKS[id], () => startTask(id)));
    });
    state.choices = cat.taskIds.slice();               // voice can still name any task inside
    state.expect = 'choice';
    return ask(() => T().category(categoryName(cat)));
  }

  // Group: the short list of small tasks for one app ("Zoom mein kya karna hai?")
  function openGroup(groupId) {
    const group = GROUPS[groupId];
    if (!group) return goHome();
    showScreen('category', () => openGroup(groupId));
    state.categoryBack = () => openCategory(group.category);
    setIconText($('category-title'), group.icon, groupText(group, 'label'));
    const list = $('category-tasks');
    list.innerHTML = '';
    group.taskIds.forEach((id) => {
      if (TASKS[id]) list.appendChild(taskButton(TASKS[id], () => startTask(id)));
    });
    state.choices = group.taskIds.slice();
    state.expect = 'choice';
    return ask(() => T().groupAsk(groupText(group, 'name')));
  }

  // Step 4 - Confirm what we understood (always before guiding)
  function askConfirm(taskId) {
    const task = TASKS[taskId];
    state.task = task;
    showScreen('confirm', () => askConfirm(taskId));
    setDialogIcon('confirm-icon', task);
    state.expect = 'confirm';
    return ask(() => T().confirm(taskText(task, 'name')));
  }

  function confirmNo() {
    return goHome(true, () => T().sayAgain);
  }

  // Ambiguous request: offer the top 2-3 tasks
  function showChoices(taskIds) {
    showScreen('choose', () => showChoices(taskIds));
    $('choose-all-wrap').hidden = true;
    const list = $('choose-options');
    list.innerHTML = '';
    taskIds.forEach((id) => list.appendChild(taskButton(TASKS[id], () => startTask(id))));
    $('choose-categories').innerHTML = '';
    state.choices = taskIds.slice();
    state.expect = 'choice';
    return ask(() => orList(taskIds.map((id) => taskText(TASKS[id], 'label'))) + '?');
  }

  // Not in the list: Saathi does not guess a nearby task. It says so plainly
  // and offers two honest ways forward - a ready WhatsApp message to the
  // family, or learning to ask Google by voice - plus "Settings mein
  // dhoondhein" when the request sounds like a phone setting.
  function actionButton(iconName, label, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'task-btn nm-btn';
    b.innerHTML = '<span class="task-ic">' + icon(iconName) + '</span><span class="task-label"></span>' + icon('chevron-right', 'chev');
    b.querySelector('.task-label').textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  function showNoMatch(isSetting) {
    const t = T();
    showScreen('choose', () => showNoMatch(isSetting));
    const list = $('choose-options');
    list.innerHTML = '';
    list.appendChild(actionButton('message-circle', t.nmFamily, askFamilyToTeach));
    if (TASKS.ask_google) list.appendChild(actionButton('search', t.nmGoogle, () => startTask('ask_google')));
    if (isSetting && TASKS.settings_search) list.appendChild(actionButton('settings', t.nmSettings, () => startTask('settings_search')));
    $('choose-categories').innerHTML = '';
    $('choose-all-wrap').hidden = false;
    state.noMatchSetting = !!isSetting;
    state.choices = [];
    state.expect = 'nomatch';
    return ask(() => isSetting ? T().noMatch + ' ' + T().noMatchSetting : T().noMatch);
  }

  // "Saathi ko yeh seekhna hai": every request Saathi did not know is kept
  // on this device (the words only - never audio), newest first, so the
  // family can see what to teach or what Saathi should learn next.
  const KEY_WISH = 'saathi.unknownRequests';
  const MAX_WISH = 50;
  function rememberUnknown(text) {
    const words = String(text || '').trim();
    if (!words) return;
    const list = load(KEY_WISH, []);
    if (list[0] && list[0].text.toLowerCase() === words.toLowerCase()) return;   // same thing said twice
    list.unshift({ text: words, date: new Date().toISOString() });
    save(KEY_WISH, list.slice(0, MAX_WISH));
  }
  function renderWishList() {
    const list = load(KEY_WISH, []);
    const ul = $('wish-list');
    ul.innerHTML = '';
    list.forEach((w) => {
      const li = document.createElement('li');
      li.innerHTML = '<span class="wish-text"></span><span class="wish-date"></span>';
      li.querySelector('.wish-text').textContent = '"' + w.text + '"';
      li.querySelector('.wish-date').textContent = formatDate(w.date);
      ul.appendChild(li);
    });
    $('wish-empty').hidden = list.length > 0;
    $('wish-clear').hidden = list.length === 0;
  }
  function clearWishList() {
    if (!window.confirm(T().wishClearQ)) return;
    save(KEY_WISH, []);
    renderWishList();
  }

  // "Ghar walon ko message": WhatsApp opens with a ready message saying what
  // they wanted to learn. Nothing is sent until they press send themselves.
  function askFamilyToTeach() {
    const text = encodeURIComponent(T().nmFamilyMsg(state.topics.question || ''));
    const url = settings.familyNumber ? `https://wa.me/${settings.familyNumber}?text=${text}` : `https://wa.me/?text=${text}`;
    window.open(url, '_blank', 'noopener');
  }

  // Voice on the "not in my list" screen
  function answerNoMatch(texts) {
    const pick = Matcher.detectNoMatchChoice(texts, state.noMatchSetting);
    if (pick === 'family') return askFamilyToTeach();
    if (pick === 'google') return startTask('ask_google');
    if (pick === 'settings') return startTask('settings_search');
    const r = Matcher.matchRequest(texts);
    if (r.type !== 'none') return handleRequest(texts);
    return say(() => T().nmAgain);
  }

  // Step 5 - start a task (from confirm, a category tap or a choice tap)
  function startTask(taskId) {
    resetTask();
    state.task = TASKS[taskId];
    if (state.task.special === 'fraudcheck') return showFraudCheck();
    clearResume();                                   // a new start replaces any unfinished task
    const rec = updateRecord(taskId, (r) => Journey.opened(r));
    state.startStage = Journey.stage(rec);
    const plan = Journey.startPlan(rec);
    if (plan === 'ask') return askMode();            // learned: "Sirf yaad dilaun, ya poore steps?"
    state.mode = plan === 'short' ? 'short' : 'full';  // getting there: short hints first
    return chooseDevice();
  }

  // Learned task: "Aap yeh pehle khud kar chuke hain! Sirf yaad dilaun, ya poore steps?"
  function askMode() {
    showScreen('mode', askMode);
    setDialogIcon('mode-icon', state.task);
    state.expect = 'mode';
    return ask(() => T().learnedBefore);
  }

  function setMode(mode) {
    state.mode = mode;
    // "Sirf yaad dilao": one checklist screen, or short hints step by step
    // if the task was last done more than 90 days ago.
    state.checklist = mode === 'short' && Journey.remindMode(getProgress()[state.task.id], Date.now()) === 'checklist';
    return chooseDevice();
  }

  // Phone-only tasks skip the device question.
  function chooseDevice() {
    const devices = Object.keys(state.task.steps);
    if (devices.length === 1) return beginSteps(devices[0]);
    showScreen('device', chooseDevice);
    setDialogIcon('device-icon', state.task);
    state.expect = 'device';
    return ask(() => T().device);
  }

  // Step 6 - guide, one step at a time
  function beginSteps(device) {
    if (!state.task.steps[device]) device = Object.keys(state.task.steps)[0];
    state.device = device;
    state.stepIndex = 0;
    state.confused = {};
    openFloatWithStart();
    if (state.checklist) return showChecklist();
    const introText = taskText(state.task, 'intro');      // e.g. fraud_call: "Ghabraiye mat..."
    // Money tasks: the OTP warning is spoken at the start (on screen it is
    // only in the yellow banner, never repeated in the speech bubble).
    const spokenOnly = state.task.isMoney ? () => T().otp : '';
    return renderStep(introText ? () => taskText(state.task, 'intro') : '', 'normal', spokenOnly);
  }

  function currentSteps() {
    return state.task.steps[state.device];
  }

  // Show and speak the current step, then listen for a command.
  // `prefix` is spoken and shown before the step (e.g. "Bahut badhiya. Ab agla step.").
  // `spokenOnly` is said aloud but not shown (the banner already shows it).
  function renderStep(prefix, variant, spokenOnly) {
    const t = T();
    const task = state.task;
    const steps = currentSteps();
    const step = steps[state.stepIndex];
    state.variant = variant || 'normal';

    const useShort = state.mode === 'short' && state.variant === 'normal';
    const text = stepText(task, state.device, state.stepIndex, useShort ? 'short' : state.variant);

    showScreen('step', () => renderStep('', state.variant));
    setIconText($('step-task'), task.icon, taskText(task, 'label'));
    $('step-task').className = 'step-task cat-' + task.category;
    $('steps-left').textContent = t.stepsLeft(steps.length - 1 - state.stepIndex);
    setIconText($('step-device'), state.device === 'laptop' ? 'laptop' : 'smartphone', state.device === 'laptop' ? t.onLaptop : t.onPhone);
    $('step-progress').textContent = t.stepOf(state.stepIndex + 1, steps.length);
    $('progress-bar').style.width = `${((state.stepIndex + 1) / steps.length) * 100}%`;
    setStepWords(text);
    // Long instructions get slightly smaller letters on phones so the whole
    // step fits on one screen without scrolling.
    $('step-text').classList.toggle('is-long', text.length > 100);

    // Steps that use a website get a big "Open <official address>" button.
    const link = $('step-link');
    link.hidden = !step.link;
    if (step.link) {
      link.href = step.link.url;
      setIconText(link, 'external-link', t.openSite(step.link.site));
    }

    // Yellow safety banner for money tasks; stronger at the payment step.
    const banner = $('money-banner');
    banner.hidden = !task.isMoney;
    banner.classList.toggle('strong', !!step.paymentStep);
    $('money-banner-text').textContent = step.paymentStep ? t.bannerPay : t.bannerNormal;

    $('step-heard').hidden = true;
    $('step-fullsteps').hidden = state.mode !== 'short';
    saveResume();
    updateFloatButton();

    // Safety lines are spoken; on screen they live only in the yellow banner.
    // (Built in a function so Hinglish can be spoken in Hindi.)
    const part = (x) => (typeof x === 'function' ? x() : x) || '';
    const textNow = () => stepText(task, state.device, state.stepIndex, useShort ? 'short' : state.variant);
    const spoken = () => {
      const tt = T();
      const safety = [];
      if (part(spokenOnly)) safety.push(part(spokenOnly));
      if (step.paymentStep) safety.push(tt.otp, tt.payCheck);
      return [part(prefix)].concat(safety, textNow()).filter(Boolean).join(' ');
    };

    state.expect = 'step';
    // No timer and no auto-advance: we just listen for a command.
    return ask(spoken, part(prefix), { stepText: textNow });
  }

  // "Ho gaya" pressed twice quickly (button, Enter, voice or the floating card)
  // must not skip a step: ignore a second press within 1.2 seconds.
  const DONE_GAP_MS = 1200;
  let lastDoneAt = 0;

  function nextStep() {
    const now = Date.now();
    if (now - lastDoneAt < DONE_GAP_MS) return;
    lastDoneAt = now;
    if (state.stepIndex >= currentSteps().length - 1) return finishTask();
    state.stepIndex += 1;
    avatarNod();
    // A small celebration for every step done.
    if (window.Joy) { Joy.chime('step'); Joy.burst($('step-done')); }
    const k = Math.floor(Math.random() * T().praise.length);   // same praise in every language
    return renderStep(() => T().praise[k] + ' ' + T().nextStep, 'normal');
  }

  function prevStep() {
    if (state.stepIndex === 0) return renderStep(() => T().firstStep, state.variant);
    state.stepIndex -= 1;
    return renderStep(() => T().prevStep, 'normal');
  }

  // Repeat the same step in the same calm wording.
  function repeatStep() {
    return renderStep('', state.variant);
  }

  // Explain the step more simply; offer family help on the 3rd time.
  function simplerStep() {
    const i = state.stepIndex;
    state.confused[i] = (state.confused[i] || 0) + 1;
    state.run.confused += 1;
    if (state.startStage === 'learned' && state.run.confused === 1) {
      updateRecord(state.task.id, (r) => Journey.confused(r, Date.now()));   // no message about it
    }
    const stuck = state.confused[i] >= 3;
    return renderStep(() => (stuck ? T().stuck : T().simpler), 'simple');
  }

  // Learned task, "Sirf yaad dilao": all short hints together on one screen.
  function showChecklist() {
    const t = T();
    const task = state.task;
    showScreen('checklist', showChecklist);
    setIconText($('checklist-title'), task.icon, taskText(task, 'label'));
    const list = $('checklist-list');
    list.innerHTML = '';
    currentSteps().forEach((s, i) => {
      const li = document.createElement('li');
      li.className = 'readable';
      li.textContent = stepText(task, state.device, i, 'short');
      list.appendChild(li);
    });
    state.expect = 'step';
    return ask(() => T().checklistSay(taskText(task, 'label')));
  }
  function checklistDone() {
    state.mode = 'short';
    state.checklist = false;
    return finishTask();
  }
  // Show the full steps instead of short hints (always allowed).
  function showFullSteps() {
    state.mode = 'full';
    state.checklist = false;
    if (state.screen === 'checklist') { state.stepIndex = 0; return renderStep('', 'normal'); }
    return renderStep('', 'normal');
  }

  // =====================================================================
  //  "Kya yeh fraud hai?" - describe a call or message, get calm advice.
  // =====================================================================
  function showFraudCheck() {
    showScreen('fraud', showFraudCheck);
    $('fraud-text').value = '';
    $('fraud-result').hidden = true;
    state.expect = 'fraud';
    return ask(() => T().fraudAsk);
  }
  function analyzeFraud(text) {
    const t = T();
    const signs = Fraud.check(text);
    const head = signs.length ? t.fraudYes : t.fraudNo;
    $('fraud-head').textContent = head;
    const list = $('fraud-signs');
    list.innerHTML = '';
    signs.forEach((id) => {
      const li = document.createElement('li');
      li.className = 'readable';
      li.textContent = t.fraudSigns[id];
      list.appendChild(li);
    });
    $('fraud-advice').textContent = signs.length ? t.fraudAdvice : t.fraudNoAdvice;
    $('fraud-result').hidden = false;
    $('fraud-result').scrollIntoView({ block: 'nearest' });
    const spoken = () => {
      const tt = T();
      return [signs.length ? tt.fraudYes : tt.fraudNo].concat(signs.map((id) => tt.fraudSigns[id]), signs.length ? tt.fraudAdvice : tt.fraudNoAdvice).join(' ');
    };
    return say(spoken, '');
  }
  function fraudFamily() {
    if (!settings.familyNumber) return say(() => T().noFamily);
    const url = `https://wa.me/${settings.familyNumber}?text=${encodeURIComponent(T().fraudFamilyMsg)}`;
    window.open(url, '_blank', 'noopener');
  }

  // Done screen: "Ghar walon ko batayein" - a proud WhatsApp message.
  function shareWithFamily() {
    const label = state.lastTaskLabel || '';
    const text = encodeURIComponent(T().shareMsg(label));
    const url = settings.familyNumber ? `https://wa.me/${settings.familyNumber}?text=${text}` : `https://wa.me/?text=${text}`;
    window.open(url, '_blank', 'noopener');
  }

  // "Saathi ko home screen pe jodein": the browser's install box if it offers
  // one, otherwise simple spoken steps.
  let installPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });
  async function installApp() {
    closeMenu();
    if (installPrompt) {
      installPrompt.prompt();
      try { await installPrompt.userChoice; } catch (e) { /* ignore */ }
      installPrompt = null;
      return;
    }
    return say(() => T().installSteps);
  }

  // "Ruko": stop talking and listening until the user is ready.
  function pauseStep() {
    if (hasVoice()) { Voice.stopListening(); Voice.stopSpeaking(); }
    state.expect = 'step';
    return say(() => state.tapOnly ? T().pauseTap : T().pause);
  }

  // Emergency: skip every question and show one huge "Call 112" button.
  function showEmergency() {
    resetTask();
    showScreen('emergency', showEmergency);
    state.expect = null;               // no listening here: the only action is the call
    return say(() => T().emSay);
  }

  // Step 7 - done
  function finishTask() {
    const withoutHelp = state.mode === 'short' && state.run.confused === 0 && !state.run.familyCalled;
    const res = Journey.completed(getProgress()[state.task.id], withoutHelp, Date.now());
    updateRecord(state.task.id, () => res.record);
    state.justLearned = res.justLearned;
    clearResume();
    if (window.Joy) Joy.chime('done');
    // The task has ended: close the floating card.
    if (window.FloatGuide && FloatGuide.isOpen()) FloatGuide.close();
    return showDone();
  }

  // =====================================================================
  //  Floating window ("Chhoti khidki mein upar rakhein")
  // =====================================================================

  // Laptop: the small always-on-top window (Document Picture-in-Picture).
  // Phone: the floating video window is only a test option, off by default.
  function floatKind() {
    const k = window.FloatGuide && FloatGuide.kind();
    if (k === 'doc') return 'doc';
    if (k === 'video' && settings.floatPhone === 'on') return 'video';
    return null;
  }
  function updateFloatButton() {
    const open = !!(window.FloatGuide && FloatGuide.isOpen());
    $('float-box').hidden = !floatKind() && !open;
    $('float-btn').hidden = open;
    $('float-close').hidden = !open;
  }
  const floatHandlers = () => ({ next: nextStep, back: prevStep, repeat: repeatStep, simple: simplerStep });
  const floatOptions = () => ({ video: settings.floatPhone === 'on' });

  // Laptop: the click that starts the steps also opens the small window.
  // Browsers only allow this inside a click; if it cannot open, carry on.
  function openFloatWithStart() {
    if (floatKind() !== 'doc' || FloatGuide.isOpen()) return;
    FloatGuide.open(floatHandlers(), onFloatClosed, { video: false })
      .then((kind) => { if (kind) { updateFloatButton(); pushFloat(); } })
      .catch(() => { /* not allowed here: continue normally */ });
  }
  function closeFloat() {
    if (window.FloatGuide && FloatGuide.isOpen()) FloatGuide.close();
    updateFloatButton();
  }

  // Open the always-on-top mini window (needs a tap, browsers require it).
  async function openFloat() {
    const kind = await FloatGuide.open(floatHandlers(), onFloatClosed, floatOptions());
    if (!kind) return say(() => T().floatUnsupported);
    updateFloatButton();
    pushFloat();
    return say(() => kind === 'doc' ? T().floatOnDoc : T().floatOnVideo);
  }

  function onFloatClosed() {
    if (state.screen === 'step') updateFloatButton();
  }

  // Send what is on the step screen to the floating window.
  function pushFloat() {
    if (!window.FloatGuide || !FloatGuide.isOpen() || state.screen !== 'step' || !state.task) return;
    const t = T();
    const steps = currentSteps();
    const step = steps[state.stepIndex];
    const full = $('step-text').textContent;
    // Short hint by default; the "simple" wording when the user asked for it.
    const short = state.variant === 'simple' ? full : stepText(state.task, state.device, state.stepIndex, 'short');
    FloatGuide.update({
      lang: state.lang,
      progress: t.stepOf(state.stepIndex + 1, steps.length),
      short,
      full,
      lock: step.paymentStep ? t.floatLock : '',   // the only safety line in the card
      labels: { done: t.stepDone, repeat: t.stepRepeat, simple: t.stepSimple, expand: t.floatExpand, shrink: t.floatShrink },
      // Used by the phone's floating video window:
      title: taskText(state.task, 'label'),
      pct: ((state.stepIndex + 1) / steps.length) * 100,
      text: full,
      banner: step.paymentStep ? t.floatLock : '',
      hint: t.floatHint,
    });
  }

  function showDone() {
    showScreen('done', showDone);
    state.expect = 'more';
    const t = T();
    const n = completedCount();
    $('done-count').textContent = n ? t.doneCount(n) : '';
    // Became "Seekh liya" just now: celebrate once, with a badge.
    const label = state.task ? taskText(state.task, 'label') : '';
    state.lastTaskLabel = label;
    $('done-learned').hidden = !state.justLearned;
    if (state.justLearned) setIconText($('done-learned'), 'star', t.learnedBadge + ': ' + label);
    if (window.Joy) setTimeout(() => Joy.burst($('done-trophy'), true), 150);
    const task = state.task;
    const learnedNow = state.justLearned;
    return ask(() => (learnedNow && task ? T().learnedCelebrate(taskText(task, 'label')) + ' ' + T().done : T().done));
  }

  function noMore() {
    return goHome(false, () => T().bye);
  }

  function resetTask() {
    state.task = null;
    state.device = null;
    state.mode = 'full';
    state.stepIndex = 0;
    state.variant = 'normal';
    state.confused = {};
    state.choices = [];
    state.run = { confused: 0, familyCalled: false };
    state.checklist = false;
    state.startStage = 'learning';
    state.justLearned = false;
  }

  // =====================================================================
  //  Listening and understanding
  // =====================================================================

  function micTapped() {
    if (state.mic === 'denied') return showMicBlocked();
    if (state.tapOnly || !hasVoice()) return;
    if (Voice.isListening() && !state.autoListening) {   // second tap = stop listening
      Voice.stopListening();
      setMicState('idle');
      return;
    }
    Voice.stopSpeaking();               // user wants to talk now
    sayGen++;
    // First time: tell the user a box will appear and they should press Allow.
    if (state.mic !== 'granted' && !state.micWarned) {
      state.micWarned = true;
      const myGen = sayGen + 1;
      return say(() => T().micWarn).then(() => { if (myGen === sayGen) startListening(true); });
    }
    startListening(true);
  }

  // `userAsked` = the user tapped the mic. Without it, Saathi only listens by
  // itself when the mic permission is already granted.
  let listenGen = 0;   // changes every time a new listening session starts
  async function startListening(userAsked, auto) {
    if (state.tapOnly || !hasVoice() || !Voice.canListen || !state.expect) return;
    if (!userAsked && state.mic !== 'granted') return;
    // A hidden tab cannot use the mic.
    if (document.hidden) return;
    // Recognition needs the internet. Without it, carry on with buttons.
    if (navigator.onLine === false) return showOffline();
    // Never listen while Saathi is speaking.
    Voice.stopSpeaking();
    document.body.classList.remove('is-speaking');
    const expect = state.expect;
    listenGen++;
    setMicState('listening');
    if (auto) return autoListenStep(expect);

    const res = await Voice.listen({ onInterim: showHeard });

    if (!res.ok && res.reason === 'aborted') {   // user tapped something else
      setMicState('idle');
      return;
    }
    setMicState('thinking');
    await new Promise((r) => setTimeout(r, 250));  // brief "thinking" so the change is visible
    setMicState('idle');
    if (state.expect !== expect) return;           // screen changed meanwhile

    if (!res.ok) return handleListenError(res.reason, expect);
    markMicAllowed();                              // heard something: the mic works
    handleHeard(res.alternatives, expect);
  }

  // Automatic listening during a step: react ONLY to the five step commands
  // (ho gaya, phir se, samajh nahi aaya, ruko, peeche) said as a short phrase.
  // Everything else - TV, other people talking, silence - is ignored without
  // a word or a sound, and the mic quietly closes after 10 seconds.
  const AUTO_COMMANDS = ['done', 'repeat', 'simple', 'stop', 'back'];
  const isShort = (x) => x.split(/\s+/).length <= 4;
  async function autoListenStep(expect) {
    const until = Date.now() + AUTO_LISTEN_WINDOW_MS;
    const myListen = listenGen;
    state.autoListening = true;
    try {
      await autoListenLoop(expect, until);
    } finally {
      state.autoListening = false;
      // Back to idle - unless a mic tap already started a new session.
      if (myListen === listenGen && Voice.isListening() === false) setMicState('idle');
    }
  }
  async function autoListenLoop(expect, until) {
    while (Date.now() < until - 500) {
      const res = await Voice.listen({ continuous: true, timeoutMs: until - Date.now() });
      if (state.expect !== expect) return;                       // screen changed meanwhile
      if (!res.ok) {
        if (res.reason === 'aborted') return;   // a tap or a new screen took over
        if (res.reason === 'denied') { state.mic = 'denied'; break; }
        if (res.reason !== 'no-speech') break;                    // network etc.: stop quietly
        continue;
      }
      const texts = res.alternatives.map((a) => a.transcript).filter(Boolean).filter(isShort);
      const cmd = texts.length ? Matcher.detectCommand(texts) : null;
      if (cmd && AUTO_COMMANDS.includes(cmd)) {
        setMicState('idle');
        showHeard(texts[0]);
        markMicAllowed();
        return runStepCommand(cmd);
      }
      // Not a step command: ignore it and keep listening for the rest of the window.
    }
    setMicState('idle');
  }

  // Nothing heard, mic blocked, browser without speech, ...
  function handleListenError(reason, expect) {
    if (reason === 'denied') {
      // The user said no to the box, or the mic is blocked for this site.
      state.mic = 'denied';
      return showMicBlocked();
    }
    if (reason === 'no-mic' || reason === 'unsupported') {
      // From the floating window the mic may be blocked; the buttons still work.
      if (window.FloatGuide && FloatGuide.isOpen()) return;
      enterTapOnly(true);
      return;
    }
    if (reason === 'network') return showOffline();
    // Nothing heard. During a step the user may still be busy doing it,
    // so we stay quiet and only show a gentle hint - no rushing.
    if (expect === 'step') {
      setMicState('idle');
      return;
    }
    return say(() => T().nothingHeard);
  }

  function handleHeard(alternatives, expect) {
    const t = T();
    const texts = alternatives.map((a) => a.transcript).filter(Boolean);
    const best = texts[0] || '';
    showHeard(best);

    // On the fraud check screen, whatever they say is the description to check.
    if (expect === 'fraud') return analyzeFraud(texts.join(' '));

    // "Emergency", "madad", "ambulance", "police", "112", "आपातकाल" -
    // at any moment, even if unclear: go straight to the 112 button.
    if (Matcher.isEmergency(texts)) return showEmergency();

    // Noise / unclear: too short, or the browser is not confident.
    const confidence = Math.max(0, ...alternatives.map((a) => a.confidence || 0));
    if (best.replace(/\s/g, '').length < 2 || (confidence > 0 && confidence < MIN_CONFIDENCE)) {
      return say(() => T().noisy);
    }

    switch (expect) {
      case 'request': {
        // A short "haan" / "nahi" on Home answers the "Pichla kaam jaari rakhein?" card.
        if (state.screen === 'home' && getResume() && best.split(/\s+/).length <= 3) {
          const yn = Matcher.detectYesNo(texts);
          if (yn === 'yes') return resumeTask();
          if (yn === 'no') return startFresh();
        }
        return handleRequest(texts);
      }

      case 'choice': {
        const picked = Matcher.matchAmong(texts, state.choices);
        if (picked) return askConfirm(picked);
        const r = Matcher.matchRequest(texts);
        if (r.type !== 'none') return handleRequest(texts);
        return say(() => T().chooseAgain);
      }

      case 'nomatch':
        return answerNoMatch(texts);

      case 'confirm': {
        const yn = Matcher.detectYesNo(texts);
        if (yn === 'yes') return startTask(state.task.id);
        if (yn === 'no') return confirmNo();
        return say(() => T().yesNoAgain);
      }

      case 'mode': {
        const mode = Matcher.detectMode(texts);
        if (mode) return setMode(mode);
        if (Matcher.detectCommand(texts) === 'quit') return quitTask();
        return say(() => T().modeAgain);
      }

      case 'device': {
        const device = Matcher.detectDevice(texts);
        if (device) return beginSteps(device);
        if (Matcher.detectCommand(texts) === 'quit') return quitTask();
        return say(() => T().deviceAgain);
      }

      case 'step': {
        const cmd = Matcher.detectCommand(texts);
        if (cmd) return runStepCommand(cmd);
        return say(() => T().unknownCmd);
      }

      case 'leave': {
        const yn = Matcher.detectYesNo(texts);
        if (yn) return answerLeave(yn === 'yes');
        return say(() => T().yesNoAgain);
      }

      case 'more': {
        const yn = Matcher.detectYesNo(texts);
        if (yn === 'yes') return goHome(true);
        if (yn === 'no') return noMore();
        return say(() => T().yesNoAgain);
      }

      default:
        return handleRequest(texts);
    }
  }

  // Coming back from another app or tab during a task: show the current
  // step and gently ask about it. The step itself is never lost (it is also
  // saved for a reload: Home then offers "Wahin se shuru karein?").
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (!hiddenAt || Date.now() - hiddenAt < 2000) return;
    hiddenAt = 0;
    if (state.screen !== 'step' || !state.task) return;
    window.scrollTo(0, 0);
    ask(() => T().welcomeBack, T().welcomeBack);
  });

  // "Sab steps ek saath dekhein": every step as a numbered list, the current
  // one highlighted and the finished ones ticked.
  function showAllSteps() {
    const t = T();
    const task = state.task;
    showScreen('allsteps', showAllSteps);
    setIconText($('allsteps-title'), task.icon, taskText(task, 'label'));
    const list = $('allsteps-list');
    list.innerHTML = '';
    currentSteps().forEach((s, i) => {
      const li = document.createElement('li');
      li.className = 'readable' + (i === state.stepIndex ? ' is-current' : '') + (i < state.stepIndex ? ' is-done' : '');
      li.innerHTML = (i < state.stepIndex ? icon('check', 'tick') : '') + '<span></span>';
      li.querySelector('span').textContent = stepText(task, state.device, i, 'normal');
      list.appendChild(li);
    });
    state.expect = 'step';
    return say(() => T().allStepsSay(state.stepIndex + 1));
  }

  // One step command, from the mic (tapped or automatic).
  function runStepCommand(cmd) {
    if (cmd === 'done') return nextStep();
    if (cmd === 'repeat') return repeatStep();
    if (cmd === 'simple') return simplerStep();
    if (cmd === 'stop') return pauseStep();
    if (cmd === 'back') return prevStep();
    if (cmd === 'quit') return quitTask();
    return null;
  }

  // Understand a request: one task, a choice, a category, or something not
  // in the list (then a general guide that works for anything).
  function handleRequest(texts) {
    // Remember what was asked, for the general guides.
    const best = texts[0] || '';
    state.topics = {
      setting: Matcher.extractTopic(best, 4),
      question: best.split(/\s+/).slice(0, 12).join(' '),
    };

    const r = Matcher.matchRequest(texts);
    if (r.type === 'task') return askConfirm(r.taskId);
    if (r.type === 'ambiguous') return showChoices(r.taskIds);
    if (r.type === 'group') return openGroup(r.groupId);
    if (r.type === 'category') return openCategory(r.categoryId);
    // Not in the list. If it sounds like a phone setting ("dark mode chalu
    // karna hai"), also offer the phone's own Settings search.
    rememberUnknown(best);
    return showNoMatch(Matcher.isSettingsIntent(texts));
  }

  // No internet: say it once, then everything works with buttons.
  let offlineTold = false;
  function showOffline() {
    setMicState('idle');
    if (offlineTold) { setSay(T().offline); return; }
    offlineTold = true;
    return say(() => T().offline);
  }
  window.addEventListener('online', () => { offlineTold = false; });

  // Microphone permission, checked without opening any box.
  const KEY_MIC_OK = 'saathi.micOk';
  async function checkMicPermission() {
    if (load(KEY_MIC_OK, false)) state.mic = 'granted';
    try {
      const status = await navigator.permissions.query({ name: 'microphone' });
      state.mic = status.state;                    // 'granted' | 'prompt' | 'denied'
      status.onchange = () => {
        state.mic = status.state;
        if (status.state !== 'denied') $('mic-blocked').hidden = true;
      };
    } catch (e) { /* browser cannot tell us; we learn on the first tap */ }
  }
  function markMicAllowed() {
    if (state.mic !== 'granted') { state.mic = 'granted'; save(KEY_MIC_OK, true); }
    $('mic-blocked').hidden = true;
  }
  // The mic was blocked: show simple steps to allow it again in Chrome.
  function showMicBlocked() {
    const t = T();
    const box = $('mic-blocked');
    box.hidden = false;
    $('mic-blocked-title').textContent = t.micBlockedTitle;
    const list = $('mic-blocked-steps');
    list.innerHTML = '';
    t.micBlockedSteps.forEach((s) => { const li = document.createElement('li'); li.textContent = s; list.appendChild(li); });
    const inBar = !!$('mic-panel').closest('.mic-bar');
    const all = t.micBlockedTitle + ' ' + t.micBlockedSteps.map((s, i) => (i + 1) + '. ' + s).join(' ');
    return say(() => T().micBlockedTitle + ' ' + T().micBlockedSteps.join(' '), inBar ? all : t.micBlockedSay);
  }

  // No mic (denied, missing, or browser without speech recognition):
  // hide the mic and keep going with buttons. Steps are still read aloud.
  function enterTapOnly(speakIt) {
    state.tapOnly = true;
    $('mic').hidden = true;
    $('mic-status').hidden = true;
    $('taponly').hidden = false;
    if (speakIt) say(() => T().tapOnly);
  }

  // =====================================================================
  //  Learned tasks & settings (stored on this device only)
  // =====================================================================

  // Nothing leaves the device. No OTP, PIN, password or bank detail is
  // ever asked for or stored - only what is below.
  const KEY_LEARNED = 'saathi.learned';     // { taskId: { count, lastDate, device } }
  const KEY_SETTINGS = 'saathi.v2.settings';// { language, speed, familyNumber }

  // localStorage can be blocked (private mode etc.) - never let that break the app.
  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* not saved, app still works */ }
  }

  // Hinglish is the default; the switch in the top bar changes it any time.
  let settings = Object.assign({ language: 'hinglish', speed: 'slow', familyNumber: '', textSize: 1, sound: 'on', autoListen: 'on', floatPhone: 'off', pension: '', pinned: [] }, load(KEY_SETTINGS, {}));

  // Text size: A / A+ / A++ (like on government websites). Scales the page.
  const TEXT_SIZES = [1, 1.15, 1.3];
  function applyTextSize(size) {
    if (!TEXT_SIZES.includes(size)) size = 1;
    settings.textSize = size;
    document.documentElement.style.setProperty('--zoom', String(size));
    document.querySelectorAll('[data-size]').forEach((b) => {
      const on = Number(b.dataset.size) === size;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function applyVoiceSettings() {
    if (window.Joy) Joy.setSound(settings.sound !== 'off');
    if (!hasVoice()) return;
    Voice.setLang(state.lang);
    Voice.setRate(settings.speed === 'normal' ? 1 : 0.85);
  }

  // Learning journey per task (rules in journey.js), stored on this device.
  const KEY_PROGRESS = 'saathi.progress';  // { taskId: { completions, lastOpened, lastCompleted, demotedAt, celebrated } }
  const KEY_RESUME = 'saathi.resume';      // the unfinished task: { taskId, device, stepIndex, mode, total }

  function getProgress() {
    let p = load(KEY_PROGRESS, null);
    if (!p) {
      // First run after the update: carry over the old "learned" counts.
      p = {};
      const old = load(KEY_LEARNED, {}) || {};
      Object.keys(old).forEach((id) => { p[id] = Journey.fromOld(old[id]); });
      save(KEY_PROGRESS, p);
    }
    return p;
  }
  function updateRecord(taskId, change) {
    const p = getProgress();
    p[taskId] = change(p[taskId] || Journey.empty());
    save(KEY_PROGRESS, p);
    return p[taskId];
  }
  function stageOf(taskId) {
    return Journey.stage(getProgress()[taskId]);
  }
  // Tasks finished at least once ("Aapne N kaam seekhe hain")
  function completedCount() {
    const p = getProgress();
    return Object.keys(p).filter((id) => TASKS[id] && p[id].completions.length > 0).length;
  }

  // Resume: remember the current step of an unfinished task.
  function saveResume() {
    if (!state.task || !state.device || state.checklist) return;
    save(KEY_RESUME, {
      taskId: state.task.id, device: state.device, stepIndex: state.stepIndex,
      mode: state.mode, total: currentSteps().length, startStage: state.startStage,
    });
  }
  function clearResume() {
    try { localStorage.removeItem(KEY_RESUME); } catch (e) { /* ignore */ }
  }
  function getResume() {
    const r = load(KEY_RESUME, null);
    return r && TASKS[r.taskId] && TASKS[r.taskId].steps[r.device] ? r : null;
  }
  function resumeTask() {
    const r = getResume();
    if (!r) return goHome();
    resetTask();
    state.task = TASKS[r.taskId];
    state.device = r.device;
    state.mode = r.mode === 'short' ? 'short' : 'full';
    state.startStage = r.startStage || stageOf(r.taskId);
    state.stepIndex = Math.min(r.stepIndex, currentSteps().length - 1);
    updateRecord(r.taskId, (rec) => Journey.opened(rec));
    return renderStep('', 'normal');
  }
  function startFresh() {
    clearResume();
    return goHome(true, () => T().sayAgain);
  }

  function formatDate(iso) {
    try {
      return new Date(iso).toLocaleDateString(state.lang === 'hi' ? 'hi-IN' : 'en-IN',
        { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
      return '';
    }
  }

  // "Maine seekha": every task done, how many times, and when last.
  function showLearned() {
    const t = T();
    showScreen('learned', showLearned);
    state.expect = null;
    const list = $('learned-list');
    list.innerHTML = '';
    const progress = getProgress();
    const done = DATA.tasks.filter((task) => progress[task.id]);
    if (!done.length) {
      const empty = document.createElement('p');
      empty.className = 'learned-empty';
      empty.textContent = t.learnedEmpty;
      list.appendChild(empty);
      return;
    }
    // Three groups: "Seekh liya" (with badge), "Yaad aa raha hai", "Seekh rahe hain".
    // Every task opens with a tap.
    [['learned', 'award'], ['getting', 'star'], ['learning', 'book-open']].forEach(([stage, ic]) => {
      const tasks = done.filter((task) => Journey.stage(progress[task.id]) === stage);
      if (!tasks.length) return;
      const group = document.createElement('section');
      group.className = 'learned-group';
      const h = document.createElement('h2');
      setIconText(h, ic, stageName(stage));
      group.appendChild(h);
      const rows = document.createElement('div');
      rows.className = 'task-list';
      tasks.forEach((task) => {
        const info = progress[task.id];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'task-btn learned-item cat-' + task.category;
        b.innerHTML = '<span class="task-ic">' + icon(task.icon) + '</span><span class="task-label"><strong></strong><span class="meta"></span></span>'
          + (stage === 'learned' ? '<span class="stage-tag stage-learned">' + icon('star', 'star') + '<b></b></span>' : '')
          + icon('chevron-right', 'chev');
        b.querySelector('strong').textContent = taskText(task, 'label');
        const n = info.completions.length;
        b.querySelector('.meta').textContent = n ? t.learnedMeta(n, formatDate(info.lastCompleted)) : '';
        if (stage === 'learned') b.querySelector('.stage-tag b').textContent = t.learnedBadge;
        b.addEventListener('click', () => startTask(task.id));
        rows.appendChild(b);
      });
      group.appendChild(rows);
      list.appendChild(group);
    });
    say(() => T().learnedCheer(completedCount() || done.length));
  }

  function showSettings() {
    showScreen('settings', showSettings);
    state.expect = null;
    document.querySelectorAll('input[name="lang"]').forEach((r) => { r.checked = r.value === state.lang; });
    document.querySelectorAll('input[name="speed"]').forEach((r) => { r.checked = r.value === settings.speed; });
    document.querySelectorAll('input[name="sound"]').forEach((r) => { r.checked = r.value === settings.sound; });
    document.querySelectorAll('input[name="autolisten"]').forEach((r) => { r.checked = r.value === (settings.autoListen || 'on'); });
    // The phone's floating video window: shown only where it can work.
    $('float-phone-field').hidden = !(window.FloatGuide && FloatGuide.kind() === 'video');
    document.querySelectorAll('input[name="floatphone"]').forEach((r) => { r.checked = r.value === (settings.floatPhone || 'off'); });
    document.querySelectorAll('input[name="size"]').forEach((r) => { r.checked = Number(r.value) === Number(settings.textSize); });
    document.querySelectorAll('input[name="pension"]').forEach((r) => { r.checked = r.value === settings.pension; });
    fillPinList();
    $('family-number').value = settings.familyNumber ? '+' + settings.familyNumber : '';
    $('settings-msg').textContent = '';
  }

  // Pin up to 4 tasks for "Aapke kaam" on Home.
  const MAX_PINS = 4;
  function fillPinList() {
    const box = $('pin-list');
    box.innerHTML = '';
    const pinned = settings.pinned || [];
    DATA.categories.forEach((cat) => {
      const h = document.createElement('p');
      h.className = 'pin-cat';
      h.textContent = categoryName(cat);
      box.appendChild(h);
      cat.taskIds.forEach((id) => {
        const task = TASKS[id];
        if (!task || task.special) return;
        const label = document.createElement('label');
        label.className = 'choice';
        label.innerHTML = '<input type="checkbox" name="pin"> <span></span>';
        label.querySelector('input').value = id;
        label.querySelector('input').checked = pinned.includes(id);
        label.querySelector('span').textContent = taskText(task, 'label');
        label.querySelector('input').addEventListener('change', (e) => {
          const count = box.querySelectorAll('input[name="pin"]:checked').length;
          if (count > MAX_PINS) { e.target.checked = false; $('settings-msg').textContent = T().pinMax; say(() => T().pinMax, T().pinMax); }
        });
        box.appendChild(label);
      });
    });
  }

  // Keep digits only; a 10-digit Indian number gets 91 in front (wa.me needs the country code).
  function cleanNumber(input) {
    let digits = String(input || '').replace(/\D/g, '');
    if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
    if (digits.length === 10) digits = '91' + digits;
    return digits;
  }

  function saveSettings() {
    const speed = (document.querySelector('input[name="speed"]:checked') || {}).value || 'slow';
    const raw = $('family-number').value.trim();
    const number = cleanNumber(raw);

    if (raw && (number.length < 11 || number.length > 15)) {
      $('settings-msg').textContent = T().badNumber;
      return;
    }
    settings.speed = speed;
    settings.sound = (document.querySelector('input[name="sound"]:checked') || {}).value || 'on';
    settings.autoListen = (document.querySelector('input[name="autolisten"]:checked') || {}).value || 'on';
    settings.floatPhone = (document.querySelector('input[name="floatphone"]:checked') || {}).value || 'off';
    settings.pension = (document.querySelector('input[name="pension"]:checked') || {}).value || '';
    settings.pinned = Array.from(document.querySelectorAll('input[name="pin"]:checked')).map((c) => c.value).slice(0, MAX_PINS);
    const size = document.querySelector('input[name="size"]:checked');
    if (size) applyTextSize(Number(size.value));
    settings.familyNumber = number;
    save(KEY_SETTINGS, settings);
    applyVoiceSettings();
    $('settings-msg').textContent = T().saved;
    say(() => T().saved, '');
  }

  // "Ghar walon ko bulao": open WhatsApp with a ready message to family.
  function callFamily() {
    if (!settings.familyNumber) return say(() => T().noFamily);
    state.run.familyCalled = true;
    const message = T().familyMsg(taskText(state.task, 'label'), state.stepIndex + 1);
    const url = `https://wa.me/${settings.familyNumber}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener');
  }

  function goBack() {
    const target = state.prevScreen;
    if (target === 'step' && state.task && state.device) return renderStep('', state.variant);
    if (!state.task || ['home', 'learned', 'settings', null].includes(target)) return goHome();
    if (target === 'confirm') return askConfirm(state.task.id);
    if (target === 'mode') return askMode();
    if (target === 'device') return chooseDevice();
    if (target === 'done') return showDone();
    return goHome();
  }

  // =====================================================================
  //  Wiring
  // =====================================================================

  // Stop the task. During the steps Saathi asks once ("Kya aap yeh kaam
  // chhodna chahte hain?"); before the steps it just goes Home. The place is
  // kept, so Home offers "Wahin se shuru karein?" next time.
  function quitTask() {
    return guardLeave(() => goHome(false, () => T().leftTask))();
  }

  // Leaving a task midway: "Kya aap yeh kaam chhodna chahte hain?"
  let pendingLeave = null;
  let expectBeforeLeave = null;
  function guardLeave(go) {
    return () => {
      if (state.screen !== 'step' || !state.task) return go();
      pendingLeave = go;
      expectBeforeLeave = state.expect;
      closeMenu();
      $('leave-dialog').hidden = false;
      state.expect = 'leave';
      ask(() => T().leaveQ, '');
    };
  }
  function answerLeave(yes) {
    $('leave-dialog').hidden = true;
    const go = pendingLeave;
    pendingLeave = null;
    if (yes && go) return go();
    state.expect = expectBeforeLeave || 'step';
    if (hasVoice()) Voice.stopSpeaking();
  }

  // The header menu ("Maine seekha", Settings, Home)
  function closeMenu() {
    $('menu').hidden = true;
    $('btn-menu').setAttribute('aria-expanded', 'false');
  }
  function toggleMenu() {
    const open = $('menu').hidden;
    if (open) renderWishList();
    $('menu').hidden = !open;
    $('btn-menu').setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function wireButtons() {
    $('btn-menu').addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(); });
    document.addEventListener('click', (e) => { if (!e.target.closest('.menu-wrap')) closeMenu(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
    $('btn-logo').addEventListener('click', guardLeave(() => goHome()));
    // "Kaam band karein" on the step screen, "Rehne dijiye" before the steps
    $('step-quit').addEventListener('click', quitTask);
    document.querySelectorAll('[data-cancel]').forEach((b) => b.addEventListener('click', quitTask));
    $('btn-home').addEventListener('click', guardLeave(() => goHome()));
    $('btn-learned').addEventListener('click', guardLeave(showLearned));
    $('btn-settings').addEventListener('click', guardLeave(showSettings));
    $('leave-yes').addEventListener('click', () => answerLeave(true));
    $('leave-no').addEventListener('click', () => answerLeave(false));
    $('volume-tip-ok').addEventListener('click', closeVolumeTip);

    // Tap any step text, card or Saathi message to hear it again.
    document.addEventListener('click', (e) => {
      const el = e.target.closest('#say-text, .readable');
      if (!el || e.target.closest('button, a')) return;
      speakTapped(el);
    });
    $('btn-112').addEventListener('click', showEmergency);
    $('mic').addEventListener('click', micTapped);

    // Language: header switch, first-visit cards, and the Settings radios
    document.querySelectorAll('[data-lang]').forEach((b) => {
      b.addEventListener('click', () => setLanguage(b.dataset.lang));
    });
    document.querySelectorAll('input[name="lang"]').forEach((r) => {
      r.addEventListener('change', () => { if (r.checked) setLanguage(r.value); });
    });

    // On a group list "back" returns to its category; on a category, Home.
    $('category-back').addEventListener('click', () => (state.categoryBack ? state.categoryBack() : goHome()));
    document.querySelectorAll('[data-go]').forEach((b) => {
      b.addEventListener('click', () => (b.dataset.go === 'home' ? goHome() : goBack()));
    });

    $('confirm-yes').addEventListener('click', () => startTask(state.task.id));
    $('confirm-no').addEventListener('click', confirmNo);

    $('mode-short').addEventListener('click', () => setMode('short'));
    $('mode-full').addEventListener('click', () => setMode('full'));

    $('device-phone').addEventListener('click', () => beginSteps('phone'));
    $('device-laptop').addEventListener('click', () => beginSteps('laptop'));

    $('step-done').addEventListener('click', nextStep);
    $('step-repeat').addEventListener('click', repeatStep);
    $('step-simple').addEventListener('click', simplerStep);
    $('step-back').addEventListener('click', prevStep);

    $('more-yes').addEventListener('click', () => goHome(true));
    $('resume-yes').addEventListener('click', resumeTask);
    $('share-btn').addEventListener('click', shareWithFamily);
    $('choose-all').addEventListener('click', showAll);
    // "Likh kar poochhein": typed words go through exactly the same steps as speech.
    $('type-toggle').addEventListener('click', () => {
      $('type-box').hidden = !$('type-box').hidden;
      if (!$('type-box').hidden) $('type-text').focus();
    });
    $('type-box').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = $('type-text').value.trim();
      if (!text) return;
      $('type-text').value = '';
      $('type-box').hidden = true;
      if (hasVoice()) Voice.stopSpeaking();
      handleHeard([{ transcript: text, confidence: 1 }], 'request');
    });
    $('wish-clear').addEventListener('click', clearWishList);
    $('btn-install').addEventListener('click', installApp);
    $('fraud-check').addEventListener('click', () => analyzeFraud($('fraud-text').value));
    $('fraud-family').addEventListener('click', fraudFamily);
    $('resume-no').addEventListener('click', startFresh);
    $('season-go').addEventListener('click', () => startTask('life_certificate'));
    $('all-btn').addEventListener('click', showAll);
    $('checklist-done').addEventListener('click', checklistDone);
    $('checklist-full').addEventListener('click', showFullSteps);
    $('step-fullsteps').addEventListener('click', showFullSteps);
    $('more-no').addEventListener('click', noMore);

    $('family-btn').addEventListener('click', callFamily);
    $('settings-save').addEventListener('click', saveSettings);
    $('float-btn').addEventListener('click', openFloat);
    $('float-close').addEventListener('click', closeFloat);
    $('step-allsteps').addEventListener('click', showAllSteps);
    $('allsteps-back').addEventListener('click', () => renderStep('', state.variant));

    document.querySelectorAll('[data-size]').forEach((b) => {
      b.addEventListener('click', () => {
        applyTextSize(Number(b.dataset.size));
        save(KEY_SETTINGS, settings);
      });
    });
  }

  // Laptop shortcuts: Space = mic, Enter = Ho gaya, R = Phir se
  function wireKeys() {
    document.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;

      if (e.key === ' ' || e.code === 'Space') {
        if ($('mic-panel').dataset.parked === '1') return;
        e.preventDefault();                       // don't also "click" a focused button
        if (document.activeElement) document.activeElement.blur();
        micTapped();
        return;
      }
      if (state.screen !== 'step' || !$('leave-dialog').hidden) return;
      if (e.key === 'Enter') { e.preventDefault(); nextStep(); }
      else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); repeatStep(); }
    });
  }

  async function loadJSON(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(url + ' ' + res.status);
    return res.json();
  }

  phoneMQ.addEventListener('change', placeStepActions);

  async function init() {
    if (LANGS.includes(settings.language)) state.lang = settings.language;
    wireButtons();
    wireKeys();
    inlineAvatar();
    applyVoiceSettings();
    applyTextSize(Number(settings.textSize) || 1);
    if (!hasVoice() || !Voice.canListen) enterTapOnly(false);
    checkMicPermission();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* optional */ });

    try {
      const [base, hi, en] = await Promise.all([
        loadJSON('tasks.json'),
        loadJSON('tasks.hi.json').catch(() => null),   // translations are optional
        loadJSON('tasks.en.json').catch(() => null),
      ]);
      DATA = base;
      if (hi) TRANSLATIONS.hi = hi;
      if (en) TRANSLATIONS.en = en;
    } catch (err) {
      applyStaticText();
      showScreen('home');
      setSay(T().loadError);
      return;
    }
    DATA.tasks.forEach((t) => { TASKS[t.id] = t; });
    DATA.categories.forEach((c) => { CATS[c.id] = c; });
    (DATA.groups || []).forEach((g) => {
      GROUPS[g.id] = g;
      g.taskIds.forEach((id) => { GROUP_OF[id] = g.id; });
    });
    Matcher.init(DATA);
    applyStaticText();

    goHome();
  }

  init();
})();
