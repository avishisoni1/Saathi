// Saathi - task content self-test
// Run with:  node content.test.js   (also part of: npm test)
// Checks every task in all three languages (Hinglish, हिन्दी, English):
//   - steps for every device the task lists, with the same number of steps
//   - normal + simple + short text for every step
//   - at least 5 keywords
//   - no "search Google" for a website (website steps use the official link button)

const base = require('./public/tasks.json');
const hi = require('./public/tasks.hi.json');
const en = require('./public/tasks.en.json');

const problems = [];
const report = (msg) => problems.push(msg);

// "Google pe ... search / dhoondhiye / likhiye", in any of the three languages
const SEARCH_GOOGLE = /\bgoogle\s+(pe|par|on)\b|\bsearch\s+google\b|\bin\s+google\b(?!\s+(meet|pay|classroom))|गूगल\s+(पर|में)\s/i;

let checks = 0;
for (const task of base.tasks) {
  if (task.special) continue;                    // e.g. "Kya yeh fraud hai?" has its own screen
  checks++;
  if ((task.keywords || []).length < 5) report(`${task.id}: only ${(task.keywords || []).length} keywords`);

  const devices = Object.keys(task.steps || {});
  if (!devices.length) report(`${task.id}: no steps`);

  for (const device of devices) {
    const baseSteps = task.steps[device];
    const langs = { hinglish: baseSteps, hi: hi.tasks[task.id]?.steps?.[device], en: en.tasks[task.id]?.steps?.[device] };
    for (const [lang, steps] of Object.entries(langs)) {
      if (!steps) { report(`${task.id} ${device} ${lang}: steps missing`); continue; }
      if (steps.length !== baseSteps.length) report(`${task.id} ${device} ${lang}: ${steps.length} steps, Hinglish has ${baseSteps.length}`);
      steps.forEach((s, i) => {
        for (const f of ['normal', 'simple', 'short']) {
          if (!s[f] || !String(s[f]).trim()) report(`${task.id} ${device} ${lang} step ${i + 1}: no "${f}" text`);
        }
        // Asking Google is the whole point of the "ask_google" guide; elsewhere
        // a website must be opened with its own button, not searched for.
        if (task.id !== 'ask_google' && SEARCH_GOOGLE.test(`${s.normal} ${s.simple}`)) {
          report(`${task.id} ${device} ${lang} step ${i + 1}: says to search Google - review`);
        }
      });
    }
  }
  for (const [lang, file] of [['hi', hi], ['en', en]]) {
    const tr = file.tasks[task.id];
    if (!tr || !tr.name || !tr.label) report(`${task.id} ${lang}: name or label missing`);
  }
}

console.log(`\n--- Task content (${checks} tasks x 3 languages) ---`);
problems.forEach((p) => console.log('FAIL  ' + p));
console.log(`\n${problems.length ? 0 : 1} passed, ${problems.length ? 1 : 0} failed (${problems.length} problems)`);
process.exit(problems.length ? 1 : 0);
