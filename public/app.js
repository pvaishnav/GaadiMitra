/*
 * Gaadi Mitra — browser app.
 *
 * Voice in: the browser's Web Speech API (no keys). Voice out: the best voice on the device
 * (ranked by quality), tuned for natural pacing, or an optional studio voice from the server.
 * Everything spoken is also shown as text, and everything can be typed, so the prototype is
 * fully usable without a microphone ("demo mode").
 *
 * Language rule: the app always replies in the language picked in the header (हिं / EN).
 * What the app reads back is its own understanding ("मैंने समझा: इंजन से खट-खट की आवाज़"),
 * never the raw transcript, so mixed-script speech is never read aloud badly.
 */
(() => {
  'use strict';
  const GM = window.GM;
  const $ = (s) => document.querySelector(s);
  const ABORT = new Error('abort');

  // ------------------------------------------------------------- strings ----
  const T = {
    hi: {
      chooseLang: 'अपनी भाषा चुनें',
      chooseState: 'आप किस राज्य में हैं?',
      heroTitle: 'गाड़ी की दिक्कत? बस बोलिए।',
      heroLede: 'सही कारण, सही खर्च और सही पार्ट, एक ही बातचीत में।',
      driver: 'ड्राइवर', mechanic: 'मैकेनिक',
      roleDriverSub: 'दिक्कत बताएं, खर्च जानें, पार्ट मंगाएं',
      roleMechSub: 'काम बोलकर दर्ज करें, इतिहास देखें',
      step1: 'बोलिए', step1s: 'अपनी भाषा में दिक्कत बताइए',
      step2: 'जानिए', step2s: 'कारण, सुरक्षा और अंदाज़न खर्च',
      step3: 'मंगाइए', step3s: 'सही पार्ट, उसी बातचीत में',
      change: 'बदलें',
      askProblem: 'गाड़ी में क्या दिक्कत है? माइक दबाकर बोलिए।',
      askProblemAgain: 'फिर से बताइए। जैसे: इंजन से खट-खट की आवाज़ आ रही है।',
      unknownSymptom: 'यह दिक्कत मुझे समझ नहीं आई।',
      understood: (x) => `मैंने समझा: ${x}। सही है?`,
      retry: 'ठीक है, फिर से बोलिए।',
      unclear: 'आवाज़ साफ़ नहीं आई। फ़ोन पास रखकर बोलिए।',
      unclearQuiet: 'आवाज़ बहुत धीमी है। माइक के पास बोलिए।',
      unclearPics: 'तस्वीर दबाकर चुनिए, या लिखकर बताइए।',
      yesNoPrompt: 'हाँ या नहीं बोलिए।',
      askVehicle: 'कौन सी गाड़ी है?',
      confirmVehicle: (v) => `${v}। यही गाड़ी है?`,
      askWhen: 'आवाज़ गरम होने पर आती है या हमेशा?',
      whenHot: 'गरम होने पर', whenAlways: 'हमेशा',
      danger: 'गाड़ी को तुरंत किसी सुरक्षित जगह रोक दीजिए।',
      lightGreen: 'गाड़ी चलाना ठीक है।', lightAmber: 'जल्दी किसी गैराज में दिखाइए।', lightRed: 'गाड़ी तुरंत रोकिए।',
      verdictGreen: 'चलाना ठीक है', verdictAmber: 'जल्दी गैराज में दिखाएं', verdictRed: 'तुरंत रुकिए',
      causes: 'संभावित कारण', causesSay: 'संभावित कारण हैं:',
      costSay: (a, b) => `अंदाज़न खर्च ${a} से ${b} रुपये।`,
      costLabel: 'अंदाज़न खर्च', garages: 'पास के भरोसेमंद गैराज', garagesSoon: 'इस शहर के गैराज जल्द जुड़ेंगे।',
      orderBtn: 'पार्ट मंगाएं', newIssue: 'नई दिक्कत',
      askOrder: 'कौन सा पार्ट चाहिए? बोलिए, जैसे: टाटा एस के लिए क्लच प्लेट, कल तक चाहिए।',
      pickPart: 'कौन सा पार्ट? नीचे से चुनिए।',
      noPart: 'यह पार्ट नहीं मिला। नाम फिर से बताइए।',
      orderRead: (veh, part, qty, total, when) => `${veh ? veh + ' के लिए ' : ''}${part}, ${qty} नग, कुल ${total} रुपये, डिलीवरी ${when}। ऑर्डर करें?`,
      today: 'आज', tomorrow: 'कल तक', dayafter: 'परसों तक',
      orderDone: (digits) => `ऑर्डर हो गया। ऑर्डर नंबर ${digits}।`,
      orderCancelled: 'ठीक है, ऑर्डर नहीं किया।',
      soon: 'आपके शहर में पार्ट ऑर्डर जल्द शुरू होगा। शुरू होने पर खबर दें?',
      askPhone: 'अपना फ़ोन नंबर बोलिए।', phoneRead: (d) => `नंबर ${d}। सही है?`,
      phoneBad: 'दस अंक नहीं मिले। फिर से बोलिए।', waitDone: 'ठीक है, सेवा शुरू होते ही बताएंगे।',
      askJob: 'काम बोलिए, जैसे: रमेश की टाटा एस, क्लच प्लेट बदली, दो हज़ार।',
      askJobAgain: 'ठीक है। सही बात फिर से बोलिए।',
      askAmount: 'कितने रुपये लिए?', askOwner: 'किसकी गाड़ी है?', askWork: 'क्या काम किया?',
      jobRead: (o, v, w, a) => `${o} की ${v}, ${w}, ${a} रुपये। सही है?`,
      jobSaved: 'काम दर्ज हो गया।', askReminder: 'तीन महीने बाद सर्विस का रिमाइंडर लगा दूँ?', reminderSet: 'रिमाइंडर लग गया।',
      nextJob: 'अगला काम', history: 'इस गाड़ी का इतिहास',
      owner: 'मालिक', vehicle: 'गाड़ी', work: 'काम', amount: 'रकम', part: 'पार्ट', qty: 'संख्या', total: 'कुल', delivery: 'डिलीवरी',
      orderNo: 'ऑर्डर नंबर', missing: 'सुना नहीं', waitlisted: 'वेटिंग लिस्ट में जुड़ गए',
      tapMic: 'बोलने के लिए माइक दबाइए', listening: 'सुन रहा हूँ…', speaking: 'बोल रहा हूँ…',
      typeHint: 'यहाँ लिखकर बताइए',
      noVoice: 'इस ब्राउज़र में आवाज़ पहचान नहीं है। Chrome या Edge इस्तेमाल करें, या नीचे लिखकर बताएं (डेमो मोड)।',
      insecure: 'माइक के लिए localhost या https चाहिए। अभी आप लिखकर बता सकते हैं।',
      micDenied: 'माइक की अनुमति नहीं मिली। लिखकर बताइए।',
      noTts: 'हिंदी आवाज़ नहीं मिली। जवाब स्क्रीन पर पढ़िए, या सेटिंग देखिए।',
      netErr: 'नेटवर्क में दिक्कत है। फिर से कोशिश कीजिए।',
      settings: 'आवाज़ सेटिंग', voice: 'आवाज़', speed: 'बोलने की रफ़्तार', studio: 'स्टूडियो आवाज़ इस्तेमाल करें',
      testVoice: 'आवाज़ सुनिए', close: 'ठीक है', voiceAuto: 'अपने आप (सबसे अच्छी)',
      testPhrase: 'नमस्ते! मैं गाड़ी मित्र हूँ। बताइए, गाड़ी में क्या दिक्कत है?',
      hintNone: 'इस डिवाइस में हिंदी आवाज़ नहीं मिली। Chrome या Edge में बेहतर आवाज़ें मिलती हैं।',
      hintUsing: (n) => `अभी इस्तेमाल हो रही आवाज़: ${n}`,
      hintStudio: 'स्टूडियो आवाज़ सर्वर से आ रही है।',
    },
    en: {
      chooseLang: 'Choose your language',
      chooseState: 'Which state are you in?',
      heroTitle: 'Vehicle trouble? Just say it.',
      heroLede: 'The likely cause, a fair price and the right part, in one conversation.',
      driver: 'Driver', mechanic: 'Mechanic',
      roleDriverSub: 'Describe the problem, know the cost, order the part',
      roleMechSub: 'Log jobs by voice, see service history',
      step1: 'Say it', step1s: 'Describe it in your own words',
      step2: 'Know it', step2s: 'Cause, safety and a fair price',
      step3: 'Get it', step3s: 'The right part, same conversation',
      change: 'Change',
      askProblem: 'What is wrong with the vehicle? Tap the mic and speak.',
      askProblemAgain: 'Tell me again. For example: knocking noise from the engine.',
      unknownSymptom: "I couldn't understand this problem.",
      understood: (x) => `I understood: ${x}. Is that right?`,
      retry: 'Okay, please say it again.',
      unclear: "I couldn't hear you clearly. Hold the phone closer and speak.",
      unclearQuiet: 'Your voice is too soft. Speak closer to the mic.',
      unclearPics: 'Tap a picture, or type it.',
      yesNoPrompt: 'Please say yes or no.',
      askVehicle: 'Which vehicle is it?',
      confirmVehicle: (v) => `${v}. Is this the vehicle?`,
      askWhen: 'Does the noise come when the engine is hot, or all the time?',
      whenHot: 'When hot', whenAlways: 'All the time',
      danger: 'Stop the vehicle in a safe place right now.',
      lightGreen: 'It is fine to keep driving.', lightAmber: 'Get it checked at a garage soon.', lightRed: 'Stop the vehicle right now.',
      verdictGreen: 'Safe to drive', verdictAmber: 'Get it checked soon', verdictRed: 'Stop now',
      causes: 'Likely causes', causesSay: 'The likely causes are:',
      costSay: (a, b) => `Rough cost, ${a} to ${b} rupees.`,
      costLabel: 'Rough cost', garages: 'Trusted garages nearby', garagesSoon: 'Garages in this city are coming soon.',
      orderBtn: 'Order a part', newIssue: 'New problem',
      askOrder: 'Which part do you need? Say, for example: clutch plate for Tata Ace, needed by tomorrow.',
      pickPart: 'Which part? Pick one below.',
      noPart: "I couldn't find that part. Say the name again.",
      orderRead: (veh, part, qty, total, when) => `${part}${veh ? ' for ' + veh : ''}, quantity ${qty}, total ${total} rupees, delivery ${when}. Place the order?`,
      today: 'today', tomorrow: 'by tomorrow', dayafter: 'by day after tomorrow',
      orderDone: (digits) => `Order placed. Your order number is ${digits}.`,
      orderCancelled: 'Okay, the order was not placed.',
      soon: 'Part ordering will start in your area soon. Should we tell you when it does?',
      askPhone: 'Say your phone number.', phoneRead: (d) => `Number ${d}. Is that right?`,
      phoneBad: "I didn't get ten digits. Say it again.", waitDone: 'Okay, we will tell you when service starts.',
      askJob: 'Say the job, like: Ramesh, Tata Ace, replaced clutch plate, two thousand.',
      askJobAgain: 'Okay. Say the correct details again.',
      askAmount: 'How many rupees did you charge?', askOwner: 'Whose vehicle is it?', askWork: 'What work did you do?',
      jobRead: (o, v, w, a) => `${o}, ${v}, ${w}, ${a} rupees. Is that right?`,
      jobSaved: 'Job saved.', askReminder: 'Set a service reminder for three months from now?', reminderSet: 'Reminder set.',
      nextJob: 'Next job', history: 'Service history of this vehicle',
      owner: 'Owner', vehicle: 'Vehicle', work: 'Work', amount: 'Amount', part: 'Part', qty: 'Qty', total: 'Total', delivery: 'Delivery',
      orderNo: 'Order number', missing: 'not heard', waitlisted: 'Added to the waitlist',
      tapMic: 'Tap the mic to speak', listening: 'Listening…', speaking: 'Speaking…',
      typeHint: 'Or type here',
      noVoice: 'Voice recognition is not available in this browser. Use Chrome or Edge, or type below (demo mode).',
      insecure: 'The mic needs localhost or https. You can type instead for now.',
      micDenied: 'Mic permission was not given. Please type instead.',
      noTts: 'No English voice found. Read the replies on screen, or check settings.',
      netErr: 'Network problem. Please try again.',
      settings: 'Voice settings', voice: 'Voice', speed: 'Speaking speed', studio: 'Use studio voice',
      testVoice: 'Hear it', close: 'Done', voiceAuto: 'Automatic (best available)',
      testPhrase: 'Hello! I am Gaadi Mitra. Tell me, what is wrong with the vehicle?',
      hintNone: 'No voice found for this language on this device. Chrome and Edge usually have better voices.',
      hintUsing: (n) => `Voice in use: ${n}`,
      hintStudio: 'The studio voice is streamed from the server.',
    },
  };
  const STATE_HI = { Chhattisgarh: 'छत्तीसगढ़', 'Madhya Pradesh': 'मध्य प्रदेश', Odisha: 'ओडिशा', Jharkhand: 'झारखंड', 'Uttar Pradesh': 'उत्तर प्रदेश', Bihar: 'बिहार', Other: 'अन्य' };

  // --------------------------------------------------------------- state ----
  const store = {
    get(k) { try { return localStorage.getItem('gm_' + k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('gm_' + k, v); } catch (e) { /* private mode */ } },
  };
  const S = {
    lang: 'hi', state: null, cfg: null, epoch: 0, pending: null, autoListen: false, queued: null,
    rate: parseFloat(store.get('rate')) || 0.95, studio: store.get('studio') !== '0',
    voicePref: { hi: store.get('voice_hi') || '', en: store.get('voice_en') || '' },
  };
  const t = (key, ...a) => {
    const v = (T[S.lang] && T[S.lang][key] != null) ? T[S.lang][key] : T.hi[key];
    return typeof v === 'function' ? v(...a) : v;
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pick = (o) => (S.lang === 'en' ? o.en : o.hi);
  const stateName = (s) => (S.lang === 'hi' ? (STATE_HI[s] || s) : (s === 'Other' ? 'Other' : s));
  const money = (n) => '₹' + n.toLocaleString('en-IN');
  const vName = (name) => { const v = S.cfg && S.cfg.vehicles.find((x) => x.name === name); return v && S.lang === 'hi' ? v.hi : name; };
  const partOf = (id) => S.cfg.parts.find((p) => p.id === id);

  /** Rupee amounts the way people say them: 2500 -> "ढाई हज़ार". */
  function spoken(n) {
    if (S.lang === 'en') return n.toLocaleString('en-IN');
    if (n < 1000) return n % 100 === 0 ? `${n / 100} सौ` : String(n);
    const th = Math.floor(n / 1000); const rem = n % 1000;
    if (rem === 0) return `${th} हज़ार`;
    if (rem === 500) return th === 1 ? 'डेढ़ हज़ार' : th === 2 ? 'ढाई हज़ार' : `साढ़े ${th} हज़ार`;
    return rem % 100 === 0 ? `${th} हज़ार ${rem / 100} सौ` : String(n);
  }

  /** Clean text for speech: no emoji or symbols the voice would stumble over. */
  function speakable(text) {
    return String(text)
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
      .replace(/₹\s?([\d,]+)/g, '$1 रुपये')
      .replace(/[·|/×•]/g, ', ')
      .replace(/\s+/g, ' ').trim();
  }

  async function api(path, body) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      const pin = sessionStorage.getItem('gm_pin');
      if (pin) headers['x-admin-pin'] = pin;
      const r = await fetch(path, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined });
      const data = await r.json().catch(() => ({}));
      return { ok: r.ok, status: r.status, data };
    } catch (e) {
      return { ok: false, status: 0, data: { error: 'network' } };
    }
  }

  // --------------------------------------------------------------- icons ----
  const svg = (inner, size, extra) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra || ''}>${inner}</svg>`;
  const ICON = {
    truck: (s) => svg('<path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7z"/><circle cx="6.5" cy="17.5" r="2"/><circle cx="16.5" cy="17.5" r="2"/>', s),
    wrench: (s) => svg('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>', s),
    pin: (s) => svg('<path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/>', s),
    speaker: (s) => svg('<path d="M4 10v4h4l5 4V6L8 10H4Z"/><path d="M16.5 9a4 4 0 0 1 0 6"/>', s),
    check: (s) => svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', s, 'stroke-width="3"'),
    star: (s) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="currentColor"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>`,
  };
  const AVATAR = '<svg viewBox="0 0 40 40" width="32" height="32" aria-hidden="true"><rect width="40" height="40" rx="10" fill="#0d6b43"/><rect x="3" y="3" width="34" height="34" rx="7" fill="none" stroke="#fff" stroke-width="1.5"/><g fill="#ffc20e"><rect x="9" y="16" width="3" height="8" rx="1.5"/><rect x="14.5" y="12" width="3" height="16" rx="1.5"/><rect x="20" y="9" width="3" height="22" rx="1.5"/><rect x="25.5" y="13" width="3" height="14" rx="1.5"/></g></svg>';

  /** Road-sign result badges: STOP octagon, warning triangle, "all clear" circle. */
  function signSvg(light) {
    if (light === 'red') {
      return '<svg class="sign" viewBox="0 0 64 64" role="img" aria-label="STOP"><polygon points="19,2 45,2 62,19 62,45 45,62 19,62 2,45 2,19" fill="#fff"/><polygon points="20,6 44,6 58,20 58,44 44,58 20,58 6,44 6,20" fill="#d42b2b"/><text x="32" y="38" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="16" fill="#fff">STOP</text></svg>';
    }
    if (light === 'amber') {
      return '<svg class="sign" viewBox="0 0 64 64" role="img" aria-label="Warning"><path d="M32 5 61 57H3Z" fill="#ffc20e" stroke="#1d1600" stroke-width="5" stroke-linejoin="round"/><rect x="29.5" y="23" width="5" height="19" rx="2.5" fill="#1d1600"/><circle cx="32" cy="48" r="3.2" fill="#1d1600"/></svg>';
    }
    return '<svg class="sign" viewBox="0 0 64 64" role="img" aria-label="OK"><circle cx="32" cy="32" r="29" fill="#fff"/><circle cx="32" cy="32" r="25" fill="#17824f"/><path d="m19 33 9 9 17-19" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  // --------------------------------------------------------------- voice ----
  const STOPPED = new Error('stopped');
  const Voice = {
    SR: window.SpeechRecognition || window.webkitSpeechRecognition,
    voices: [], rec: null, stream: null, ctx: null, raf: 0, maxLevel: 0, metering: false, meterOn: false, meterOff: false,
    token: 0, stopAudio: null, cache: new Map(), studioFailed: false,
    get supported() { return !!this.SR; },

    init() {
      if (!('speechSynthesis' in window)) return;
      const load = () => { this.voices = speechSynthesis.getVoices(); };
      load();
      speechSynthesis.onvoiceschanged = load;
    },

    /** Higher = more natural. Neural / online voices beat the old offline "compact" ones. */
    score(v, lang) {
      const l = v.lang.toLowerCase().replace('_', '-');
      let s = 0;
      if (lang === 'hi') { if (l === 'hi-in') s += 100; else if (l.startsWith('hi')) s += 80; else return -1; }
      else if (l === 'en-in') s += 100; else if (l.startsWith('en-gb') || l.startsWith('en-au')) s += 55; else if (l.startsWith('en')) s += 50; else return -1;
      const n = v.name;
      if (/natural|neural|online/i.test(n)) s += 40;
      if (/google/i.test(n)) s += 25;
      if (/swara|madhur|neerja|prabhat|kalpana|hemant|lekha|aditi|veena|rishi/i.test(n)) s += 20;
      if (/microsoft/i.test(n)) s += 8;
      if (/compact|espeak|robot/i.test(n)) s -= 40;
      return s;
    },
    voicesFor(lang) {
      return this.voices.map((v) => ({ v, s: this.score(v, lang) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s).map((x) => x.v);
    },
    chosenVoice(lang) {
      const list = this.voicesFor(lang);
      const want = S.voicePref[lang];
      return (want && list.find((v) => v.name === want)) || list[0] || null;
    },

    async speak(text, lang) {
      const clean = speakable(text);
      if (!clean) return;
      if (S.studio && S.cfg && S.cfg.tts && !this.studioFailed) {
        try { await this.speakStudio(clean, lang); return; } catch (e) {
          if (e === STOPPED) return;
          this.studioFailed = true; // key wrong or service down: use the browser voice from now on
        }
      }
      await this.speakBrowser(clean, lang);
    },

    /** Browser voice, spoken sentence by sentence with small pauses so it sounds less robotic. */
    speakBrowser(text, lang) {
      return new Promise((resolve) => {
        if (!('speechSynthesis' in window)) return resolve();
        speechSynthesis.cancel();
        const token = ++this.token;
        const parts = text.split(/(?<=[।.?!])\s+/).filter(Boolean);
        const voice = this.chosenVoice(lang);
        let i = 0;
        const next = () => {
          if (token !== this.token || i >= parts.length) return resolve();
          const u = new SpeechSynthesisUtterance(parts[i++]);
          u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
          if (voice) u.voice = voice;
          u.rate = S.rate; u.pitch = 1;
          let done = false;
          const fin = () => { if (done) return; done = true; clearTimeout(tm); setTimeout(next, i < parts.length ? 140 : 0); };
          const tm = setTimeout(fin, 1500 + u.text.length * 140); // some browsers never fire onend
          u.onend = fin; u.onerror = fin;
          speechSynthesis.speak(u);
        };
        next();
      });
    },

    /** Optional neural voice from /api/tts, cached so repeated lines cost nothing. */
    async speakStudio(text, lang) {
      const token = ++this.token;
      const pieces = text.match(/[^।.?!]+[।.?!]?\s*/g) || [text];
      const chunks = [];
      pieces.forEach((p) => { if (chunks.length && (chunks[chunks.length - 1] + p).length < 300) chunks[chunks.length - 1] += p; else chunks.push(p); });
      for (const chunk of chunks) {
        if (token !== this.token) throw STOPPED;
        const key = lang + '|' + chunk;
        let url = this.cache.get(key);
        if (!url) {
          const r = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: chunk.trim(), lang }) });
          if (!r.ok) throw new Error('tts ' + r.status);
          url = URL.createObjectURL(await r.blob());
          this.cache.set(key, url);
        }
        if (token !== this.token) throw STOPPED;
        await new Promise((resolve, reject) => {
          const a = new Audio(url);
          this.stopAudio = () => { a.pause(); resolve(); };
          a.onended = () => resolve();
          a.onerror = () => reject(new Error('audio'));
          a.play().catch(reject);
        });
      }
    },

    stopSpeak() {
      this.token++;
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      if (this.stopAudio) { const f = this.stopAudio; this.stopAudio = null; f(); }
    },

    listen(lang) {
      return new Promise((resolve) => {
        if (!this.SR) return resolve({ error: 'unsupported' });
        const rec = new this.SR();
        this.rec = rec;
        rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'; // hi-IN copes with Hindi + English words in one sentence
        rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
        let final = null; let done = false; this.maxLevel = 0;
        const finish = (r) => { if (done) return; done = true; this.stopMeter(); this.rec = null; ui.mic(false); resolve(r); };
        const lvl = () => (this.meterOn ? this.maxLevel : null);
        rec.onstart = () => { ui.mic(true); this.startMeter(); };
        rec.onresult = (e) => {
          let interim = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const res = e.results[i];
            if (res.isFinal) final = { text: res[0].transcript.trim(), confidence: res[0].confidence };
            else interim += res[0].transcript;
          }
          ui.status(final ? final.text : interim);
        };
        rec.onerror = (e) => finish({ error: e.error, maxLevel: lvl() });
        rec.onend = () => finish(final ? { ...final, maxLevel: lvl() } : { error: 'no-speech', maxLevel: lvl() });
        try { rec.start(); } catch (e) { finish({ error: 'start-failed' }); }
      });
    },
    stop() { try { if (this.rec) this.rec.abort(); } catch (e) { /* already stopped */ } },

    /** Live level meter on the mic button. Optional: skipped silently if the mic can't be shared. */
    async startMeter() {
      if (this.meterOff) return;
      this.metering = true;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!this.metering) { stream.getTracks().forEach((x) => x.stop()); return; }
        this.stream = stream;
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        const analyser = this.ctx.createAnalyser();
        analyser.fftSize = 512;
        this.ctx.createMediaStreamSource(stream).connect(analyser);
        const buf = new Uint8Array(analyser.fftSize);
        this.meterOn = true; this.maxLevel = 0;
        $('#mic').classList.add('metered');
        const tick = () => {
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) { const d = (buf[i] - 128) / 128; sum += d * d; }
          const lv = Math.min(1, Math.sqrt(sum / buf.length) * 4);
          this.maxLevel = Math.max(this.maxLevel, lv);
          document.documentElement.style.setProperty('--level', lv.toFixed(2));
          this.raf = requestAnimationFrame(tick);
        };
        tick();
      } catch (e) { this.meterOff = true; this.meterOn = false; }
    },
    stopMeter() {
      this.metering = false;
      cancelAnimationFrame(this.raf);
      if (this.stream) this.stream.getTracks().forEach((x) => x.stop());
      if (this.ctx) this.ctx.close().catch(() => {});
      this.stream = this.ctx = null;
      document.documentElement.style.setProperty('--level', '0');
      $('#mic').classList.remove('metered');
    },
  };

  // ------------------------------------------------------------------ ui ----
  const ui = {
    status(s) { $('#status').textContent = s || ''; },
    mic(on) { $('#mic').classList.toggle('listening', on); if (on) ui.status(t('listening')); },
    dock(show) { $('#dock').hidden = !show; document.body.classList.toggle('no-dock', !show); },
    chips(items, onPick) {
      const box = $('#chips');
      box.innerHTML = '';
      box.hidden = !items || !items.length;
      (items || []).forEach((it) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chip';
        b.innerHTML = `<span class="chip-ic">${it.emoji || ''}</span><span>${esc(it.label)}</span>`;
        b.onclick = () => onPick(it);
        box.appendChild(b);
      });
    },
    confirm(show, onPick) {
      $('#confirmRow').hidden = !show;
      $('#yesBtn').onclick = () => onPick(true);
      $('#noBtn').onclick = () => onPick(false);
    },
    bubble(kind, text) {
      const row = document.createElement('div');
      row.className = 'msg ' + kind;
      const b = document.createElement('div');
      b.className = 'bubble';
      b.textContent = text;
      if (kind === 'bot') {
        const av = document.createElement('div');
        av.className = 'avatar'; av.innerHTML = AVATAR;
        row.appendChild(av);
        const r = document.createElement('button');
        r.type = 'button'; r.className = 'replay'; r.setAttribute('aria-label', 'Replay'); r.innerHTML = ICON.speaker(18);
        r.onclick = () => Voice.speak(text, S.lang);
        b.appendChild(r);
      }
      row.appendChild(b);
      $('#log').appendChild(row);
      row.scrollIntoView({ block: 'end', behavior: 'smooth' });
      return row;
    },
    card(html, cls) {
      const d = document.createElement('div');
      d.className = cls || 'card';
      d.innerHTML = html;
      $('#log').appendChild(d);
      d.scrollIntoView({ block: 'end', behavior: 'smooth' });
      return d;
    },
    banner(msg) { const b = $('#banner'); b.textContent = msg || ''; b.hidden = !msg; },
  };

  // ----------------------------------------------- one turn of conversation --
  /** Bot says something: shown as text and spoken aloud. */
  async function say(text) {
    const ep = S.epoch;
    ui.bubble('bot', text);
    ui.status(t('speaking'));
    await Voice.speak(text, S.lang);
    if (ep !== S.epoch) throw ABORT;
  }

  /** Wait for ONE input from any source: voice, typed text, a tapped choice, or the tick/cross. */
  function getInput({ listen = true, chips = null, confirm = false } = {}) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const ctl = { listening: false };
      const cleanup = () => { ui.chips(null); ui.confirm(false, () => {}); Voice.stop(); S.pending = null; };
      const settle = (v) => {
        if (settled) return;
        settled = true; cleanup();
        if (v && v.abort) reject(ABORT); else resolve(v);
      };
      ctl.settle = settle;
      ctl.text = (txt) => settle({ text: txt, confidence: 1, via: 'text' });
      ctl.listen = async () => {
        if (settled || ctl.listening || !Voice.supported) return;
        ctl.listening = true;
        const r = await Voice.listen(S.lang);
        ctl.listening = false;
        if (settled) return;
        if (r.error === 'not-allowed' || r.error === 'service-not-allowed') { S.autoListen = false; ui.status(t('micDenied')); return; }
        if (r.error === 'unsupported') return;
        S.autoListen = true; // permission is clearly granted, so listen automatically from here on
        if (r.error) settle({ fail: r.error, maxLevel: r.maxLevel });
        else settle({ text: r.text, confidence: r.confidence, via: 'voice', maxLevel: r.maxLevel });
      };
      S.pending = ctl;
      if (S.queued) { const q = S.queued; S.queued = null; setTimeout(() => ctl.text(q), 0); }
      ui.chips(chips, (item) => settle({ choice: item }));
      ui.confirm(confirm, (yes) => settle({ yes, via: 'button' }));
      if (listen && S.autoListen && Voice.supported) ctl.listen();
      else ui.status(listen ? t('tapMic') : '');
    });
  }

  /** Ask an open question. Handles noise, low confidence and retries; shows pictures after two failures. */
  async function askFree(prompt, { chips = null, alwaysChips = false } = {}) {
    await say(prompt);
    let fails = 0;
    for (;;) {
      const showChips = chips && (alwaysChips || fails >= 2) ? chips : null;
      const r = await getInput({ chips: showChips });
      if (r.yes !== undefined) continue;
      if (r.choice) { ui.bubble('me', r.choice.label); return { text: r.choice.text || r.choice.label, choice: r.choice }; }
      const lowConf = r.via === 'voice' && r.confidence > 0 && r.confidence < 0.55;
      if (r.fail || !r.text || lowConf) {
        fails++;
        const quiet = r.maxLevel != null && r.maxLevel < 0.05;
        await say(quiet ? t('unclearQuiet') : t('unclear'));
        if (fails === 2) { await say(t('unclearPics')); $('#typeInput').focus(); }
        continue;
      }
      ui.bubble('me', r.text);
      return { text: r.text };
    }
  }

  /** Read something back and wait for yes/no (spoken, typed or tapped). */
  async function confirmSay(prompt) {
    await say(prompt);
    let tries = 0;
    for (;;) {
      const r = await getInput({ confirm: true });
      if (r.yes !== undefined) { ui.bubble('me', r.yes ? '✓' : '✕'); return r.yes; }
      if (r.text) {
        const yn = GM.yesNo(r.text);
        ui.bubble('me', r.text);
        if (yn) return yn === 'yes';
      }
      if (++tries <= 2) await say(t('yesNoPrompt'));
    }
  }

  /** Show tappable choices and wait for a tap. Anything typed or spoken meanwhile is ignored. */
  async function chooseOne(chips) {
    for (;;) {
      const r = await getInput({ listen: false, chips });
      if (r.choice) return r.choice;
    }
  }

  // -------------------------------------------------------------- screens ----
  function setStage(html) { $('#stage').innerHTML = html; window.scrollTo(0, 0); }
  function syncLangUi() {
    document.documentElement.lang = S.lang;
    document.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.l === S.lang)));
    $('#typeInput').placeholder = t('typeHint');
  }

  function renderLang() {
    ui.dock(false);
    setStage(`<div class="hero"><h1>${esc(T.hi.chooseLang)}<br><span style="color:var(--ink-2);font-size:.7em">Choose your language</span></h1></div>
      <div class="pick-grid">
        <button class="pick big" data-lang="hi">हिन्दी</button>
        <button class="pick big alt" data-lang="en">English</button>
      </div>`);
    document.querySelectorAll('[data-lang]').forEach((b) => {
      b.onclick = () => { S.lang = b.dataset.lang; store.set('lang', S.lang); syncLangUi(); renderState(); };
    });
  }

  function renderState() {
    ui.dock(false);
    setStage(`<div class="hero"><h1>${esc(t('chooseState'))}</h1></div>
      <div class="pick-grid">${S.cfg.states.map((s) => `<button class="pick" data-state="${esc(s)}">${esc(stateName(s))}</button>`).join('')}</div>`);
    document.querySelectorAll('[data-state]').forEach((b) => {
      b.onclick = () => { S.state = b.dataset.state; store.set('state', S.state); renderHome(); };
    });
  }

  function renderHome() {
    S.epoch++; S.queued = null; Voice.stop(); Voice.stopSpeak();
    if (S.pending) S.pending.settle({ abort: true });
    syncLangUi(); ui.dock(false); ui.banner(S.bannerMsg || '');
    setStage(`<section class="hero"><h1>${esc(t('heroTitle'))}</h1><p class="lede">${esc(t('heroLede'))}</p></section>
      <div class="roles">
        <button class="role driver" id="roleDriver"><span class="role-ic">${ICON.truck(34)}</span><span class="role-title">${esc(t('driver'))}</span><span class="role-sub">${esc(t('roleDriverSub'))}</span></button>
        <button class="role mech" id="roleMechanic"><span class="role-ic">${ICON.wrench(34)}</span><span class="role-title">${esc(t('mechanic'))}</span><span class="role-sub">${esc(t('roleMechSub'))}</span></button>
      </div>
      <div class="steps3">
        <div class="step"><b>${esc(t('step1'))}</b><span>${esc(t('step1s'))}</span></div>
        <div class="step"><b>${esc(t('step2'))}</b><span>${esc(t('step2s'))}</span></div>
        <div class="step"><b>${esc(t('step3'))}</b><span>${esc(t('step3s'))}</span></div>
      </div>
      <div class="state-line">${ICON.pin(18)}<span>${esc(stateName(S.state || 'Other'))}</span><button class="pill-btn" id="changeSetup">${esc(t('change'))}</button></div>`);
    $('#roleDriver').onclick = async () => { Voice.speak(t('driver'), S.lang); runFlow(driverFlow); };
    $('#roleMechanic').onclick = async () => { Voice.speak(t('mechanic'), S.lang); runFlow(mechanicFlow); };
    $('#changeSetup').onclick = renderLang;
  }

  function startLog() {
    setStage('<div class="log" id="log"></div>');
    ui.dock(true);
    syncLangUi();
    ui.status(t('tapMic'));
  }

  async function runFlow(fn) {
    const ep = ++S.epoch;
    try { await fn(); } catch (e) { if (e !== ABORT) console.error(e); }
    if (ep === S.epoch) ui.status('');
  }

  // --------------------------------------------------------- driver flow ----
  const vehicleEmoji = { ace: '🛻', t407: '🚚', leyland: '🚛', eicher: '🚚', bharatbenz: '🚛', bolero: '🛻', jeeto: '🛻', eeco: '🚐', tempo: '🚐', ape: '🛺', bajaj: '🛺', truck: '🚛' };
  const vehicleChips = () => S.cfg.vehicles.map((v) => ({ emoji: vehicleEmoji[v.id] || '🚚', label: S.lang === 'hi' ? v.hi : v.name, text: v.name }));
  const symptomChips = () => S.cfg.symptomChips.map((c) => ({ emoji: c.emoji, label: pick(c), text: c.text }));

  async function askVehicle() {
    for (;;) {
      const r = await askFree(t('askVehicle'), { chips: vehicleChips(), alwaysChips: true });
      const v = GM.detectVehicle(r.text);
      if (v) return v.name;
      if (await confirmSay(t('confirmVehicle', r.text))) return r.text;
      await say(t('retry'));
    }
  }

  async function askWhen() {
    const chips = [{ emoji: '🌡️', label: t('whenHot'), text: 'garam hone par' }, { emoji: '♾️', label: t('whenAlways'), text: 'hamesha' }];
    let tries = 0;
    for (;;) {
      const r = await askFree(t('askWhen'), { chips, alwaysChips: true });
      if (GM.parseWhen(r.text) || ++tries >= 2) return r.text;
      await say(t('retry'));
    }
  }

  async function driverFlow() {
    startLog();
    const sess = { vehicleText: '', whenText: '' };
    let text = ''; let fromChip = false; let confirmed = false; let first = true; let d = null;
    for (;;) {
      if (!text) {
        const a = await askFree(first ? t('askProblem') : t('askProblemAgain'), { chips: symptomChips() });
        text = a.text; fromChip = !!a.choice; confirmed = false; first = false;
      }
      const r = await api('/api/diagnose', { text, vehicleText: sess.vehicleText, whenText: sess.whenText, state: S.state });
      if (!r.ok) { await say(t('netErr')); text = ''; continue; }
      d = r.data;
      if (d.status === 'unknown') { await say(t('unknownSymptom')); text = ''; continue; }
      // Read back what we understood, in the user's language. Emergencies skip this and go straight to "stop".
      if (d.status !== 'danger' && !confirmed && !fromChip) {
        if (!(await confirmSay(t('understood', pick(d.symptom))))) { await say(t('retry')); text = ''; continue; }
      }
      confirmed = true;
      if (d.status === 'need_vehicle') { sess.vehicleText = await askVehicle(); continue; }
      if (d.status === 'need_when') { sess.whenText = await askWhen(); continue; }
      break;
    }
    if (d.status === 'danger') await say(t('danger'));
    await showDiagnosis(d);
    return driverActions(d);
  }

  async function showDiagnosis(d) {
    const verdict = { green: t('verdictGreen'), amber: t('verdictAmber'), red: t('verdictRed') }[d.light];
    const spokenLight = { green: t('lightGreen'), amber: t('lightAmber'), red: t('lightRed') }[d.light];
    const garages = d.garages.length
      ? `<div><h3>${esc(t('garages'))}</h3>${d.garages.map((g) => `<div class="garage"><span class="pin">${ICON.pin(20)}</span><span><div class="garage-name">${esc(g.name)}</div><div class="garage-area">${esc(g.area)}</div></span><span class="stars">${ICON.star(16)}${g.rating}</span></div>`).join('')}</div>`
      : `<p class="muted">${esc(t('garagesSoon'))}</p>`;
    ui.card(`
      <div class="board-head">${signSvg(d.light)}<div><div class="board-sub">${esc(pick(d.symptom))}${d.vehicle ? ' · ' + esc(vName(d.vehicle)) : ''}</div><div class="board-verdict">${esc(verdict)}</div></div></div>
      <div class="board-body">
        <div><h3>${esc(t('causes'))}</h3><ol class="causes">${d.causes.map((c) => `<li>${esc(pick(c))}</li>`).join('')}</ol></div>
        ${d.cost ? `<div class="price"><span class="price-label">${esc(t('costLabel'))}</span><span class="price-val">${money(d.cost.min)} – ${money(d.cost.max)}</span></div>` : ''}
        ${garages}
      </div>`, 'board board-' + d.light);
    if (d.status !== 'danger') await say(spokenLight);
    await say(`${t('causesSay')} ${d.causes.map((c) => pick(c)).join(', ')}.`);
    if (d.cost) await say(t('costSay', spoken(d.cost.min), spoken(d.cost.max)));
  }

  async function driverActions(d) {
    for (;;) {
      ui.status('');
      const c = await chooseOne([{ emoji: '🔩', label: t('orderBtn'), value: 'order' }, { emoji: '🔁', label: t('newIssue'), value: 'new' }]);
      if (c.value === 'new') return driverFlow();
      await orderFlow(d);
    }
  }

  // ---------------------------------------------------------- order flow ----
  async function pickPart(matches) {
    await say(t('pickPart'));
    const items = matches.map((p) => ({ emoji: p.emoji, label: `${pick(p)} · ${money(p.price)}`, partId: p.id, name: pick(p) }));
    const c = await chooseOne(items);
    ui.bubble('me', c.name);
    return partOf(c.partId);
  }

  async function orderFlow(d) {
    const suggested = d.suggestedParts.map(partOf).filter(Boolean)
      .map((p) => ({ emoji: p.emoji, label: pick(p), text: pick(p), partId: p.id }));
    let ord;
    for (;;) {
      const r = await askFree(t('askOrder'), { chips: suggested, alwaysChips: true });
      if (r.choice) { ord = { matches: [partOf(r.choice.partId)], clear: true, qty: 1, delivery: 'tomorrow', vehicle: null }; break; }
      const p = await api('/api/parse-order', { text: r.text });
      if (!p.ok) { await say(t('netErr')); continue; }
      if (!p.data.matches.length) { await say(t('noPart')); continue; }
      ord = p.data; break;
    }
    const part = ord.clear ? ord.matches[0] : await pickPart(ord.matches);
    const vehicle = ord.vehicle || d.vehicle || '';
    const when = t(ord.delivery);
    const total = part.price * ord.qty;

    if (S.state === S.cfg.orderState) {
      ui.card(`<dl class="kv"><dt>${esc(t('part'))}</dt><dd>${esc(part.emoji + ' ' + pick(part))}</dd>
        <dt>${esc(t('vehicle'))}</dt><dd>${esc(vehicle ? vName(vehicle) : '—')}</dd><dt>${esc(t('qty'))}</dt><dd>${ord.qty}</dd>
        <dt>${esc(t('total'))}</dt><dd>${money(total)}</dd><dt>${esc(t('delivery'))}</dt><dd>${esc(when)}</dd></dl>`);
      if (!(await confirmSay(t('orderRead', vehicle ? vName(vehicle) : '', pick(part), ord.qty, spoken(total), when)))) { await say(t('orderCancelled')); return; }
      const r = await api('/api/orders', { state: S.state, partId: part.id, qty: ord.qty, vehicle, delivery: ord.delivery });
      if (!r.ok) { await say(t('netErr')); return; }
      ui.card(`<div class="receipt-top"><span class="ok">${ICON.check(20)}</span><div><div class="muted">${esc(t('orderNo'))}</div><div class="receipt-no">${esc(r.data.id)}</div></div></div>
        <dl class="kv"><dt>${esc(t('part'))}</dt><dd>${esc(pick(part))} × ${r.data.qty}</dd><dt>${esc(t('total'))}</dt><dd>${money(r.data.total)}</dd><dt>${esc(t('delivery'))}</dt><dd>${esc(when)}</dd></dl>`, 'card receipt');
      await say(t('orderDone', r.data.id.replace(/\D/g, '').split('').join(' ')));
      return;
    }

    // Outside the delivery area: collect a phone number for the waitlist instead.
    if (!(await confirmSay(t('soon')))) return;
    let phone;
    for (;;) {
      const r = await askFree(t('askPhone'));
      phone = GM.parsePhone(r.text);
      if (!phone) { await say(t('phoneBad')); continue; }
      if (await confirmSay(t('phoneRead', phone.split('').join(' ')))) break;
    }
    const w = await api('/api/waitlist', { phone, state: S.state, partId: part.id, vehicle });
    if (!w.ok) { await say(t('netErr')); return; }
    ui.card(`<div class="receipt-top"><span class="ok">${ICON.check(20)}</span><div><div class="receipt-no">${esc(t('waitlisted'))}</div><div class="muted">${esc(stateName(S.state))} · ${esc(pick(part))}</div></div></div>`, 'card receipt');
    await say(t('waitDone'));
  }

  // ------------------------------------------------------- mechanic flow ----
  async function fillField(k, draft) {
    if (k === 'amount') {
      const r = await askFree(t('askAmount'));
      const a = GM.parseAmount(r.text);
      if (a) draft.amount = a; else await say(t('retry'));
    } else if (k === 'owner') {
      const r = await askFree(t('askOwner'));
      draft.owner = r.text.split(/\s+/).slice(0, 3).join(' ');
    } else if (k === 'vehicle') {
      const v = await askVehicle();
      draft.vehicle = (GM.detectVehicle(v) || { name: v }).name;
    } else if (k === 'work') {
      const r = await askFree(t('askWork'));
      const p = await api('/api/parse-order', { text: r.text });
      const m = p.ok && p.data.matches[0];
      draft.work = m ? { en: 'replaced ' + m.en.toLowerCase(), hi: m.hi + ' बदली' } : { en: r.text, hi: r.text };
      if (m) draft.partId = m.id;
    }
  }

  function jobCard(draft) {
    const row = (label, val) => `<dt>${esc(label)}</dt><dd class="${val ? '' : 'missing'}">${esc(val || t('missing'))}</dd>`;
    ui.card(`<dl class="kv" style="margin-top:0">${row(t('owner'), draft.owner)}${row(t('vehicle'), draft.vehicle && vName(draft.vehicle))}
      ${row(t('work'), draft.work && pick(draft.work))}${row(t('amount'), draft.amount && money(draft.amount))}</dl>`);
  }

  async function mechanicFlow() {
    startLog();
    const draft = { owner: null, vehicle: null, work: null, partId: null, amount: null };
    let first = true;
    for (;;) {
      const r = await askFree(first ? t('askJob') : t('askJobAgain'));
      first = false;
      const p = await api('/api/parse-job', { text: r.text });
      if (p.ok) ['owner', 'vehicle', 'work', 'partId', 'amount'].forEach((k) => { if (p.data[k]) draft[k] = p.data[k]; }); // keep earlier details
      for (const k of ['owner', 'vehicle', 'work', 'amount']) { while (!draft[k]) await fillField(k, draft); }
      jobCard(draft);
      if (await confirmSay(t('jobRead', draft.owner, vName(draft.vehicle), pick(draft.work), spoken(draft.amount)))) break;
    }
    const saved = await api('/api/jobs', { owner: draft.owner, vehicle: draft.vehicle, work: draft.work.en, partId: draft.partId || '', amount: draft.amount });
    if (!saved.ok) { await say(t('netErr')); return; }
    await say(t('jobSaved'));
    const h = await api(`/api/history?vehicle=${encodeURIComponent(draft.vehicle)}&owner=${encodeURIComponent(draft.owner)}`);
    if (h.ok && h.data.length) {
      ui.card(`<h3>${esc(t('history'))}</h3><ul class="hist">${h.data.map((j) => `<li>${esc(j.createdAt.slice(0, 10))} · ${esc(j.work)} · ${money(j.amount)}</li>`).join('')}</ul>`);
    }
    if (await confirmSay(t('askReminder'))) {
      const rm = await api('/api/reminders', { jobId: saved.data.id, months: 3 });
      if (rm.ok) await say(t('reminderSet'));
    }
    ui.status('');
    await chooseOne([{ emoji: '➕', label: t('nextJob'), value: 'next' }]);
    return mechanicFlow();
  }

  // --------------------------------------------------------------- admin ----
  async function renderAdmin() {
    S.epoch++; ui.dock(false); ui.banner('');
    let r = await api('/api/admin');
    if (r.status === 401) {
      const pin = window.prompt('Admin PIN');
      if (pin) { sessionStorage.setItem('gm_pin', pin); r = await api('/api/admin'); }
    }
    if (!r.ok) { setStage('<h1>Admin</h1><p class="lede">Could not load data (PIN needed or server unreachable).</p>'); return; }
    const d = r.data;
    const table = (rows, cols) => rows.length
      ? `<div class="table-wrap"><table><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${rows.map((x) => `<tr>${cols.map((c) => `<td>${esc(x[c])}</td>`).join('')}</tr>`).join('')}</table></div>`
      : '<p class="muted">Nothing yet.</p>';
    setStage(`<h1>Admin</h1>
      <div class="totals">${Object.entries(d.totals).map(([k, v]) => `<div><b>${v}</b>${esc(k)}</div>`).join('')}</div>
      <h2>Waitlist by state</h2>${table(Object.entries(d.waitlistByState).map(([state, n]) => ({ state, signups: n })), ['state', 'signups'])}
      <h2>Waitlist</h2>${table(d.waitlist, ['id', 'state', 'phone', 'partId', 'vehicle'])}
      <h2>Orders</h2>${table(d.orders, ['id', 'part', 'qty', 'total', 'vehicle', 'delivery'])}
      <h2>Jobs logged by mechanics</h2>${table(d.jobs, ['id', 'owner', 'vehicle', 'work', 'amount'])}
      <button class="link-btn" id="adminBack">← ${esc(t('driver'))} / ${esc(t('mechanic'))}</button>`);
    $('#adminBack').onclick = () => { location.hash = ''; };
  }

  // ------------------------------------------------------------ settings ----
  function fillSheet() {
    $('#sheetTitle').textContent = t('settings');
    $('#lblVoice').textContent = t('voice');
    $('#lblSpeed').textContent = t('speed');
    $('#lblStudio').textContent = t('studio');
    $('#testVoice').textContent = t('testVoice');
    $('#closeSheet').textContent = t('close');
    const sel = $('#voiceSelect');
    const list = Voice.voicesFor(S.lang);
    sel.innerHTML = `<option value="">${esc(t('voiceAuto'))}</option>` + list.map((v) => `<option value="${esc(v.name)}">${esc(v.name)}</option>`).join('');
    sel.value = S.voicePref[S.lang] || '';
    $('#speedRange').value = S.rate;
    const studioOn = !!(S.cfg && S.cfg.tts);
    $('#studioRow').hidden = !studioOn;
    $('#studioToggle').checked = S.studio;
    const v = Voice.chosenVoice(S.lang);
    $('#voiceHint').textContent = (studioOn && S.studio && !Voice.studioFailed) ? t('hintStudio') : (v ? t('hintUsing', v.name) : t('hintNone'));
  }
  function bindSettings() {
    $('#settingsBtn').onclick = () => { fillSheet(); $('#sheet').hidden = false; };
    const close = () => { $('#sheet').hidden = true; Voice.stopSpeak(); };
    $('#closeSheet').onclick = close; $('#sheetBack').onclick = close;
    $('#voiceSelect').onchange = (e) => { S.voicePref[S.lang] = e.target.value; store.set('voice_' + S.lang, e.target.value); fillSheet(); };
    $('#speedRange').oninput = (e) => { S.rate = parseFloat(e.target.value); store.set('rate', S.rate); };
    $('#studioToggle').onchange = (e) => { S.studio = e.target.checked; Voice.studioFailed = false; store.set('studio', S.studio ? '1' : '0'); fillSheet(); };
    $('#testVoice').onclick = () => Voice.speak(t('testPhrase'), S.lang);
  }

  // ---------------------------------------------------------------- boot ----
  async function route() {
    if (location.hash === '#admin') return renderAdmin();
    if (!S.cfg) return;
    if (!store.get('lang')) return renderLang();
    if (!store.get('state')) return renderState();
    return renderHome();
  }

  async function boot() {
    S.lang = store.get('lang') || 'hi';
    S.state = store.get('state');
    Voice.init();
    syncLangUi();
    bindSettings();

    $('#homeBtn').onclick = () => { if (location.hash) location.hash = ''; else if (S.cfg) renderHome(); };
    document.querySelectorAll('.seg button').forEach((b) => {
      b.onclick = () => { S.lang = b.dataset.l; store.set('lang', S.lang); syncLangUi(); if (S.cfg) renderHome(); };
    });
    $('#mic').onclick = () => {
      if (!Voice.supported) { $('#typeInput').focus(); return; }
      if (!S.pending) { Voice.stopSpeak(); S.autoListen = true; return; } // tap while the app talks = skip ahead and listen
      if (S.pending.listening) { Voice.stop(); return; }
      Voice.stopSpeak();
      S.pending.listen();
    };
    $('#typeForm').onsubmit = (e) => {
      e.preventDefault();
      const v = $('#typeInput').value.trim();
      $('#typeInput').value = '';
      if (!v) return;
      if (S.pending) S.pending.text(v); else S.queued = v; // typed while the app is still speaking
    };
    window.addEventListener('hashchange', route);
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--dock-h', $('#dock').offsetHeight + 'px'));
    ro.observe($('#dock'));

    const cfg = await api('/api/config');
    if (!cfg.ok) { setStage('<h1>Server not reachable</h1><p class="lede">Check that the app is running and reload.</p>'); return; }
    S.cfg = cfg.data;

    if (!window.isSecureContext) S.bannerMsg = t('insecure');
    else if (!Voice.supported) S.bannerMsg = t('noVoice');
    else setTimeout(() => { if ('speechSynthesis' in window && !Voice.chosenVoice(S.lang) && !(S.cfg.tts && S.studio)) { S.bannerMsg = t('noTts'); ui.banner(S.bannerMsg); } }, 1800);
    ui.banner(S.bannerMsg || '');
    route();
  }

  boot();
})();
