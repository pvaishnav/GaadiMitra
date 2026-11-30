/*
 * Gaadi Mitra — browser app.
 * Voice in/out uses the browser's built-in Web Speech API (no keys needed).
 * Every spoken line is also shown as large text, and everything can be typed,
 * so the whole prototype is testable without a microphone ("demo mode").
 */
(() => {
  'use strict';
  const GM = window.GM;
  const $ = (s) => document.querySelector(s);
  const ABORT = new Error('abort');

  // ------------------------------------------------------------- strings ----
  const T = {
    hi: {
      chooseLang: 'भाषा चुनें / Choose language',
      chooseState: 'आप किस राज्य में हैं?',
      other: 'अन्य',
      chooseRole: 'आप कौन हैं?', driver: 'ड्राइवर', mechanic: 'मैकेनिक',
      changeSetup: 'राज्य या भाषा बदलें',
      askProblem: 'गाड़ी में क्या दिक्कत है? माइक दबाकर बोलें।',
      askProblemAgain: 'समझ नहीं आया। दिक्कत फिर से बताएं, जैसे: इंजन से खट-खट की आवाज़।',
      unknownSymptom: 'यह दिक्कत मुझे समझ नहीं आई।',
      heard: (x) => `मैंने सुना: ${x}। सही है?`,
      retry: 'फिर से बोलें।',
      unclear: 'आवाज़ साफ़ नहीं आई, फ़ोन पास रखकर बोलें।',
      unclearQuiet: 'आवाज़ बहुत धीमी है। माइक के पास बोलें।',
      unclearPics: 'तस्वीर दबाकर चुनें या लिखकर बताएं।',
      yesNoPrompt: 'हाँ या नहीं बोलें।',
      askVehicle: 'कौन सी गाड़ी है?',
      confirmVehicle: (v) => `${v}। यही गाड़ी है?`,
      askWhen: 'आवाज़ गरम होने पर आती है या हमेशा?',
      whenHot: 'गरम होने पर', whenAlways: 'हमेशा',
      danger: 'गाड़ी सुरक्षित जगह रोक दें।',
      lightGreen: 'गाड़ी चलाना ठीक है।', lightAmber: 'जल्दी गैराज में दिखाएं।', lightRed: 'गाड़ी तुरंत रोक दें।',
      causes: 'संभावित कारण', causesSay: 'संभावित कारण:',
      costSay: (a, b) => `अंदाज़न खर्च ${a} से ${b} रुपये।`,
      costLabel: 'अंदाज़न खर्च', garages: 'पास के भरोसेमंद गैराज', garagesSoon: 'इस शहर के गैराज जल्द जुड़ेंगे।',
      orderBtn: 'पार्ट ऑर्डर करें', newIssue: 'नई शिकायत',
      askOrder: 'कौन सा पार्ट चाहिए? बोलें, जैसे: टाटा एस के लिए क्लच प्लेट, कल तक चाहिए।',
      pickPart: 'कौन सा पार्ट? तस्वीर दबाकर चुनें।',
      noPart: 'यह पार्ट नहीं मिला। नाम फिर से बताएं।',
      orderRead: (veh, part, qty, total, when) => `${veh ? veh + ' के लिए ' : ''}${part}, ${qty} नग, कुल ${total} रुपये, डिलीवरी ${when}। ऑर्डर करें?`,
      today: 'आज', tomorrow: 'कल तक', dayafter: 'परसों तक',
      orderDone: (id) => `ऑर्डर हो गया। नंबर ${id}।`,
      orderCancelled: 'ठीक है, ऑर्डर नहीं किया।',
      soon: 'आपके शहर में पार्ट ऑर्डर जल्द आ रहा है। खबर दें?',
      askPhone: 'अपना फ़ोन नंबर बोलें।', phoneRead: (d) => `नंबर ${d}। सही है?`,
      phoneBad: 'दस अंक नहीं मिले। फिर से बोलें।', waitDone: 'ठीक है, सेवा शुरू होते ही बताएंगे।',
      askJob: 'काम बोलें, जैसे: रमेश की टाटा एस, क्लच प्लेट बदली, दो हज़ार।',
      askJobAgain: 'ठीक है। सही बात फिर से बोलें।',
      askAmount: 'कितने रुपये लिए?', askOwner: 'किसकी गाड़ी है?', askWork: 'क्या काम किया?',
      jobRead: (o, v, w, a) => `${o} की ${v}, ${w}, ${a} रुपये। सही है?`,
      jobSaved: 'काम दर्ज हो गया।', askReminder: 'तीन महीने बाद रिमाइंडर लगा दूँ?', reminderSet: 'रिमाइंडर लग गया।',
      nextJob: 'अगला काम', history: 'इस गाड़ी का इतिहास',
      owner: 'मालिक', vehicle: 'गाड़ी', work: 'काम', amount: 'रकम', part: 'पार्ट', qty: 'संख्या', total: 'कुल', delivery: 'डिलीवरी', orderNo: 'ऑर्डर नंबर', missing: 'नहीं सुना',
      rupees: 'रुपये',
      tapMic: 'बोलने के लिए माइक दबाएं', listening: 'सुन रहा हूँ…', speaking: 'बोल रहा हूँ…',
      typeHint: 'यहाँ लिखें (डेमो)',
      noVoice: 'इस ब्राउज़र में आवाज़ पहचान नहीं है। Chrome इस्तेमाल करें, या नीचे लिखकर बताएं (डेमो मोड)।',
      insecure: 'माइक के लिए localhost या https चाहिए। अभी आप लिखकर बता सकते हैं।',
      micDenied: 'माइक की अनुमति नहीं मिली। लिखकर बताएं।',
      noTts: 'हिंदी आवाज़ इंस्टॉल नहीं है, जवाब स्क्रीन पर पढ़ें।',
      netErr: 'नेटवर्क में दिक्कत है। फिर से कोशिश करें।',
    },
    en: {
      chooseLang: 'भाषा चुनें / Choose language',
      chooseState: 'Which state are you in?',
      other: 'Other',
      chooseRole: 'Who are you?', driver: 'Driver', mechanic: 'Mechanic',
      changeSetup: 'Change state or language',
      askProblem: "What is wrong with the vehicle? Tap the mic and speak.",
      askProblemAgain: "I didn't get that. Tell me the problem again, like: knocking noise from the engine.",
      unknownSymptom: "I could not understand this problem.",
      heard: (x) => `I heard: ${x}. Is that right?`,
      retry: 'Please say it again.',
      unclear: "I couldn't hear you clearly. Hold the phone closer and speak.",
      unclearQuiet: 'Your voice is too soft. Speak closer to the mic.',
      unclearPics: 'Tap a picture or type it.',
      yesNoPrompt: 'Please say yes or no.',
      askVehicle: 'Which vehicle is it?',
      confirmVehicle: (v) => `${v}. Is this the vehicle?`,
      askWhen: 'Does the noise come when hot, or all the time?',
      whenHot: 'When hot', whenAlways: 'All the time',
      danger: 'Stop the vehicle in a safe place.',
      lightGreen: 'It is fine to keep driving.', lightAmber: 'Get it checked at a garage soon.', lightRed: 'Stop the vehicle right now.',
      causes: 'Likely causes', causesSay: 'Likely causes:',
      costSay: (a, b) => `Rough cost ${a} to ${b} rupees.`,
      costLabel: 'Rough cost', garages: 'Trusted garages nearby', garagesSoon: 'Garages in this city are coming soon.',
      orderBtn: 'Order a part', newIssue: 'New problem',
      askOrder: 'Which part do you need? Say, for example: clutch plate for Tata Ace, needed by tomorrow.',
      pickPart: 'Which part? Tap a picture.',
      noPart: 'I could not find that part. Say the name again.',
      orderRead: (veh, part, qty, total, when) => `${part}${veh ? ' for ' + veh : ''}, quantity ${qty}, total ${total} rupees, delivery ${when}. Place the order?`,
      today: 'today', tomorrow: 'by tomorrow', dayafter: 'by day after tomorrow',
      orderDone: (id) => `Order placed. Number ${id}.`,
      orderCancelled: 'Okay, the order was not placed.',
      soon: 'Part ordering is coming soon to your area. Should we tell you?',
      askPhone: 'Say your phone number.', phoneRead: (d) => `Number ${d}. Is that right?`,
      phoneBad: "I didn't get ten digits. Say it again.", waitDone: 'Okay, we will tell you when service starts.',
      askJob: 'Say the job, like: Ramesh, Tata Ace, replaced clutch plate, two thousand.',
      askJobAgain: 'Okay. Say the correct details again.',
      askAmount: 'How many rupees did you charge?', askOwner: "Whose vehicle is it?", askWork: 'What work did you do?',
      jobRead: (o, v, w, a) => `${o}, ${v}, ${w}, ${a} rupees. Is that right?`,
      jobSaved: 'Job saved.', askReminder: 'Set a service reminder for three months from now?', reminderSet: 'Reminder set.',
      nextJob: 'Next job', history: 'Service history of this vehicle',
      owner: 'Owner', vehicle: 'Vehicle', work: 'Work', amount: 'Amount', part: 'Part', qty: 'Qty', total: 'Total', delivery: 'Delivery', orderNo: 'Order no.', missing: 'not heard',
      rupees: 'rupees',
      tapMic: 'Tap the mic to speak', listening: 'Listening…', speaking: 'Speaking…',
      typeHint: 'Type here (demo)',
      noVoice: 'Voice recognition is not available in this browser. Use Chrome, or type below (demo mode).',
      insecure: 'The mic needs localhost or https. You can type instead for now.',
      micDenied: 'Mic permission was not given. Please type instead.',
      noTts: 'No Hindi voice installed, please read the replies on screen.',
      netErr: 'Network problem. Please try again.',
    },
  };

  // --------------------------------------------------------------- state ----
  const S = { lang: 'hi', replyLang: 'hi', state: null, cfg: null, epoch: 0, pending: null, autoListen: false };
  const t = (key, ...a) => {
    const v = (T[S.replyLang] && T[S.replyLang][key] != null) ? T[S.replyLang][key] : T.hi[key];
    return typeof v === 'function' ? v(...a) : v;
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pick = (o) => (S.replyLang === 'en' ? o.en : o.hi);
  const store = {
    get(k) { try { return localStorage.getItem('gm_' + k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('gm_' + k, v); } catch (e) { /* private mode */ } },
  };

  /** Rupee amounts spoken the way people say them: 2500 -> "ढाई हज़ार". */
  function spoken(n) {
    if (S.replyLang === 'en') return n.toLocaleString('en-IN');
    if (n < 1000) return n % 100 === 0 ? `${n / 100} सौ` : String(n);
    const th = Math.floor(n / 1000); const rem = n % 1000;
    if (rem === 0) return `${th} हज़ार`;
    if (rem === 500) return th === 1 ? 'डेढ़ हज़ार' : th === 2 ? 'ढाई हज़ार' : `साढ़े ${th} हज़ार`;
    return rem % 100 === 0 ? `${th} हज़ार ${rem / 100} सौ` : String(n);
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

  // --------------------------------------------------------------- voice ----
  const Voice = {
    SR: window.SpeechRecognition || window.webkitSpeechRecognition,
    voices: [], rec: null, stream: null, ctx: null, raf: 0, maxLevel: 0, metering: false, meterOn: false, meterOff: false,
    get supported() { return !!this.SR; },

    init() {
      if (!('speechSynthesis' in window)) return;
      const load = () => { this.voices = speechSynthesis.getVoices(); };
      load();
      speechSynthesis.onvoiceschanged = load;
    },
    pickVoice(lang) {
      const code = lang === 'hi' ? 'hi' : 'en';
      const v = this.voices;
      return v.find((x) => x.lang.toLowerCase().replace('_', '-').startsWith(code + '-in'))
        || v.find((x) => x.lang.toLowerCase().startsWith(code)) || null;
    },
    speak(text, lang) {
      return new Promise((resolve) => {
        if (!('speechSynthesis' in window)) return resolve();
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
        const voice = this.pickVoice(lang);
        if (voice) u.voice = voice;
        u.rate = 0.88; // slower than normal: easier to follow in a noisy cab
        let done = false;
        const fin = () => { if (!done) { done = true; clearTimeout(timer); resolve(); } };
        // some browsers never fire onend for long text, so never wait forever
        const timer = setTimeout(fin, Math.min(20000, 1500 + text.length * 130));
        u.onend = fin; u.onerror = fin;
        speechSynthesis.speak(u);
      });
    },
    stopSpeak() { if ('speechSynthesis' in window) speechSynthesis.cancel(); },

    listen(lang) {
      return new Promise((resolve) => {
        if (!this.SR) return resolve({ error: 'unsupported' });
        const rec = new this.SR();
        this.rec = rec;
        rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'; // hi-IN copes with Hinglish
        rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
        let final = null; let done = false; this.maxLevel = 0;
        const finish = (r) => { if (done) return; done = true; this.stopMeter(); this.rec = null; ui.mic(false); resolve(r); };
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
        rec.onerror = (e) => finish({ error: e.error, maxLevel: this.meterOn ? this.maxLevel : null });
        rec.onend = () => finish(final
          ? { ...final, maxLevel: this.meterOn ? this.maxLevel : null }
          : { error: 'no-speech', maxLevel: this.meterOn ? this.maxLevel : null });
        try { rec.start(); } catch (e) { finish({ error: 'start-failed' }); }
      });
    },
    stop() { try { if (this.rec) this.rec.abort(); } catch (e) { /* already stopped */ } },

    /** Live level meter around the mic button. Optional: silently skipped if the mic can't be shared. */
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
          const lvl = Math.min(1, Math.sqrt(sum / buf.length) * 4);
          this.maxLevel = Math.max(this.maxLevel, lvl);
          document.documentElement.style.setProperty('--level', lvl.toFixed(2));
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
        b.innerHTML = `<span class="emoji">${esc(it.emoji || '•')}</span>${esc(it.label)}`;
        b.onclick = () => onPick(it);
        box.appendChild(b);
      });
    },
    confirm(show, onPick) {
      $('#confirmRow').hidden = !show;
      $('#yesBtn').onclick = () => onPick(true);
      $('#noBtn').onclick = () => onPick(false);
    },
    log() { return $('#log'); },
    bubble(kind, text) {
      const d = document.createElement('div');
      d.className = 'bubble ' + kind;
      d.textContent = text;
      if (kind === 'bot') {
        const r = document.createElement('button');
        r.type = 'button'; r.className = 'replay'; r.textContent = '🔊'; r.setAttribute('aria-label', 'Replay');
        r.onclick = () => Voice.speak(text, S.replyLang);
        d.appendChild(r);
      }
      ui.log().appendChild(d);
      d.scrollIntoView({ block: 'end', behavior: 'smooth' });
      return d;
    },
    card(html) {
      const d = document.createElement('div');
      d.className = 'card';
      d.innerHTML = html;
      ui.log().appendChild(d);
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
    await Voice.speak(text, S.replyLang);
    if (ep !== S.epoch) throw ABORT;
  }

  /**
   * Wait for ONE input from any source: voice, typed text, a tapped picture
   * or the tick/cross buttons. Whichever arrives first wins.
   */
  function getInput({ listen = true, chips = null, confirm = false } = {}) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const ctl = { listening: false };
      const cleanup = () => { ui.chips(null); ui.confirm(false, () => {}); Voice.stop(); S.pending = null; };
      const settle = (v) => {
        if (settled) return;
        settled = true; cleanup();
        v && v.abort ? reject(ABORT) : resolve(v);
      };
      ctl.settle = settle;
      ctl.text = (txt) => settle({ text: txt, confidence: 1, via: 'text' });
      ctl.listen = async () => {
        if (settled || ctl.listening || !Voice.supported) return;
        ctl.listening = true;
        const r = await Voice.listen(S.replyLang === 'en' ? 'en' : 'hi');
        ctl.listening = false;
        if (settled) return;
        if (r.error === 'not-allowed' || r.error === 'service-not-allowed') {
          S.autoListen = false; ui.status(t('micDenied')); return;
        }
        if (r.error === 'unsupported') return;
        S.autoListen = true; // permission is clearly granted now, so listen automatically from here on
        if (r.error) settle({ fail: r.error, maxLevel: r.maxLevel });
        else settle({ text: r.text, confidence: r.confidence, via: 'voice', maxLevel: r.maxLevel });
      };
      S.pending = ctl;
      ui.chips(chips, (item) => settle({ choice: item }));
      ui.confirm(confirm, (yes) => settle({ yes, via: 'button' }));
      if (listen && S.autoListen && Voice.supported) ctl.listen();
      else ui.status(listen ? t('tapMic') : '');
    });
  }

  /** Ask an open question. Handles noise, low confidence, read-back and retries. */
  async function askFree(prompt, { chips = null, alwaysChips = false, echo = true } = {}) {
    await say(prompt);
    let fails = 0;
    for (;;) {
      const showChips = chips && (alwaysChips || fails >= 2) ? chips : null;
      const r = await getInput({ chips: showChips });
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
      S.replyLang = GM.detectLang(r.text) || S.lang; // answer in the language they mostly used
      if (echo) {
        const ok = await confirmSay(t('heard', r.text));
        if (!ok) { await say(t('retry')); continue; }
      }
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

  // -------------------------------------------------------------- screens ----
  function setStage(html) { $('#stage').innerHTML = html; window.scrollTo(0, 0); }

  function renderLang() {
    ui.dock(false);
    setStage(`<h1>${esc(T.hi.chooseLang)}</h1>
      <div class="grid">
        <button class="big-btn primary" data-lang="hi">हिन्दी</button>
        <button class="big-btn" data-lang="en">English</button>
      </div>`);
    document.querySelectorAll('[data-lang]').forEach((b) => {
      b.onclick = () => { S.lang = S.replyLang = b.dataset.lang; store.set('lang', S.lang); renderState(); };
    });
  }

  function renderState() {
    ui.dock(false);
    const names = S.cfg.states.map((s) => ({ key: s, label: s === 'Other' ? t('other') : s }));
    setStage(`<h1>${esc(t('chooseState'))}</h1>
      <div class="grid">${names.map((n) => `<button class="big-btn" data-state="${esc(n.key)}">${esc(n.label)}</button>`).join('')}</div>`);
    document.querySelectorAll('[data-state]').forEach((b) => {
      b.onclick = () => { S.state = b.dataset.state; store.set('state', S.state); renderHome(); };
    });
  }

  function renderHome() {
    S.epoch++; Voice.stop(); Voice.stopSpeak(); S.replyLang = S.lang;
    if (S.pending) S.pending.settle({ abort: true });
    ui.dock(false); ui.banner(S.bannerMsg || '');
    setStage(`<h1>${esc(t('chooseRole'))}</h1>
      <div class="grid">
        <button class="big-btn role-btn primary" id="roleDriver"><span class="emoji">🚛</span>${esc(t('driver'))}</button>
        <button class="big-btn role-btn" id="roleMechanic"><span class="emoji">🔧</span>${esc(t('mechanic'))}</button>
      </div>
      <button class="link-btn" id="changeSetup">${esc(t('changeSetup'))}</button>`);
    $('#roleDriver').onclick = async () => { await Voice.speak(t('driver'), S.lang); runFlow(driverFlow); };
    $('#roleMechanic').onclick = async () => { await Voice.speak(t('mechanic'), S.lang); runFlow(mechanicFlow); };
    $('#changeSetup').onclick = renderLang;
  }

  function startLog() {
    setStage('<div class="log" id="log"></div>');
    ui.dock(true);
    $('#typeInput').placeholder = t('typeHint');
    ui.status(t('tapMic'));
  }

  async function runFlow(fn) {
    const ep = ++S.epoch;
    try { await fn(); } catch (e) { if (e !== ABORT) { console.error(e); } }
    if (ep === S.epoch) ui.status('');
  }

  // --------------------------------------------------------- driver flow ----
  const vehicleEmoji = { ace: '🛻', t407: '🚚', leyland: '🚛', eicher: '🚚', bharatbenz: '🚛', bolero: '🛻', jeeto: '🛻', eeco: '🚐', ape: '🛺', bajaj: '🛺', truck: '🚛' };
  const vehicleChips = () => S.cfg.vehicles.map((v) => ({ emoji: vehicleEmoji[v.id] || '🚚', label: v.name, text: v.name }));
  const symptomChips = () => S.cfg.symptomChips.map((c) => ({ emoji: c.emoji, label: pick(c), text: c.text }));
  const partOf = (id) => S.cfg.parts.find((p) => p.id === id);
  const money = (n) => '₹' + n.toLocaleString('en-IN');

  async function askVehicle() {
    for (;;) {
      const r = await askFree(t('askVehicle'), { chips: vehicleChips(), alwaysChips: true, echo: false });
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
      const r = await askFree(t('askWhen'), { chips, alwaysChips: true, echo: false });
      if (GM.parseWhen(r.text) || ++tries >= 2) return r.text;
      await say(t('retry'));
    }
  }

  async function driverFlow() {
    startLog();
    S.replyLang = S.lang;
    const sess = { vehicleText: '', whenText: '' };
    let text = (await askFree(t('askProblem'), { chips: symptomChips() })).text;
    for (;;) {
      const r = await api('/api/diagnose', { text, vehicleText: sess.vehicleText, whenText: sess.whenText, state: S.state });
      if (!r.ok) { await say(t('netErr')); text = (await askFree(t('askProblemAgain'), { chips: symptomChips() })).text; continue; }
      const d = r.data;
      if (d.status === 'unknown') { await say(t('unknownSymptom')); text = (await askFree(t('askProblemAgain'), { chips: symptomChips() })).text; continue; }
      if (d.status === 'need_vehicle') { sess.vehicleText = await askVehicle(); continue; }
      if (d.status === 'need_when') { sess.whenText = await askWhen(); continue; }
      if (d.status === 'danger') await say(t('danger')); // no questions, stop first
      await showDiagnosis(d);
      return driverActions(d);
    }
  }

  async function showDiagnosis(d) {
    const lamps = ['red', 'amber', 'green'].map((c) => `<span class="lamp ${c}${d.light === c ? ' on' : ''}"></span>`).join('');
    const lightText = { green: t('lightGreen'), amber: t('lightAmber'), red: t('lightRed') }[d.light];
    const garages = d.garages.length
      ? `<h3>${esc(t('garages'))}</h3>` + d.garages.map((g) => `<div class="garage"><span><b>${esc(g.name)}</b><br><span class="muted">${esc(g.area)}</span></span><span>★ ${g.rating}</span></div>`).join('')
      : `<p class="muted">${esc(t('garagesSoon'))}</p>`;
    ui.card(`
      <div class="signal"><div class="lamps" role="img" aria-label="${esc(d.light)}">${lamps}</div>
        <div><div class="muted">${esc(pick(d.symptom))}${d.vehicle ? ' · ' + esc(d.vehicle) : ''}</div>
        <div class="signal-text ${d.light}">${esc(lightText)}</div></div></div>
      <h3 style="margin-top:14px">${esc(t('causes'))}</h3>
      <ul>${d.causes.map((c) => `<li>${esc(pick(c))}</li>`).join('')}</ul>
      ${d.cost ? `<div class="cost">${esc(t('costLabel'))}: ${money(d.cost.min)} – ${money(d.cost.max)}</div>` : ''}
      ${garages}`);
    if (d.status !== 'danger') await say(lightText);
    await say(`${t('causesSay')} ${d.causes.map((c) => pick(c)).join(', ')}.`);
    if (d.cost) await say(t('costSay', spoken(d.cost.min), spoken(d.cost.max)));
  }

  async function driverActions(d) {
    for (;;) {
      ui.status('');
      const r = await getInput({
        listen: false,
        chips: [{ emoji: '🔩', label: t('orderBtn'), value: 'order' }, { emoji: '🔁', label: t('newIssue'), value: 'new' }],
      });
      if (r.choice.value === 'new') return driverFlow();
      await orderFlow(d);
    }
  }

  // ---------------------------------------------------------- order flow ----
  async function pickPart(matches) {
    await say(t('pickPart'));
    const items = matches.map((p) => ({ emoji: p.emoji, label: pick(p), text: pick(p), partId: p.id }));
    ui.card(`<div class="part-grid">${matches.map((p) => `<div class="part-card"><span class="emoji">${esc(p.emoji)}</span><b>${esc(pick(p))}</b><small>${money(p.price)}</small></div>`).join('')}</div>`);
    const r = await getInput({ listen: false, chips: items });
    ui.bubble('me', r.choice.label);
    return partOf(r.choice.partId);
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
        <dt>${esc(t('vehicle'))}</dt><dd>${esc(vehicle || '—')}</dd><dt>${esc(t('qty'))}</dt><dd>${ord.qty}</dd>
        <dt>${esc(t('total'))}</dt><dd>${money(total)}</dd><dt>${esc(t('delivery'))}</dt><dd>${esc(when)}</dd></dl>`);
      if (!(await confirmSay(t('orderRead', vehicle, pick(part), ord.qty, spoken(total), when)))) { await say(t('orderCancelled')); return; }
      const r = await api('/api/orders', { state: S.state, partId: part.id, qty: ord.qty, vehicle, delivery: ord.delivery });
      if (!r.ok) { await say(t('netErr')); return; }
      ui.card(`<h3>✅ ${esc(t('orderNo'))}: ${esc(r.data.id)}</h3><p class="muted">${esc(pick(part))} × ${r.data.qty} · ${money(r.data.total)} · ${esc(when)}</p>`);
      await say(t('orderDone', r.data.id.replace('-', '').split('').join(' ')));
      return;
    }

    // Outside the delivery area: collect a phone number for the waitlist instead.
    if (!(await confirmSay(t('soon')))) return;
    let phone;
    for (;;) {
      const r = await askFree(t('askPhone'), { echo: false });
      phone = GM.parsePhone(r.text);
      if (!phone) { await say(t('phoneBad')); continue; }
      if (await confirmSay(t('phoneRead', phone.split('').join(' ')))) break;
    }
    const w = await api('/api/waitlist', { phone, state: S.state, partId: part.id, vehicle });
    if (!w.ok) { await say(t('netErr')); return; }
    ui.card(`<h3>📝 ${esc(S.state)}</h3><p class="muted">${esc(pick(part))} · ${esc(phone)}</p>`);
    await say(t('waitDone'));
  }

  // ------------------------------------------------------- mechanic flow ----
  async function fillField(k, draft) {
    if (k === 'amount') {
      const r = await askFree(t('askAmount'), { echo: false });
      const a = GM.parseAmount(r.text);
      if (a) draft.amount = a; else await say(t('retry'));
    } else if (k === 'owner') {
      const r = await askFree(t('askOwner'), { echo: false });
      draft.owner = r.text.split(/\s+/).slice(0, 3).join(' ');
    } else if (k === 'vehicle') {
      const v = await askVehicle();
      draft.vehicle = (GM.detectVehicle(v) || { name: v }).name;
    } else if (k === 'work') {
      const r = await askFree(t('askWork'), { echo: false });
      const p = await api('/api/parse-order', { text: r.text });
      const m = p.ok && p.data.matches[0];
      draft.work = m ? { en: 'replaced ' + m.en.toLowerCase(), hi: m.hi + ' बदली' } : { en: r.text, hi: r.text };
      if (m) draft.partId = m.id;
    }
  }

  function jobCard(draft) {
    const row = (label, val) => `<dt>${esc(label)}</dt><dd class="${val ? '' : 'missing'}">${esc(val || t('missing'))}</dd>`;
    ui.card(`<dl class="kv">${row(t('owner'), draft.owner)}${row(t('vehicle'), draft.vehicle)}
      ${row(t('work'), draft.work && pick(draft.work))}${row(t('amount'), draft.amount && money(draft.amount))}</dl>`);
  }

  async function mechanicFlow() {
    startLog();
    S.replyLang = S.lang;
    const draft = { owner: null, vehicle: null, work: null, partId: null, amount: null };
    let first = true;
    for (;;) {
      const r = await askFree(first ? t('askJob') : t('askJobAgain'), { echo: false });
      first = false;
      const p = await api('/api/parse-job', { text: r.text });
      if (p.ok) ['owner', 'vehicle', 'work', 'partId', 'amount'].forEach((k) => { if (p.data[k]) draft[k] = p.data[k]; }); // keep earlier details
      for (const k of ['owner', 'vehicle', 'work', 'amount']) { while (!draft[k]) await fillField(k, draft); }
      jobCard(draft);
      if (await confirmSay(t('jobRead', draft.owner, draft.vehicle, pick(draft.work), spoken(draft.amount)))) break;
    }
    const saved = await api('/api/jobs', { owner: draft.owner, vehicle: draft.vehicle, work: draft.work.en, partId: draft.partId || '', amount: draft.amount });
    if (!saved.ok) { await say(t('netErr')); return; }
    await say(t('jobSaved'));
    const h = await api(`/api/history?vehicle=${encodeURIComponent(draft.vehicle)}&owner=${encodeURIComponent(draft.owner)}`);
    if (h.ok && h.data.length) {
      ui.card(`<h3>${esc(t('history'))}</h3><ul>${h.data.map((j) => `<li>${esc(j.createdAt.slice(0, 10))} · ${esc(j.work)} · ${money(j.amount)}</li>`).join('')}</ul>`);
    }
    if (await confirmSay(t('askReminder'))) {
      const rm = await api('/api/reminders', { jobId: saved.data.id, months: 3 });
      if (rm.ok) await say(t('reminderSet'));
    }
    ui.status('');
    await getInput({ listen: false, chips: [{ emoji: '➕', label: t('nextJob'), value: 'next' }] });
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
      <button class="link-btn" id="adminBack">← ${esc(t('chooseRole'))}</button>`);
    $('#adminBack').onclick = () => { location.hash = ''; };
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
    S.lang = S.replyLang = store.get('lang') || 'hi';
    S.state = store.get('state');
    Voice.init();

    $('#homeBtn').onclick = () => { if (location.hash) location.hash = ''; else renderHome(); };
    $('#langBtn').onclick = () => { S.lang = S.replyLang = S.lang === 'hi' ? 'en' : 'hi'; store.set('lang', S.lang); if (S.cfg) renderHome(); };
    $('#mic').onclick = () => {
      if (!Voice.supported) { $('#typeInput').focus(); return; }
      if (!S.pending) { Voice.stopSpeak(); S.autoListen = true; return; } // tap while the bot talks = skip ahead and listen
      if (S.pending.listening) { Voice.stop(); return; }
      Voice.stopSpeak();
      S.pending.listen();
    };
    $('#typeForm').onsubmit = (e) => {
      e.preventDefault();
      const v = $('#typeInput').value.trim();
      $('#typeInput').value = '';
      if (v && S.pending) S.pending.text(v);
    };
    window.addEventListener('hashchange', route);
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--dock-h', $('#dock').offsetHeight + 'px'));
    ro.observe($('#dock'));

    const cfg = await api('/api/config');
    if (!cfg.ok) { setStage('<h1>Server not reachable</h1><p class="lede">Check that the app is running and reload.</p>'); return; }
    S.cfg = cfg.data;

    if (!window.isSecureContext) S.bannerMsg = T[S.lang].insecure;
    else if (!Voice.supported) S.bannerMsg = T[S.lang].noVoice;
    else setTimeout(() => { if ('speechSynthesis' in window && !Voice.pickVoice('hi')) { S.bannerMsg = T[S.lang].noTts; ui.banner(S.bannerMsg); } }, 1500);
    ui.banner(S.bannerMsg || '');
    route();
  }

  boot();
})();
