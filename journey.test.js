// Saathi - learning journey self-test
// Run with:  node journey.test.js   (also part of: npm test)

const J = require('./public/journey.js');

let passed = 0;
let failed = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passed++; else failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(actual)}`}`);
}

const DAY = 24 * 60 * 60 * 1000;
const t0 = Date.parse('2026-11-01T10:00:00Z');
const at = (days) => t0 + days * DAY;

console.log('\n--- Stages ---');
let r = J.empty();
check('new task is learning', J.stage(r), 'learning');
check('learning starts with full steps', J.startPlan(r), 'full');

let res = J.completed(r, false, at(0));           // first completion, with full steps
r = res.record;
check('after 1st completion: getting there', J.stage(r), 'getting');
check('getting there starts with short hints', J.startPlan(r), 'short');
check('not celebrated yet', res.justLearned, false);

res = J.completed(r, false, at(1));               // 2nd completion but needed help
r = res.record;
check('2nd completion with help: still getting there', J.stage(r), 'getting');

res = J.completed(r, true, at(2));                // 3rd, without help
r = res.record;
check('completed without help after an earlier completion: learned', J.stage(r), 'learned');
check('celebrate once', res.justLearned, true);
check('learned asks: remind or full', J.startPlan(r), 'ask');
res = J.completed(r, true, at(3));
check('no second celebration', res.justLearned, false);

console.log('\n--- Sharp users: 2 tries ---');
let q = J.completed(J.empty(), false, at(0)).record;
res = J.completed(q, true, at(1));
check('learned in 2 tries', J.stage(res.record), 'learned');
check('first completion alone, even without help, is not learned', J.stage(J.completed(J.empty(), true, at(0)).record), 'getting');

console.log('\n--- Falling back after "samajh nahi aaya" ---');
let d = J.confused(res.record, at(5));
check('confused on learned: back to getting there', J.stage(d), 'getting');
check('confused on a getting-there task changes nothing', J.stage(J.confused(q, at(2))), 'getting');
let back = J.completed(d, false, at(6)).record;
check('completion with help keeps it getting there', J.stage(back), 'getting');
back = J.completed(back, true, at(7));
check('completion without help after falling back: learned again', J.stage(back.record), 'learned');
check('no new celebration after falling back', back.justLearned, false);

console.log('\n--- 90-day rule ---');
const learned = J.completed(J.completed(J.empty(), false, at(0)).record, true, at(1)).record;
check('done 10 days ago: checklist', J.remindMode(learned, at(11)), 'checklist');
check('done 90 days ago: checklist', J.remindMode(learned, at(91)), 'checklist');
check('done 91 days ago: short hints step by step', J.remindMode(learned, at(92)), 'short');

console.log('\n--- 14-day "Haal hi mein" ---');
const progress = {
  a: J.opened(J.empty(), at(20)),                        // learning, recent
  b: J.opened(J.completed(J.empty(), false, at(18)).record, at(19)),  // getting there, recent
  c: J.opened(learned, at(20)),                          // learned: never on Home
  d: J.opened(J.empty(), at(5)),                         // 15 days before at(20): too old
  e: J.opened(J.empty(), at(17)),
  f: J.opened(J.empty(), at(16)),
};
check('recent: last 14 days, not learned, newest first, max 3', J.recent(progress, at(20)), ['a', 'b', 'e']);
check('recent with a bigger limit drops old and learned', J.recent(progress, at(20), 10), ['a', 'b', 'e', 'f']);
check('opened exactly 14 days ago still counts', J.recent({ x: J.opened(J.empty(), at(6)) }, at(20)), ['x']);

console.log('\n--- Old data ---');
const old = J.fromOld({ count: 2, lastDate: '2026-10-01T00:00:00.000Z' });
check('old completions are kept (with help)', [old.completions.length, J.stage(old)], [2, 'getting']);

console.log(`\n${passed} passed, ${failed} failed (${passed + failed} checks)`);
process.exit(failed ? 1 : 0);
