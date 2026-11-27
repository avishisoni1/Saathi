// Saathi - app.js
// ===============
// Screens, the guide state machine, and the button flow.
// Core rule: Saathi never does the task. It says ONE step, then waits -
// no timers, no auto-advance - until the user says / taps "Ho gaya".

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
    noFamily: 'Pehle Settings mein ghar walon ka WhatsApp number daaliye.',
  };

  // ---------- App state ----------
  let DATA = { categories: [], tasks: [] };
  const TASKS = {};          // task id -> task
  const CATS = {};           // category id -> category

  const state = {
    screen: 'home',
    prevScreen: 'home',      // where "Wapas" from Settings / Maine seekha returns
    expect: null,            // what kind of answer we are waiting for (used by voice)
    task: null,              // current task object
    device: null,            // 'phone' | 'laptop'
    mode: 'full',            // 'full' | 'short' (short hints for learned tasks)
    stepIndex: 0,
    variant: 'normal',       // which wording of the step is showing
    confused: {},            // step index -> how many times "samajh nahi aaya"
    choices: [],             // task ids offered on the choose screen
  };

  const $ = (id) => document.getElementById(id);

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
    if (name === 'learned' || name === 'settings') setSay('');
    window.scrollTo(0, 0);
  }

  // Show a line in the big speech bubble.
  function setSay(text) {
    $('say').textContent = text || '';
  }

  // Say something: show it on screen and (from step 4 on) speak it.
  // `display` lets the screen show different text than what is spoken
  // (on the step screen the instruction already sits in its own big box).
  // Returns a Promise that resolves when speaking is finished.
  function say(text, display) {
    setSay(display === undefined ? text : display);
    if (!window.Voice || !Voice.canSpeak) return Promise.resolve({ spoken: false });
    return Voice.speak(text);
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

  // Step 1 - Home
  function goHome() {
    resetTask();
    showScreen('home');
    state.expect = 'request';
    return say(LINES.greet);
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
    return say(LINES.category(cat.name));
  }

  // Step 4 - Confirm what we understood
  function askConfirm(taskId) {
    const task = TASKS[taskId];
    state.task = task;
    showScreen('confirm');
    $('confirm-icon').textContent = task.icon;
    state.expect = 'confirm';
    return say(LINES.confirm(task.name));
  }

  // Ambiguous request: offer the top 2-3 tasks
  function showChoices(taskIds, question) {
    showScreen('choose');
    const list = $('choose-options');
    list.innerHTML = '';
    taskIds.forEach((id) => list.appendChild(taskButton(TASKS[id], () => startTask(id))));
    $('choose-categories').innerHTML = '';
    state.choices = taskIds.slice();
    state.expect = 'choice';
    return say(question || orList(taskIds.map((id) => TASKS[id].label)) + '?');
  }

  // Nothing matched: show all categories
  function showNoMatch() {
    showScreen('choose');
    $('choose-options').innerHTML = '';
    fillCategories($('choose-categories'), openCategory);
    state.choices = [];
    state.expect = 'request';
    return say(LINES.noMatch);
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
    return say(LINES.learnedBefore);
  }

  function setMode(mode) {
    state.mode = mode;
    return chooseDevice();
  }

  function chooseDevice() {
    const devices = Object.keys(state.task.steps);
    if (devices.length === 1) return beginSteps(devices[0]);
    showScreen('device');
    state.expect = 'device';
    return say(LINES.device);
  }

  // Step 6 - guide, one step at a time
  function beginSteps(device) {
    if (!state.task.steps[device]) device = Object.keys(state.task.steps)[0];
    state.device = device;
    state.stepIndex = 0;
    state.confused = {};
    const intro = [];
    if (state.task.intro) intro.push(state.task.intro);
    if (state.task.isMoney) intro.push(LINES.otp);
    return renderStep(intro.join(' '), 'normal');
  }

  function currentSteps() {
    return state.task.steps[state.device];
  }

  // Show and speak the current step. `prefix` is spoken before it
  // (e.g. "Bahut badhiya. Ab agla step.").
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

    const before = [];
    if (prefix) before.push(prefix);
    if (step.paymentStep) before.push(LINES.otp, LINES.payCheck);

    state.expect = 'step';
    return say(before.concat(text).join(' '), before.join(' '));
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

  function pauseStep() {
    state.expect = 'step';
    return say(LINES.pauseTap);
  }

  // Step 7 - done
  function finishTask() {
    markLearned(state.task);
    showScreen('done');
    state.expect = 'more';
    return say(LINES.done);
  }

  function noMore() {
    goHome().then(() => say(LINES.bye));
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
  //  Learned tasks & settings (stored on this device only - step 7)
  // =====================================================================

  function isLearned() { return false; }
  function markLearned() {}

  function showLearned() {
    showScreen('learned');
    $('learned-list').innerHTML = '<p class="note">Abhi tak koi kaam poora nahi hua. Shuru karte hain!</p>';
  }

  function showSettings() {
    showScreen('settings');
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
    $('btn-home').addEventListener('click', goHome);
    $('btn-learned').addEventListener('click', showLearned);
    $('btn-settings').addEventListener('click', showSettings);

    document.querySelectorAll('[data-go]').forEach((b) => {
      b.addEventListener('click', () => (b.dataset.go === 'home' ? goHome() : goBack()));
    });

    $('confirm-yes').addEventListener('click', () => startTask(state.task.id));
    $('confirm-no').addEventListener('click', () => { goHome().then(() => say(LINES.sayAgain)); });

    $('mode-short').addEventListener('click', () => setMode('short'));
    $('mode-full').addEventListener('click', () => setMode('full'));

    $('device-phone').addEventListener('click', () => beginSteps('phone'));
    $('device-laptop').addEventListener('click', () => beginSteps('laptop'));

    $('step-done').addEventListener('click', nextStep);
    $('step-repeat').addEventListener('click', repeatStep);
    $('step-simple').addEventListener('click', simplerStep);
    $('step-back').addEventListener('click', prevStep);

    $('more-yes').addEventListener('click', goHome);
    $('more-no').addEventListener('click', noMore);
  }

  // Laptop shortcuts: Enter = Ho gaya, R = Phir se (Space = mic, added with voice)
  function wireKeys() {
    document.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.ctrlKey || e.altKey || e.metaKey) return;
      if (state.screen !== 'step') return;
      if (e.key === 'Enter') { e.preventDefault(); nextStep(); }
      else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); repeatStep(); }
    });
  }

  async function init() {
    wireButtons();
    wireKeys();
    try {
      const res = await fetch('tasks.json');
      DATA = await res.json();
    } catch (err) {
      setSay('Maaf kijiye, kaam ki list load nahi hui. Page dobara kholiye.');
      return;
    }
    DATA.tasks.forEach((t) => { TASKS[t.id] = t; });
    DATA.categories.forEach((c) => { CATS[c.id] = c; });
    fillCategories($('home-categories'), openCategory);
    goHome();
  }

  init();
})();
