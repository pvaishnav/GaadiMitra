/*
 * The Gaadi Mitra assistant (#/assistant, #/assistant/<jobId> for a mechanic on a job). One live case sheet per chat:
 * a road-sign status band (stop / caution / OK), then Problem, Evidence, Likely causes (with citations), Next (the step,
 * approvals for an order or a mechanic, and what was done). The conversation runs as a thin strip above the voice dock;
 * the whole transcript opens from it. Answers stream from POST /api/assistant/turn (server-sent events, lib/assistant/run.js).
 *
 * Voice: the mic records one utterance (the app's speech chain), the answer is spoken; hands-free listens again after each
 * answer. With an approval open, "haan / yes" approves and "nahi / no" declines; anything else is a new message.
 */
(function () {
  'use strict';
  const A = () => window.GMApp;
  const $ = (q, el) => (el || document).querySelector(q);
  const $$ = (q, el) => Array.from((el || document).querySelectorAll(q));

  const STR = {
    hi: {
      title: 'सहायक', titleMech: 'सहायक · यह जॉब', back: 'वापस', newCase: 'नई जाँच', recent: 'पिछली बातचीत',
      lede: 'गाड़ी की कोई भी बात बताइए: खराबी, आवाज़, धुआँ, पार्ट मँगवाना, मैकेनिक बुलाना या ऑर्डर कहाँ है।',
      ledeMech: 'गाड़ी के लक्षण बताइए या आवाज़ / फ़ोटो भेजिए: जाँच का क्रम, रीडिंग, रिपेयर स्टेप और पार्ट्स मिलेंगे।',
      can: ['आवाज़, फ़ोटो या वीडियो से जाँच', 'पार्ट सही दाम पर मँगवाना', 'पास का मैकेनिक बुलाना', 'ऑर्डर और मैकेनिक कहाँ है'],
      starters: ['सुबह स्टार्ट पर सफ़ेद धुआँ', 'क्लच फिसल रहा है', 'इंजन गरम हो रहा है', 'ब्रेक लगाने पर आवाज़'],
      sProblem: 'समस्या', sEvidence: 'सबूत', sCauses: 'संभावित कारण', sNext: 'आगे क्या', sSources: 'स्रोत',
      typing: 'लिखिए या बोलिए…', attach: 'फ़ोटो, आवाज़ या वीडियो जोड़ें', send: 'भेजें', speak: 'बोलिए', listening: 'सुन रहा हूँ…', stop: 'रोकें',
      handsFree: 'बिना हाथ', handsFreeOn: 'बिना हाथ चालू: जवाब के बाद मैं फिर सुनूँगा', you: 'आप', bot: 'सहायक', thinking: 'सोच रहा हूँ…',
      showAll: 'पूरी बातचीत', hideAll: 'छोटा करें', vehicle: 'गाड़ी', vehiclePick: 'गाड़ी चुनें', yours: 'आपकी',
      stop_no: 'गाड़ी न चलाएँ', stop_short: 'सिर्फ़ थोड़ी दूर, धीरे', stop_unknown: 'जाँच तक लोड और हाईवे नहीं', stop_yes: 'चला सकते हैं',
      urg_now: 'अभी', urg_today: 'आज ही', urg_this_week: 'इस हफ़्ते', urg_when_convenient: 'जब सुविधा हो', sure: 'भरोसा',
      lk_high: 'ज़्यादा संभव', lk_medium: 'संभव', lk_low: 'कम संभव', why: 'क्यों', checks: 'जाँच', fix: 'रिपेयर स्टेप', parts: 'पार्ट्स', time: 'समय',
      checkOrder: 'जाँच का क्रम', pitfalls: 'ध्यान रखें', heard: 'आवाज़ / तस्वीर में', fromExp: 'अनुभव से', cost: 'खर्च लगभग', hours: 'घंटे',
      ev_audio: 'आवाज़ रिकॉर्ड करें', ev_photo: 'फ़ोटो लें', ev_video: 'वीडियो लें', recording: 'रिकॉर्ड हो रहा है', secs: (n) => `${n} सेकंड`,
      sent: 'भेजा', clip: 'आवाज़', photo: 'फ़ोटो', video: 'वीडियो', remove: 'हटाएँ',
      cfOrder: 'यह ऑर्डर करें?', cfMech: 'मैकेनिक बुलाएँ?', approve: 'हाँ, करें', decline: 'नहीं',
      approveOrder: (m) => `हाँ, ${m} का ऑर्डर करें`, approveQuote: 'हाँ, दुकानों से दाम मँगवाएँ', approveMech: 'हाँ, मैकेनिक भेजें', declineOrder: 'नहीं, ऑर्डर न करें', declineMech: 'नहीं, अभी नहीं',
      conf_high: 'पक्का', conf_medium: 'शायद', conf_low: 'पक्का नहीं — जाँच ज़रूरी', items: 'पार्ट्स', delivery: 'डिलीवरी', fee: 'डिलीवरी शुल्क',
      free: 'मुफ़्त', total: 'कुल', quote: 'दुकानें दाम बताएँगी', where: 'कहाँ', gps: 'आपकी अभी की जगह', near: (n) => `${n} मैकेनिक ऑनलाइन`, noneNear: 'अभी पास में कोई ऑनलाइन नहीं: अनुरोध फिर भी जाएगा',
      sos: 'इमरजेंसी: दूर तक के मैकेनिक को भी', phoneNote: 'मैकेनिक स्वीकार करे तभी उसे आपका नंबर दिखेगा।', sayYes: 'पक्का करने के लिए "हाँ" या "नहीं" बोलिए।',
      doneOrder: 'ऑर्डर हो गया', doneJob: 'मैकेनिक को अनुरोध गया', open: 'खोलें', declined: 'नहीं किया गया', cantOrder: 'यह ऑर्डर नहीं हो सकता',
      offersH: 'क्या करूँ?', helpful: 'क्या यह जवाब काम का था?', yes: 'हाँ', no: 'नहीं', thanks: 'धन्यवाद!',
      errFailed: 'जवाब नहीं आ पाया। फिर कोशिश करें।', errSlow: 'बहुत समय लग गया। फिर कोशिश करें।', errBusy: 'आज की सीमा पूरी हो गई। थोड़ी देर बाद कोशिश करें या मैकेनिक बुलाएँ।',
      errOff: 'AI सहायक अभी बंद है।', errModelBusy: 'AI अभी बहुत व्यस्त है। एक मिनट बाद फिर कोशिश करें।', errNet: 'इंटरनेट नहीं मिला। फिर कोशिश करें।', retry: 'फिर कोशिश करें', chatBusy: 'पिछला जवाब अभी आ रहा है।',
      offTitle: 'AI सहायक अभी चालू नहीं है', offBody: 'आप आवाज़ से आम जाँच कर सकते हैं या सीधे मैकेनिक बुला सकते हैं।', rulesCheck: 'आवाज़ से जाँच', callMech: 'मैकेनिक बुलाएँ',
      noSpeech: 'कुछ सुनाई नहीं दिया। फिर बोलिए।', badFile: 'यह फ़ाइल नहीं चल सकती।', tooBig: 'फ़ाइल बहुत बड़ी है।', micDenied: 'माइक की अनुमति नहीं मिली।',
      src: 'स्रोत', srcRules: 'नियम', srcGuide: 'गाइड', srcPart: 'पार्ट', srcJob: 'जॉब', srcOrder: 'ऑर्डर', srcN: (n) => `स्रोत ${n}`, close: 'बंद करें', draft: 'ड्राफ़्ट: मैकेनिक की जाँच बाकी',
      emergency: 'इमरजेंसी', call112: '112 पर कॉल', sendHelp: 'मैकेनिक बुलाएँ', loginFirst: 'सहायक के लिए पहले साइन इन करें।', loginWhy: 'मैकेनिक आपको फ़ोन कर सके और पार्ट आप तक पहुँचे, इसलिए आपका नंबर चाहिए।', signIn: 'साइन इन',
      tools: { search_fault_knowledge: 'आम खराबियाँ देख रहा हूँ', search_repair_guides: 'रिपेयर गाइड पढ़ रहा हूँ', search_parts: 'पार्ट्स ढूँढ रहा हूँ', get_my_vehicles: 'आपकी गाड़ियाँ देख रहा हूँ', get_my_jobs_and_orders: 'आपकी बुकिंग देख रहा हूँ', find_nearby_help: 'पास में मदद ढूँढ रहा हूँ', get_job_context: 'जॉब पढ़ रहा हूँ', present_diagnosis: 'जाँच लिख रहा हूँ', place_parts_order: 'ऑर्डर तैयार कर रहा हूँ', request_mechanic: 'अनुरोध तैयार कर रहा हूँ', emergency_protocol: 'इमरजेंसी कदम' },
    },
    en: {
      title: 'Assistant', titleMech: 'Assistant · this job', back: 'Back', newCase: 'New check', recent: 'Recent chats',
      lede: 'Tell me anything about the vehicle: a fault, a noise, smoke, a part to order, a mechanic to call, or where your order is.',
      ledeMech: 'Describe the symptoms or send the sound or a photo: you get the test order, readings, repair steps and parts.',
      can: ['Checks from sound, photos or video', 'Order the right part at the app price', 'Get a nearby mechanic to come', 'Where your mechanic or order is'],
      starters: ['White smoke on cold start', 'Clutch is slipping', 'Engine is overheating', 'Noise when braking'],
      sProblem: 'Problem', sEvidence: 'Evidence', sCauses: 'Likely causes', sNext: 'Next', sSources: 'Sources',
      typing: 'Type or speak…', attach: 'Add a photo, sound or video', send: 'Send', speak: 'Speak', listening: 'Listening…', stop: 'Stop',
      handsFree: 'Hands-free', handsFreeOn: 'Hands-free on: I will listen again after each answer', you: 'You', bot: 'Assistant', thinking: 'Thinking…',
      showAll: 'Whole conversation', hideAll: 'Show less', vehicle: 'Vehicle', vehiclePick: 'Pick a vehicle', yours: 'yours',
      stop_no: 'Do not drive', stop_short: 'Short distance only, slowly', stop_unknown: 'No load, no highway until checked', stop_yes: 'OK to drive',
      urg_now: 'now', urg_today: 'today', urg_this_week: 'this week', urg_when_convenient: 'when convenient', sure: 'sure',
      lk_high: 'most likely', lk_medium: 'possible', lk_low: 'less likely', why: 'Why', checks: 'Checks', fix: 'Repair steps', parts: 'Parts', time: 'Time',
      checkOrder: 'Test order', pitfalls: 'Watch out', heard: 'In the sound / pictures', fromExp: 'from experience', cost: 'About', hours: 'h',
      ev_audio: 'Record the sound', ev_photo: 'Take a photo', ev_video: 'Record a video', recording: 'Recording', secs: (n) => `${n} s`,
      sent: 'Sent', clip: 'Sound', photo: 'Photo', video: 'Video', remove: 'Remove',
      cfOrder: 'Place this order?', cfMech: 'Request a mechanic?', approve: 'Yes, do it', decline: 'No',
      approveOrder: (m) => `Yes, order for ${m}`, approveQuote: 'Yes, ask stores for a price', approveMech: 'Yes, send a mechanic', declineOrder: 'No, don\'t order', declineMech: 'No, not now',
      conf_high: 'Sure', conf_medium: 'Likely', conf_low: 'Not sure — needs a check', items: 'Parts', delivery: 'Delivery', fee: 'Delivery fee',
      free: 'free', total: 'Total', quote: 'Stores will quote a price', where: 'Where', gps: 'your current location', near: (n) => `${n} mechanics online`, noneNear: 'Nobody online nearby right now: the request still goes out',
      sos: 'Emergency: reaches mechanics farther away', phoneNote: 'Your number is shown only to the mechanic who accepts.', sayYes: 'Say "yes" or "no" to confirm.',
      doneOrder: 'Order placed', doneJob: 'Request sent to mechanics', open: 'Open', declined: 'Not done', cantOrder: 'This cannot be ordered',
      offersH: 'Shall I?', helpful: 'Was this answer helpful?', yes: 'Yes', no: 'No', thanks: 'Thank you!',
      errFailed: 'The answer did not come through. Try again.', errSlow: 'That took too long. Try again.', errBusy: 'Today\'s limit is used up. Try later or call a mechanic.',
      errOff: 'The AI assistant is off right now.', errModelBusy: 'The AI is very busy right now. Try again in a minute.', errNet: 'No internet. Try again.', retry: 'Try again', chatBusy: 'The last answer is still coming.',
      offTitle: 'The AI assistant is not switched on', offBody: 'You can do the standard voice check or call a mechanic straight away.', rulesCheck: 'Voice check', callMech: 'Call a mechanic',
      noSpeech: 'I did not hear anything. Please speak again.', badFile: 'This file cannot be used.', tooBig: 'The file is too big.', micDenied: 'Microphone permission was not given.',
      src: 'Source', srcRules: 'Rules', srcGuide: 'Guide', srcPart: 'Part', srcJob: 'Job', srcOrder: 'Order', srcN: (n) => `Source ${n}`, close: 'Close', draft: 'Draft: awaiting mechanic review',
      emergency: 'Emergency', call112: 'Call 112', sendHelp: 'Call a mechanic', loginFirst: 'Sign in to use the assistant.', loginWhy: 'We need your number so a mechanic can call you and parts can reach you.', signIn: 'Sign in',
      tools: { search_fault_knowledge: 'Checking known faults', search_repair_guides: 'Reading repair guides', search_parts: 'Searching parts', get_my_vehicles: 'Looking at your vehicles', get_my_jobs_and_orders: 'Checking your bookings', find_nearby_help: 'Finding help nearby', get_job_context: 'Reading the job', present_diagnosis: 'Writing the diagnosis', place_parts_order: 'Preparing the order', request_mechanic: 'Preparing the request', emergency_protocol: 'Emergency steps' },
    },
  };
  // the assistant's own words follow its voice's gender (GMApp.voiceText: "सुन रही हूँ" in a woman's voice)
  const vt = (x) => (typeof x === 'string' && A().voiceText ? A().voiceText(x) : x);
  const s = (k, ...a) => { const L = STR[A().S.lang === 'en' ? 'en' : 'hi']; const v = L[k] !== undefined ? L[k] : STR.en[k]; return typeof v === 'function' ? v(...a) : vt(v); };
  // a plain yes or no, said on its own: "haan", "haan ji, kar do", "nahi". Anything more ("haan par 2 piece") is a message.
  const YES = /^(haan|han|haa|ha|ji|ji haan|jee|yes|yeah|ok|okay|theek hai|thik hai|kar do|karo|confirm|हाँ|हां|जी|जी हाँ|ठीक है|कर दो|करो)(\s+(ji|bhai|please|haan|kar do|karo|ok|zaroor|हाँ|जी|भाई|कर दो|ज़रूर)){0,2}$/i;
  const NO = /^(nahi|nahin|na|no|nope|mat|cancel|rehne do|रहने दो|नहीं|ना|मत)(\s+(ji|bhai|abhi|rehne do|जी|भाई|अभी|रहने दो)){0,2}$/i;
  const plain = (t) => String(t || '').toLowerCase().replace(/[.,!?।]+/g, ' ').replace(/\s+/g, ' ').trim();
  const FILE_MAX = 25 * 1024 * 1024; const PHOTOS = 4; const FRAMES = 5;
  const KEY = (jobId) => 'gm-asst:' + (jobId || 'main');

  let st = null; // the open screen's state; null when the screen is closed

  // ------------------------------------------------------------------ page ----
  async function page(jobId) {
    const { S, esc, ic, setStage, ui } = A();
    ui.dock(false);
    stopAll();
    let me = window.GMPortal && window.GMPortal.user();
    if (!me && window.GMPortal) { setStage(`<section class="as-page" aria-busy="true"></section>`); me = await window.GMPortal.whoAmI(); if (!/^#\/assistant/.test(location.hash)) return; }
    const mech = !!(me && me.role === 'mechanic');
    if (!me) {
      setStage(`<section class="as-page"><div class="as-off card"><p class="as-off-t">${esc(s('loginFirst'))}</p><p class="ls-why">${ic('phone', 20)}<span>${esc(s('loginWhy'))}</span></p><div class="as-row"><a class="btn" href="#/login" id="asSignIn">${esc(s('signIn'))}</a></div></div></section>`);
      const b = $('#asSignIn');
      if (b && window.GMPortal && window.GMPortal.ensureLogin) b.onclick = async (e) => { e.preventDefault(); const u = await window.GMPortal.ensureLogin('customer', s('loginWhy')); if (u && /^#\/assistant/.test(location.hash)) page(jobId); };
      return;
    }
    if (!S.cfg || !S.cfg.assistant) {
      setStage(`<section class="as-page">${headHtml(jobId, mech, false)}<div class="as-off card"><p class="as-off-t">${esc(s('offTitle'))}</p><p class="muted">${esc(s('offBody'))}</p>
        <div class="as-row as-row-even"><a class="btn" href="#voice">${ic('mic', 20)}<span>${esc(s('rulesCheck'))}</span></a>${mech ? '' : `<a class="btn ghost" href="#/help">${ic('hazard', 20)}<span>${esc(s('callMech'))}</span></a>`}</div></div></section>`);
      bindHead(jobId);
      return;
    }
    st = { jobId: jobId || '', mech, me, threadId: sessionStorage.getItem(KEY(jobId)) || '', vehicle: '', files: [], sources: new Map(), talk: [], pending: new Map(),
      busy: false, epoch: 0, offers: [], handsFree: localStorage.getItem('gm-asst-hf') === '1', card: null, evidence: [], rated: false, emergency: null, lastArgs: null, showAll: false };
    const mine = mech ? [] : (me.vehicles || []).filter((v) => v.model);
    if (mine.length === 1) st.vehicle = mine[0].model;
    setStage(`<section class="as-page${mech ? ' as-mech' : ''}">
      ${headHtml(jobId, mech, true)}
      <div class="as-band" id="asBand" hidden></div>
      <div class="as-sos" id="asSos" hidden></div>
      <div class="as-sheet" id="asSheet">
        <section class="as-intro" id="asIntro">
          <p class="as-lede">${esc(s(mech ? 'ledeMech' : 'lede'))}</p>
          <ul class="as-can">${s('can').map((x, i) => `<li>${ic(['stetho', 'box', 'wrench', 'route'][i], 20)}<span>${esc(x)}</span></li>`).join('')}</ul>
          <div class="as-starters" role="group">${s('starters').map((x) => `<button type="button" class="chip" data-say="${esc(x)}">${esc(x)}</button>`).join('')}</div>
        </section>
        <section class="as-sec" id="asProblem" hidden aria-labelledby="asProblemH"><h2 id="asProblemH">${esc(s('sProblem'))}</h2><div class="as-sec-b"></div></section>
        <section class="as-sec" id="asEvidence" hidden aria-labelledby="asEvidenceH"><h2 id="asEvidenceH">${esc(s('sEvidence'))}</h2><div class="as-sec-b"></div></section>
        <section class="as-sec" id="asCauses" hidden aria-labelledby="asCausesH"><h2 id="asCausesH">${esc(s('sCauses'))}</h2><div class="as-sec-b"></div></section>
        <section class="as-sec" id="asNext" hidden aria-labelledby="asNextH"><h2 id="asNextH">${esc(s('sNext'))}</h2><div class="as-sec-b"></div></section>
        <section class="as-sec" id="asSources" hidden aria-labelledby="asSourcesH"><h2 id="asSourcesH">${esc(s('sSources'))}</h2><div class="as-sec-b"></div></section>
        <div class="as-rate" id="asRate" hidden></div>
      </div>
      <div class="as-strip" id="asStrip" hidden>
        <div class="as-talk" id="asTalk" aria-live="polite"></div>
        <p class="as-progress" id="asProgress" role="status" aria-live="polite"></p>
        <div class="as-quick" id="asQuick" role="group"></div>
        <button type="button" class="link-btn as-more" id="asMore" hidden>${esc(s('showAll'))}</button>
      </div>
      <ul class="as-files" id="asFiles" aria-live="polite"></ul>
      <div class="as-bottom">
      <div class="as-offers" id="asOffers" role="group" aria-label="${esc(s('offersH'))}" hidden></div>
      <form class="as-dock" id="asDock" novalidate>
        <label class="as-round as-attach" title="${esc(s('attach'))}"><span class="sr-only">${esc(s('attach'))}</span>${ic('camera', 22)}<input id="asFileIn" type="file" accept="audio/*,video/*,image/*" multiple class="visually-hidden-input"></label>
        <input id="asText" maxlength="1000" autocomplete="off" enterkeyhint="send" placeholder="${esc(s('typing'))}" aria-label="${esc(s('typing'))}">
        <button class="as-round as-send" id="asSend" type="submit" aria-label="${esc(s('send'))}">${ic('chev', 22)}</button>
        <button class="as-mic" id="asMic" type="button" aria-label="${esc(s('speak'))}">${ic('mic', 30)}</button>
      </form>
      </div>
      <label class="as-hf"><input type="checkbox" class="switch" id="asHf"${st.handsFree ? ' checked' : ''}><span>${esc(s('handsFree'))}</span></label>
      <div class="as-sheet-src" id="asSrc" role="dialog" aria-modal="true" aria-labelledby="asSrcT" hidden><div class="as-src-card"><div class="as-src-head"><h3 id="asSrcT"></h3><button type="button" class="icon-btn" id="asSrcX" aria-label="${esc(s('close'))}">${A().ic('close', 22)}</button></div><div class="as-src-b" id="asSrcB"></div></div></div>
    </section>`);
    bindHead(jobId);
    bindPage();
    if (st.threadId) await restore();
  }

  function headHtml(jobId, mech, live) {
    const { esc, ic } = A();
    return `<div class="as-head"><button class="back-btn${jobId ? ' with-text' : ''}" id="asBack" type="button" aria-label="${esc(s('back'))}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>${jobId ? `<span>${esc(s('back'))}</span>` : ''}</button>
      <h1>${ic('stetho', 24)}<span>${esc(s(mech && jobId ? 'titleMech' : 'title'))}</span></h1>
      ${live ? `<button type="button" class="as-veh" id="asVeh" aria-haspopup="true">${ic('truck', 18)}<span id="asVehT"></span></button><button type="button" class="icon-btn" id="asNew" aria-label="${esc(s('newCase'))}" title="${esc(s('newCase'))}">${ic('plus', 22)}</button>` : ''}</div>`;
  }

  function bindHead(jobId) {
    const b = $('#asBack');
    if (b) b.onclick = () => { if (jobId) location.hash = '#/job/' + encodeURIComponent(jobId); else if (history.length > 1) history.back(); else location.hash = ''; };
  }

  function bindPage() {
    const { S } = A();
    paintVehicle();
    $('#asVeh').onclick = pickVehicle;
    $('#asNew').onclick = () => { if (st.busy) return; sessionStorage.removeItem(KEY(st.jobId)); A().Voice.stopSpeak(); page(st.jobId); };
    $$('[data-say]').forEach((b) => { b.onclick = () => submit(b.dataset.say); });
    $('#asDock').onsubmit = (e) => { e.preventDefault(); const v = $('#asText').value.trim(); if (!v && !st.files.length) return; $('#asText').value = ''; submit(v); };
    $('#asMic').onclick = () => listen();
    $('#asFileIn').onchange = (e) => { addFiles([...e.target.files]); e.target.value = ''; };
    $('#asHf').onchange = (e) => { st.handsFree = e.target.checked; localStorage.setItem('gm-asst-hf', st.handsFree ? '1' : '0'); progress(st.handsFree ? s('handsFreeOn') : ''); };
    $('#asMore').onclick = () => { st.showAll = !st.showAll; paintTalk(); };
    $('#asSrcX').onclick = closeSource;
    $('#asSrc').onclick = (e) => { if (e.target.id === 'asSrc') closeSource(); };
    document.addEventListener('keydown', escClose);
    if (!S.cfg.stt && !A().Voice.supported) $('#asMic').hidden = true;
  }
  const escClose = (e) => { if (e.key === 'Escape' && st && !$('#asSrc').hidden) closeSource(); };

  function stopAll() { if (st) { st.epoch++; st = null; } document.removeEventListener('keydown', escClose); }

  // ---------------------------------------------------------------- vehicle ----
  function paintVehicle() { const el = $('#asVehT'); if (el) el.textContent = st.vehicle || s('vehiclePick'); }
  function pickVehicle() {
    const { esc, S } = A();
    const own = (st.me.vehicles || []).filter((v) => v.model).map((v) => v.model);
    const common = (S.cfg.vehicles || []).map((v) => v.name);
    const list = [...new Set([...own, ...common])].slice(0, 10);
    const q = $('#asQuick');
    q.innerHTML = list.map((v) => `<button type="button" class="chip${v === st.vehicle ? ' on' : ''}" data-veh="${esc(v)}">${esc(v)}${own.includes(v) ? ` <small>(${esc(s('yours'))})</small>` : ''}</button>`).join('');
    $$('[data-veh]', q).forEach((b) => { b.onclick = () => { st.vehicle = b.dataset.veh; paintVehicle(); q.innerHTML = ''; stripVisible(); $('#asText').focus(); }; });
    stripVisible();
  }

  // ------------------------------------------------------------ attachments ----
  async function addFiles(list) {
    const { toast, clipToWav, photoToJpeg, videoFrames } = A();
    for (const file of list) {
      const type = file.type || '';
      const kind = type.startsWith('image/') ? 'photo' : type.startsWith('video/') ? 'video' : type.startsWith('audio/') ? 'audio' : /\.(mp4|mov|webm|3gp|mkv)$/i.test(file.name) ? 'video' : /\.(mp3|m4a|aac|wav|ogg|opus|amr)$/i.test(file.name) ? 'audio' : null;
      if (!kind) { toast(s('badFile')); continue; }
      if (file.size > FILE_MAX) { toast(s('tooBig')); continue; }
      if (kind !== 'photo' && st.files.some((f) => f.kind !== 'photo')) st.files = st.files.filter((f) => f.kind === 'photo'); // one sound or video at a time: the newest
      if (kind === 'photo' && st.files.filter((f) => f.kind === 'photo').length >= PHOTOS) { toast(s('tooBig')); continue; }
      progress(s('thinking'));
      try {
        const item = { kind, name: String(file.name || kind).slice(0, 40), wav: null, seconds: 0, images: [] };
        if (kind === 'photo') item.images = [await photoToJpeg(file)];
        if (kind === 'video') item.images = await videoFrames(file, FRAMES).catch(() => []);
        if (kind !== 'photo') { try { const a = await clipToWav(file); item.wav = a.wav; item.seconds = a.seconds; } catch (e) { if (!(kind === 'video' && item.images.length)) throw e; } }
        if (!item.wav && !item.images.length) throw new Error('empty');
        if (!st) return;
        st.files.push(item); paintFiles();
      } catch (e) { toast(s('badFile')); }
      progress('');
    }
  }
  function paintFiles() {
    const { esc, ic } = A();
    $('#asFiles').innerHTML = st.files.map((f, k) => `<li><span class="as-file-ic">${ic(f.kind === 'photo' ? 'image' : f.kind === 'video' ? 'video' : 'speaker', 18)}</span><span>${esc(s(f.kind === 'audio' ? 'clip' : f.kind))}${f.seconds ? ' · ' + esc(s('secs', f.seconds)) : ''}</span><button type="button" class="link-btn" data-rm="${k}">${esc(s('remove'))}</button></li>`).join('');
    $$('[data-rm]').forEach((b) => { b.onclick = () => { st.files.splice(Number(b.dataset.rm), 1); paintFiles(); }; });
  }
  const takeFiles = () => {
    const clip = st.files.find((f) => f.kind !== 'photo');
    const images = [...(clip ? clip.images : []), ...st.files.filter((f) => f.kind === 'photo').flatMap((f) => f.images)].slice(0, 6);
    const kinds = st.files.map((f) => f.kind); st.files = []; paintFiles();
    return { clip: clip && clip.wav ? clip.wav : undefined, clipKind: clip ? (clip.kind === 'video' ? 'video' : 'audio') : undefined, images: images.length ? images.map((d) => 'data:image/jpeg;base64,' + d) : undefined, mediaKind: clip && clip.kind === 'video' ? 'video' : 'photo', kinds };
  };

  /** Records the microphone for a fixed time (an engine sound, not speech): a 16 kHz WAV. */
  async function recordFor(seconds, onTick) {
    if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('unsupported');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const rec = new MediaRecorder(stream); const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise((res) => { rec.onstop = res; });
    rec.start();
    for (let i = seconds; i > 0; i--) { if (onTick) onTick(i); await new Promise((r) => setTimeout(r, 1000)); if (rec.state !== 'recording') break; }
    if (rec.state === 'recording') rec.stop();
    await done; stream.getTracks().forEach((t) => t.stop());
    return A().clipToWav(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
  }

  // ------------------------------------------------------------------ voice ----
  async function listen() {
    const { Voice, toast } = A();
    if (!st || st.busy) return;
    if (st.listening) { Voice.finish && Voice.finish(); return; }
    Voice.stopSpeak();
    st.listening = true; const mic = $('#asMic'); mic.classList.add('on'); mic.setAttribute('aria-label', s('stop')); progress(s('listening'));
    let r;
    try { r = await Voice.listen(A().S.lang); } finally { if (st) { st.listening = false; mic.classList.remove('on'); mic.setAttribute('aria-label', s('speak')); progress(''); } }
    if (!st) return;
    if (r && r.text) return heardAnswer(r.text.trim());
    if (r && r.error === 'not-allowed') toast(s('micDenied'));
    else if (r && r.error !== 'aborted') toast(s('noSpeech'));
  }
  /** A spoken answer: yes / no settles an open approval; anything else is a new message. */
  function heardAnswer(text) {
    const open = [...st.pending.keys()];
    const t = plain(text);
    if (open.length === 1 && YES.test(t)) return decide(open[0], 'approve', text);
    if (open.length === 1 && NO.test(t)) return decide(open[0], 'reject', text);
    if (!open.length && st.offers.length === 1 && YES.test(t)) return takeOffer(st.offers[0], text);
    return submit(text, { via: 'voice' });
  }
  function speakNow(text) {
    const { Voice, S } = A();
    if (!st) return Promise.resolve();
    const ep = st.epoch;
    const again = () => { if (st && st.epoch === ep && st.handsFree && !st.busy) setTimeout(() => { if (st && st.epoch === ep && !st.busy && !st.listening) listen(); }, 350); };
    if (!text) { again(); return Promise.resolve(); }
    return Promise.resolve(Voice.speak(text, S.lang)).catch(() => {}).then(again);
  }

  // ------------------------------------------------------------------ turns ----
  async function locNow() {
    const P = window.GMPortal; if (!P || !st) return null;
    const last = P.lastLoc && P.lastLoc();
    if (last) return { lat: last.lat, lng: last.lng };
    if (st.locTried) return null; // asked once in this chat; the assistant asks for a landmark when it needs one
    st.locTried = true;
    const got = await Promise.race([P.getLoc(), new Promise((r) => setTimeout(() => r(null), 6000))]);
    return got ? { lat: got.lat, lng: got.lng } : null;
  }

  async function submit(text, opts) {
    if (!st) return;
    if (st.busy) { A().toast(s('chatBusy')); return; }
    const o = opts || {};
    const media = o.media || takeFiles();
    if (!text && !media.clip && !(media.images || []).length) return;
    const label = text || (media.kinds || []).map((k) => s(k === 'audio' ? 'clip' : k)).join(' + ');
    addTalk('me', label);
    if (media.kinds && media.kinds.length) addEvidence({ kinds: media.kinds, seconds: 0, label: o.evidence ? o.evidence.what : '' });
    const body = { threadId: st.threadId || undefined, text: text || undefined, offer: o.offer || undefined, clip: media.clip, clipKind: media.clipKind, images: media.images, mediaKind: media.mediaKind, evidence: o.evidence || undefined, vehicle: st.vehicle || undefined };
    st.lastArgs = { text, opts: o, media };
    await stream('/api/assistant/turn', body);
  }

  async function decide(id, type, words) {
    if (!st || st.busy) return;
    const p = st.pending.get(id); if (!p) return;
    p.el.classList.add('as-deciding'); $$('button', p.el).forEach((b) => { b.disabled = true; });
    if (words) addTalk('me', words);
    await stream('/api/assistant/resume', { threadId: st.threadId, decisions: { [id]: type } }, { decided: id, type });
  }

  async function stream(path, body, meta) {
    const { S, Voice } = A();
    const ep = st.epoch; st.busy = true; busyUi(true);
    Voice.stopSpeak();
    $('#asQuick').innerHTML = '';
    const offersBefore = st.offers; showOffers([]);
    const loc = await locNow();
    const payload = { ...body, lang: S.lang === 'en' ? 'en' : 'hi', state: S.state || undefined, loc: loc || undefined, jobId: st.jobId || undefined, voice: (Voice.gender && Voice.gender()) || undefined };
    const live = addTalk('ai', ''); live.streaming = true; paintTalk();
    let speak = []; let reply = ''; let errored = null; let gotAny = false;
    const steps = new Set();
    try {
      const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), credentials: 'same-origin' });
      if (!r.ok || !/event-stream/.test(r.headers.get('content-type') || '')) {
        const j = await r.json().catch(() => ({}));
        errored = r.status === 503 ? 'errOff' : r.status === 429 ? 'errBusy' : r.status === 409 ? 'chatBusy' : r.status === 404 ? 'errFailed' : 'errFailed';
        if (r.status === 404 && j.error === 'chat_expired') { sessionStorage.removeItem(KEY(st.jobId)); st.threadId = ''; }
      } else {
        const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let k;
          while ((k = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, k); buf = buf.slice(k + 2);
            if (!block || block.startsWith(':')) continue;
            const ev = (/^event: (.*)$/m.exec(block) || [])[1]; const dm = /^data: (.*)$/m.exec(block);
            if (!ev || !dm || !st || st.epoch !== ep) continue;
            let data; try { data = JSON.parse(dm[1]); } catch (e) { continue; }
            gotAny = true;
            const out = onEvent(ev, data, live, steps);
            if (out && out.say) speak.push(out.say);
            if (ev === 'done') reply = data.reply || '';
            if (ev === 'error') errored = data.code === 'too_slow' ? 'errSlow' : data.code === 'unavailable' ? 'errOff' : data.code === 'busy' ? 'errModelBusy' : 'errFailed';
          }
        }
      }
    } catch (e) { errored = 'errNet'; }
    if (!st || st.epoch !== ep) return;
    st.busy = false; busyUi(false); progress('');
    live.streaming = false;
    if (!live.text) st.talk.splice(st.talk.indexOf(live), 1);
    if (meta && meta.decided && !errored) { const p = st.pending.get(meta.decided); if (p) { p.el.remove(); st.pending.delete(meta.decided); } }
    if (errored) {
      if (!st.offers.length) showOffers(offersBefore); // the same next steps can be tapped again
      showError(errored, !gotAny && meta === undefined);
      if (meta && meta.decided) { const p = st.pending.get(meta.decided); if (p) { p.el.classList.remove('as-deciding'); $$('button', p.el).forEach((b) => { b.disabled = false; }); } }
    }
    paintTalk(); paintSections();
    const words = [reply, ...speak].filter(Boolean).join(' ');
    const before = st.saying; st.saying = null;
    if (before) await before; // the emergency steps finish first
    if (st && st.epoch === ep) speakNow(words);
  }

  /** One server event. Returns { say } for what should be spoken after the turn; quiet = drawing a saved chat. */
  function onEvent(ev, d, live, steps, quiet) {
    switch (ev) {
      case 'thread': if (d.threadId) { st.threadId = d.threadId; sessionStorage.setItem(KEY(st.jobId), d.threadId); } return null;
      case 'heard': return null;
      case 'status': { const l = vt((STR[A().S.lang === 'en' ? 'en' : 'hi'].tools || {})[d.tool]); if (l) { steps.add(l); progress([...steps].join(' · ') + '…'); } return null; }
      case 'token': live.text += d.text; paintTalk(true); return null;
      case 'sources': for (const x of d.items || []) st.sources.set(x.id, x); return null;
      case 'card': st.card = d.card; renderCard(); return { say: [d.card.summary, d.card.next_step].filter(Boolean).join(' ') };
      case 'ask': askChips(d, live); return { say: live.text.includes(d.question) ? '' : d.question };
      case 'evidence': evidenceRequest(d); return { say: d.what };
      case 'emergency':
        showEmergency(d, quiet);
        if (!quiet && d.plan && d.plan.say) { const { Voice, S } = A(); Voice.stopSpeak(); st.saying = Promise.resolve(Voice.speak(d.plan.say[S.lang === 'en' ? 'en' : 'hi'] || d.plan.say.en, S.lang)).catch(() => {}); }
        return null;
      case 'offers': showOffers(d.items || []); return { say: /[?？]\s*$/.test(live.text.trim()) || !(d.items || []).length ? '' : d.items[0].label };
      case 'confirm': confirmCard(d); return { say: s('sayYes') };
      case 'action': actionResult(d); return null;
      default: return null;
    }
  }

  function busyUi(on) {
    ['#asText', '#asSend', '#asMic'].forEach((q) => { const el = $(q); if (el) el.disabled = on; });
    $$('#asQuick button, #asOffers button, .as-starters button, .as-ev-req button').forEach((b) => { b.disabled = on; });
    const sh = $('#asSheet'); if (sh) sh.setAttribute('aria-busy', on ? 'true' : 'false');
  }
  function progress(text) { const el = $('#asProgress'); if (el) el.textContent = text || ''; stripVisible(); }
  /** The strip shows only when it has something: a line of the conversation, progress, or answers to tap. */
  function stripVisible() { const el = $('#asStrip'); if (el && st) el.hidden = !st.talk.length && !$('#asProgress').textContent && !$('#asQuick').childElementCount; }
  function showError(key, canRetry) {
    const { esc } = A();
    const q = $('#asQuick');
    q.innerHTML = `<p class="as-err" role="alert">${esc(s(key))}</p>${st.lastArgs && canRetry !== false ? `<button type="button" class="chip" id="asRetry">${esc(s('retry'))}</button>` : ''}`;
    stripVisible();
    const r = $('#asRetry');
    if (r) r.onclick = () => { const a = st.lastArgs; st.talk = st.talk.filter((x, i) => !(i === st.talk.length - 1 && x.who === 'me')); paintTalk(); submit(a.text, { ...a.opts, media: a.media }); };
  }

  // ------------------------------------------------------------- the strip ----
  function addTalk(who, text) { const x = { who, text }; st.talk.push(x); paintTalk(); return x; }
  function paintTalk(onlyLast) {
    const { esc, ic } = A();
    const box = $('#asTalk'); if (!box) return;
    const list = st.showAll ? st.talk : st.talk.slice(-2);
    const more = $('#asMore'); more.hidden = st.talk.length <= 2; more.textContent = s(st.showAll ? 'hideAll' : 'showAll'); more.setAttribute('aria-expanded', String(st.showAll));
    box.classList.toggle('all', st.showAll);
    if (onlyLast && box.lastElementChild && list.length) { const last = list[list.length - 1]; const t = box.lastElementChild.querySelector('.as-say-t'); if (t) { t.innerHTML = cited(last.text); return; } }
    box.innerHTML = list.map((x) => `<p class="as-say as-say-${x.who}${x.streaming ? ' streaming' : ''}"><b>${esc(s(x.who === 'me' ? 'you' : 'bot'))}</b><span class="as-say-t">${x.streaming && !x.text ? `<span class="dots"><i></i><i></i><i></i></span>` : cited(x.text)}</span>${x.who === 'ai' && x.text && !x.streaming ? `<button type="button" class="as-replay" data-replay aria-label="${esc(s('speak'))}">${ic('speaker', 16)}</button>` : ''}</p>`).join('');
    $$('[data-replay]', box).forEach((b) => { b.onclick = () => { A().Voice.stopSpeak(); A().Voice.speak(b.parentElement.querySelector('.as-say-t').textContent, A().S.lang); }; });
    bindCites(box);
    stripVisible();
  }
  /** Plain text with any [[kb:…]] style markers the model wrote turned into citation chips (unknown ids are dropped). */
  function cited(text) {
    const { esc } = A();
    return esc(text).replace(/\[\[?((?:kb|guide|part|job|order):[^\]\s]+)\]?\]/g, (m, id) => (st.sources.has(id) ? citeChip(id) : ''));
  }
  function askChips(d, live) {
    const { esc } = A();
    const q = $('#asQuick');
    q.innerHTML = (d.options || []).map((o) => `<button type="button" class="chip" data-ans="${esc(o)}">${esc(o)}</button>`).join('');
    $$('[data-ans]', q).forEach((b) => { b.onclick = () => submit(b.dataset.ans); });
    stripVisible();
    const at = live && live.who === 'ai' ? live : null;
    if (at && !at.text.includes(d.question)) at.text = [at.text, d.question].filter(Boolean).join(' ');
    else if (!at) addTalk('ai', d.question);
  }

  // --------------------------------------------------------- the case sheet ----
  function paintSections() {
    const has = (id) => { const el = $(id); return el && !!el.querySelector('.as-sec-b').children.length; };
    ['#asProblem', '#asEvidence', '#asCauses', '#asNext', '#asSources'].forEach((id) => { const el = $(id); if (el) el.hidden = !has(id); });
    const any = ['#asProblem', '#asEvidence', '#asCauses', '#asNext'].some(has) || !!st.emergency || st.talk.length > 0;
    const intro = $('#asIntro'); if (intro) intro.hidden = any;
    const sheet = $('#asSheet'); if (sheet) sheet.hidden = any && !['#asProblem', '#asEvidence', '#asCauses', '#asNext'].some(has);
  }
  const body = (id) => $(id + ' .as-sec-b');

  function band(light, safe, urgency, confidence) {
    const { esc, signSvg } = A();
    const el = $('#asBand'); if (!el) return;
    const tone = light === 'red' || safe === 'no' ? 'red' : light === 'green' && safe === 'yes' ? 'green' : 'amber';
    const verdict = s('stop_' + ({ no: 'no', short_distance: 'short', unknown: 'unknown', yes: 'yes' }[safe] || 'unknown'));
    el.className = 'as-band as-band-' + tone; el.hidden = false;
    el.innerHTML = `${signSvg(tone)}<div><b>${esc(verdict)}</b>${urgency ? `<small>${esc(s('urg_' + urgency))}</small>` : ''}</div>${confidence != null ? `<span class="as-conf as-conf-${confLevel(confidence)}">${esc(s('conf_' + confLevel(confidence)))}</span>` : ''}`;
  }
  /** Confidence in words, not a number: ≥ 0.8 sure, ≥ 0.5 likely, below that it needs a check. */
  function confLevel(c) { const n = Number(c); return n >= 0.8 ? 'high' : n >= 0.5 ? 'medium' : 'low'; }
  /** The yes button says what it does: the order with its total, a price request, or sending a mechanic. */
  function approveLabel(p) {
    if (!p || p.kind !== 'order') return s('approveMech');
    return p.quote || p.total == null ? s('approveQuote') : s('approveOrder', A().money(p.total));
  }

  const srcOf = (id) => st.sources.get(id) || { id, kind: id.split(':')[0], title: id };
  const kindLabel = (x) => s({ kb: 'srcRules', rules: 'srcRules', guide: 'srcGuide', part: 'srcPart', job: 'srcJob', order: 'srcOrder' }[x.kind] || 'src');
  const shortTitle = (id, x) => (x.kind === 'guide' ? String(x.title).split(' — ').pop() : x.kind === 'part' ? String(x.title).replace(/\s*\([^)]*\)$/, '') : x.kind === 'job' || x.kind === 'order' ? id.split(':')[1] : String(x.title).replace(/^Gaadi Mitra rules:\s*/, ''));
  /** A citation in running text: one line, the kind and a short title. */
  function citeChip(id) {
    const { esc } = A(); const x = srcOf(id);
    return `<button type="button" class="as-cite" data-src="${esc(id)}" title="${esc(x.title)}"><b>${esc(kindLabel(x))}</b><span>${esc(shortTitle(id, x))}</span></button>`;
  }
  /** A numbered reference to the sheet's Sources row. */
  function refChip(id, n) {
    const { esc } = A(); const x = srcOf(id);
    return `<button type="button" class="as-ref" data-src="${esc(id)}" aria-label="${esc(s('srcN', n))}: ${esc(x.title)}" title="${esc(x.title)}">${n}</button>`;
  }
  function bindCites(root) { $$('[data-src]', root).forEach((b) => { b.onclick = () => openSource(b.dataset.src); }); }

  function renderCard() {
    const { esc, money } = A();
    const c = st.card; if (!c) return;
    band(c.light, c.safe_to_drive, c.urgency, c.confidence);
    if (c.vehicle && !st.vehicle) { st.vehicle = c.vehicle; paintVehicle(); }
    const ids = [...new Set([...(c.sources || []), ...c.causes.flatMap((x) => x.sources || [])])];
    const refs = (list) => (list || []).map((id) => refChip(id, ids.indexOf(id) + 1)).join('');
    body('#asProblem').innerHTML = `<p class="as-title">${esc(c.title)}${c.vehicle && !String(c.title).toLowerCase().includes(String(c.vehicle).toLowerCase()) ? ` <small>· ${esc(c.vehicle)}</small>` : ''}</p><p>${esc(c.summary)}${(c.sources || []).length ? ` <span class="as-refs">${refs(c.sources)}</span>` : ''}</p>`;
    body('#asSources').innerHTML = ids.length ? `<ol class="as-srcs">${ids.map((id, i) => { const x = srcOf(id); return `<li><button type="button" data-src="${esc(id)}"><span class="as-ref" aria-hidden="true">${i + 1}</span><span><b>${esc(kindLabel(x))}</b> ${esc(x.title)}${x.kind === 'guide' && /draft/i.test(x.note || '') ? ` <small>${esc(s('draft'))}</small>` : ''}</span></button></li>`; }).join('')}</ol>` : '';
    if (c.media_findings) addEvidence({ finding: c.media_findings });
    const mech = c.persona === 'mechanic';
    const li = (xs) => (xs || []).map((x) => `<li>${esc(x)}</li>`).join('');
    body('#asCauses').innerHTML = `<ol class="as-causes">${c.causes.map((x, i) => {
      const parts = (x.parts || []).map((p) => `<li><span>${esc(p.name)}${p.spec ? ` <small>${esc(p.spec)}</small>` : ''}${p.qty > 1 ? ` ×${p.qty}` : ''}</span>${p.price_inr != null ? `<b>${esc(money(p.price_inr))}</b>` : ''}</li>`).join('');
      return `<li class="as-cause${i === 0 ? ' top' : ''}">
        <div class="as-cause-h"><span class="as-n">${i + 1}</span><b>${esc(x.name)}</b>${x.cost_inr ? `<span class="as-cost">${esc(s('cost'))} ${esc(money(x.cost_inr.min))}${x.cost_inr.max > x.cost_inr.min ? '–' + esc(money(x.cost_inr.max)) : ''}</span>` : ''}</div>
        <div class="as-like lk-${['high', 'medium', 'low'].includes(x.likelihood) ? x.likelihood : 'medium'}" role="img" aria-label="${esc(s('lk_' + x.likelihood))}"><i></i><small>${esc(s('lk_' + x.likelihood))}</small></div>
        ${x.why ? `<p class="as-why">${esc(x.why)}</p>` : ''}
        ${(x.checks || []).length ? `<p class="as-k">${esc(s('checks'))}</p><ol class="as-list">${li(x.checks)}</ol>` : ''}
        ${mech && (x.fix_steps || []).length ? `<details class="as-fold"><summary>${esc(s('fix'))}${x.time_hours && x.time_hours.length ? ` · ${esc(x.time_hours.join('–'))} ${esc(s('hours'))}` : ''}</summary><ol class="as-list">${li(x.fix_steps)}</ol></details>` : ''}
        ${parts ? `<p class="as-k">${esc(s('parts'))}</p><ul class="as-parts">${parts}</ul>` : ''}
        <p class="as-refs">${(x.sources || []).length ? refs(x.sources) : `<span class="as-exp">${esc(s('fromExp'))}</span>`}</p>
      </li>`;
    }).join('')}</ol>
    ${mech && (c.check_order || []).length ? `<div class="as-block"><p class="as-k">${esc(s('checkOrder'))}</p><ol class="as-list">${li(c.check_order)}</ol></div>` : ''}
    ${mech && (c.pitfalls || []).length ? `<div class="as-block as-warn"><p class="as-k">${esc(s('pitfalls'))}</p><ul class="as-list">${li(c.pitfalls)}</ul></div>` : ''}`;
    let step = $('#asNextStep');
    if (!step) { step = document.createElement('p'); step.id = 'asNextStep'; step.className = 'as-step'; body('#asNext').prepend(step); }
    step.textContent = c.next_step || '';
    bindCites($('#asSheet'));
    rateRow();
    paintSections();
  }

  function addEvidence(e) {
    const { esc, ic } = A();
    const b = body('#asEvidence'); if (!b) return;
    $$('.as-ev-req', b).forEach((x) => x.remove()); // a request is answered by what was sent
    const row = document.createElement('div');
    if (e.finding) { row.className = 'as-ev as-ev-find'; row.innerHTML = `${ic('stetho', 18)}<p><b>${esc(s('heard'))}:</b> ${esc(e.finding)}</p>`; } else { row.className = 'as-ev'; row.innerHTML = `${ic(e.kinds.includes('video') ? 'video' : e.kinds.includes('audio') ? 'speaker' : 'image', 18)}<p>${esc(s('sent'))}: ${esc(e.kinds.map((k) => s(k === 'audio' ? 'clip' : k)).join(', '))}${e.label ? ` · ${esc(e.label)}` : ''}</p>`; }
    b.appendChild(row); paintSections();
  }

  function evidenceRequest(d) {
    const { esc, ic } = A();
    const b = body('#asEvidence');
    $$('.as-ev-req', b).forEach((x) => x.remove());
    const el = document.createElement('div'); el.className = 'as-ev-req';
    const icon = d.kind === 'photo' ? 'camera' : d.kind === 'video' ? 'video' : 'mic';
    el.innerHTML = `<p class="as-ev-what">${esc(d.what)}</p>${d.why ? `<p class="muted">${esc(d.why)}</p>` : ''}
      <div class="as-row"><button type="button" class="btn as-cap">${ic(icon, 20)}<span>${esc(s('ev_' + d.kind))}${d.seconds ? ' · ' + esc(s('secs', d.seconds)) : ''}</span></button>
      ${d.kind !== 'audio' ? '' : `<label class="btn ghost as-cap-file">${ic('plus', 18)}<span>${esc(s('attach'))}</span><input type="file" accept="audio/*" class="visually-hidden-input"></label>`}</div>`;
    b.appendChild(el);
    const ev = { kind: d.kind, what: d.what };
    const btn = $('.as-cap', el);
    if (d.kind === 'audio') {
      btn.onclick = async () => {
        if (st.busy) return; A().Voice.stopSpeak(); btn.disabled = true; const label = $('span', btn);
        try { const a = await recordFor(d.seconds || 10, (n) => { label.textContent = `${s('recording')} · ${s('secs', n)}`; }); await submit('', { evidence: ev, media: { clip: a.wav, clipKind: 'audio', kinds: ['audio'] } }); } catch (e) { A().toast(e && e.name === 'NotAllowedError' ? s('micDenied') : s('badFile')); btn.disabled = false; label.textContent = s('ev_audio'); }
      };
      const f = $('input', el); f.onchange = async () => { const file = f.files[0]; if (!file) return; try { const a = await A().clipToWav(file); await submit('', { evidence: ev, media: { clip: a.wav, clipKind: 'audio', kinds: ['audio'] } }); } catch (e) { A().toast(s('badFile')); } };
    } else {
      const input = document.createElement('input'); input.type = 'file'; input.accept = d.kind === 'photo' ? 'image/*' : 'video/*'; input.setAttribute('capture', 'environment'); input.className = 'visually-hidden-input';
      el.appendChild(input);
      btn.onclick = () => { if (!st.busy) input.click(); };
      input.onchange = async () => {
        const file = input.files[0]; if (!file) return;
        try {
          if (d.kind === 'photo') { const j = await A().photoToJpeg(file); await submit('', { evidence: ev, media: { images: ['data:image/jpeg;base64,' + j], mediaKind: 'photo', kinds: ['photo'] } }); } else {
            const frames = await A().videoFrames(file, FRAMES).catch(() => []); let a = null; try { a = await A().clipToWav(file); } catch (e) { a = null; }
            await submit('', { evidence: ev, media: { images: frames.map((x) => 'data:image/jpeg;base64,' + x), mediaKind: 'video', clip: a ? a.wav : undefined, clipKind: 'video', kinds: ['video'] } });
          }
        } catch (e) { A().toast(s('badFile')); }
      };
    }
    paintSections();
  }

  function showEmergency(d, quiet) {
    st.emergency = d;
    const box = $('#asSos'); if (!box || !d.plan) return;
    const dg = { status: 'danger', light: 'red', symptom: d.symptom || null, vehicle: d.vehicle || st.vehicle || null, causes: [] };
    box.hidden = false;
    box.innerHTML = `<section class="card board board-red danger-screen as-stop">${A().emergencyBody(d.plan, dg, !st.mech)}</section>`;
    const help = $('[data-help]', box);
    if (help) help.onclick = () => submit(A().S.lang === 'en' ? 'Please send a mechanic to me now (emergency).' : 'अभी मेरे पास मैकेनिक भेजिए (इमरजेंसी)।');
    band('red', 'no', 'now', null);
    if (!quiet) box.scrollIntoView({ block: 'start', behavior: 'smooth' });
    paintSections();
  }

  const OFFER_IC = { call_mechanic: 'wrench', order_part: 'box', find_garage: 'pin', record_sound: 'mic', take_photo: 'camera', check_status: 'route' };
  /** The next steps the assistant offers, in the bar above the text box (always in view): one tap does it (an order or a mechanic still asks to approve). */
  function showOffers(items) {
    const { esc, ic } = A();
    st.offers = items || [];
    const box = $('#asOffers'); if (!box) return;
    box.hidden = !st.offers.length;
    box.innerHTML = st.offers.map((o, i) => `<button type="button" class="as-offer${i === 0 ? ' main' : ''}" data-offer="${i}">${ic(OFFER_IC[o.kind] || 'chev', 18)}<span>${esc(o.label)}</span></button>`).join('');
    $$('[data-offer]', box).forEach((btn) => { btn.onclick = () => takeOffer(st.offers[Number(btn.dataset.offer)]); });
  }
  /** Does an offered step: a recording or a photo opens the capture card here; the rest go to the assistant. */
  function takeOffer(o, words) {
    if (!o || !st || st.busy) return;
    if (o.kind === 'record_sound' || o.kind === 'take_photo') {
      showOffers([]);
      evidenceRequest({ kind: o.kind === 'record_sound' ? 'audio' : 'photo', what: o.label.replace(/[?？]\s*$/, ''), seconds: o.kind === 'record_sound' ? 10 : undefined });
      const req = $('.as-ev-req'); if (req) req.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    return submit(words || o.say, { offer: { kind: o.kind, code: o.code, qty: o.qty } });
  }

  function confirmCard(d) {
    const { esc, ic, money } = A();
    const p = d.preview || {};
    const el = document.createElement('div'); el.className = 'as-confirm'; el.setAttribute('role', 'group');
    if (!p.ok) { el.innerHTML = `<p class="as-err">${esc(s('cantOrder'))}${p.detail ? ': ' + esc(p.detail) : ''}</p>`; body('#asNext').appendChild(el); paintSections(); return; }
    const head = p.kind === 'order' ? s('cfOrder') : s('cfMech');
    el.setAttribute('aria-label', head);
    let inner = '';
    if (p.kind === 'order') {
      const L = A().S.lang === 'en' ? 'en' : 'hi';
      inner = `<ul class="as-lines">${(p.lines || []).map((l) => `<li><span>${esc(L === 'hi' && l.nameHi ? l.nameHi : l.name)}${l.spec ? ` <small>${esc(l.spec)}</small>` : ''} ×${l.qty}</span><b>${l.total != null ? esc(money(l.total)) : '—'}</b></li>`).join('')}</ul>
        ${p.quote ? `<p class="muted">${esc(s('quote'))}</p>` : `<dl class="as-sum"><div><dt>${esc(s('fee'))}</dt><dd>${p.deliveryFee ? esc(money(p.deliveryFee)) : esc(s('free'))}</dd></div><div class="t"><dt>${esc(s('total'))}</dt><dd>${esc(money(p.total))}</dd></div><div><dt>${esc(s('delivery'))}</dt><dd>${esc(new Date(p.deliveryDate + 'T00:00:00').toLocaleDateString(L === 'en' ? 'en-IN' : 'hi-IN', { weekday: 'short', day: 'numeric', month: 'short' }))}</dd></div></dl>`}`;
    } else {
      inner = `<p class="as-title">${esc(p.problem)}${p.vehicle ? ` <small>· ${esc(p.vehicle)}</small>` : ''}</p>
        <dl class="as-sum"><div><dt>${esc(s('where'))}</dt><dd>${esc(p.where === 'gps' ? s('gps') : p.where)}</dd></div>${p.nearby ? `<div><dt>${ic('wrench', 16)}</dt><dd>${esc(p.nearby.online ? s('near', p.nearby.online) + (p.nearby.nearestEta ? ` · ~${p.nearby.nearestEta} min` : '') : s('noneNear'))}</dd></div>` : ''}</dl>
        ${p.sos ? `<p class="as-warn-line">${esc(s('sos'))}</p>` : ''}<p class="muted">${esc(s('phoneNote'))}</p>`;
    }
    el.innerHTML = `<p class="as-cf-h">${ic(p.kind === 'order' ? 'box' : 'wrench', 20)}<b>${esc(head)}</b></p>${inner}
      <div class="as-row"><button type="button" class="btn as-yes">${esc(approveLabel(p))}</button><button type="button" class="btn ghost as-no">${esc(s(p.kind === 'order' ? 'declineOrder' : 'declineMech'))}</button></div>`;
    body('#asNext').appendChild(el);
    st.pending.set(d.id, { el, tool: d.tool });
    $('.as-yes', el).onclick = () => decide(d.id, 'approve');
    $('.as-no', el).onclick = () => decide(d.id, 'reject');
    paintSections();
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function actionResult(d) {
    const { esc, ic, money } = A();
    const el = document.createElement('div'); el.className = 'as-done';
    const href = d.kind === 'job' ? '#/job/' + encodeURIComponent(d.id) : '#/orders';
    el.innerHTML = `${ic('check', 20)}<div><b>${esc(s(d.kind === 'job' ? 'doneJob' : 'doneOrder'))}</b><small>${esc(d.id)}${d.total_inr ? ' · ' + esc(money(d.total_inr)) : ''}</small></div><a class="btn small" href="${href}">${esc(s('open'))}</a>`;
    body('#asNext').appendChild(el); paintSections();
  }

  function rateRow() {
    const { esc, ic } = A();
    const box = $('#asRate'); if (!box || st.rated || box.childElementCount) return;
    box.hidden = false;
    box.innerHTML = `<span>${esc(s('helpful'))}</span><button type="button" class="btn ghost small" data-r="1">${ic('thumb', 18)}<span>${esc(s('yes'))}</span></button><button type="button" class="btn ghost small" data-r="0"><span class="down">${ic('thumb', 18)}</span><span>${esc(s('no'))}</span></button>`;
    $$('[data-r]', box).forEach((b) => { b.onclick = async () => { st.rated = true; box.innerHTML = `<span>${esc(s('thanks'))}</span>`; await A().api('/api/assistant/feedback', { threadId: st.threadId, helpful: b.dataset.r === '1' }); }; });
  }

  // ---------------------------------------------------------------- sources ----
  async function openSource(id) {
    const { esc, money, api } = A();
    const sheet = $('#asSrc'); const x = st.sources.get(id) || { title: id };
    $('#asSrcT').textContent = x.title; $('#asSrcB').innerHTML = `<p class="muted">${esc(x.note || '')}</p>`;
    sheet.hidden = false; $('#asSrcX').focus();
    const r = await api('/api/assistant/source/' + encodeURIComponent(id));
    if (!r.ok || !st) return;
    const d = r.data;
    if (d.link) { location.hash = d.link; return; }
    const L = A().S.lang === 'en' ? 'en' : 'hi';
    $('#asSrcB').innerHTML = `${d.note ? `<p class="as-src-note">${esc(d.note)}${/draft/i.test(d.note) ? ` · ${esc(s('draft'))}` : ''}</p>` : ''}
      ${d.text ? `<div class="as-src-text">${esc(d.text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').split('\n').map((l) => (/^\s*(\d+\.|-)\s/.test(l) ? `<p class="li">${l.replace(/^\s*-\s/, '• ')}</p>` : l.trim() ? `<p>${l}</p>` : '')).join('')}</div>` : ''}
      ${d.causes ? `<ol class="as-list">${d.causes.map((c) => `<li>${esc(L === 'hi' ? c.hi : c.en)}</li>`).join('')}</ol>` : ''}
      ${d.price ? `<p><b>${esc(typeof d.price === 'number' ? money(d.price) : money(d.price.total))}</b>${d.spec ? ` · ${esc(d.spec)}` : ''}${d.page ? ` · p.${esc(String(d.page))}` : ''}</p>` : ''}`;
  }
  function closeSource() { const el = $('#asSrc'); if (el) el.hidden = true; }

  // ---------------------------------------------------------------- restore ----
  async function restore() {
    const { S, api } = A();
    const last = window.GMPortal && window.GMPortal.lastLoc && window.GMPortal.lastLoc();
    const q = new URLSearchParams({ lang: S.lang, state: S.state || '', ...(st.jobId ? { jobId: st.jobId } : {}), ...(last ? { lat: last.lat, lng: last.lng } : {}) });
    const r = await api('/api/assistant/thread/' + encodeURIComponent(st.threadId) + '?' + q);
    if (!st) return;
    if (!r.ok) { sessionStorage.removeItem(KEY(st.jobId)); st.threadId = ''; return; }
    st.rated = !!r.data.rated;
    for (const it of r.data.items || []) {
      if (it.type === 'me') {
        $('#asQuick').innerHTML = ''; showOffers([]); // a later message answered the earlier question and its offers
        addTalk('me', it.text || it.attachments || '');
        if (it.attachments) addEvidence({ kinds: [/video/.test(it.attachments) ? 'video' : /recording/.test(it.attachments) ? 'audio' : 'photo'], label: '' });
      } else if (it.type === 'ai') addTalk('ai', it.text);
      else if (it.type === 'ask') askChips(it, st.talk[st.talk.length - 1]);
      else onEvent(it.type, it, { text: '' }, new Set(), true);
    }
    for (const p of r.data.pending || []) confirmCard(p);
    if (st.rated) { const b = $('#asRate'); if (b) b.hidden = true; }
    paintTalk(); paintSections();
  }

  window.GMAssistant = { page, leave: stopAll, confLevel, approveLabel };
})();
