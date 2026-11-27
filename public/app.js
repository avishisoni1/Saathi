// Saathi - app.js
// ===============
// Screens, the guide state machine, and the voice + button flow.
// Core rule: Saathi never does the task. It says ONE step, then waits -
// no timers, no auto-advance - until the user says / taps "Ho gaya".
//
// Flow:  Home -> (speak) -> Confirm -> [Hint or full?] -> Device -> Steps -> Done
// Every spoken line is also shown on screen, and every voice action has a
// big button, so the app works fully without a mic ("tap-only mode").

(function () {
  'use strict';

  // ---------- Fixed lines Saathi speaks ----------
  const LINES = {
    greet: 'Namaste! Boliye, aapko kya karna hai?',
    confirm: (name) => `Aap ${name} chahte hain, sahi?`,
    sayAgain: 'Koi baat nahi, dobara boliye.',
    device: 'Aap phone pe hain ya laptop pe?',
    learnedBefore: 'Pichli baar aapne yeh kiya tha. Chhota hint sunenge ya poore steps?',
    nextStep: 'Bahut badhiya. Ab agla step.',
    prevStep: 'Theek hai, pichla step.',
    firstStep: 'Yeh pehla step hi hai.',
    simpler: 'Koi baat nahi. Aur aasaan tarike se batati hoon.',
    pause: 'Jab tayyar hon, mic dabaiye.',
    pauseTap: 'Jab tayyar hon, koi bhi button dabaiye.',
    done: 'Aapne khud kar liya! Bahut badhiya. Kuch aur seekhna hai?',
    bye: 'Theek hai. Jab bhi mann ho, main yahin hoon.',
    otp: 'Apna OTP ya PIN kabhi kisi ko mat bataiye, chahe woh bank ka naam le.',
    payCheck: 'Screen pe jo amount aur naam likha hai, zor se padhiye. Agar sahi hai, tabhi Pay dabaiye.',
    noMatch: 'Maaf kijiye, main samajh nahi paayi. Kya aap inmein se kuch karna chahte hain?',
    category: (name) => `${name}. Inmein se kaunsa kaam seekhna hai?`,
    stuck: 'Koi baat nahi, aisa sabke saath hota hai. Chahein to ghar walon ko bula sakte hain. Ghar walon ko bulao button dabaiye.',
    noFamily: 'Pehle Settings mein ghar walon ka WhatsApp number daaliye. Phir yahan wapas aaiye.',
    // When things go wrong (calm, never "galat")
    nothingHeard: 'Mujhe kuch sunai nahi diya. Mic dabaake phir se boliye.',
    noisy: 'Thoda shor lag raha hai. Phone ko muh ke paas laakar boliye.',
    unknownCmd: "Kya yeh step ho gaya? 'Ho gaya' boliye ya button dabaiye.",
    yesNoAgain: "'Haan' ya 'Nahi' boliye, ya button dabaiye.",
    deviceAgain: 'Phone ya laptop? Boliye, ya button dabaiye.',
    modeAgain: "'Chhota hint' ya 'Poore steps' boliye, ya button dabaiye.",
    chooseAgain: 'Inmein se kisi ek ka naam boliye, ya button dabaiye.',
    tapOnly: 'Is browser mein mic nahi chal raha. Koi baat nahi, bade buttons dabaakar sab kuch seekh sakte hain.',
    network: 'Abhi awaaz sunne mein dikkat aa rahi hai. Thodi der baad mic dabaiye, ya buttons se kijiye.',
  };

  // Mic status lines (shown under the mic button)
  const MIC_TEXT = {
    idle: 'Mic dabaiye aur boliye',
    listening: 'Sun rahi hoon... boliye',
    thinking: 'Samajh rahi hoon...',
    stepIdle: "Step ho jaaye to 'Ho gaya' dabaiye, ya mic dabaakar boliye",
  };

  // Below this browser confidence we ask the user to speak again.
  // (0 means the browser did not report a confidence, so we ignore it.)
  const MIN_CONFIDENCE = 0.6;

  // ---------- App state ----------
  let DATA = { categories: [], tasks: [] };
  const TASKS = {};          // task id -> task
  const CATS = {};           // category id -> category

  const state = {
    screen: 'home',
    prevScreen: 'home',      // where "Wapas" from Settings / Maine seekha returns
    expect: null,            // what answer we are waiting for: request | choice | confirm | mode | device | step | more
    task: null,              // current task object
    device: null,            // 'phone' | 'laptop'
    mode: 'full',            // 'full' | 'short' (short hints for learned tasks)
    stepIndex: 0,
    variant: 'normal',       // which wording of the step is showing
    confused: {},            // step index -> how many times "samajh nahi aaya"
    choices: [],             // task ids offered on the choose / category screen
    tapOnly: false,          // true when the mic cannot be used
  };

  let sayGen = 0;            // increases with every new line, so old "listen after" calls are dropped

  const $ = (id) => document.getElementById(id);
  const hasVoice = () => typeof window.Voice !== 'undefined';

  // =====================================================================
  //  Small UI helpers
  // =====================================================================

  // Show one screen, hide the rest, and move the mic panel into it.
  function showScreen(name) {
    // Remember where we were when opening Settings / Maine seekha,
    // so "Wapas" can return there (even in the middle of a task).
    const isSide = (s) => s === 'learned' || s === 'settings';
    if (isSide(name) && !isSide(state.screen)) state.prevScreen = state.screen;
    state.screen = name;

    if (hasVoice()) Voice.stopListening();
    setMicState('idle');

    document.querySelectorAll('.screen').forEach((s) => { s.hidden = s.id !== 'screen-' + name; });

    const screenEl = $('screen-' + name);
    const slot = screenEl.querySelector('.mic-slot');
    const panel = $('mic-panel');
    if (slot) {
      slot.appendChild(panel);
      panel.hidden = false;
    } else {
      panel.hidden = true;
    }
    if (isSide(name)) {
      setSay('');
      if (hasVoice()) Voice.stopSpeaking();
    }
    window.scrollTo(0, 0);
  }

  // Show a line in the big speech bubble.
  function setSay(text) {
    $('say').textContent = text || '';
  }

  // Say something: show it on screen and speak it.
  // `display` lets the screen show different text than what is spoken
  // (on the step screen the instruction already sits in its own big box).
  // Resolves when speaking is finished.
  function say(text, display) {
    sayGen++;
    setSay(display === undefined ? text : display);
    if (!hasVoice()) return Promise.resolve({ spoken: false });
    Voice.stopListening();          // never listen to ourselves
    if (!Voice.canSpeak) return Promise.resolve({ spoken: false });
    return Voice.speak(text);
  }

  // Say a question, then start listening for the answer automatically
  // (unless something else happened meanwhile, or we are in tap-only mode).
  function ask(text, display) {
    const myGen = sayGen + 1;
    return say(text, display).then((res) => {
      if (myGen !== sayGen || (res && res.interrupted)) return;
      startListening();
    });
  }

  // Mic look: idle / listening (pulsing) / thinking
  function setMicState(micState) {
    const mic = $('mic');
    mic.dataset.state = micState;
    let text = MIC_TEXT[micState] || MIC_TEXT.idle;
    if (micState === 'idle' && state.screen === 'step') text = MIC_TEXT.stepIdle;
    $('mic-status').textContent = text;
  }

  // "Aapne kaha: ..." - always show what Saathi heard.
  function showHeard(text) {
    $('heard').hidden = !text;
    $('heard-text').textContent = text || '';
  }

  // Build a big category tile.
  function categoryTile(cat, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile';
    b.innerHTML = `<span class="ic" aria-hidden="true">${cat.icon}</span><span></span>`;
    b.lastChild.textContent = cat.name;
    b.addEventListener('click', onClick);
    return b;
  }

  // Build a big task button.
  function taskButton(task, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'task-btn';
    b.innerHTML = `<span class="ic" aria-hidden="true">${task.icon}</span><span></span>`;
    b.lastChild.textContent = task.label;
    b.addEventListener('click', onClick);
    return b;
  }

  function fillCategories(container, onPick) {
    container.innerHTML = '';
    DATA.categories.forEach((cat) => container.appendChild(categoryTile(cat, () => onPick(cat.id))));
  }

  // Join names the way people speak: "A, B, ya C"
  function orList(names) {
    if (names.length <= 1) return names.join('');
    return names.slice(0, -1).join(', ') + ', ya ' + names[names.length - 1];
  }

  // =====================================================================
  //  Screens
  // =====================================================================

  // Step 1 - Home. The user taps the mic (or presses Space) to speak.
  // `listenAfter` = start listening right away (used after "Nahi" or "Kuch aur seekhna hai? Haan").
  function goHome(listenAfter, line) {
    resetTask();
    showScreen('home');
    state.expect = 'request';
    const text = line || LINES.greet;
    return listenAfter ? ask(text) : say(text);
  }

  // Category: show its tasks as big buttons
  function openCategory(catId) {
    const cat = CATS[catId];
    if (!cat) return goHome();
    showScreen('category');
    $('category-title').textContent = `${cat.icon} ${cat.name}`;
    const list = $('category-tasks');
    list.innerHTML = '';
    cat.taskIds.forEach((id) => {
      if (TASKS[id]) list.appendChild(taskButton(TASKS[id], () => startTask(id)));
    });
    state.choices = cat.taskIds.slice();
    state.expect = 'choice';
    return ask(LINES.category(cat.name));
  }

  // Step 4 - Confirm what we understood (always before guiding)
  function askConfirm(taskId) {
    const task = TASKS[taskId];
    state.task = task;
    showScreen('confirm');
    $('confirm-icon').textContent = task.icon;
    state.expect = 'confirm';
    return ask(LINES.confirm(task.name));
  }

  function confirmNo() {
    return goHome(true, LINES.sayAgain);
  }

  // Ambiguous request: offer the top 2-3 tasks
  function showChoices(taskIds) {
    showScreen('choose');
    const list = $('choose-options');
    list.innerHTML = '';
    taskIds.forEach((id) => list.appendChild(taskButton(TASKS[id], () => startTask(id))));
    $('choose-categories').innerHTML = '';
    state.choices = taskIds.slice();
    state.expect = 'choice';
    return ask(orList(taskIds.map((id) => TASKS[id].label)) + '?');
  }

  // Nothing matched: show all categories
  function showNoMatch() {
    showScreen('choose');
    $('choose-options').innerHTML = '';
    fillCategories($('choose-categories'), openCategory);
    state.choices = [];
    state.expect = 'request';
    return ask(LINES.noMatch);
  }

  // Step 5 - start a task (from confirm, a category tap or a choice tap)
  function startTask(taskId) {
    resetTask();
    state.task = TASKS[taskId];
    if (isLearned(taskId)) return askMode();
    return chooseDevice();
  }

  // Learned before: short hint or full steps?
  function askMode() {
    showScreen('mode');
    state.expect = 'mode';
    return ask(LINES.learnedBefore);
  }

  function setMode(mode) {
    state.mode = mode;
    return chooseDevice();
  }

  // Phone-only tasks skip the device question.
  function chooseDevice() {
    const devices = Object.keys(state.task.steps);
    if (devices.length === 1) return beginSteps(devices[0]);
    showScreen('device');
    state.expect = 'device';
    return ask(LINES.device);
  }

  // Step 6 - guide, one step at a time
  function beginSteps(device) {
    if (!state.task.steps[device]) device = Object.keys(state.task.steps)[0];
    state.device = device;
    state.stepIndex = 0;
    state.confused = {};
    const intro = [];
    if (state.task.intro) intro.push(state.task.intro);        // e.g. fraud_call: "Ghabraiye mat..."
    if (state.task.isMoney) intro.push(LINES.otp);              // money tasks: OTP warning at the start
    return renderStep(intro.join(' '), 'normal');
  }

  function currentSteps() {
    return state.task.steps[state.device];
  }

  // Show and speak the current step, then listen for a command.
  // `prefix` is spoken before the step (e.g. "Bahut badhiya. Ab agla step.").
  function renderStep(prefix, variant) {
    const steps = currentSteps();
    const step = steps[state.stepIndex];
    state.variant = variant || 'normal';

    let text = step[state.variant] || step.normal;
    if (state.mode === 'short' && state.variant === 'normal' && step.short) text = step.short;

    showScreen('step');
    $('step-progress').textContent = `Step ${state.stepIndex + 1} / ${steps.length}`;
    $('step-text').textContent = text;

    // Yellow safety banner for money tasks; stronger at the payment step.
    const banner = $('money-banner');
    banner.hidden = !state.task.isMoney;
    banner.classList.toggle('strong', !!step.paymentStep);
    banner.textContent = step.paymentStep
      ? '🔒 OTP ya PIN kabhi kisi ko mat bataiye. Pay dabaane se pehle amount aur naam zor se padhiye.'
      : '🔒 OTP ya PIN kabhi kisi ko mat bataiye. Saathi bhi kabhi nahi poochhegi.';

    // Family help appears after the 3rd "samajh nahi aaya" on this step.
    const stuck = (state.confused[state.stepIndex] || 0) >= 3;
    $('help-box').hidden = !stuck;
    $('help-note').textContent = '';

    const before = [];
    if (prefix) before.push(prefix);
    if (step.paymentStep) before.push(LINES.otp, LINES.payCheck);

    state.expect = 'step';
    // No timer and no auto-advance: we just listen for a command.
    return ask(before.concat(text).join(' '), before.join(' '));
  }

  function nextStep() {
    if (state.stepIndex >= currentSteps().length - 1) return finishTask();
    state.stepIndex += 1;
    return renderStep(LINES.nextStep, 'normal');
  }

  function prevStep() {
    if (state.stepIndex === 0) return renderStep(LINES.firstStep, state.variant);
    state.stepIndex -= 1;
    return renderStep(LINES.prevStep, 'normal');
  }

  // Repeat the same step in the same calm wording.
  function repeatStep() {
    return renderStep('', state.variant);
  }

  // Explain the step more simply; offer family help on the 3rd time.
  function simplerStep() {
    const i = state.stepIndex;
    state.confused[i] = (state.confused[i] || 0) + 1;
    const prefix = state.confused[i] >= 3 ? LINES.stuck : LINES.simpler;
    return renderStep(prefix, 'simple');
  }

  // "Ruko": stop talking and listening until the user is ready.
  function pauseStep() {
    if (hasVoice()) { Voice.stopListening(); Voice.stopSpeaking(); }
    state.expect = 'step';
    return say(state.tapOnly ? LINES.pauseTap : LINES.pause);
  }

  // Step 7 - done
  function finishTask() {
    markLearned(state.task, state.device);
    showScreen('done');
    state.expect = 'more';
    return ask(LINES.done);
  }

  function noMore() {
    return goHome(false, LINES.bye);
  }

  function resetTask() {
    state.task = null;
    state.device = null;
    state.mode = 'full';
    state.stepIndex = 0;
    state.variant = 'normal';
    state.confused = {};
    state.choices = [];
  }

  // =====================================================================
  //  Listening and understanding
  // =====================================================================

  function micTapped() {
    if (state.tapOnly || !hasVoice()) return;
    if (Voice.isListening()) {          // second tap = stop listening
      Voice.stopListening();
      setMicState('idle');
      return;
    }
    Voice.stopSpeaking();               // user wants to talk now
    sayGen++;
    startListening();
  }

  async function startListening() {
    if (state.tapOnly || !hasVoice() || !Voice.canListen) return;
    const expect = state.expect || 'request';
    setMicState('listening');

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
    handleHeard(res.alternatives, expect);
  }

  // Nothing heard, mic blocked, browser without speech, ...
  function handleListenError(reason, expect) {
    if (reason === 'denied' || reason === 'no-mic' || reason === 'unsupported') {
      enterTapOnly(true);
      return;
    }
    if (reason === 'network') return say(LINES.network);
    // Nothing heard. During a step the user may still be busy doing it,
    // so we stay quiet and only show a gentle hint - no rushing.
    if (expect === 'step') {
      $('mic-status').textContent = MIC_TEXT.stepIdle;
      return;
    }
    return say(LINES.nothingHeard);
  }

  function handleHeard(alternatives, expect) {
    const texts = alternatives.map((a) => a.transcript).filter(Boolean);
    const best = texts[0] || '';
    showHeard(best);

    // Noise / unclear: too short, or the browser is not confident.
    const confidence = Math.max(0, ...alternatives.map((a) => a.confidence || 0));
    if (best.replace(/\s/g, '').length < 2 || (confidence > 0 && confidence < MIN_CONFIDENCE)) {
      return say(LINES.noisy);
    }

    switch (expect) {
      case 'request':
        return handleRequest(texts);

      case 'choice': {
        const picked = Matcher.matchAmong(texts, state.choices);
        if (picked) return askConfirm(picked);
        const r = Matcher.matchRequest(texts);
        if (r.type !== 'none') return handleRequest(texts);
        return say(LINES.chooseAgain);
      }

      case 'confirm': {
        const yn = Matcher.detectYesNo(texts);
        if (yn === 'yes') return startTask(state.task.id);
        if (yn === 'no') return confirmNo();
        return say(LINES.yesNoAgain);
      }

      case 'mode': {
        const mode = Matcher.detectMode(texts);
        if (mode) return setMode(mode);
        return say(LINES.modeAgain);
      }

      case 'device': {
        const device = Matcher.detectDevice(texts);
        if (device) return beginSteps(device);
        return say(LINES.deviceAgain);
      }

      case 'step': {
        const cmd = Matcher.detectCommand(texts);
        if (cmd === 'done') return nextStep();
        if (cmd === 'repeat') return repeatStep();
        if (cmd === 'simple') return simplerStep();
        if (cmd === 'stop') return pauseStep();
        if (cmd === 'back') return prevStep();
        return say(LINES.unknownCmd);
      }

      case 'more': {
        const yn = Matcher.detectYesNo(texts);
        if (yn === 'yes') return goHome(true);
        if (yn === 'no') return noMore();
        return say(LINES.yesNoAgain);
      }

      default:
        return handleRequest(texts);
    }
  }

  // Understand a request: one task, a choice, a category, or nothing.
  function handleRequest(texts) {
    const r = Matcher.matchRequest(texts);
    if (r.type === 'task') return askConfirm(r.taskId);
    if (r.type === 'ambiguous') return showChoices(r.taskIds);
    if (r.type === 'category') return openCategory(r.categoryId);
    return showNoMatch();
  }

  // No mic (denied, missing, or browser without speech recognition):
  // hide the mic and keep going with buttons. Steps are still read aloud.
  function enterTapOnly(speakIt) {
    state.tapOnly = true;
    $('mic').hidden = true;
    $('mic-status').hidden = true;
    $('taponly').hidden = false;
    if (speakIt) say(LINES.tapOnly);
  }

  // =====================================================================
  //  Learned tasks & settings (stored on this device only - step 7)
  // =====================================================================

  // Nothing leaves the device. No OTP, PIN, password or bank detail is
  // ever asked for or stored - only what is below.
  const KEY_LEARNED = 'saathi.learned';     // { taskId: { count, lastDate, device } }
  const KEY_SETTINGS = 'saathi.settings';   // { lang, speed, familyNumber }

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

  let settings = Object.assign({ lang: 'hi', speed: 'slow', familyNumber: '' }, load(KEY_SETTINGS, {}));

  function applySettings() {
    document.documentElement.lang = settings.lang === 'en' ? 'en' : 'hi';
    if (!hasVoice()) return;
    Voice.setLang(settings.lang);
    Voice.setRate(settings.speed === 'normal' ? 1 : 0.85);
  }

  function getLearned() {
    return load(KEY_LEARNED, {}) || {};
  }

  function isLearned(taskId) {
    return !!getLearned()[taskId];
  }

  function markLearned(task, device) {
    const all = getLearned();
    const before = all[task.id] || { count: 0 };
    all[task.id] = { count: before.count + 1, lastDate: new Date().toISOString(), device };
    save(KEY_LEARNED, all);
  }

  function formatDate(iso) {
    try {
      return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
      return '';
    }
  }

  // "Maine seekha": every task done, how many times, and when last.
  function showLearned() {
    showScreen('learned');
    const list = $('learned-list');
    list.innerHTML = '';
    const learned = getLearned();
    const done = DATA.tasks.filter((t) => learned[t.id]);
    if (!done.length) {
      list.innerHTML = '<p class="note">Abhi tak koi kaam poora nahi hua. Koi baat nahi, shuru karte hain!</p>';
      return;
    }
    done.forEach((t) => {
      const info = learned[t.id];
      const row = document.createElement('div');
      row.className = 'learned-item';
      row.innerHTML = '<span class="ic" aria-hidden="true"></span><div><strong></strong><div class="meta"></div></div>';
      row.querySelector('.ic').textContent = t.icon;
      row.querySelector('strong').textContent = t.label;
      row.querySelector('.meta').textContent = `${info.count} baar khud kiya · aakhri baar ${formatDate(info.lastDate)}`;
      list.appendChild(row);
    });
    say(`Shabaash! Aapne ${done.length} kaam khud seekhe hain.`);
  }

  function showSettings() {
    showScreen('settings');
    document.querySelectorAll('input[name="lang"]').forEach((r) => { r.checked = r.value === settings.lang; });
    document.querySelectorAll('input[name="speed"]').forEach((r) => { r.checked = r.value === settings.speed; });
    $('family-number').value = settings.familyNumber ? '+' + settings.familyNumber : '';
    $('settings-msg').textContent = '';
  }

  // Keep digits only; a 10-digit Indian number gets 91 in front (wa.me needs the country code).
  function cleanNumber(input) {
    let digits = String(input || '').replace(/\D/g, '');
    if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
    if (digits.length === 10) digits = '91' + digits;
    return digits;
  }

  function saveSettings() {
    const lang = (document.querySelector('input[name="lang"]:checked') || {}).value || 'hi';
    const speed = (document.querySelector('input[name="speed"]:checked') || {}).value || 'slow';
    const raw = $('family-number').value.trim();
    const number = cleanNumber(raw);

    if (raw && (number.length < 11 || number.length > 15)) {
      $('settings-msg').textContent = 'Number poora daaliye, jaise 10 ank ka mobile number.';
      return;
    }
    settings = { lang, speed, familyNumber: number };
    save(KEY_SETTINGS, settings);
    applySettings();
    $('settings-msg').textContent = '✅ Save ho gaya.';
    say('Save ho gaya.', '');
  }

  // "Ghar walon ko bulao": open WhatsApp with a ready message to family.
  function callFamily() {
    if (!settings.familyNumber) {
      $('help-note').textContent = LINES.noFamily;
      return say(LINES.noFamily, '');
    }
    const message = `Mujhe ${state.task.label} mein madad chahiye, step ${state.stepIndex + 1} pe atka hoon.`;
    const url = `https://wa.me/${settings.familyNumber}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener');
  }

  function goBack() {
    const target = state.prevScreen;
    if (target === 'step' && state.task) return renderStep('', state.variant);
    if (['home', 'learned', 'settings'].includes(target) || !state.task) return goHome();
    showScreen(target);
  }

  // =====================================================================
  //  Wiring
  // =====================================================================

  function wireButtons() {
    $('btn-home').addEventListener('click', () => goHome());
    $('btn-learned').addEventListener('click', showLearned);
    $('btn-settings').addEventListener('click', showSettings);
    $('mic').addEventListener('click', micTapped);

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
    $('more-no').addEventListener('click', noMore);

    $('family-btn').addEventListener('click', callFamily);
    $('settings-save').addEventListener('click', saveSettings);
  }

  // Laptop shortcuts: Space = mic, Enter = Ho gaya, R = Phir se
  function wireKeys() {
    document.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;

      if (e.key === ' ' || e.code === 'Space') {
        if ($('mic-panel').hidden) return;
        e.preventDefault();                       // don't also "click" a focused button
        if (document.activeElement) document.activeElement.blur();
        micTapped();
        return;
      }
      if (state.screen !== 'step') return;
      if (e.key === 'Enter') { e.preventDefault(); nextStep(); }
      else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); repeatStep(); }
    });
  }

  async function init() {
    wireButtons();
    wireKeys();
    applySettings();
    if (!hasVoice() || !Voice.canListen) enterTapOnly(false);

    try {
      const res = await fetch('tasks.json');
      DATA = await res.json();
    } catch (err) {
      setSay('Maaf kijiye, kaam ki list load nahi hui. Page dobara kholiye.');
      return;
    }
    DATA.tasks.forEach((t) => { TASKS[t.id] = t; });
    DATA.categories.forEach((c) => { CATS[c.id] = c; });
    Matcher.init(DATA);
    fillCategories($('home-categories'), openCategory);
    goHome();
  }

  init();
})();
