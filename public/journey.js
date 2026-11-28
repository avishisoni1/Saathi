// Saathi - journey.js
// ==================
// The learning journey for each task, as plain rules (no screen code here),
// so they can be tested with `node journey.test.js`.
//
// Three stages per task:
//   'learning' (Seekh rahe hain)  - never completed yet. Start with full steps.
//   'getting'  (Yaad aa raha hai) - completed at least once. Start with short
//                                   hints; "Poore steps" is always available.
//   'learned'  (Seekh liya)       - completed WITHOUT HELP at least once after an
//                                   earlier completion (so at least 2 completions).
// "Without help" = finished using short hints, with no "samajh nahi aaya" and
// no "Ghar walon ko bulao". Saying "samajh nahi aaya" on a learned task quietly
// moves it back to 'getting' until the next completion without help.
// Stages are never shown as a judgement: some people need 2 tries, some more.
//
// One record per task, stored in localStorage by app.js:
//   { completions: [{ date, withoutHelp }], lastOpened, lastCompleted, demotedAt, celebrated }

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Journey = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DAY = 24 * 60 * 60 * 1000;
  const REMIND_CHECKLIST_MAX_DAYS = 90;   // older than this: short hints step by step
  const RECENT_DAYS = 14;                 // "Haal hi mein" on Home
  const RECENT_LIMIT = 3;

  const iso = (now) => new Date(now || Date.now()).toISOString();
  const time = (d) => (d ? new Date(d).getTime() : 0);

  function empty() {
    return { completions: [], lastOpened: null, lastCompleted: null, demotedAt: null, celebrated: false };
  }

  function normalise(rec) {
    return Object.assign(empty(), rec || {}, { completions: ((rec && rec.completions) || []).slice() });
  }

  // Which stage is this task in?
  function stage(rec) {
    const r = normalise(rec);
    if (r.completions.length === 0) return 'learning';
    const after = time(r.demotedAt);
    const learned = r.completions.some((c, i) => i >= 1 && c.withoutHelp && time(c.date) > after);
    return learned ? 'learned' : 'getting';
  }

  // The task was opened (for "Haal hi mein").
  function opened(rec, now) {
    const r = normalise(rec);
    r.lastOpened = iso(now);
    return r;
  }

  // The task was finished. Returns the new record and whether it has JUST
  // become "Seekh liya" for the first time (celebrate once).
  function completed(rec, withoutHelp, now) {
    const r = normalise(rec);
    const before = stage(r);
    const date = iso(now);
    r.completions.push({ date, withoutHelp: !!withoutHelp });
    r.lastCompleted = date;
    r.lastOpened = r.lastOpened || date;
    const after = stage(r);
    const justLearned = after === 'learned' && before !== 'learned' && !r.celebrated;
    if (justLearned) r.celebrated = true;
    return { record: r, justLearned };
  }

  // "Samajh nahi aaya" on a learned task: quietly back to 'getting'.
  function confused(rec, now) {
    const r = normalise(rec);
    if (stage(r) === 'learned') r.demotedAt = iso(now);
    return r;
  }

  // How a task starts: 'full' steps, 'short' hints, or 'ask' (learned: remind or full?)
  function startPlan(rec) {
    const s = stage(rec);
    if (s === 'learning') return 'full';
    if (s === 'getting') return 'short';
    return 'ask';
  }

  // "Sirf yaad dilao" on a learned task: one checklist screen, unless it was
  // last done more than 90 days ago - then short hints, step by step.
  function remindMode(rec, now) {
    const r = normalise(rec);
    const days = (time(iso(now)) - time(r.lastCompleted)) / DAY;
    return days > REMIND_CHECKLIST_MAX_DAYS ? 'short' : 'checklist';
  }

  // "Haal hi mein": up to 3 tasks opened in the last 14 days that are not
  // learned yet, most recent first. `progress` = { taskId: record }.
  function recent(progress, now, limit) {
    const cutoff = time(iso(now)) - RECENT_DAYS * DAY;
    return Object.keys(progress || {})
      .filter((id) => time(progress[id].lastOpened) >= cutoff && stage(progress[id]) !== 'learned')
      .sort((a, b) => time(progress[b].lastOpened) - time(progress[a].lastOpened))
      .slice(0, limit || RECENT_LIMIT);
  }

  // Old data (count + date only) becomes completions with help.
  function fromOld(old) {
    const r = empty();
    const n = (old && old.count) || 0;
    for (let i = 0; i < n; i++) r.completions.push({ date: old.lastDate, withoutHelp: false });
    r.lastCompleted = old && old.lastDate ? old.lastDate : null;
    r.lastOpened = r.lastCompleted;
    return r;
  }

  return { empty, stage, opened, completed, confused, startPlan, remindMode, recent, fromOld, RECENT_DAYS, REMIND_CHECKLIST_MAX_DAYS };
});
