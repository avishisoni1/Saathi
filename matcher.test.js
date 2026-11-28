// Saathi - matcher self-test
// Run with:  node matcher.test.js   (or: npm test)
// Checks that everyday phrases (Hinglish, English, Devanagari, mis-hearings
// and ambiguous requests) are understood the way we expect.

const path = require('path');
const Matcher = require('./public/matcher.js');
const data = require(path.join(__dirname, 'public', 'tasks.json'));

Matcher.init(data);

let passed = 0;
let failed = 0;

function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `\n      expected ${JSON.stringify(expected)}\n      got      ${JSON.stringify(actual)}`}`);
}

const task = (id) => ({ type: 'task', taskId: id });

// ---- Requests -> tasks ------------------------------------------------
const requests = [
  // Seekhna
  ['Mujhe beti ki Zoom class join karni hai', task('zoom')],
  ['मुझे बेटी की ज़ूम क्लास जॉइन करनी है', task('zoom')],
  [['joom class', 'zoom class'], task('zoom')],
  ['jum', { type: 'group', groupId: 'zoom_all' }],
  ['google meet pe class hai', task('meet')],
  ['homework upload karna hai classroom pe', task('classroom')],
  ['youtube pe bhajan sunna hai', task('youtube')],
  ['हनुमान जी के भजन लगाओ', task('youtube')],
  // Baat-cheet
  ['beti ko video call karna hai', task('whatsapp_video')],
  ['व्हाट्सएप पे वीडियो कॉल करनी है', task('whatsapp_video')],
  ['voice note kaise bheje', task('voice_note')],
  ['bol ke message bhejna hai', task('voice_note')],
  ['पोते को फोटो भेजनी है', task('send_photo')],
  // Paise
  ['dukaan pe QR scan karke paise dene hain', task('upi_scan_pay')],
  ['bijli ka bill bharna hai', task('bill_recharge')],
  ['mobile ka richarge karna hai', task('bill_recharge')],
  ['गूगल पे चालू करना है', task('gpay_setup')],
  ['G pay setup karna hai', task('gpay_setup')],
  // Sehat
  ['dawai ka alarm lagana hai', task('medicine_alarm')],
  ['मुझे दवाई याद दिलाने का अलार्म चाहिए', task('medicine_alarm')],
  ['daktar se online baat karni hai', task('doctor_online')],
  ['eSanjeevani kaise chalate hain', task('doctor_online')],
  // Sarkari
  ['jeevan pramaan banana hai', task('life_certificate')],
  ['पेंशन का लाइफ सर्टिफिकेट', task('life_certificate')],
  // Safar
  ['train ka ticket book karna hai', task('train_ticket')],
  ['IRCTC se tikat', task('train_ticket')],
  // Phone ki madad
  ['phone pe akshar bade karne hain, chhota likha dikhta nahi', task('bigger_text')],
  ['PDF file download karke kholni hai', task('download_file')],
  // Suraksha
  ['bank wala call aaya tha, OTP maang raha tha', task('fraud_call')],
  ['मेरे साथ धोखा हुआ', task('fraud_call')],
  // English
  ['I want to video call my daughter', task('whatsapp_video')],
  ['how do I make the text bigger', task('bigger_text')],
  ['pay the electricity bill', task('bill_recharge')],
  ['someone called and asked for my OTP', task('fraud_call')],
  ['set a reminder for my medicine', task('medicine_alarm')],
  ['I want to listen to songs on YouTube', task('youtube')],
  // Hindi (Devanagari) sentences
  ['मुझे ट्रेन का टिकट बुक करना है', task('train_ticket')],
  ['बिजली का बिल भरना है', task('bill_recharge')],
  ['डॉक्टर से बात करनी है', task('doctor_online')],
  // New phone tasks (settings, help, safety)
  ['wifi kaise chalu karein', task('wifi_connect')],
  ['phone ki ghanti badalni hai', task('ringtone')],
  ['torch jalani hai', task('flashlight')],
  ['screen ki roshni kam karni hai', task('brightness')],
  ['naya number save karna hai', task('save_contact')],
  ['mera phone bhar gaya hai', task('free_space')],
  ['app download karna hai', task('install_app')],
  ['ambulance bulani hai 112', task('emergency_112')],
  ['hospital ka rasta dekhna hai', task('maps_directions')],
  ['khate mein kitne paise hain', task('check_balance')],
  ['beti ko apni location bhejni hai', task('share_location')],
  ['वाई-फ़ाई चालू करना है', task('wifi_connect')],
  ['take a screenshot', task('screenshot')],
  ['internet nahi chal raha', { type: 'ambiguous', taskIds: ['wifi_connect', 'mobile_data'] }],
  // New everyday tasks
  ['whatsapp pe bolkar likhna hai', task('voice_typing')],
  ['बोलकर लिखना सिखाओ', task('voice_typing')],
  ['phone ki ghanti nahi baj rahi', task('silent_mode')],
  ['मेरा फोन साइलेंट हो गया', task('silent_mode')],
  ['missed call pe wapas call karna hai', task('missed_call_back')],
  ['kisne call kiya tha dekhna hai', task('missed_call_back')],
  ['spam number block karna hai', task('block_spam')],
  ['baar baar faltu call aa rahi hai', task('block_spam')],
  ['ola se cab bulani hai', task('book_cab')],
  ['book a taxi', task('book_cab')],
  ['kya yeh fraud hai', task('fraud_check')],
  ['is this a scam', task('fraud_check')],
  ['fraud call aaya tha', task('fraud_call')],
  // Zoom as Chrome often hears it, and screen sharing
  ['मुझे जम में स्क्रीन शेयर करना सीखना है', task('zoom_share')],
  ['mujhe zoom me screen share karna hai', task('zoom_share')],
  ['google meet pe screen share karni hai', task('meet_share')],
  ['screen share karna hai', { type: 'ambiguous', taskIds: ['zoom_share', 'meet_share'] }],
  ['स्क्रीन की फोटो लेनी है', task('screenshot')],
  ['zoom class seekhna hai', task('zoom')],
  // Sub-tasks: Zoom
  ['zoom', { type: 'group', groupId: 'zoom_all' }],
  ['ज़ूम', { type: 'group', groupId: 'zoom_all' }],
  ['zoom pe mute kaise karte hain', task('zoom_mic')],
  ['zoom mein meri awaaz nahi ja rahi', task('zoom_mic')],
  ['ज़ूम में माइक चालू करना है', task('zoom_mic')],
  ['how do I unmute in zoom', task('zoom_mic')],
  ['zoom mein camera band karna hai', task('zoom_camera')],
  ['ज़ूम में कैमरा चालू करना है', task('zoom_camera')],
  ['turn off my video on zoom', task('zoom_camera')],
  ['zoom pe apni screen dikhani hai', task('zoom_share')],
  ['share my screen on zoom', task('zoom_share')],
  ['zoom meeting se bahar kaise nikle', task('zoom_leave')],
  ['ज़ूम मीटिंग से बाहर निकलना है', task('zoom_leave')],
  ['leave the zoom meeting', task('zoom_leave')],
  ['zoom class join karni hai', task('zoom')],
  // Sub-tasks: Google Meet
  ['google meet', { type: 'group', groupId: 'meet_all' }],
  ['गूगल मीट', { type: 'group', groupId: 'meet_all' }],
  ['google meet mein mute karna hai', task('meet_mic')],
  ['मीट में माइक बंद करना है', task('meet_mic')],
  ['google meet pe camera chalu karna hai', task('meet_camera')],
  ['turn on camera in google meet', task('meet_camera')],
  ['google meet pe present karna hai', task('meet_share')],
  ['गूगल मीट में स्क्रीन शेयर', task('meet_share')],
  ['google meet se bahar aana hai', task('meet_leave')],
  ['leave google meet', task('meet_leave')],
  // Same action, no app named -> ask which app
  ['mute kaise karte hain', { type: 'ambiguous', taskIds: ['zoom_mic', 'meet_mic'] }],
  ['camera band karna hai', { type: 'ambiguous', taskIds: ['zoom_camera', 'meet_camera'] }],
  ['class se bahar nikalna hai', { type: 'ambiguous', taskIds: ['zoom_leave', 'meet_leave'] }],
  // Sub-tasks: WhatsApp
  ['whatsapp', { type: 'group', groupId: 'whatsapp_all' }],
  ['व्हाट्सएप', { type: 'group', groupId: 'whatsapp_all' }],
  ['whatsapp pe message forward karna hai', task('whatsapp_forward')],
  ['yeh message aage bhejna hai', task('whatsapp_forward')],
  ['मैसेज फॉरवर्ड करना है', task('whatsapp_forward')],
  ['how to forward a message on whatsapp', task('whatsapp_forward')],
  ['group ke naye message padhne hain', task('whatsapp_unread')],
  ['व्हाट्सएप ग्रुप के नए मैसेज पढ़ने हैं', task('whatsapp_unread')],
  ['read unread messages in my whatsapp group', task('whatsapp_unread')],
  ['whatsapp pe location bhejni hai', task('share_location')],
  ['whatsapp pe photo bhejni hai', task('send_photo')],
  ['whatsapp pe voice note bhejna hai', task('voice_note')],
  // Ambiguous
  ['class join karni hai', { type: 'ambiguous', taskIds: ['zoom', 'meet'] }],
  ['video', { type: 'ambiguous', taskIds: ['whatsapp_video', 'zoom', 'youtube'] }],
  ['call', { type: 'ambiguous', taskIds: ['whatsapp_video', 'fraud_call', 'missed_call_back'] }],
  // Categories
  ['paise wala kaam', { type: 'category', categoryId: 'paise' }],
  ['sarkari kaam', { type: 'category', categoryId: 'sarkari' }],
  ['सेहत', { type: 'category', categoryId: 'sehat' }],
  ['phone ki madad', { type: 'category', categoryId: 'phone' }],
  ['mujhe phone mein dark mode chalu karna hai', { type: 'none' }],
  // Nothing matched - Saathi says "Yeh kaam main abhi nahi jaanti" instead of guessing
  ['aaj mausam kaisa hai', { type: 'none' }],
  ['message bhejna hai', { type: 'none' }],
  ['kuch chalu karna hai', { type: 'none' }],
  ['mujhe gaadi chalana seekhna hai', { type: 'none' }],
  ['instagram pe reel banani hai', { type: 'none' }],
  ['mera aadhaar card update karna hai', { type: 'none' }],
  ['आज क्या तारीख है', { type: 'none' }],
  ['बिल्ली को खाना कब दें', { type: 'none' }],
  ['how do I bake a cake', { type: 'none' }],
  ['netflix pe movie dekhni hai', { type: 'none' }],
  ['apps update karne hain', task('update_apps')],
  ['', { type: 'none' }],
];

console.log('\n--- Requests ---');
requests.forEach(([input, expected]) => check(JSON.stringify(input), Matcher.matchRequest(input), expected));

// ---- Commands during a step ------------------------------------------
const commands = [
  ['ho gaya', 'done'],
  ['हो गया', 'done'],
  ['haan', 'done'],
  ['ok', 'done'],
  ['phir se bolo', 'repeat'],
  ['फिर से', 'repeat'],
  ['repeat', 'repeat'],
  ['samajh nahi aaya', 'simple'],
  ['समझ नहीं आया', 'simple'],
  ["I didn't understand", 'simple'],
  ['ruko', 'stop'],
  ['रुको', 'stop'],
  ['wait', 'stop'],
  ['peeche jao', 'back'],
  ['पीछे', 'back'],
  ['kaam band karo', 'quit'],
  ['rehne do', 'quit'],
  ['cancel', 'quit'],
  ['छोड़ दो', 'quit'],
  ['मुझे यह नहीं सीखना', 'quit'],
  ['mic band kar diya', 'done'],
  ['aaj khana kya banaun', null],
];

console.log('\n--- Commands ---');
commands.forEach(([input, expected]) => check(input, Matcher.detectCommand(input), expected));

// ---- Short answers -----------------------------------------------------
console.log('\n--- Haan / Nahi, device, mode, choice ---');
check('haan ji', Matcher.detectYesNo('haan ji'), 'yes');
check('sahi hai na', Matcher.detectYesNo('sahi hai na'), 'yes');
check('नहीं', Matcher.detectYesNo('नहीं'), 'no');
check('ji nahi', Matcher.detectYesNo('ji nahi'), 'no');
check('phone pe hoon', Matcher.detectDevice('phone pe hoon'), 'phone');
check('लैपटॉप', Matcher.detectDevice('लैपटॉप'), 'laptop');
check('computer', Matcher.detectDevice('computer'), 'laptop');
check('chhota hint', Matcher.detectMode('chhota hint'), 'short');
check('poore steps', Matcher.detectMode('poore steps'), 'full');
check('pehla wala', Matcher.matchAmong('pehla wala', ['zoom', 'meet']), 'zoom');
check('google meet (choice)', Matcher.matchAmong('google meet', ['zoom', 'meet']), 'meet');
check('youtube (choice)', Matcher.matchAmong(['you tube'], ['whatsapp_video', 'zoom', 'youtube']), 'youtube');

// ---- Requests not in the list -----------------------------------------
console.log('\n--- Not in the list: settings fallback and topic ---');
check('dark mode chalu karna hai -> none', Matcher.matchRequest('dark mode chalu karna hai').type, 'none');
check('dark mode chalu karna hai -> settings intent', Matcher.isSettingsIntent('dark mode chalu karna hai'), true);
check('topic: dark mode', Matcher.extractTopic('mujhe phone mein dark mode chalu karna hai'), 'dark mode');
check('topic (Hindi): भाषा', Matcher.extractTopic('मुझे फ़ोन की भाषा बदलनी है'), 'भाषा');
check('topic (English): keyboard language', Matcher.extractTopic('how do I change my keyboard language'), 'keyboard language');
check('aaj mausam kaisa hai -> not a setting', Matcher.isSettingsIntent('aaj mausam kaisa hai'), false);

// ---- "Yeh kaam main abhi nahi jaanti" screen: family / Google / Settings --
console.log('\n--- Not known yet: which way forward ---');
check('ghar walon ko message', Matcher.detectNoMatchChoice('ghar walon ko message bana do'), 'family');
check('बेटी को संदेश', Matcher.detectNoMatchChoice('बेटी को संदेश भेजो'), 'family');
check('google se poochhna', Matcher.detectNoMatchChoice('google se poochhna sikhao'), 'google');
check('गूगल', Matcher.detectNoMatchChoice('गूगल'), 'google');
check('doosra wala', Matcher.detectNoMatchChoice('doosra wala'), 'google');
check('settings (setting request)', Matcher.detectNoMatchChoice('settings mein dhoondho', true), 'settings');
check('settings (not a setting request)', Matcher.detectNoMatchChoice('settings', false), null);
check('teesra (no settings button)', Matcher.detectNoMatchChoice('teesra', false), null);

// ---- Emergency (skips every question) ---------------------------------
console.log('\n--- Emergency ---');
['emergency hai', 'madad karo', 'ambulance bulao', 'police ko bulao', '112', 'आपातकाल', 'मदद चाहिए', 'I need an ambulance']
  .forEach((p) => check(`emergency: ${p}`, Matcher.isEmergency(p), true));
['ho gaya', 'zoom class join karni hai', 'bijli ka bill'].forEach((p) => check(`not emergency: ${p}`, Matcher.isEmergency(p), false));

console.log(`\n${passed} passed, ${failed} failed (${passed + failed} checks)`);
process.exit(failed ? 1 : 0);
