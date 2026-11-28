// Saathi - "Kya yeh fraud hai?" self-test
// Run with:  node fraud.test.js   (also part of: npm test)

const Fraud = require('./public/fraud.js');

let passed = 0;
let failed = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passed++; else failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(actual)}`}`);
}

const cases = [
  // Hinglish
  ['bank wale ne call kiya aur OTP maanga', ['otp']],
  ['message aaya hai ki aapka KYC update karo warna account band ho jaayega', ['kyc']],
  ['aaj raat bijli kat jaayegi, is number pe call karo', ['electricity']],
  ['badhai ho aap lottery jeet gaye, inaam lene ke liye link kholo', ['prize', 'link']],
  ['courier wale ne kaha aapka parcel customs ne roka hai', ['parcel']],
  ['police wale ne video call pe rehne ko kaha aur arrest ki dhamki di', ['police_video']],
  ['usne anydesk app download karo bola', ['screen_share']],
  ['ek link aaya hai, click karo likha hai', ['link']],
  // English
  ['They said my electricity will be disconnected tonight', ['electricity']],
  ['A man from CBI said stay on video call, digital arrest', ['police_video']],
  ['You won a cashback, share your UPI PIN to receive it', ['otp', 'prize']],
  ['Please install TeamViewer for screen sharing', ['screen_share']],
  // Devanagari
  ['किसी ने फोन पर ओटीपी माँगा', ['otp']],
  ['केवाईसी अपडेट नहीं किया तो खाता बंद हो जाएगा', ['kyc']],
  ['आपका पार्सल कस्टम में रुका है', ['parcel']],
  ['पुलिस वाले ने गिरफ्तार करने की धमकी दी', ['police_video']],
  ['बिजली कट जाएगी, इस नंबर पर फोन करो', ['electricity']],
  // Nothing clearly suspicious (Saathi will still never say "safe")
  ['beti ka phone aaya tha, kal aayegi', []],
  ['doctor ne kal subah bulaya hai', []],
  ['', []],
];

console.log('\n--- Fraud signs ---');
cases.forEach(([text, expected]) => check(JSON.stringify(text), Fraud.check(text), expected));

console.log(`\n${passed} passed, ${failed} failed (${passed + failed} checks)`);
process.exit(failed ? 1 : 0);
