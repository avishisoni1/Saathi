// Saathi - fraud.js
// ================
// "Kya yeh fraud hai?" - simple keyword rules for common scam signs in a call
// or message the user describes (Hindi, English, Hinglish, Devanagari).
// No AI: if a sign matches, Saathi names it in simple words and gives safe
// advice. If nothing matches, Saathi says it is NOT clearly fraud - but never
// says a message is definitely safe.
// Works in the browser (window.Fraud) and in Node (`node fraud.test.js`).

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Fraud = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Same spelling smoothing as matcher.js (zoom/joom, awaaz/awaz, ज़/ज ...).
  function fold(text) {
    return String(text || '').toLowerCase().normalize('NFC')
      .replace(/़/g, '').replace(/ँ/g, 'ं').replace(/[।॥]/g, ' ')
      .replace(/[^\p{L}\p{N}\p{M}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
      .replace(/ph/g, 'f').replace(/sh/g, 's').replace(/w/g, 'v').replace(/z/g, 'j')
      .replace(/aa+/g, 'a').replace(/ee+/g, 'i').replace(/ii+/g, 'i').replace(/oo+/g, 'u').replace(/uu+/g, 'u');
  }
  const has = (text, phrase) => (' ' + text + ' ').includes(' ' + phrase + ' ');

  // Each sign: an id (its explanation lives in i18n.js) and words that suggest it.
  const SIGNS = [
    { id: 'otp', words: ['otp', 'o t p', 'pin', 'upi pin', 'atm pin', 'password', 'cvv', 'card number', 'card ka number', 'code batao',
      'code bataiye', 'ओटीपी', 'पिन', 'पासवर्ड', 'कार्ड नंबर', 'सीवीवी'] },
    { id: 'kyc', words: ['kyc', 'k y c', 'kyc update', 'account band', 'account block', 'account blocked', 'khata band', 'sim band',
      'sim block', 'pan update', 'aadhaar update', 'केवाईसी', 'खाता बंद', 'अकाउंट बंद', 'सिम बंद'] },
    { id: 'electricity', words: ['bijli kat', 'bijli kategi', 'bijli kaat', 'light kat', 'light kategi', 'connection kat', 'power cut',
      'electricity', 'disconnect', 'disconnected', 'bill nahi bhara', 'बिजली कट', 'बिजली काट', 'बिजली कटेगी', 'कनेक्शन कट'] },
    { id: 'prize', words: ['lottery', 'lotri', 'prize', 'inaam', 'inam', 'jeet gaye', 'jeete', 'won', 'winner', 'cashback', 'cash back',
      'lucky draw', 'kbc', 'kaun banega crorepati', 'gift', 'reward', 'लॉटरी', 'इनाम', 'कैशबैक', 'जीत गए', 'उपहार'] },
    { id: 'parcel', words: ['parcel', 'courier', 'customs', 'fedex', 'package', 'drugs', 'parcel roka', 'पार्सल', 'कूरियर', 'कस्टम'] },
    { id: 'police_video', words: ['cbi', 'police', 'polis', 'arrest', 'digital arrest', 'giraftar', 'warrant', 'court', 'ed officer',
      'crime branch', 'video call pe raho', 'video call par rahiye', 'video call pe rehna', 'सीबीआई', 'पुलिस', 'गिरफ्तार', 'अरेस्ट', 'वारंट'] },
    { id: 'screen_share', words: ['anydesk', 'any desk', 'teamviewer', 'team viewer', 'quicksupport', 'quick support', 'screen share',
      'screen sharing', 'app download karo', 'app install karo', 'app dalo', 'apk', 'एनीडेस्क', 'स्क्रीन शेयर'] },
    { id: 'link', words: ['link', 'click karo', 'click kijiye', 'bit ly', 'http', 'https', 'www', 'लिंक'] },
  ].map((s) => ({ id: s.id, words: s.words.map(fold) }));

  // Returns the ids of the signs found, e.g. ['otp', 'kyc'].
  function check(input) {
    const texts = (Array.isArray(input) ? input : [input]).map(fold).filter(Boolean);
    return SIGNS.filter((s) => texts.some((t) => s.words.some((w) => has(t, w)))).map((s) => s.id);
  }

  return { check, SIGN_IDS: SIGNS.map((s) => s.id) };
});
