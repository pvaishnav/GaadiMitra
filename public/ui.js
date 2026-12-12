/*
 * Gaadi Mitra — browser app.
 *
 * Voice in: the browser's Web Speech API (no keys). Voice out: the best voice on the device,
 * or an optional studio voice from the server. Everything spoken is also shown as text and
 * everything can be typed, so the app works without a microphone.
 *
 * Language rule: the app always replies in the language picked in the header (हिं / EN) and reads
 * back its own understanding, never the raw transcript.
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
      pill1: 'बोलकर काम', pill2: 'कोई साइन-अप नहीं', pill3: 'हिन्दी + English',
      driver: 'ड्राइवर', mechanic: 'मैकेनिक',
      roleDriverSub: 'दिक्कत बताएं, खर्च जानें, पार्ट मंगाएं',
      roleMechSub: 'पास के काम लें, लाइव लोकेशन, बिल और पेमेंट',
      sosTitle: 'गाड़ी रुक गई? मैकेनिक बुलाइए', sosSub: 'पास का मैकेनिक, लाइव लोकेशन के साथ', alsoFor: 'इनके लिए भी:', roleShop: 'पार्ट दुकान', roleRider: 'डिलीवरी', roleAdmin: 'एडमिन',
      how1: 'बोलिए', how1s: 'अपनी भाषा में दिक्कत बताइए',
      how2: 'जानिए', how2s: 'कारण, सुरक्षा और खर्च',
      how3: 'मंगाइए', how3s: 'सही पार्ट, उसी बातचीत में',
      change: 'बदलें', privacy: 'गोपनीयता',
      stepProblem: 'दिक्कत', stepVehicle: 'गाड़ी', stepResult: 'नतीजा', stepPart: 'पार्ट',
      stepVehicleAsk: 'गाड़ी चुनें', cancelFlow: 'रद्द करें',
      stepJob: 'काम', stepConfirm: 'पुष्टि', stepSaved: 'दर्ज',
      askProblem: 'गाड़ी में क्या दिक्कत है? माइक दबाकर बोलिए।',
      askProblemAgain: 'फिर से बताइए। जैसे: इंजन से खट-खट की आवाज़ आ रही है।',
      unknownSymptom: 'यह दिक्कत मुझे समझ नहीं आई।', askAi: (n) => `AI से जांच करवाएं? इसमें आपकी ${n} में से एक जांच लगेगी।`, aiThinking: 'AI देख रहा है…', aiQuota: 'इस महीने की मुफ़्त AI जांच खत्म। प्लान लेकर और जांच पाएं।', aiOff: 'अभी AI जांच उपलब्ध नहीं है। थोड़ा अलग तरह से बताइए।', aiNotVehicle: 'यह गाड़ी की दिक्कत नहीं लगी। गाड़ी की दिक्कत बताइए।', aiTag: 'AI अनुमान', aiNote: 'यह AI का अनुमान है, पक्का निदान नहीं। पार्ट और कीमत मैकेनिक से पक्की करवाइए।', aiLeft: (n) => `अब ${n} AI जांच बाकी`, seePlans: 'प्लान देखें',
      aiAsk: 'AI से पूछें', aiHomeTitle: 'AI जांच', aiHomeSub: 'बोलें, लिखें या इंजन की आवाज़ / वीडियो / फ़ोटो भेजें', aiTitle: 'गाड़ी की जांच',
      aiLedeCust: 'बोलिए, गाड़ी में क्या हुआ।',
      aiLedeMech: 'खराबी लिखिए या बोलिए, या आवाज़, वीडियो या फ़ोटो जोड़िए। AI जांचने के तरीके, ठीक करने के कदम और पार्ट बताएगा।',
      aiVehicle: 'गाड़ी (जैसे टाटा ऐस)', aiProblem: 'दिक्कत क्या है?', aiProblemPh: 'जैसे: ठंडे इंजन में खटखट की आवाज़', aiSpeak: 'बोलकर लिखें', aiListening: 'सुन रहे हैं…',
      aiAttach: 'आवाज़ / वीडियो / फ़ोटो जोड़ें', aiCamera: 'फ़ोटो / वीडियो लें', aiAttachHint: 'एक आवाज़ या वीडियो और 4 फ़ोटो तक भेज सकते हैं। आवाज़ और तस्वीरें सिर्फ़ संकेत हैं।',
      aiSubmit: 'जांच करें', aiPreparing: 'फ़ाइल तैयार हो रही है…', aiSending: 'भेज रहे हैं, AI देख रहा है…', aiNeedInput: 'दिक्कत बताइए या कोई फ़ाइल जोड़िए।',
      aiTooBig: 'फ़ाइल बहुत बड़ी है (25 MB तक)।', aiOneClip: 'एक ही आवाज़ या वीडियो जोड़ सकते हैं।', aiTooMany: '4 फ़ोटो तक जोड़ सकते हैं।', aiBadFile: 'यह फ़ाइल नहीं खुली। दूसरी फ़ाइल आज़माइए।',
      aiNoAudioTrack: 'वीडियो की आवाज़ नहीं पढ़ पाए, सिर्फ़ तस्वीरें भेजेंगे।', aiNoSpeech: 'आवाज़ साफ़ नहीं आई। बटन दबाकर फिर से बोलिए, या लिखकर बताइए।', aiServerBig: 'फ़ाइल बहुत बड़ी है, छोटी क्लिप भेजिए।', aiSlow: 'एक घंटे में बहुत जांचें हो गईं। थोड़ी देर बाद कोशिश करें।',
      aiKindAudio: 'आवाज़', aiKindVideo: 'वीडियो', aiKindPhoto: 'फ़ोटो', aiFrames: (n) => `${n} तस्वीरें`, aiSecs: (n) => `${n} सेकंड`, aiRemove: 'हटाएं',
      aiSafeLabel: 'गाड़ी चलाना', aiSafe_yes: 'चला सकते हैं', aiSafe_short_distance: 'धीरे, पास के गैराज तक ही', aiSafe_no: 'गाड़ी न चलाएं',
      aiUrgLabel: 'कब ठीक कराएं', aiUrg_now: 'अभी', aiUrg_today: 'आज ही', aiUrg_this_week: 'इस हफ़्ते', aiUrg_when_convenient: 'जब सुविधा हो',
      aiNextStep: 'अगला कदम', aiAdvice: 'अभी क्या करें', aiMediaNotes: 'आवाज़ / तस्वीरों से', aiHeard: 'रिकॉर्डिंग में सुना', aiChecks: 'पक्का करने के लिए जांचें', aiFix: 'ठीक करने के कदम', aiParts: 'पार्ट',
      aiTime: (a, b) => `समय: ${a}–${b} घंटे`, aiPitfalls: 'ध्यान रखें', aiBackJob: 'काम पर वापस', aiAgain: 'नई जांच', aiChatPh: 'अपना जवाब लिखें…', aiWait: 'एक मिनट, देख रहा हूँ।', aiSend: 'भेजें', aiChatFull: 'पक्का नहीं कह पाए। मैकेनिक से दिखवाइए, या नई जांच शुरू कीजिए।', aiBusy: 'अभी बहुत भीड़ है। थोड़ी देर बाद कोशिश करें।', aiActCall: 'मैकेनिक बुलाएँ', aiActJob: 'काम खोलें', aiMechMode: 'मैकेनिक के लिए तकनीकी जवाब', aiEstimate: 'खर्च का अंदाज़ा',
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
      danger: 'गाड़ी को तुरंत किसी सुरक्षित जगह रोक दीजिए।', dangerTitle: 'रुकिए', dangerDo1: 'गाड़ी तुरंत किसी सुरक्षित जगह रोक दीजिए।', dangerDo2: 'इंजन बंद कीजिए। गाड़ी मत चलाइए।', dangerCall: 'मैकेनिक को यहाँ बुलाएं', dangerWhy: 'क्यों? (वजह और खर्च)',
      aiSpeakBig: 'बोलिए', aiStill: 'अभी देख रहा हूँ…', aiTypeInstead: 'लिखकर बताइए', aiMediaOne: 'फ़ोटो / वीडियो / आवाज़ भेजें', aiLimits: '1 आवाज़ या वीडियो, 4 फ़ोटो तक',
      hazFire: 'गाड़ी से दूर हटिए। बीड़ी-सिगरेट या आग पास न लाइए।', hazBrake: 'हैज़र्ड लाइट जलाइए, पीछे चेतावनी तिकोन रखिए।', hazTyre: 'धीरे से किनारे लगाइए, हैज़र्ड लाइट जलाइए।', hazGeneric: 'हैज़र्ड लाइट जलाइए और सड़क से हटकर खड़े रहिए।',
      call112: '112 पर कॉल', call101: '101 फ़ायर', moreDetails: 'और जानकारी (पार्ट और गैराज)', aiDown: 'AI अभी बंद है। मैकेनिक बुलाइए या थोड़ी देर बाद कोशिश कीजिए।', aiSignNote: 'पहली बार आपका फ़ोन नंबर चाहिए होगा।',
      aiYou: 'आप', aiBot: 'गाड़ी मित्र', aiIntro: 'गाड़ी में क्या हुआ? बड़ा बटन दबाकर बोलिए।', aiSeconds: (n) => `${n} सेकंड…`, aiConfirmSaid: 'यही कहा? ठीक हो तो भेजें दबाइए।',
      fbYes: 'मदद मिली', fbNo: 'मदद नहीं मिली', signStop: 'रुकिए', signWarn: 'सावधान', signOk: 'ठीक है', aiTryThese: 'या इनमें से चुनें', aiReplay: 'फिर से सुनें', aiCancel: 'रद्द करें', aiTooLong: 'जवाब आने में बहुत देर हो रही है। मैकेनिक बुलाइए या फिर से कोशिश कीजिए।',
      lightGreen: 'गाड़ी चलाना ठीक है।', lightAmber: 'जल्दी किसी गैराज में दिखाइए।', lightRed: 'गाड़ी तुरंत रोकिए।',
      verdictGreen: 'चलाना ठीक है', verdictAmber: 'जल्दी गैराज में दिखाएं', verdictRed: 'तुरंत रुकिए',
      causes: 'संभावित कारण और खर्च', causesSay: 'संभावित कारण हैं:',
      mostLikely: 'सबसे संभावित',
      estLabel: 'अंदाज़न खर्च (पार्ट + मज़दूरी)',
      estSub: (x) => `सबसे संभावित कारण: ${x}`,
      estParts: (n) => `इसमें लगभग ${n} का पार्ट शामिल है`,
      estNote: 'रायपुर की आम कीमतें। असली खर्च गैराज और पार्ट की कंपनी पर निर्भर करता है।', estNoteList: 'पार्ट की कीमत हमारी सूची से (छूट और GST सहित) + मज़दूरी का अनुमान।', listTag: 'सूची कीमत',
      noPrice: 'इस हालत में मरम्मत नहीं, मदद बुलाइए और गाड़ी बंद रखिए।',
      costSay: (a, b) => `सबसे संभावित कारण पर अंदाज़न खर्च ${a} से ${b} रुपये।`,
      garages: 'पास के भरोसेमंद गैराज', garagesSoon: 'इस शहर के गैराज जल्द जुड़ेंगे।',
      getMechanic: 'मैकेनिक बुलाएं', loginNeeded: 'आगे बढ़ने के लिए पहले लॉग इन कीजिए।',
      dispatching: 'मैकेनिक बुला रहा हूँ…', dispatchAsk: 'क्या मैं मैकेनिक बुलाऊँ? आपकी लाइव लोकेशन भेजी जाएगी।',
      dispatchSent: 'मैकेनिक बुला लिया गया है। लाइव ट्रैकिंग खोल रहा हूँ।', dispatchFailed: 'मैकेनिक बुलाया नहीं जा सका। फॉर्म खोल रहा हूँ।',
      dispatchNoLoc: 'लोकेशन नहीं मिली। फॉर्म में खुद लोकेशन साझा कीजिए।', activeJob: 'आपका मैकेनिक पहले से बुला हुआ है। उसी की ट्रैकिंग खोल रहा हूँ।',
      needLoc: 'कृपया लोकेशन की अनुमति दीजिए।', nearGarages: 'पास के गैराज', garagesFinding: 'आस-पास के गैराज ढूँढ रहा हूँ…',
      garagesSay: (n) => `${n} गैराज या पार्ट्स की दुकानें मिलीं।`, garagesNone: 'इतनी दूरी में कोई गैराज नहीं मिला।',
      garagesTop: (list) => `सबसे पास में: ${list}।`, garagesOpenAsk: 'पूरी सूची और नक्शा खोलूँ?',
      typeShop: 'पार्ट्स दुकान', typeGarage: 'गैराज',
      catTitle: (v) => (v ? `कैटलॉग में ${v} के लिए पार्ट` : 'कैटलॉग के यूनिवर्सल पार्ट'),
      catNote: 'CI कैटलॉग 2025, सूची कीमत 1 अक्टूबर 2026 की। GST अलग से।', inclGst: 'GST सहित', off: (p) => `${p}% छूट`, plusGst: '+ GST', payable: 'कुल देय',
      fitExact: 'इस गाड़ी के लिए', fitRelated: 'मिलते मॉडल का, जांच लें', fitUniversal: 'यूनिवर्सल',
      pickCatalogue: 'कैटलॉग में ये पार्ट मिले। सही वाला चुनिए।',
      catOrderRead: (veh, part, code, qty, when, total) => `${veh ? veh + ' के लिए ' : ''}${part}, कोड ${code}, ${qty} नग, डिलीवरी ${when}। ${total ? `छूट के बाद कुल ${total} रुपये, GST मिलाकर।` : 'कीमत दुकानें बताएंगी।'} ऑर्डर करें?`,
      catOrderDone: (digits, priced) => `ऑर्डर दर्ज हो गया। ऑर्डर नंबर ${digits}। ${priced ? 'वेयरहाउस पुष्टि करके भेजेगा।' : 'पास की दुकानें कीमत भेजेंगी, आप चुन लीजिए।'}`,
      code: 'कोड', pack: 'पैक', fitsLabel: 'फ़िट', price: 'कीमत', pricePending: 'दुकानें कीमत बताएंगी',
      fbAsk: 'क्या यह मददगार था?', fbThanks: 'धन्यवाद! इससे हम और बेहतर बनेंगे।',
      orderBtn: 'पार्ट मंगाएं', newIssue: 'नई दिक्कत',
      askOrder: 'कौन सा पार्ट चाहिए? बोलिए, जैसे: टाटा एस के लिए क्लच प्लेट, कल तक चाहिए।',
      pickPart: 'कौन सा पार्ट? नीचे से चुनिए।',
      noPart: 'यह पार्ट नहीं मिला। नाम फिर से बताइए।',
      orderRead: (veh, part, qty, total, when) => `${veh ? veh + ' के लिए ' : ''}${part}, ${qty} नग, कुल ${total} रुपये, डिलीवरी ${when}। ऑर्डर करें?`,
      today: 'आज', tomorrow: 'कल तक', dayafter: 'परसों तक',
      orderDone: (digits) => `ऑर्डर हो गया। ऑर्डर नंबर ${digits}।`,
      addMore: 'एक और पार्ट जोड़ें', placeCart: (n) => `${n} पार्ट का ऑर्डर करें`, cartNow: (n, total) => `कार्ट में ${n} पार्ट हैं, कुल ${total} रुपये। और जोड़ना है या ऑर्डर करें?`,
      cartSplit: (names) => `${names} किसी एक दुकान के पास बाकी पार्ट के साथ नहीं है। इसे हटाकर बाकी का ऑर्डर कर दूँ?`, cartMin: (min) => `कम से कम ${min} रुपये का ऑर्डर होना चाहिए। एक और पार्ट जोड़ें।`,
      orderCancelled: 'ठीक है, ऑर्डर नहीं किया।',
      soon: 'आपके शहर में पार्ट ऑर्डर जल्द शुरू होगा। शुरू होने पर खबर दें?',
      privacyNote: 'आपका नंबर सिर्फ़ सेवा शुरू होने की सूचना के लिए रखा जाएगा, और आप कभी भी हटवा सकते हैं।',
      askPhone: 'अपना फ़ोन नंबर बोलिए।', phoneRead: (d) => `नंबर ${d}। सही है?`,
      phoneBad: 'दस अंक नहीं मिले। फिर से बोलिए।', waitDone: 'ठीक है, सेवा शुरू होते ही बताएंगे।',
      askJob: 'काम बोलिए, जैसे: रमेश की टाटा एस, क्लच प्लेट बदली, दो हज़ार।',
      askJobAgain: 'ठीक है। सही बात फिर से बोलिए।',
      askAmount: 'कितने रुपये लिए?', askOwner: 'किसकी गाड़ी है?', askWork: 'क्या काम किया?',
      jobRead: (o, v, w, a) => `${o} की ${v}, ${w}, ${a} रुपये। सही है?`,
      jobSaved: 'काम दर्ज हो गया।', askReminder: 'तीन महीने बाद सर्विस का रिमाइंडर लगा दूँ?', reminderSet: 'रिमाइंडर लग गया।',
      billReady: 'बिल तैयार है', nextJob: 'अगला काम', history: 'इस गाड़ी का इतिहास', shareBill: 'WhatsApp पर बिल भेजें',
      bill: (o, v, w, a) => `गाड़ी मित्र: बिल\nग्राहक: ${o}\nगाड़ी: ${v}\nकाम: ${w}\nरकम: ₹${a}`,
      owner: 'मालिक', vehicle: 'गाड़ी', work: 'काम', amount: 'रकम', part: 'पार्ट', qty: 'संख्या', total: 'कुल', delivery: 'डिलीवरी',
      orderNo: 'ऑर्डर नंबर', missing: 'सुना नहीं', waitlisted: 'वेटिंग लिस्ट में जुड़ गए',
      tapMic: 'बोलने के लिए माइक दबाइए', listening: 'सुन रहा हूँ…', speaking: 'बोल रहा हूँ…', thinking: 'समझ रहा हूँ…',
      sttUse: (p) => `${p} से सुनें (बेहतर पहचान)`, sttChain: (c) => `आवाज़ पहचान: ${c}`,
      typeHint: 'यहाँ लिखकर बताइए',
      noVoice: 'इस ब्राउज़र में आवाज़ पहचान नहीं है। Chrome या Edge इस्तेमाल करें, या नीचे लिखकर बताएं।',
      insecure: 'माइक के लिए localhost या https चाहिए। अभी आप लिखकर बता सकते हैं।',
      micDenied: 'माइक की अनुमति नहीं मिली। ऊपर ताले के निशान पर दबाकर माइक चालू कीजिए, या लिखकर बताइए।',
      micProblem: 'माइक या नेटवर्क में दिक्कत है। माइक दबाइए या लिखकर बताइए।',
      noTts: 'हिंदी आवाज़ नहीं मिली। जवाब स्क्रीन पर पढ़िए, या सेटिंग देखिए।',
      netErr: 'नेटवर्क में दिक्कत है। फिर से कोशिश कीजिए।', netDownTitle: 'सर्वर से जुड़ नहीं पाए', netDownBody: 'इंटरनेट देखिए और नीचे का बटन दबाइए। नेटवर्क आते ही ऐप अपने-आप खुल जाएगा।', retry: 'फिर कोशिश करें',
      offline: 'इंटरनेट नहीं है। जवाब के लिए नेटवर्क चाहिए।',
      busy: 'अभी बहुत लोग इस्तेमाल कर रहे हैं। थोड़ी देर बाद कोशिश कीजिए।',
      settings: 'सेटिंग', langLbl: 'भाषा', stateLbl: 'राज्य', voiceGroup: 'आवाज़ और बोलना', voice: 'आवाज़', speed: 'बोलने की रफ़्तार', studio: 'स्टूडियो आवाज़ इस्तेमाल करें',
      testVoice: 'आवाज़ सुनिए', close: 'ठीक है', voiceIndian: 'भारतीय आवाज़ें (फ़ोन की)', voiceOther: 'दूसरी अंग्रेज़ी आवाज़ें', voiceStudioGroup: 'स्टूडियो आवाज़ें (भारतीय)', female: 'महिला', male: 'पुरुष', voiceNone: 'इस फ़ोन में आवाज़ नहीं है',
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
      pill1: 'Voice first', pill2: 'No sign-up', pill3: 'Hindi + English',
      driver: 'Driver', mechanic: 'Mechanic',
      roleDriverSub: 'Describe the problem, know the cost, order the part',
      roleMechSub: 'Take nearby jobs, live location, bills and payments',
      sosTitle: 'Vehicle stopped? Call a mechanic', sosSub: 'A nearby mechanic, with live location', alsoFor: 'Also for:', roleShop: 'Parts shop', roleRider: 'Delivery rider', roleAdmin: 'Admin',
      how1: 'Say it', how1s: 'Describe it in your own words',
      how2: 'Know it', how2s: 'Cause, safety and cost',
      how3: 'Get it', how3s: 'The right part, same conversation',
      change: 'Change', privacy: 'Privacy',
      stepProblem: 'Problem', stepVehicle: 'Vehicle', stepResult: 'Result', stepPart: 'Part',
      stepVehicleAsk: 'Pick your vehicle', cancelFlow: 'Cancel',
      stepJob: 'Job', stepConfirm: 'Confirm', stepSaved: 'Saved',
      askProblem: 'What is wrong with the vehicle? Tap the mic and speak.',
      askProblemAgain: 'Tell me again. For example: knocking noise from the engine.',
      unknownSymptom: "I couldn't understand this problem.", askAi: (n) => `Check this with AI? It uses one of your ${n} check-ups.`, aiThinking: 'AI is looking…', aiQuota: 'Your free AI check-ups for this month are used up. Get a plan for more.', aiOff: 'AI check-up is not available right now. Try describing it differently.', aiNotVehicle: 'That does not sound like a vehicle problem. Describe the problem with the vehicle.', aiTag: 'AI estimate', aiNote: 'This is an AI estimate, not a certain diagnosis. Confirm the part and price with a mechanic.', aiLeft: (n) => `${n} AI check-ups left`, seePlans: 'See plans',
      aiAsk: 'Ask AI', aiHomeTitle: 'AI check-up', aiHomeSub: 'Speak, type, or send the engine sound / a video / photos', aiTitle: 'Vehicle check',
      aiLedeCust: 'Say what happened to the vehicle.',
      aiLedeMech: 'Describe the fault, or attach a sound clip, a video or photos. The AI suggests checks to confirm it, repair steps and parts.',
      aiVehicle: 'Vehicle (e.g. Tata Ace)', aiProblem: 'What is the problem?', aiProblemPh: 'e.g. knocking from the engine when cold', aiSpeak: 'Dictate', aiListening: 'Listening…',
      aiAttach: 'Add sound / video / photo', aiCamera: 'Take photo / video', aiAttachHint: 'You can send one sound or video and up to 4 photos. Sounds and pictures are only hints.',
      aiSubmit: 'Check now', aiPreparing: 'Preparing the file…', aiSending: 'Uploading, the AI is looking…', aiNeedInput: 'Describe the problem or add a file.',
      aiTooBig: 'File too large (max 25 MB).', aiOneClip: 'Only one sound or video clip can be added.', aiTooMany: 'Up to 4 photos.', aiBadFile: 'Could not read this file. Try another one.',
      aiNoAudioTrack: "Couldn't read the video's sound; sending the pictures only.", aiNoSpeech: 'Could not hear that clearly. Tap the button and speak again, or type it.', aiServerBig: 'Upload too large: send a shorter clip.', aiSlow: 'Too many check-ups in the last hour. Try again later.',
      aiKindAudio: 'Sound', aiKindVideo: 'Video', aiKindPhoto: 'Photo', aiFrames: (n) => `${n} frames`, aiSecs: (n) => `${n} s`, aiRemove: 'Remove',
      aiSafeLabel: 'Driving', aiSafe_yes: 'OK to drive', aiSafe_short_distance: 'Slowly, to a nearby garage only', aiSafe_no: 'Do not drive',
      aiUrgLabel: 'Fix by', aiUrg_now: 'Now', aiUrg_today: 'Today', aiUrg_this_week: 'This week', aiUrg_when_convenient: 'When convenient',
      aiNextStep: 'Next step', aiAdvice: 'What to do now', aiMediaNotes: 'From the sound / pictures', aiHeard: 'Heard in the recording', aiChecks: 'Checks to confirm', aiFix: 'Fix steps', aiParts: 'Parts',
      aiTime: (a, b) => `Time: ${a}–${b} h`, aiPitfalls: 'Watch out for', aiBackJob: 'Back to job', aiAgain: 'New check', aiChatPh: 'Type your answer…', aiWait: 'One moment, let me check.', aiSend: 'Send', aiChatFull: 'I could not say for sure. Have a mechanic look at it, or start a new check.', aiBusy: 'Very busy right now. Please try again in a little while.', aiActCall: 'Call a mechanic', aiActJob: 'Open job', aiMechMode: 'Technical answer for mechanics', aiEstimate: 'Cost estimate',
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
      danger: 'Stop the vehicle in a safe place right now.', dangerTitle: 'Stop', dangerDo1: 'Stop the vehicle in a safe place right now.', dangerDo2: 'Switch off the engine. Do not drive.', dangerCall: 'Call a mechanic to me', dangerWhy: 'Why? (causes and cost)',
      aiSpeakBig: 'Speak', aiStill: 'Still checking…', aiTypeInstead: 'Type instead', aiMediaOne: 'Send photo / video / sound', aiLimits: '1 sound or video, up to 4 photos',
      hazFire: 'Move away from the vehicle. Keep cigarettes and flames away.', hazBrake: 'Turn on the hazard lights and put the warning triangle behind.', hazTyre: 'Pull over slowly and turn on the hazard lights.', hazGeneric: 'Turn on the hazard lights and stand off the road.',
      call112: 'Call 112', call101: '101 Fire', moreDetails: 'More (parts and garages)', aiDown: 'AI is down right now. Call a mechanic or try again in a little while.', aiSignNote: 'The first time, your phone number is needed.',
      aiYou: 'You', aiBot: 'Gaadi Mitra', aiIntro: 'What happened to the vehicle? Tap the big button and speak.', aiSeconds: (n) => `${n} s…`, aiConfirmSaid: 'Is that what you said? Tap Send if it is right.',
      fbYes: 'Helpful', fbNo: 'Not helpful', signStop: 'Stop', signWarn: 'Warning', signOk: 'OK', aiTryThese: 'Or pick one', aiReplay: 'Play again', aiCancel: 'Cancel', aiTooLong: 'This is taking too long. Call a mechanic or try again.',
      lightGreen: 'It is fine to keep driving.', lightAmber: 'Get it checked at a garage soon.', lightRed: 'Stop the vehicle right now.',
      verdictGreen: 'Safe to drive', verdictAmber: 'Get it checked soon', verdictRed: 'Stop now',
      causes: 'Likely causes and cost', causesSay: 'The likely causes are:',
      mostLikely: 'Most likely',
      estLabel: 'Estimated cost (parts + labour)',
      estSub: (x) => `Most likely cause: ${x}`,
      estParts: (n) => `includes about ${n} of parts`,
      estNote: 'Typical prices in Raipur. The real cost depends on the garage and the part brand.', estNoteList: 'Parts at our list price (after discount, incl. GST) plus estimated labour.', listTag: 'List price',
      noPrice: 'Do not repair this yourself. Call for help and keep the vehicle switched off.',
      costSay: (a, b) => `For the most likely cause, the estimated cost is ${a} to ${b} rupees.`,
      garages: 'Trusted garages nearby', garagesSoon: 'Garages in this city are coming soon.',
      getMechanic: 'Call a mechanic', loginNeeded: 'Please sign in to continue.',
      dispatching: 'Calling a mechanic…', dispatchAsk: 'Shall I call a mechanic? Your live location will be shared.',
      dispatchSent: 'Mechanic requested. Opening live tracking.', dispatchFailed: 'Could not call a mechanic. Opening the form instead.',
      dispatchNoLoc: 'Could not find your location. Please share it in the form.', activeJob: 'You already have a mechanic on the way. Opening its tracking.',
      needLoc: 'Please allow location access.', nearGarages: 'Nearby garages', garagesFinding: 'Finding garages nearby…',
      garagesSay: (n) => `Found ${n} garages or part shops nearby.`, garagesNone: 'No garages found within this distance.',
      garagesTop: (list) => `Nearest: ${list}.`, garagesOpenAsk: 'Open the full list and map?',
      typeShop: 'Part shop', typeGarage: 'Garage',
      catTitle: (v) => (v ? `Catalogue parts for ${v}` : 'Universal catalogue parts'),
      catNote: 'From the CI catalogue 2025. List prices of 1 Oct 2026. GST is extra.', inclGst: 'incl. GST', off: (p) => `${p}% off`, plusGst: '+ GST', payable: 'Payable',
      fitExact: 'Made for this vehicle', fitRelated: 'Listed for a related model, check', fitUniversal: 'Universal',
      pickCatalogue: 'I found these in the catalogue. Pick the right one.',
      catOrderRead: (veh, part, code, qty, when, total) => `${part}${veh ? ' for ' + veh : ''}, code ${code}, quantity ${qty}, delivery ${when}. ${total ? `After the discount, ${total} rupees including GST.` : 'Nearby stores will quote a price.'} Place the order?`,
      catOrderDone: (digits, priced) => `Order recorded. Order number ${digits}. ${priced ? 'The warehouse will confirm and dispatch it.' : 'Nearby stores will send prices for you to choose.'}`,
      code: 'Code', pack: 'Pack', fitsLabel: 'Fits', price: 'Price', pricePending: 'Stores will quote',
      fbAsk: 'Was this helpful?', fbThanks: 'Thank you! This helps us improve.',
      orderBtn: 'Order a part', newIssue: 'New problem',
      askOrder: 'Which part do you need? Say, for example: clutch plate for Tata Ace, needed by tomorrow.',
      pickPart: 'Which part? Pick one below.',
      noPart: "I couldn't find that part. Say the name again.",
      orderRead: (veh, part, qty, total, when) => `${part}${veh ? ' for ' + veh : ''}, quantity ${qty}, total ${total} rupees, delivery ${when}. Place the order?`,
      today: 'today', tomorrow: 'by tomorrow', dayafter: 'by day after tomorrow',
      orderDone: (digits) => `Order placed. Your order number is ${digits}.`,
      addMore: 'Add another part', placeCart: (n) => `Order ${n} parts`, cartNow: (n, total) => `Your cart has ${n} parts, ${total} rupees in all. Add more, or place the order?`,
      cartSplit: (names) => `No single store has ${names} along with the rest. Shall I remove it and order the others?`, cartMin: (min) => `The minimum order is ${min} rupees. Please add another part.`,
      orderCancelled: 'Okay, the order was not placed.',
      soon: 'Part ordering will start in your area soon. Should we tell you when it does?',
      privacyNote: 'Your number is only used to tell you when service starts, and you can ask us to delete it any time.',
      askPhone: 'Say your phone number.', phoneRead: (d) => `Number ${d}. Is that right?`,
      phoneBad: "I didn't get ten digits. Say it again.", waitDone: 'Okay, we will tell you when service starts.',
      askJob: 'Say the job, like: Ramesh, Tata Ace, replaced clutch plate, two thousand.',
      askJobAgain: 'Okay. Say the correct details again.',
      askAmount: 'How many rupees did you charge?', askOwner: 'Whose vehicle is it?', askWork: 'What work did you do?',
      jobRead: (o, v, w, a) => `${o}, ${v}, ${w}, ${a} rupees. Is that right?`,
      jobSaved: 'Job saved.', askReminder: 'Set a service reminder for three months from now?', reminderSet: 'Reminder set.',
      billReady: 'Bill is ready', nextJob: 'Next job', history: 'Service history of this vehicle', shareBill: 'Send bill on WhatsApp',
      bill: (o, v, w, a) => `Gaadi Mitra: bill\nCustomer: ${o}\nVehicle: ${v}\nWork: ${w}\nAmount: ₹${a}`,
      owner: 'Owner', vehicle: 'Vehicle', work: 'Work', amount: 'Amount', part: 'Part', qty: 'Qty', total: 'Total', delivery: 'Delivery',
      orderNo: 'Order number', missing: 'not heard', waitlisted: 'Added to the waitlist',
      tapMic: 'Tap the mic to speak', listening: 'Listening…', speaking: 'Speaking…', thinking: 'Understanding…',
      sttUse: (p) => `Listen with ${p} (better recognition)`, sttChain: (c) => `Speech recognition: ${c}`,
      typeHint: 'Or type here',
      noVoice: 'Voice recognition is not available in this browser. Use Chrome or Edge, or type below.',
      insecure: 'The mic needs localhost or https. You can type instead for now.',
      micDenied: 'Mic permission was not given. Tap the lock icon at the top to allow the mic, or type instead.',
      micProblem: 'Mic or network problem. Tap the mic again or type.',
      noTts: 'No English voice found. Read the replies on screen, or check settings.',
      netErr: 'Network problem. Please try again.', netDownTitle: 'Could not reach the server', netDownBody: 'Check the internet and tap the button. The app opens by itself when the network is back.', retry: 'Try again',
      offline: 'You are offline. A network connection is needed for answers.',
      busy: 'Many people are using the app right now. Please try again shortly.',
      settings: 'Settings', langLbl: 'Language', stateLbl: 'State', voiceGroup: 'Voice and speech', voice: 'Voice', speed: 'Speaking speed', studio: 'Use studio voice',
      testVoice: 'Hear it', close: 'Done', voiceIndian: 'Indian voices (on this phone)', voiceOther: 'Other English voices', voiceStudioGroup: 'Studio voices (Indian)', female: 'female', male: 'male', voiceNone: 'No voice on this phone',
      testPhrase: 'Hello! I am Gaadi Mitra. Tell me, what is wrong with the vehicle?',
      hintNone: 'No voice found for this language on this device. Chrome and Edge usually have better voices.',
      hintUsing: (n) => `Voice in use: ${n}`,
      hintStudio: 'The studio voice is streamed from the server.',
    },
  };
  const STATE_HI = { Karnataka: 'कर्नाटक', Chhattisgarh: 'छत्तीसगढ़', 'Madhya Pradesh': 'मध्य प्रदेश', Odisha: 'ओडिशा', Jharkhand: 'झारखंड', 'Uttar Pradesh': 'उत्तर प्रदेश', Bihar: 'बिहार', Other: 'अन्य' };

  // --------------------------------------------------------------- state ----
  const store = {
    get(k) { try { return localStorage.getItem('gm_' + k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('gm_' + k, v); } catch (e) { /* private mode */ } },
  };
  const S = {
    lang: 'hi', state: null, cfg: null, epoch: 0, pending: null, autoListen: false, queued: null, bannerKey: '', offline: false,
    rate: parseFloat(store.get('rate')) || 0.95, studio: store.get('studio') !== '0', cloudStt: store.get('stt') !== '0',
    voicePref: { hi: store.get('voice_hi') || '', en: store.get('voice_en') || '' }, studioVoice: store.get('studio_voice') || '',
  };
  const NOVELTY = /^(bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|albert|fred|junior|ralph|kathy|grandma|grandpa|rocko)\b/i;
  const voiceBase = (n) => n.replace(/\s*\(.*\)\s*$/, '').replace(/^(microsoft|google)\s+/i, '').replace(/\s+(online|natural).*$/i, '').trim();
  const FEMALE = /^(lekha|veena|swara|neerja|kalpana|heera|aditi|kiyara|samantha|karen|moira|tessa|catherine|martha|flo|sandy|shelley|nicky|serena|kate|susan|zira|hazel|libby|sonia|natasha)\b/i;
  const MALE = /^(rishi|madhur|prabhat|hemant|ravi|daniel|arthur|gordon|aaron|eddy|reed|david|mark|george|ryan|thomas|oliver|lee)\b/i;
  const REGION = { 'en-gb': 'UK', 'en-us': 'US', 'en-au': 'Australia', 'en-ie': 'Ireland', 'en-za': 'South Africa', 'en-nz': 'New Zealand', 'en-ca': 'Canada' };
  const t = (key, ...a) => {
    const v = (T[S.lang] && T[S.lang][key] != null) ? T[S.lang][key] : T.hi[key];
    return typeof v === 'function' ? v(...a) : v;
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pick = (o) => (S.lang === 'en' ? o.en : o.hi);
  const stateName = (s) => (S.lang === 'hi' ? (STATE_HI[s] || s) : s);
  const money = (n) => '₹' + n.toLocaleString('en-IN');
  const vName = (name) => { const v = S.cfg && S.cfg.vehicles.find((x) => x.name === name); return v && S.lang === 'hi' ? v.hi : name; };
  const partOf = (id) => S.cfg.parts.find((p) => p.id === id);
  const titleCase = (x) => String(x || '').toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
  const fitLabel = (f) => ({ exact: t('fitExact'), related: t('fitRelated'), universal: t('fitUniversal') }[f] || '');
  const codeDigits = (c) => c.replace(/^CI-/, '').replace(/-/g, ' ').split('').join(' ').replace(/\s+/g, ' ');
  const catIcon = (name) => {
    const n = String(name).toUpperCase();
    if (/CABLE/.test(n)) return 'hose'; if (/SHOCK/.test(n)) return 'shock'; if (/CAP/.test(n)) return 'drop';
    if (/SWITCH|SENSOR|RELAY/.test(n)) return 'bolt'; if (/FILTER/.test(n)) return 'filter'; if (/BRAKE/.test(n)) return 'brake';
    if (/EXHAUST|SILENCER/.test(n)) return 'muffler'; if (/SPRING/.test(n)) return 'spring';
    if (/LAMP|LIGHT|BULB|INDICATOR|FLASHER/.test(n)) return 'light'; if (/HORN/.test(n)) return 'speaker'; if (/WIPER/.test(n)) return 'wiper';
    if (/MIRROR|ORVM/.test(n)) return 'mirror'; if (/WINDOW|W\.R/.test(n)) return 'window'; if (/HANDLE|LATCH|DOOR/.test(n)) return 'door'; if (/LOCK|KEY|IGNITION/.test(n)) return 'key';
    return 'box';
  };
  const catChip = (c) => ({ icon: catIcon(c.name), label: `${titleCase(c.name)} · ${c.code}`, cat: c });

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
      .replace(/[·|/×•–]/g, ', ')
      .replace(/\s+/g, ' ').trim();
  }

  /** AbortSignal.timeout needs Chrome 103 / Safari 16; many phones in the target audience are older. */
  const tsig = (ms) => {
    if (window.AbortSignal && AbortSignal.timeout) return AbortSignal.timeout(ms);
    if (!window.AbortController) return undefined;
    const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal;
  };
  // uploads and AI calls are slow on 2G and the server may still finish them: give them room, keep plain reads short
  const HEAVY = /^\/api\/(diagnose-ai|agent\/turn|kyc|stt)/;
  const apiTimeout = (path, body) => (HEAVY.test(path) ? 120000 : body ? 45000 : 20000);

  async function api(path, body) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      const pin = sessionStorage.getItem('gm_pin');
      if (pin) headers['x-admin-pin'] = pin;
      // an owner with several stores works in one at a time (stock, ledger); the server honours it only for stores they own
      const st = localStorage.getItem('gm_store');
      if (st && path.startsWith('/api/shop/')) headers['x-store'] = st;
      const r = await fetch(path, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined, signal: tsig(apiTimeout(path, body)) }); // a stalled connection ends in a retry, not a frozen screen
      const data = await r.json().catch(() => ({}));
      return { ok: r.ok, status: r.status, data };
    } catch (e) {
      return { ok: false, status: 0, data: { error: 'network' } };
    }
  }

  // --------------------------------------------------------------- icons ----
  // One consistent set of 24px line icons (no emoji, so they look the same on every phone).
  const P = {
    light: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    door: '<path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21"/><path d="M4 21h16M6 11h12"/><path d="M14.5 14h1.5"/>',
    window: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 11h16M12 11v9"/><path d="M8 7.5l3-1.5"/>',
    mirror: '<rect x="3.5" y="5" width="13" height="9" rx="3"/><path d="M16.5 9.5h2.5l1.5 4M10 14v5"/>',
    wiper: '<path d="M4 18a9.5 9.5 0 0 1 16 0"/><path d="M12 18L6.5 8.5"/><circle cx="12" cy="18" r="1.3"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16.5 6.5l2 2M14.5 8.5l1.5 1.5"/>',
    engine: '<path d="M4 10h2V8h3V6h6v2h2l2 2v2h1v4h-1v2h-3l-2 2H9l-2-2H5v-4H4z"/><path d="M10 12h4"/>',
    brake: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3.5V7M12 17v3.5M3.5 12H7M17 12h3.5"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
    thermo: '<path d="M10 14.2V5.5a2 2 0 0 1 4 0v8.7a4 4 0 1 1-4 0z"/><path d="M12 9v7"/>',
    smoke: '<path d="M7 18h10.2a3.8 3.8 0 0 0 .5-7.6A5.5 5.5 0 0 0 7.2 9.3 4.4 4.4 0 0 0 7 18z"/>',
    battery: '<rect x="2.5" y="8" width="16" height="9" rx="2"/><path d="M21 11v3M7 12.5h5M9.5 10v5"/>',
    shake: '<path d="M2.5 12l2.3-4 2.6 8 2.6-8 2.6 8 2.6-8 2.4 4h1.9"/>',
    spring: '<path d="M5 5h14M5 19h14M7 5l10 4.7L7 14.3 17 19"/>',
    truck: '<path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7z"/><circle cx="6.5" cy="17.5" r="2"/><circle cx="16.5" cy="17.5" r="2"/>',
    pickup: '<path d="M2.5 16v-6h8l2.2 3H21v3"/><path d="M10.5 10V7.5h3.8l2.5 3"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
    van: '<path d="M2.5 16V8h11l5 4.2V16"/><path d="M2.5 12.2h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
    auto: '<path d="M4 15V8a3 3 0 0 1 3-3h5.5l4 6H21v4"/><circle cx="7" cy="17" r="2"/><circle cx="18" cy="17" r="2"/>',
    filter: '<path d="M4 5h16l-6 7.2V19l-4 2v-8.8z"/>',
    drop: '<path d="M12 3.5s6 6.2 6 10.5a6 6 0 0 1-12 0c0-4.3 6-10.5 6-10.5z"/>',
    hose: '<path d="M4 6h5a3 3 0 0 1 3 3v6a3 3 0 0 0 3 3h5"/><path d="M3 4v4M21 16v4"/>',
    pump: '<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 4-5 6-3M14 12c4 0 5 4 3 6M12 14c0 4-4 5-6 3M10 12c-4 0-5-4-3-6"/>',
    muffler: '<rect x="5" y="8" width="14" height="8" rx="4"/><path d="M2 12h3M19 12h3M9 8v8M13 8v8"/>',
    shock: '<path d="M12 3v4M12 17v4"/><rect x="9" y="7" width="6" height="10" rx="1"/><path d="M9 10h6M9 14h6"/>',
    tyre: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6M3 12h6M15 12h6"/>',
    bearing: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    bolt: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
    box: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    pin: '<path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    speaker: '<path d="M4 10v4h4l5 4V6L8 10H4z"/><path d="M16.5 9a4 4 0 0 1 0 6"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    chev: '<path d="m9 5 7 7-7 7"/>',
    thumb: '<path d="M7 11v9H4v-9zM7 11l4-8c2 0 3 1.5 2.5 3.5L13 9h5.5a2 2 0 0 1 2 2.4l-1.2 6A2.5 2.5 0 0 1 16.8 19H7"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
    video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    share: '<path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.5l2-2.5M20 20v-5h-5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    phone: '<path d="M5 3.5h3.5l2 5-2.5 1.6a11.5 11.5 0 0 0 5.4 5.4l1.6-2.5 5 2V18a2.5 2.5 0 0 1-2.5 2.5A16.5 16.5 0 0 1 2.5 6 2.5 2.5 0 0 1 5 3.5z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    infinity: '<path d="M7 8a4 4 0 1 0 0 8c3 0 7-8 10-8a4 4 0 1 1 0 8c-3 0-7-8-10-8z"/>',
  };
  const ic = (name, size) => `<svg viewBox="0 0 24 24" width="${size || 22}" height="${size || 22}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.box}</svg>`;
  const STAR = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="m12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.2l-5.7 3.1 1.1-6.3L2.8 9.5l6.4-.9z"/></svg>';
  const AVATAR = '<svg viewBox="0 0 40 40" width="28" height="28" aria-hidden="true"><rect width="40" height="40" rx="11" fill="#0d6b43"/><rect x="3" y="3" width="34" height="34" rx="8" fill="none" stroke="#fff" stroke-width="1.5"/><g fill="#ffc21a"><rect x="9" y="16" width="3" height="8" rx="1.5"/><rect x="14.5" y="12" width="3" height="16" rx="1.5"/><rect x="20" y="9" width="3" height="22" rx="1.5"/><rect x="25.5" y="13" width="3" height="14" rx="1.5"/></g></svg>';
  const TRUCK_ART = '<svg class="hero-art" viewBox="0 0 320 110" width="320" height="110" aria-hidden="true"><rect x="0" y="100" width="320" height="10" fill="#07301f"/><path d="M0 105h320" stroke="#ffc21a" stroke-width="2" stroke-dasharray="16 14"/><rect x="22" y="26" width="150" height="66" rx="9" fill="#ffc21a"/><rect x="32" y="36" width="130" height="46" rx="6" fill="none" stroke="#0a3d2b" stroke-opacity=".28" stroke-width="3"/><path d="M180 44h44a10 10 0 0 1 8 4l22 28a10 10 0 0 1 2 6v10h-76z" fill="#ffffff"/><path d="M192 54h28l16 20h-44z" fill="#0f5a3e"/><rect x="236" y="82" width="22" height="6" rx="3" fill="#ffc21a"/><circle cx="62" cy="94" r="15" fill="#052a1b"/><circle cx="62" cy="94" r="6" fill="#dff1e7"/><circle cx="124" cy="94" r="15" fill="#052a1b"/><circle cx="124" cy="94" r="6" fill="#dff1e7"/><circle cx="214" cy="94" r="15" fill="#052a1b"/><circle cx="214" cy="94" r="6" fill="#dff1e7"/></svg>';

  /** Road-sign result badges: STOP octagon, warning triangle, "all clear" circle. */
  function signSvg(light) {
    if (light === 'red') {
      return '<svg class="sign" width="56" height="56" viewBox="0 0 64 64" role="img" aria-label="' + esc(t('signStop')) + '"><polygon points="19,2 45,2 62,19 62,45 45,62 19,62 2,45 2,19" fill="#fff"/><polygon points="20,6 44,6 58,20 58,44 44,58 20,58 6,44 6,20" fill="#d42b2b"/><text x="32" y="38" text-anchor="middle" font-family="Poppins,Arial,sans-serif" font-weight="700" font-size="15" fill="#fff">STOP</text></svg>';
    }
    if (light === 'amber') {
      return '<svg class="sign" width="56" height="56" viewBox="0 0 64 64" role="img" aria-label="' + esc(t('signWarn')) + '"><path d="M32 5 61 57H3Z" fill="#ffc21a" stroke="#3a2a00" stroke-width="5" stroke-linejoin="round"/><rect x="29.5" y="23" width="5" height="19" rx="2.5" fill="#3a2a00"/><circle cx="32" cy="48" r="3.2" fill="#3a2a00"/></svg>';
    }
    return '<svg class="sign" width="56" height="56" viewBox="0 0 64 64" role="img" aria-label="' + esc(t('signOk')) + '"><circle cx="32" cy="32" r="29" fill="#fff"/><circle cx="32" cy="32" r="25" fill="#17824f"/><path d="m19 33 9 9 17-19" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  // ------------------------------------------------------- audio helpers ----
  const STT_NAMES = { wispr: 'Wispr Flow', openai: 'OpenAI', gemini: 'Gemini', browser: 'Browser', device: 'Phone' };
  function concatPcm(chunks, total) {
    const out = new Float32Array(total); let o = 0;
    chunks.forEach((c) => { out.set(c, o); o += c.length; });
    return out;
  }
  /** Average-downsample to 16 kHz when the browser would not record at that rate itself. */
  function downsample(buf, from, to) {
    if (from === to) return buf;
    const ratio = from / to; const n = Math.floor(buf.length / ratio); const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i * ratio); const b = Math.min(buf.length, Math.floor((i + 1) * ratio));
      let sum = 0; for (let k = a; k < b; k++) sum += buf[k];
      out[i] = sum / Math.max(1, b - a);
    }
    return out;
  }
  /** 16-bit mono PCM WAV, base64 encoded: the format Wispr Flow expects. */
  function wavBase64(pcm, rate) {
    const n = pcm.length; const buf = new ArrayBuffer(44 + n * 2); const v = new DataView(buf);
    const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const x = Math.max(-1, Math.min(1, pcm[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
    const bytes = new Uint8Array(buf); let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  // --------------------------------------------------------------- voice ----
  const STOPPED = new Error('stopped');
  const Voice = {
    SR: window.SpeechRecognition || window.webkitSpeechRecognition,
    voices: [], rec: null, stream: null, ctx: null, raf: 0, maxLevel: 0, metering: false, meterOn: false, meterOff: false,
    token: 0, stopAudio: null, cache: new Map(), studioFails: 0, studioPauseUntil: 0, ttsDead: 0,
    cloudFails: 0, cloudPauseUntil: 0, recCtl: null, lastProvider: null,
    canRecord() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext)); },
    /** Speech goes to the server (Wispr Flow first) when it is configured and working. */
    useCloud() {
      if (!S.cfg || !S.cfg.stt || !S.cloudStt || !this.canRecord()) return false;
      return !this.SR || Date.now() > this.cloudPauseUntil; // without browser recognition, always retry the server
    },
    native() { return window.GMNative && window.GMNative.isNative ? window.GMNative : null; },
    get supported() { return !!this.SR || !!(S.cfg && S.cfg.stt && this.canRecord()) || !!(this.native() && this.native().canListen()); },
    /** Chain shown in settings, for example "Wispr Flow → OpenAI → Browser". */
    chain() { return [...((S.cfg && S.cfg.stt && S.cloudStt) ? S.cfg.stt.providers : []), ...(this.SR ? ['browser'] : []), ...(this.native() && this.native().canListen() ? ['device'] : [])].map((p) => STT_NAMES[p] || p).join(' → '); },

    listen(lang) {
      if (this.useCloud()) return this.listenCloud(lang);
      if (this.SR) return this.listenBrowser(lang);
      const n = this.native();
      if (n && n.canListen()) { ui.mic(true); return n.listen(lang).finally(() => ui.mic(false)); } // the phone's own recogniser
      return Promise.resolve({ error: 'unsupported' });
    },

    /** Record one utterance, send it to /api/stt (Wispr Flow, then fallbacks), return the text. */
    async listenCloud(lang) {
      const rec = await this.record();
      if (rec.error) return rec;
      if (!rec.spoke) return { error: 'no-speech', maxLevel: rec.maxLevel };
      ui.status(t('thinking'));
      let r = null;
      try {
        r = await fetch('/api/stt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio: wavBase64(rec.pcm, rec.rate), lang }), signal: tsig(60000) });
      } catch (e) { r = null; }
      if (r && r.ok) {
        const j = await r.json();
        this.cloudFails = 0; this.lastProvider = j.provider;
        return j.text ? { text: j.text, confidence: 0.9, provider: j.provider, maxLevel: rec.maxLevel } : { error: 'no-speech', maxLevel: rec.maxLevel };
      }
      if (r && r.status === 501) S.cfg.stt = null; // the server has no speech provider: use the browser from now on
      else if (++this.cloudFails >= 2) this.cloudPauseUntil = Date.now() + 120000; // keeps failing: browser for 2 minutes
      // ask again; the next attempt uses the browser's recognition if the server is paused
      if (!r) this.cloudPauseUntil = Date.now() + 120000; // no answer at all (offline or stalled): the next try uses the browser's recognition straight away
      return { error: 'no-speech', maxLevel: rec.maxLevel };
    },

    /**
     * Record from the microphone until the person stops talking (about 1 second of silence),
     * with an 8 s limit if nobody speaks and 15 s overall. Silence before and after is trimmed.
     */
    record() {
      return new Promise(async (resolve) => {
        let stream = null; let ctx = null; let node = null; let done = false; let timer = null;
        const chunks = []; let total = 0;
        const finish = (res) => {
          if (done) return; done = true; clearInterval(timer);
          try { if (node) node.disconnect(); } catch (e) { /* ignore */ }
          if (stream) stream.getTracks().forEach((x) => x.stop());
          if (ctx) ctx.close().catch(() => {});
          this.recCtl = null; ui.mic(false); const m = $('#mic'); if (m) m.classList.remove('metered');
          document.documentElement.style.setProperty('--level', '0');
          resolve(res);
        };
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        } catch (e) { return resolve({ error: e && e.name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture' }); }
        const AC = window.AudioContext || window.webkitAudioContext;
        try { ctx = new AC({ sampleRate: 16000 }); } catch (e) { ctx = new AC(); }
        const rate = ctx.sampleRate;
        const src = ctx.createMediaStreamSource(stream);
        const mute = ctx.createGain(); mute.gain.value = 0; mute.connect(ctx.destination);
        let floorSum = 0; let floorN = 0; let spoke = false; let firstSpeech = 0; let lastSpeech = 0; let maxLevel = 0;
        const started = Date.now();
        const onChunk = (f) => {
          if (done) return;
          chunks.push(f); total += f.length;
          let sum = 0; for (let i = 0; i < f.length; i++) sum += f[i] * f[i];
          const rms = Math.sqrt(sum / f.length);
          const lvl = Math.min(1, rms * 4); maxLevel = Math.max(maxLevel, lvl);
          document.documentElement.style.setProperty('--level', lvl.toFixed(2));
          const ms = (total / rate) * 1000;
          if (ms < 300) { floorSum += rms; floorN++; return; } // learn the background noise first
          const thr = Math.max(0.015, Math.min(0.06, (floorN ? floorSum / floorN : 0.005) * 3));
          if (rms > thr) { if (!spoke) { spoke = true; firstSpeech = total - f.length; } lastSpeech = ms; }
        };
        if (ctx.audioWorklet && window.AudioWorkletNode) {
          try { await ctx.audioWorklet.addModule('pcm-worklet.js'); node = new AudioWorkletNode(ctx, 'pcm-tap'); node.port.onmessage = (e) => onChunk(e.data); } catch (e) { node = null; }
        }
        if (!node) { node = ctx.createScriptProcessor(4096, 1, 1); node.onaudioprocess = (e) => onChunk(new Float32Array(e.inputBuffer.getChannelData(0))); }
        src.connect(node); node.connect(mute);
        if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) { /* ignore */ } }
        ui.mic(true); const m = $('#mic'); if (m) m.classList.add('metered');
        const end = (keep) => {
          if (!keep) return finish({ error: 'aborted' });
          const pcm = concatPcm(chunks, total);
          const a = spoke ? Math.max(0, firstSpeech - Math.floor(rate * 0.3)) : 0;
          const b = spoke ? Math.min(total, Math.floor((lastSpeech / 1000 + 0.4) * rate)) : total;
          finish({ pcm: downsample(pcm.subarray(a, b), rate, 16000), rate: 16000, spoke, maxLevel });
        };
        this.recCtl = { finish: () => end(true), abort: () => end(false) };
        timer = setInterval(() => {
          const ms = (total / rate) * 1000; const el = Date.now() - started;
          if (spoke && ms - lastSpeech > 1100) end(true);
          else if (!spoke && el > 8000) end(true);
          else if (el > 15000) end(true);
        }, 100);
      });
    },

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
      if (NOVELTY.test(n)) return -1; // sound effects and joke voices, not for talking to people
      return s;
    },
    /** Best first, one entry per voice: some browsers list the same voice twice. */
    voicesFor(lang) {
      const seen = new Set();
      return this.voices.map((v) => ({ v, s: this.score(v, lang) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s).map((x) => x.v)
        .filter((v) => { const k = voiceBase(v.name).toLowerCase() + '|' + v.lang.toLowerCase().replace('_', '-'); if (seen.has(k)) return false; seen.add(k); return true; });
    },
    chosenVoice(lang) {
      const list = this.voicesFor(lang);
      const want = S.voicePref[lang];
      return (want && list.find((v) => v.name === want)) || list[0] || null;
    },

    studioVoices() { return (S.cfg && S.cfg.tts && S.cfg.tts.voices) || []; },
    studioVoice() { const l = this.studioVoices(); return l.find((v) => v.id === S.studioVoice) || l[0] || null; },

    async speak(text, lang) {
      const clean = speakable(text);
      if (!clean) return;
      if (S.studio && S.cfg && S.cfg.tts && !(this.studioPauseUntil > Date.now())) {
        try { await this.speakStudio(clean, lang); this.studioFails = 0; return; } catch (e) {
          if (e === STOPPED) return;
          // One blip only costs this line (it is spoken by the phone's voice). Three in a row: pause the studio voice for a minute, then try again.
          if (++this.studioFails >= 3) { this.studioPauseUntil = Date.now() + 60000; this.studioFails = 0; }
        }
      }
      const n = this.native();
      if (n && n.canSpeak()) { const token = ++this.token; await n.speak(clean, lang, S.rate); if (token !== this.token) return; return; }
      await this.speakBrowser(clean, lang);
    },

    /**
     * Browser voice, spoken sentence by sentence with small pauses so it sounds less robotic.
     * If the device has no working voice (speech never starts), the app stops waiting for it,
     * so the conversation keeps moving and the text on screen does the talking.
     */
    speakBrowser(text, lang) {
      return new Promise((resolve) => {
        if (!('speechSynthesis' in window) || this.ttsDead >= 2) return resolve();
        if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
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
          let done = false; let started = false;
          const fin = () => { if (done) return; done = true; clearTimeout(tm); clearTimeout(startWatch); setTimeout(next, i < parts.length ? 140 : 0); };
          // speech should begin within a few seconds; if not, this device has no usable voice
          const startWatch = setTimeout(() => {
            if (started) return;
            this.ttsDead++; speechSynthesis.cancel();
            if (this.ttsDead >= 2) { S.bannerKey = 'noTts'; ui.banner(); } // no usable voice on this device: say so once, then stop waiting
            fin();
          }, 2500);
          const tm = setTimeout(fin, Math.max(3000, u.text.length * 120)); // some browsers never fire onend
          u.onstart = () => { started = true; this.ttsDead = 0; clearTimeout(startWatch); };
          u.onend = fin; u.onerror = fin;
          setTimeout(() => speechSynthesis.speak(u), 40); // Chrome can drop a speak() issued right after cancel()
        };
        next();
      });
    },

    /** Optional neural voice from /api/tts, cached so repeated lines cost nothing. */
    /** Audio URL for one chunk: cached, and shared with a fetch already on the way (a warm-up or the next chunk). */
    studioUrl(chunk, lang) {
      const sv = this.studioVoice();
      const key = lang + '|' + (sv ? sv.id : '') + '|' + chunk.trim();
      if (this.cache.has(key)) return Promise.resolve(this.cache.get(key));
      this.ttsInflight = this.ttsInflight || new Map();
      if (this.ttsInflight.has(key)) return this.ttsInflight.get(key);
      const p = fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: chunk.trim(), lang, voice: sv ? sv.id : undefined }), signal: tsig(8000) })
        .then(async (r) => { if (!r.ok) throw new Error('tts ' + r.status); const url = URL.createObjectURL(await r.blob()); this.cache.set(key, url); return url; })
        .finally(() => this.ttsInflight.delete(key));
      this.ttsInflight.set(key, p);
      return p;
    },
    /** Fetch lines that must play at once (the stop-now warning) before they are needed. */
    warmStudio(lines) {
      if (!(S.studio && S.cfg && S.cfg.tts)) return;
      lines.forEach(([text, lang]) => this.studioUrl(text, lang).catch(() => {}));
    },

    async speakStudio(text, lang) {
      const token = ++this.token;
      const pieces = text.match(/[^।.?!]+[।.?!]?\s*/g) || [text];
      // the first sentence alone, so it comes back (and starts playing) fast; the rest merged, fetched while it plays
      const chunks = [];
      pieces.forEach((p, i) => { if (i > 1 && (chunks[chunks.length - 1] + p).length < 300) chunks[chunks.length - 1] += p; else chunks.push(p); });
      let next = this.studioUrl(chunks[0], lang);
      for (let i = 0; i < chunks.length; i++) {
        if (token !== this.token) throw STOPPED;
        const url = await next;
        if (i + 1 < chunks.length) { next = this.studioUrl(chunks[i + 1], lang); next.catch(() => {}); } // no unhandled rejection if we stop first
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
      if (this.native()) this.native().stopSpeaking();
      if ('speechSynthesis' in window) speechSynthesis.cancel();
      if (this.stopAudio) { const f = this.stopAudio; this.stopAudio = null; f(); }
    },

    listenBrowser(lang) {
      return new Promise((resolve) => {
        if (!this.SR) return resolve({ error: 'unsupported' });
        const rec = new this.SR();
        this.rec = rec;
        rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'; // hi-IN copes with Hindi + English words in one sentence
        rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
        let final = null; let done = false; this.maxLevel = 0;
        let finish = (r) => { if (done) return; done = true; this.stopMeter(); this.rec = null; ui.mic(false); resolve(r); };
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
        // Chrome normally ends by itself; if it hangs, give up after 12 seconds instead of waiting forever
        const watchdog = setTimeout(() => { try { rec.abort(); } catch (e) { /* ignore */ } finish(final ? { ...final, maxLevel: lvl() } : { error: 'no-speech', maxLevel: lvl() }); }, 12000);
        const origFinish = finish;
        finish = (r) => { clearTimeout(watchdog); origFinish(r); };
        try { rec.start(); } catch (e) { finish({ error: 'start-failed' }); }
      });
    },
    stop() { if (this.recCtl) this.recCtl.abort(); if (this.native() && !this.SR) this.native().stopListening(); try { if (this.rec) this.rec.abort(); } catch (e) { /* already stopped */ } },
    /** The person tapped the mic while talking: stop now and use what was said. */
    finish() { if (this.recCtl) this.recCtl.finish(); else { try { if (this.rec) this.rec.stop(); } catch (e) { /* ignore */ } } },

    /** Live level meter on the mic button. Skipped on touch phones, where opening the mic twice can break recognition. */
    async startMeter() {
      if (this.meterOff || navigator.maxTouchPoints > 0 || this.recCtl) return;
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
        const m = $('#mic'); if (m) m.classList.add('metered');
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
    status(s) { const n = $('#status'); if (n) n.textContent = s || ''; },
    mic(on) { const m = $('#mic'); if (m) m.classList.toggle('listening', on); if (on) ui.status(t('listening')); },
    dock(show) { $('#dock').hidden = !show; document.body.classList.toggle('no-dock', !show); },
    chips(items, onPick) {
      const box = $('#chips');
      box.innerHTML = '';
      box.hidden = !items || !items.length;
      (items || []).forEach((it) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chip';
        b.innerHTML = `<span class="chip-ic">${ic(it.icon || 'box', 22)}</span><span>${esc(it.label)}</span>`;
        b.onclick = () => onPick(it);
        box.appendChild(b);
      });
    },
    confirm(show, onPick) {
      $('#confirmRow').hidden = !show;
      $('#yesBtn').onclick = () => onPick(true);
      $('#noBtn').onclick = () => onPick(false);
    },
    typing(on) {
      const old = $('#typing');
      if (old && old.remove) old.remove();
      if (!on || !$('#log')) return;
      const row = document.createElement('div');
      row.className = 'msg bot typing'; row.id = 'typing';
      row.innerHTML = `<div class="avatar">${AVATAR}</div><div class="bubble"><i></i><i></i><i></i></div>`;
      $('#log').appendChild(row);
      row.scrollIntoView({ block: 'end', behavior: 'smooth' });
    },
    bubble(kind, text) {
      ui.typing(false);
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
        r.type = 'button'; r.className = 'replay'; r.setAttribute('aria-label', 'Replay'); r.innerHTML = ic('speaker', 16);
        r.onclick = () => Voice.speak(text, S.lang);
        b.appendChild(r);
      }
      row.appendChild(b);
      $('#log').appendChild(row);
      row.scrollIntoView({ block: 'end', behavior: 'smooth' });
      return row;
    },
    card(html, cls) {
      ui.typing(false);
      const d = document.createElement('div');
      d.className = cls || 'card';
      d.innerHTML = html;
      $('#log').appendChild(d);
      d.scrollIntoView({ block: 'end', behavior: 'smooth' });
      return d;
    },
    /** Shows the banner for S.bannerKey (translated), or the offline notice when there is no connection. */
    banner() {
      const b = $('#banner');
      const msg = S.offline ? t('offline') : (S.bannerKey ? t(S.bannerKey) : '');
      b.textContent = msg;
      b.className = 'banner' + (S.offline ? ' offline' : '');
      b.hidden = !msg;
    },
  };

  /** API call inside a conversation: shows the typing dots while we wait. */
  async function ask(path, body) {
    ui.typing(true);
    try {
      const r = await api(path, body);
      if (r.status === 429) await say(t('busy'));
      return r;
    } finally { ui.typing(false); }
  }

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
        if (['audio-capture', 'network', 'start-failed', 'language-not-supported'].includes(r.error)) { S.autoListen = false; ui.status(t('micProblem')); return; }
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

  /** Ask an open question. Handles noise and retries; shows pictures after two failures. */
  async function askFree(prompt, { chips = null, alwaysChips = false } = {}) {
    await say(prompt);
    let fails = 0;
    for (;;) {
      const showChips = chips && (alwaysChips || fails >= 2) ? chips : null;
      const r = await getInput({ chips: showChips });
      if (r.yes !== undefined) continue;
      if (r.choice) { ui.bubble('me', r.choice.label); return { text: r.choice.text || r.choice.label, choice: r.choice }; }
      if (r.fail || !r.text) {
        fails++;
        const quiet = r.maxLevel != null && r.maxLevel < 0.05;
        await say(quiet ? t('unclearQuiet') : t('unclear'));
        if (fails === 2) { await say(t('unclearPics')); $('#typeInput').focus(); }
        continue;
      }
      ui.bubble('me', r.text);
      return { text: r.text, via: r.via, confidence: r.confidence };
    }
  }

  /** True when an answer cannot have been misheard: tapped, typed, or speech the recogniser was sure of. No read-back needed. */
  const sureOf = (a) => !!(a && (a.choice || a.via === 'text' || (a.via === 'voice' && Number(a.confidence) >= 0.8)));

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
    document.body.classList.add('choose-only'); // the mic and text box do nothing here: hide them so the choices lead
    try {
      for (;;) {
        const r = await getInput({ listen: false, chips });
        if (r.choice) return r.choice;
      }
    } finally { document.body.classList.remove('choose-only'); }
  }

  // -------------------------------------------------------------- screens ----
  function setStage(html) { $('#stage').innerHTML = html; window.scrollTo(0, 0); }
  function syncLangUi() {
    document.documentElement.lang = S.lang;
    document.querySelectorAll('[data-l]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.l === S.lang)));
    $('#typeInput').placeholder = t('typeHint');
    $('#privacyLink').textContent = t('privacy');
    ui.banner();
  }

  function renderLang() {
    ui.dock(false);
    setStage(`<h1>${esc(T.hi.chooseLang)}<span class="sub-h1">Choose your language</span></h1>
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
    setStage(`<h1>${esc(t('chooseState'))}</h1>
      <div class="pick-grid">${S.cfg.states.map((s) => `<button class="pick" data-state="${esc(s)}">${esc(stateName(s))}</button>`).join('')}</div>`);
    document.querySelectorAll('[data-state]').forEach((b) => {
      b.onclick = () => { S.state = b.dataset.state; store.set('state', S.state); renderHome(); };
    });
  }

  function renderHome() {
    S.epoch++; S.queued = null; Voice.stop(); Voice.stopSpeak();
    if (S.pending) S.pending.settle({ abort: true });
    syncLangUi(); ui.dock(false);
    setStage(`<section class="hero">
        <h1>${esc(t('heroTitle'))}</h1><p>${esc(t('heroLede'))}</p>
        <ul class="hero-pills"><li>${ic('check', 14)}${esc(t('pill1'))}</li><li>${ic('check', 14)}${esc(t('pill2'))}</li><li>${ic('check', 14)}${esc(t('pill3'))}</li></ul>
        ${TRUCK_ART}
      </section>
      <div class="roles">
        <button class="role primary" id="roleDriver" type="button"><span class="role-ic">${ic('truck', 28)}</span><span class="role-body"><span class="role-title">${esc(t('driver'))}</span><span class="role-sub">${esc(t('roleDriverSub'))}</span></span><span class="chev">${ic('chev', 22)}</span></button>
        <button class="role" id="roleMechanic" type="button"><span class="role-ic">${ic('wrench', 28)}</span><span class="role-body"><span class="role-title">${esc(t('mechanic'))}</span><span class="role-sub">${esc(t('roleMechSub'))}</span></span><span class="chev">${ic('chev', 22)}</span></button>
      </div>
      ${S.cfg && S.cfg.ai ? `<button class="ai-entry" id="aiBtn" type="button"><span class="ai-entry-ic">${ic('bolt', 24)}</span><span><b>${esc(t('aiHomeTitle'))}</b><small>${esc(t('aiHomeSub'))}</small></span><span class="chev">${ic('chev', 22)}</span></button>` : ''}
      <button class="sos" id="sosBtn" type="button"><span class="sos-ic">${ic('wrench', 26)}</span><span><b>${esc(t('sosTitle'))}</b><small>${esc(t('sosSub'))}</small></span><span class="chev">${ic('chev', 22)}</span></button>
      <section class="how"><ol>
        <li><b>${esc(t('how1'))}</b>${esc(t('how1s'))}</li>
        <li><b>${esc(t('how2'))}</b>${esc(t('how2s'))}</li>
        <li><b>${esc(t('how3'))}</b>${esc(t('how3s'))}</li>
      </ol></section>
      <div class="more-roles"><span>${esc(t('alsoFor'))}</span><button class="pill-btn" data-go="#/shop" type="button">${esc(t('roleShop'))}</button></div>
      <div class="state-line">${ic('pin', 18)}<span>${esc(stateName(S.state || 'Other'))}</span><button class="pill-btn" id="changeSetup" type="button">${esc(t('change'))}</button></div>`);
    $('#roleDriver').onclick = () => { Voice.speak(t('driver'), S.lang); runFlow(driverFlow); };
    $('#roleMechanic').onclick = () => { Voice.speak(t('mechanic'), S.lang); location.hash = '#/work'; };
    $('#sosBtn').onclick = () => { location.hash = '#/help'; };
    if ($('#aiBtn')) $('#aiBtn').onclick = () => { location.hash = '#/ai'; };
    document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { location.hash = b.dataset.go; }; });
    $('#changeSetup').onclick = renderState;
    // homeExtras() resolves once /api/me is known: signed-in people skip the public landing and go
    // straight to their own home (#/me for customers, #/work for mechanics, …). A voice order in
    // flight keeps the landing painted so its driver entry can start the flow.
    if (window.GMPortal) window.GMPortal.homeExtras().then(() => {
      const u = window.GMPortal.user && window.GMPortal.user();
      if (!u || location.hash.startsWith('#/')) return;
      if (window.GMPortal.voicePending && window.GMPortal.voicePending()) {
        const mb = $('#roleMechanic'); if (mb) mb.hidden = true;
        return;
      }
      if (window.GMPortal.homeFor) { location.hash = window.GMPortal.homeFor(u); return; }
      const mb = $('#roleMechanic'); if (mb && u.role === 'customer') mb.hidden = true;
    });
  }

  function startLog(labels) {
    setStage(`<ol class="stepper" id="stepper">${labels.map((l, i) => `<li><span class="dot">${i + 1}</span><span class="lab">${esc(l)}</span></li>`).join('')}</ol><div class="log" id="log" aria-live="polite"></div>`);
    ui.dock(true);
    syncLangUi();
    setStep(0);
    ui.status(t('tapMic'));
  }
  function setStep(n) {
    document.querySelectorAll('#stepper li').forEach((li, k) => {
      li.className = k < n ? 'is-done' : (k === n ? 'is-active' : '');
      const dot = li.querySelector('.dot');
      if (dot) dot.innerHTML = k < n ? ic('check', 14) : String(k + 1);
    });
  }

  /** Stop any voice conversation (used when switching to a portal page). */
  function leaveFlow() {
    S.epoch++; S.queued = null; Voice.stop(); Voice.stopSpeak();
    if (S.pending) S.pending.settle({ abort: true });
    ui.dock(false);
  }

  async function runFlow(fn) {
    const ep = ++S.epoch;
    try { await fn(); } catch (e) { if (e !== ABORT) console.error(e); }
    if (ep === S.epoch) ui.status('');
  }

  /** A quiet cancel row above a voice flow, so a person can leave at any point. */
  function addFlowCancel(onCancel) {
    const stage = $('#stage');
    if (!stage) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'flow-cancel';
    btn.textContent = t('cancelFlow');
    btn.onclick = onCancel;
    const row = document.createElement('div');
    row.className = 'flow-cancel-row';
    row.appendChild(btn);
    stage.insertBefore(row, stage.firstChild);
  }

  /** End the voice flow and show a portal page again; an empty target re-renders the legacy home. */
  function closeFlow(target) {
    leaveFlow();
    if (target && location.hash === target) window.dispatchEvent(new Event('hashchange'));
    else location.hash = target || '';
  }

  /** Speak-to-order straight from the Orders page: the part comes first, the vehicle only when it is still unknown. */
  async function orderEntryFlow() {
    startLog([t('stepPart'), t('stepVehicleAsk'), t('stepResult')]);
    addFlowCancel(() => closeFlow('#/orders'));
    await orderFlow({ suggestedParts: [], catalogue: [], vehicle: '' }, { standalone: true });
    closeFlow('#/orders');
  }

  /** In a standalone part order there is no diagnosis to take the vehicle from: ask, with the registered cars as chips. */
  async function standaloneVehicle(opts, fallback) {
    const v = fallback || '';
    if (!opts.standalone || v) return v;
    setStep(1);
    return askVehicle();
  }

  // --------------------------------------------------------- driver flow ----
  const vehicleIcon = { ace: 'pickup', t407: 'truck', leyland: 'truck', eicher: 'truck', bharatbenz: 'truck', bolero: 'pickup', jeeto: 'pickup', eeco: 'van', tempo: 'van', ape: 'auto', bajaj: 'auto', truck: 'truck' };
  const vehicleChips = () => S.cfg.vehicles.map((v) => ({ icon: vehicleIcon[v.id] || 'truck', label: S.lang === 'hi' ? v.hi : v.name, text: v.name }));
  /** An icon for a short spoken answer, so a chip can be recognised without reading it. */
  const answerIcon = (q) => { // a picture only when it says something; otherwise no icon rather than a meaningless one
    const map = [[/^\s*(haan|ha|haa|yes|ji|हाँ|हां|जी)\b/i, 'check'], [/^\s*(nahi|nahin|no|नहीं|ना)\b/i, 'close'], [/dhua|smoke|धुआ/i, 'smoke'], [/garam|hot|गरम/i, 'thermo'],
      [/awaaz|sound|आवाज़|आवाज/i, 'speaker'], [/brake|ब्रेक/i, 'brake'], [/tyre|tire|pahiya|wheel|टायर|पहिया/i, 'tyre'], [/battery|बैटरी/i, 'battery'], [/oil|tel|तेल|ऑयल/i, 'drop'],
      [/engine|इंजन/i, 'engine'], [/clutch|gear|क्लच|गियर/i, 'gear'], [/light|batti|लाइट|बत्ती/i, 'light'], [/steering|स्टीयरिंग/i, 'wrench']];
    const hit = map.find(([re]) => re.test(q)); return hit ? hit[1] : null;
  };
  // Signed-in customers' own registered vehicles go first; picking one sends its model (and year) to the job/order.
  const registeredVehicleChips = () => {
    const u = window.GMPortal && window.GMPortal.user && window.GMPortal.user();
    return ((u && u.vehicles) || []).map((v) => ({ icon: 'truck', label: `${v.model}${v.reg ? ` (${v.reg})` : ''}`, text: [v.model, v.year].filter(Boolean).join(' ') }));
  };
  const symptomChips = () => S.cfg.symptomChips.map((c) => ({ icon: c.icon, label: pick(c), text: c.text }));

  async function askVehicle() {
    for (;;) {
      const r = await askFree(t('askVehicle'), { chips: [...registeredVehicleChips(), ...vehicleChips()], alwaysChips: true });
      const v = GM.detectVehicle(r.text);
      if (v) return v.name;
      if (sureOf(r) || await confirmSay(t('confirmVehicle', r.text))) return r.text;
      await say(t('retry'));
    }
  }

  async function askWhen() {
    const chips = [{ icon: 'thermo', label: t('whenHot'), text: 'garam hone par' }, { icon: 'infinity', label: t('whenAlways'), text: 'hamesha' }];
    let tries = 0;
    for (;;) {
      const r = await askFree(t('askWhen'), { chips, alwaysChips: true });
      if (GM.parseWhen(r.text) || ++tries >= 2) return r.text;
      await say(t('retry'));
    }
  }

  async function driverFlow() {
    startLog([t('stepProblem'), t('stepVehicle'), t('stepResult'), t('stepPart')]);
    addFlowCancel(() => closeFlow(''));
    const sess = { vehicleText: '', whenText: '' };
    let text = ''; let sure = false; let confirmed = false; let first = true; let d = null;
    for (;;) {
      if (!text) {
        setStep(0);
        const a = await askFree(first ? t('askProblem') : t('askProblemAgain'), { chips: symptomChips() });
        text = a.text; sure = sureOf(a); confirmed = false; first = false;
      }
      const r = await ask('/api/diagnose', { text, vehicleText: sess.vehicleText, whenText: sess.whenText, state: S.state });
      if (!r.ok) { await say(t('netErr')); text = ''; continue; }
      d = r.data;
      if (d.status === 'unknown') {
        const ai = await tryAi(text, sess);
        if (ai === 'done') return;
        if (ai === 'retry') { text = ''; continue; }
        await say(t('unknownSymptom')); text = ''; continue;
      }
      // Read back what we understood, in the user's language. Emergencies skip this and go straight to "stop".
      if (d.status !== 'danger' && !confirmed && !sure) {
        if (!(await confirmSay(t('understood', pick(d.symptom))))) { await say(t('retry')); text = ''; continue; }
      }
      confirmed = true;
      if (d.status === 'need_vehicle') { setStep(1); sess.vehicleText = await askVehicle(); continue; }
      if (d.status === 'need_when') { setStep(1); sess.whenText = await askWhen(); continue; }
      break;
    }
    await showDiagnosis(d);
    return driverActions(d);
  }

  /**
   * The rules did not recognise the problem: talk it through with the AI agent (free, no check-up used).
   * Its questions are spoken and answered here like any other question in the flow (voice, typing or chips).
   * Returns 'done' | 'retry' | 'fallback' (agent off: use the one-shot check below).
   */
  async function tryAgent(said, sess) {
    if (!(await signedIn())) return 'retry'; // signedIn() already said why
    let sid; let text = said; let retried = false; let turnId = ''; let firstTry = 0;
    const newTurnId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
    for (let i = 0; ; i++) { // every answer is sent; the server ends the chat (diagnosis, plain reply or turn cap)
      ui.status(t('aiThinking'));
      if (!retried) turnId = newTurnId(); // a resend keeps its id, so the server returns the stored answer instead of running it twice
      const req = ask('/api/agent/turn', { sessionId: sid, turnId, text, vehicle: i === 0 ? sess.vehicleText || '' : '', lang: S.lang, state: S.state });
      if (i === 0) await say(t('aiWait')); // a listening driver hears that something is happening during the 10-20 s
      const r = await req;
      ui.status('');
      const d = r.ok ? r.data : {};
      // a dropped request or a busy moment mid-chat: say so and send the same answer again once, instead of starting over
      const transient = !r.ok ? r.status === 0 || r.status >= 500 : d.status === 'in_progress'; // a 429 or a used-up budget will not clear in 30 s
      // a dropped request or a busy moment mid-chat: the server may still be finishing that very turn, so keep sending the same
      // turn id (it returns the stored answer once ready) for up to ~30 s, with one neutral cue, instead of starting over
      if (!retried) firstTry = Date.now();
      if (transient && sid && Date.now() - firstTry < 45000) { // real time, not a count of tries (one try can itself take long on 2G)
        if (!retried) await say(t('aiWait'));
        retried = true; await new Promise((res) => setTimeout(res, 4000)); i--; continue;
      }
      if (transient && sid) { await say(t('aiTooLong')); return 'retry'; }
      retried = false;
      if (!r.ok) { if (r.status !== 429) await say(t(r.status === 0 ? 'netErr' : 'aiOff')); return 'retry'; }
      if (d.status === 'unavailable' || d.status === 'unsupported_role') { if (!sid) return 'fallback'; await say(t('aiOff')); return 'retry'; }
      if (d.status === 'busy' && !sid) return 'fallback'; // the agent's daily budget is used up: the one-shot check still answers
      if (d.status === 'expired') { await say(t('aiChatFull')); return 'retry'; }
      if (d.status === 'busy' || d.status === 'in_progress') { await say(t('aiBusy')); return 'retry'; }
      if (d.status === 'no_speech') { await say(t('aiNoSpeech')); return 'retry'; }
      if (d.status === 'session_full') { await say(t('aiChatFull')); return 'retry'; }
      sid = d.sessionId;
      if (d.diagnosis) {
        const dg = d.diagnosis;
        if (dg.vehicle) sess.vehicleText = dg.vehicle;
        await showDiagnosis(dg);
        if (dg.ai && dg.status !== 'danger') await say(t('aiNote')); // never weaken a stop-now with "this is only an estimate"
        await driverActions(dg);
        return 'done';
      }
      if (!d.reply) return 'retry';
      const asks = d.asking === true || !!(d.quickReplies && d.quickReplies.length);
      if (!asks) { await say(d.reply); return 'retry'; } // e.g. not a vehicle problem: ask for the problem again
      if (i >= 5) { await say(d.reply); return 'retry'; } // runaway guard: never ask a 6th question
      setStep(1);
      const chips = (d.quickReplies || []).map((q) => ({ icon: answerIcon(q) || 'chev', label: q, text: q }));
      text = (await askFree(d.reply, chips.length ? { chips, alwaysChips: true } : {})).text;
    }
  }

  /** The rules did not recognise the problem: the agent if it is on, else an AI check-up (free allowance, then a plan). */
  async function tryAi(said, sess) {
    const vehicleText = sess.vehicleText;
    const cfg = S.cfg;
    if (!cfg || !cfg.ai || !window.GMPortal || !said || said.length < 4) return 'no';
    if (cfg.agent) { const a = await tryAgent(said, sess); if (a !== 'fallback') return a; }
    if (!(await confirmSay(t('askAi', cfg.ai.freeLimit)))) return 'no';
    if (!(await signedIn())) return 'no';
    if (!vehicleText) { setStep(1); sess.vehicleText = await askVehicle(); } // the answer depends on the vehicle: ask first, not after
    ui.status(t('aiThinking'));
    const r = await ask('/api/diagnose-ai', { text: said, vehicle: sess.vehicleText || '', lang: S.lang, state: S.state });
    ui.status('');
    if (!r.ok) { await say(t('aiOff')); return 'retry'; }
    const d = r.data;
    if (d.status === 'quota') { await say(t('aiQuota')); location.hash = '#/plans'; return 'done'; }
    if (d.status === 'not_vehicle') { await say(t('aiNotVehicle')); return 'retry'; }
    if (d.status === 'unavailable') { await say(t('aiOff')); return 'retry'; }
    await showDiagnosis(d);
    if (d.status !== 'danger') await say(t('aiNote') + (d.remaining != null ? ' ' + t('aiLeft', d.remaining) : ''));
    await driverActions(d);
    return 'done';
  }

  /** Help comes to the vehicle: hand the problem to the call-a-mechanic screen. */
  function callMechanicFor(d) {
    if (window.GMPortal) window.GMPortal.setPendingHelp({ problem: pick(d.symptom) + (d.vehicle ? ' · ' + d.vehicle : ''), symptomId: d.symptom.id, light: d.light, estimate: d.cost && d.status !== 'danger' ? { min: d.cost.min, max: d.cost.max } : null, vehicle: d.vehicle || '' });
    location.hash = '#/help'; // leaving the flow also stops any narration still playing
  }

  /**
   * A stop-now result is its own screen: the sign, two things to do, one big button. Causes and cost fold behind "Why?".
   * It is painted BEFORE anything is spoken (the studio voice can take seconds on 2G) and has nothing to buy on it.
   */
  async function dangerScreen(d) {
    setStep(2);
    const extra = d.ai && !d.stopAdvice && d.advice && pick(d.advice) ? pick(d.advice) : ''; // a specific line from the model, e.g. "do not open the radiator cap"
    const sid = (d.symptom && d.symptom.id) || '';
    const fireLike = /fire|smoke|fuel_leak|gas_smell/.test(sid);
    const hazard = t(fireLike ? 'hazFire' : /brake|steering|throttle/.test(sid) ? 'hazBrake' : /tyre/.test(sid) ? 'hazTyre' : 'hazGeneric');
    const card = ui.card(`
      <div class="board-head">${signSvg('red')}<div><div class="board-sub">${esc(pick(d.symptom))}${d.vehicle ? ' · ' + esc(vName(d.vehicle)) : ''}</div><h2 class="board-verdict" role="alert">${esc(t('dangerTitle'))}</h2></div></div>
      <div class="board-body">
        <ol class="danger-steps"><li>${esc(t('dangerDo1'))}</li><li>${esc(t('dangerDo2'))}</li><li>${esc(hazard)}</li>${extra ? `<li>${esc(extra)}</li>` : ''}</ol>
        <div class="danger-hazard"><a href="tel:112">${ic('phone', 20)}${esc(t('call112'))}</a>${fireLike ? `<a href="tel:101">${ic('phone', 20)}${esc(t('call101'))}</a>` : ''}</div>
        <button class="btn big danger-call" type="button" data-help>${ic('wrench', 24)}<span>${esc(t('dangerCall'))}</span></button>
        <details class="fold"><summary>${esc(t('dangerWhy'))}</summary>
          <ol class="causes">${d.causes.map((c, i) => `<li><span class="n">${i + 1}</span><div><div class="cause-text">${esc(pick(c))}</div></div><span class="cause-price">${c.cost ? money(c.cost.min) + '–' + money(c.cost.max) : ''}</span></li>`).join('')}</ol>
        </details>
      </div>`, 'board board-red danger-screen');
    card.querySelector('[data-help]').onclick = () => callMechanicFor(d);
    // keep the sign in view and give it focus: no narration bubbles are added under it
    card.tabIndex = -1; card.scrollIntoView({ block: 'start', behavior: 'smooth' }); try { card.focus({ preventScroll: true }); } catch (e) { /* old browser */ }
    const speakOnly = async (x) => { try { await Voice.speak(x, S.lang); } catch (e) { /* no voice */ } };
    await speakOnly(t('dangerDo1')); // "stop in a safe place"
    await speakOnly(t('dangerDo2')); // "switch off the engine, do not drive"
    await speakOnly(hazard);
    if (extra) await speakOnly(extra);
  }

  async function showDiagnosis(d) {
    if (d.status === 'danger') return dangerScreen(d);
    if (d.safeToDrive === 'no' && d.light !== 'red') d = { ...d, light: 'red' }; // "Do not drive" never sits under a green or amber sign
    setStep(2);
    const verdict = { green: t('verdictGreen'), amber: t('verdictAmber'), red: t('verdictRed') }[d.light];
    const spokenLight = { green: t('lightGreen'), amber: t('lightAmber'), red: t('lightRed') }[d.light];
    const top = d.causes[0];
    const estimate = d.cost
      ? `<div class="estimate"><div class="estimate-label">${esc(t('estLabel'))}</div>
          <div class="estimate-val">${money(d.cost.min)} – ${money(d.cost.max)}</div>
          <div class="estimate-sub">${esc(t('estSub', pick(top)))}${d.cost.includesParts ? ' · ' + esc(t('estParts', money(d.cost.parts))) : ''}</div>
          <div class="estimate-note">${esc(d.ai && !d.rules && d.status !== 'danger' ? t('aiNote') : t(d.cost.priceSource === 'list' ? 'estNoteList' : 'estNote'))}</div></div>`
      : `<div class="estimate"><div class="estimate-sub">${esc(t('noPrice'))}</div></div>`;
    const causes = d.causes.map((c, i) => `<li class="${i === 0 ? 'top' : ''}"><span class="n">${i + 1}</span>
        <div><div class="cause-text">${esc(pick(c))}${d.ai && !d.rules && d.status !== 'danger' && i === 0 ? ` <span class="ai-tag">${esc(t('aiTag'))}</span>` : ''}</div>${i === 0 ? `<span class="cause-tag">${esc(t('mostLikely'))}</span>` : ''}</div>
        <span class="cause-price">${c.cost ? money(c.cost.min) + '–' + money(c.cost.max) : '—'}${c.cost && c.cost.priceSource === 'list' ? `<small class="list-tag">${esc(t('listTag'))}</small>` : ''}</span></li>`).join('');
    const garages = d.garages.length
      ? `<div><h3>${esc(t('garages'))}</h3>${d.garages.map((g) => `<div class="garage"><span class="pin">${ic('pin', 20)}</span><span><div class="garage-name">${esc(g.name)}</div><div class="garage-area">${esc(g.area)}</div></span><span class="stars">${STAR}${g.rating}</span></div>`).join('')}</div>`
      : `<p class="muted">${esc(t('garagesSoon'))}</p>`;
    const card = ui.card(`
      <div class="board-head">${signSvg(d.light)}<div><div class="board-sub">${esc(pick(d.symptom))}${d.vehicle ? ' · ' + esc(vName(d.vehicle)) : ''}</div><div class="board-verdict">${esc(verdict)}</div></div></div>
      <div class="board-body">
        ${aiExtras(d)}
        <button class="btn board-call" type="button" data-help>${ic('wrench', 20)}<span>${esc(t('getMechanic'))}</span></button>
        ${estimate}
        <div><h3>${esc(t('causes'))}</h3><ol class="causes">${causes}</ol></div>
        ${catBlock(d) || d.garages.length ? `<details class="fold"><summary>${esc(t('moreDetails'))}</summary>${catBlock(d)}${garages}</details>` : garages}
        <div class="fb"><span>${esc(t('fbAsk'))}</span>
          <button type="button" data-fb="1" aria-label="${esc(t('fbYes'))}">${ic('thumb', 20)}</button>
          <button type="button" data-fb="0" aria-label="${esc(t('fbNo'))}" class="down">${ic('thumb', 20)}</button></div>
      </div>`, 'board board-' + d.light);
    card.querySelector('[data-help]').onclick = () => callMechanicFor(d); // no need to sit through the narration first
    card.querySelectorAll('[data-fb]').forEach((b) => {
      b.onclick = async () => {
        const helpful = b.dataset.fb === '1';
        const row = b.parentNode;
        row.innerHTML = `<span>${esc(t('fbThanks'))}</span>`;
        api('/api/feedback', { helpful, symptom: d.symptom.id, vehicle: d.vehicle || '', light: d.light });
      };
    });
    if (d.status !== 'danger') await say(spokenLight);
    if (d.ai && d.advice && pick(d.advice) && !(d.status === 'danger' && d.stopAdvice)) await say(pick(d.advice)); // e.g. "do not open the radiator cap while hot"; not the stop sentence again after "danger"
    await say(`${t('causesSay')} ${d.causes.map((c) => pick(c)).join(', ')}.`);
    if (d.cost && d.status !== 'danger') await say(t('costSay', spoken(d.cost.min), spoken(d.cost.max))); // in an emergency the price can wait (it is on the card)
    if (d.ai && d.safeToDrive && d.status !== 'danger') await say(t('aiSafe_' + d.safeToDrive));
    if (d.ai && d.nextStep && pick(d.nextStep) && pick(d.nextStep) !== pick(d.advice || {})) await say(pick(d.nextStep)); // not the same sentence twice
  }

  /** AI answers: safe to drive, urgency, next step, what the sound / pictures suggested. */
  function aiExtras(d) {
    if (!d.ai || !d.safeToDrive) return '';
    const heard = d.input && d.input.transcript;
    return `${d.advice && pick(d.advice) ? `<p class="ai-advice"><b>${esc(t('aiAdvice'))}:</b> ${esc(pick(d.advice))}</p>` : ''}
      <dl class="kv ai-kv"><dt>${esc(t('aiSafeLabel'))}</dt><dd class="safe-${esc(d.safeToDrive)}">${esc(t('aiSafe_' + d.safeToDrive))}</dd>
        <dt>${esc(t('aiUrgLabel'))}</dt><dd>${esc(t('aiUrg_' + d.urgency))}</dd>
        ${d.nextStep && pick(d.nextStep) && pick(d.nextStep) !== pick(d.advice || {}) ? `<dt>${esc(t('aiNextStep'))}</dt><dd>${esc(pick(d.nextStep))}</dd>` : ''}</dl>
      ${d.mediaNotes ? `<p class="ai-media-note"><b>${esc(t('aiMediaNotes'))}:</b> ${esc(d.mediaNotes)}</p>` : ''}
      ${heard ? `<p class="ai-media-note"><b>${esc(t('aiHeard'))}:</b> “${esc(heard)}”</p>` : ''}`;
  }

  /** ~~list~~ discounted + GST, with the discount tag. */
  const priceTag = (p) => `<span class="pt"><s>${money(p.list)}</s> <b>${money(p.base)}</b> <small>${esc(t('plusGst'))}</small></span>${p.discountPct ? `<span class="off-tag">${esc(t('off', p.discountPct))}</span>` : ''}`;
  /** For an order: per-piece price, then what is payable for the quantity, with the GST split. */
  const priceLines = (p, qty) => `${priceTag(p)}<div class="pay-line">${esc(t('payable'))}: <b>${money(p.total * qty)}</b> <small class="muted">(${money(p.base * qty)} + ${money(p.total * qty - p.base * qty)} GST)</small></div>`;

  function catBlock(d) {
    if (!d.catalogue || !d.catalogue.length) return '';
    const trade = d.persona === 'mechanic'; // codes, list price and GST are for the trade; a driver sees one price
    return `<div><h3>${esc(t('catTitle', d.vehicle ? vName(d.vehicle) : ''))}</h3><ul class="catlist">${d.catalogue.map((c) => `<li>
        <span class="cat-ic">${ic(catIcon(c.name), 20)}</span>
        <div><div class="cat-name">${esc(titleCase(c.name))}</div><div class="cat-spec">${esc(titleCase(c.spec || c.fitsText))}</div>${trade ? `<span class="cat-code">${esc(c.code)}</span>` : ''}</div>
        <span class="cat-side">${c.price ? (trade ? priceTag(c.price) : `<b class="pt">${money(c.price.total)}</b>`) : ''}<span class="fit fit-${esc(c.fit)}">${esc(fitLabel(c.fit))}</span></span></li>`).join('')}</ul>
      ${trade ? `<p class="estimate-note">${esc(t('catNote'))}</p>` : ''}</div>`;
  }

  async function driverActions(d) {
    for (;;) {
      ui.status('');
      const unsafe = d.status === 'danger' || d.light === 'red' || d.safeToDrive === 'no'; // the vehicle must not move: no "order a part" next to "stop"
      const c = await chooseOne(unsafe
        ? [{ icon: 'wrench', label: t('dangerCall'), value: 'help' }, { icon: 'pin', label: t('nearGarages'), value: 'garages' }, { icon: 'refresh', label: t('newIssue'), value: 'new' }]
        : [{ icon: 'wrench', label: t('getMechanic'), value: 'help' }, { icon: 'box', label: t('orderBtn'), value: 'order' }, { icon: 'pin', label: t('nearGarages'), value: 'garages' }, { icon: 'refresh', label: t('newIssue'), value: 'new' }]);
      if (c.value === 'new') { if (d.fromChat) { setTimeout(() => aiPage(''), 0); return; } return driverFlow(); } // a chat result: a new AI check, not the rules flow
      if (c.value === 'garages') { await garageSearch(); continue; }
      if (c.value === 'help') {
        if (await dispatchMechanic(d)) return;
        fallbackHelp(d);
        return;
      }
      await orderFlow(d);
    }
  }

  /** Current position: prefer the portal's cached fix, else ask the device. Returns {lat,lng,acc} or null. */
  async function getLoc() {
    const cached = window.GMPortal && window.GMPortal.lastLoc && window.GMPortal.lastLoc();
    if (cached) return cached;
    if (window.GMPortal && window.GMPortal.getLoc) return window.GMPortal.getLoc();
    if (!('geolocation' in navigator)) return null;
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
        () => resolve(null), { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
    });
  }

  /** Voice-native dispatch: sign in, confirm, share the live location, create the job and open tracking.
   *  Returns false when it could not dispatch, so the caller can fall back to the help form. */
  async function dispatchMechanic(d) {
    if (!(await signedIn())) return false;
    if (!(await confirmSay(t('dispatchAsk')))) return false;
    const loc = await getLoc();
    if (!loc) { await say(t('dispatchNoLoc')); return false; }
    ui.status(t('dispatching'));
    const r = await api('/api/jobs', {
      problem: pick(d.symptom) + (d.vehicle ? ' · ' + d.vehicle : ''), vehicle: d.vehicle || '',
      symptomId: d.symptom.id, light: d.light,
      estimate: d.cost ? { min: d.cost.min, max: d.cost.max } : null,
      loc, sos: false,
    });
    ui.status('');
    if (r.status === 409 && r.data && r.data.jobId) { await say(t('activeJob')); location.hash = '#/job/' + r.data.jobId; return true; }
    if (!r.ok) { await say(t('dispatchFailed')); return false; }
    await say(t('dispatchSent'));
    location.hash = '#/job/' + r.data.id;
    return true;
  }

  /** Fallback: hand the diagnosis to the portal's call-a-mechanic form, as before. */
  function fallbackHelp(d) {
    if (window.GMPortal) window.GMPortal.setPendingHelp({ problem: pick(d.symptom) + (d.vehicle ? ' · ' + d.vehicle : ''), symptomId: d.symptom.id, light: d.light, estimate: d.cost ? { min: d.cost.min, max: d.cost.max } : null, vehicle: d.vehicle || '' });
    location.hash = '#/help';
  }

  /** Voice garage search: locate the customer, list nearby garages and part shops, speak the nearest. */
  async function garageSearch() {
    if (!(await signedIn())) return;
    const loc = await getLoc();
    if (!loc) { await say(t('needLoc')); return; }
    ui.status(t('garagesFinding'));
    const r = await api(`/api/garages/nearby?lat=${loc.lat}&lng=${loc.lng}`);
    ui.status('');
    if (!r.ok || !r.data.count) { await say(t('garagesNone')); return; }
    const gs = r.data.garages;
    ui.card(`<div><h3>${esc(t('garages'))}</h3>${gs.slice(0, 5).map((g) => `<div class="garage"><span class="pin">${ic('pin', 20)}</span><span><div class="garage-name">${esc(g.name)}</div><div class="garage-area">${esc(g.km)} km · ${esc(g.type === 'shop' ? t('typeShop') : t('typeGarage'))}</div></span></div>`).join('')}</div>`);
    await say(`${t('garagesSay', gs.length)} ${t('garagesTop', gs.slice(0, 3).map((g) => `${g.name}, ${g.km} km`).join(', '))}`);
    if (await confirmSay(t('garagesOpenAsk'))) location.hash = '#/garages';
  }

  // ---------------------------------------------------------- order flow ----
  async function pickPart(matches) {
    await say(t('pickPart'));
    const items = matches.map((p) => ({ icon: p.icon, label: `${pick(p)} · ${money(p.price)}`, partId: p.id, name: pick(p) }));
    const c = await chooseOne(items);
    ui.bubble('me', c.name);
    return partOf(c.partId);
  }

  async function orderFlow(d, opts = {}) {
    if (!opts.standalone) setStep(3);
    const suggested = d.suggestedParts.map(partOf).filter(Boolean)
      .map((p) => ({ icon: p.icon, label: pick(p), text: pick(p), partId: p.id }))
      .concat((d.catalogue || []).map(catChip));
    let ord;
    for (;;) {
      const r = await askFree(t('askOrder'), { chips: suggested, alwaysChips: true });
      if (r.choice && r.choice.cat) return orderCatalogue(r.choice.cat, await standaloneVehicle(opts, d.vehicle), 1, 'tomorrow');
      if (r.choice) { ord = { matches: [partOf(r.choice.partId)], clear: true, qty: 1, delivery: 'tomorrow', vehicle: null }; break; }
      const p = await ask('/api/parse-order', { text: r.text + (d.vehicle && !GM.detectVehicle(r.text) ? ' ' + d.vehicle : '') });
      if (!p.ok) { await say(t('netErr')); continue; }
      if (!p.data.matches.length && p.data.catalogue.length) {
        // not in our priced list, but the catalogue has it: let the person pick the exact part
        await say(t('pickCatalogue'));
        const c = await chooseOne(p.data.catalogue.slice(0, 5).map(catChip));
        ui.bubble('me', c.label);
        return orderCatalogue(c.cat, await standaloneVehicle(opts, p.data.vehicle || d.vehicle || ''), p.data.qty, p.data.delivery);
      }
      if (!p.data.matches.length) { await say(t('noPart')); continue; }
      ord = p.data; break;
    }
    const part = ord.clear ? ord.matches[0] : await pickPart(ord.matches);
    const vehicle = await standaloneVehicle(opts, ord.vehicle || d.vehicle || '');
    if (opts.standalone) setStep(2);
    const when = t(ord.delivery);
    const total = part.price * ord.qty;

    if (S.state === S.cfg.orderState) {
      ui.card(`<dl class="kv"><dt>${esc(t('part'))}</dt><dd>${esc(pick(part))}</dd>
        <dt>${esc(t('vehicle'))}</dt><dd>${esc(vehicle ? vName(vehicle) : '—')}</dd><dt>${esc(t('qty'))}</dt><dd>${ord.qty}</dd>
        <dt>${esc(t('total'))}</dt><dd>${money(total)}</dd><dt>${esc(t('delivery'))}</dt><dd>${esc(when)}</dd></dl>`);
      if (!(await confirmSay(t('orderRead', vehicle ? vName(vehicle) : '', pick(part), ord.qty, spoken(total), when)))) { await say(t('orderCancelled')); return; }
      // one cart, one store owner: let the person add more parts before placing it
      let cart = [{ part, qty: ord.qty }];
      const cartTotal = () => cart.reduce((s, l) => s + l.part.price * l.qty, 0);
      for (;;) {
        const c = await chooseOne([{ icon: 'plus', label: t('addMore'), value: 'more' }, { icon: 'check', label: cart.length > 1 ? t('placeCart', cart.length) : t('orderBtn'), value: 'go' }]);
        if (c.value === 'go') break;
        const p = await nextPart(vehicle);
        if (p) {
          const same = cart.find((l) => l.part.id === p.part.id);
          if (same) same.qty = Math.min(50, same.qty + p.qty); else if (cart.length < 20) cart.push(p);
          ui.card(`<ul class="plain cart-lines">${cart.map((l) => `<li><span>${esc(pick(l.part))}</span><small class="muted">× ${l.qty}</small><b>${money(l.part.price * l.qty)}</b></li>`).join('')}</ul>`);
          await say(t('cartNow', cart.length, spoken(cartTotal())));
        }
      }
      if (!(await signedIn())) return;
      let r;
      for (;;) {
        r = await ask('/api/orders', { state: S.state, items: cart.map((l) => ({ partId: l.part.id, qty: l.qty })), vehicle, delivery: ord.delivery, loc: window.GMPortal && window.GMPortal.lastLoc() });
        const err = r.data && r.data.error;
        if (!r.ok && err === 'cart_not_coverable' && cart.length > 1) {
          const bad = new Set((r.data.lines || []).map((l) => l.code));
          const names = cart.filter((l) => bad.has(l.part.id)).map((l) => pick(l.part)).join(', ');
          if (!names || !(await confirmSay(t('cartSplit', names)))) { await say(t('orderCancelled')); return; }
          cart = cart.filter((l) => !bad.has(l.part.id));
          if (!cart.length) { await say(t('orderCancelled')); return; }
          continue;
        }
        if (!r.ok && err === 'below_minimum') { await say(t('cartMin', r.data.min)); return; }
        break;
      }
      if (!r.ok) { await say(t('netErr')); return; }
      const rows = cart.length > 1 ? cart.map((l) => `${esc(pick(l.part))} × ${l.qty}`).join('<br>') : `${esc(pick(part))} × ${r.data.qty}`;
      ui.card(`<div class="receipt-top"><span class="ok">${ic('check', 20)}</span><div><div class="muted">${esc(t('orderNo'))}</div><div class="receipt-no">${esc(r.data.id)}</div></div></div>
        <dl class="kv spaced"><dt>${esc(t('part'))}</dt><dd>${rows}</dd><dt>${esc(t('total'))}</dt><dd>${money(r.data.total)}</dd><dt>${esc(t('delivery'))}</dt><dd>${esc(when)}</dd></dl>`, 'card receipt');
      await say(t('orderDone', r.data.id.replace(/\D/g, '').split('').join(' ')));
      return;
    }

    return joinWaitlist(pick(part), part.id, vehicle);
  }

  /** One more priced part for the cart; catalogue-only parts need their own order because the store prices them. */
  async function nextPart(vehicle) {
    const r = await askFree(t('askOrder'));
    const p = await ask('/api/parse-order', { text: r.text + (vehicle && !GM.detectVehicle(r.text) ? ' ' + vehicle : '') });
    if (!p.ok) { await say(t('netErr')); return null; }
    if (!p.data.matches.length) { await say(t('noPart')); return null; }
    const part = p.data.clear ? p.data.matches[0] : await pickPart(p.data.matches);
    return part ? { part, qty: p.data.qty || 1 } : null;
  }

  /** Orders and help requests need an account: ask the person to sign in without losing the conversation. */
  async function signedIn(role) {
    if (!window.GMPortal) return false;
    const u = await window.GMPortal.ensureLogin(role || 'customer');
    if (!u) { await say(t('loginNeeded')); return false; }
    return true;
  }

  /** Order a part from the CI catalogue. The catalogue has no prices, so the store confirms the price. */
  async function orderCatalogue(c, vehicle, qty, delivery) {
    const when = t(delivery);
    const name = titleCase(c.name);
    if (S.state !== S.cfg.orderState) return joinWaitlist(name, c.code, vehicle);
    ui.card(`<dl class="kv"><dt>${esc(t('part'))}</dt><dd>${esc(name)}${c.spec ? ' · ' + esc(titleCase(c.spec)) : ''}</dd>
      <dt>${esc(t('code'))}</dt><dd>${esc(c.code)}</dd>
      <dt>${esc(t('fitsLabel'))}</dt><dd>${esc(fitLabel(c.fit) || '—')}</dd>
      <dt>${esc(t('vehicle'))}</dt><dd>${esc(vehicle ? vName(vehicle) : '—')}</dd><dt>${esc(t('qty'))}</dt><dd>${qty}</dd>
      <dt>${esc(t('price'))}</dt><dd>${c.price ? priceLines(c.price, qty) : esc(t('pricePending'))}</dd><dt>${esc(t('delivery'))}</dt><dd>${esc(when)}</dd></dl>`);
    if (!(await confirmSay(t('catOrderRead', vehicle ? vName(vehicle) : '', name, codeDigits(c.code), qty, when, c.price ? c.price.total * qty : 0)))) { await say(t('orderCancelled')); return; }
    if (!(await signedIn())) return;
    const r = await ask('/api/orders', { state: S.state, catalogueCode: c.code, qty, vehicle, delivery, loc: window.GMPortal && window.GMPortal.lastLoc() });
    if (!r.ok) { await say(t('netErr')); return; }
    ui.card(`<div class="receipt-top"><span class="ok">${ic('check', 20)}</span><div><div class="muted">${esc(t('orderNo'))}</div><div class="receipt-no">${esc(r.data.id)}</div></div></div>
      <dl class="kv spaced"><dt>${esc(t('part'))}</dt><dd>${esc(name)} × ${r.data.qty}</dd><dt>${esc(t('code'))}</dt><dd>${esc(c.code)}</dd><dt>${esc(t('price'))}</dt><dd>${r.data.total != null && r.data.listPrice ? priceLines({ list: r.data.listPrice, base: r.data.netPrice, total: r.data.unitPrice, discountPct: r.data.discountPct }, r.data.qty) : r.data.total != null ? money(r.data.total) : esc(t('pricePending'))}</dd><dt>${esc(t('delivery'))}</dt><dd>${esc(when)}</dd></dl>`, 'card receipt');
    await say(t('catOrderDone', r.data.id.replace(/\D/g, '').split('').join(' '), r.data.total != null));
  }

  /** Outside the delivery area: collect a phone number for the waitlist instead. */
  async function joinWaitlist(partLabel, partId, vehicle) {
    if (!(await confirmSay(t('soon')))) return;
    await say(t('privacyNote'));
    let phone;
    for (;;) {
      const r = await askFree(t('askPhone'));
      phone = GM.parsePhone(r.text);
      if (!phone) { await say(t('phoneBad')); continue; }
      if (await confirmSay(t('phoneRead', phone.split('').join(' ')))) break;
    }
    const w = await ask('/api/waitlist', { phone, state: S.state, partId, vehicle, consent: true });
    if (!w.ok) { await say(t('netErr')); return; }
    ui.card(`<div class="receipt-top"><span class="ok">${ic('check', 20)}</span><div><div class="receipt-no">${esc(t('waitlisted'))}</div><div class="muted">${esc(stateName(S.state))} · ${esc(partLabel)}</div></div></div>`, 'card receipt');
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
      const p = await ask('/api/parse-order', { text: r.text });
      const m = p.ok && p.data.matches[0];
      const c = p.ok && !m && p.data.catalogue[0];
      draft.work = m ? { en: 'replaced ' + m.en.toLowerCase(), hi: m.hi + ' बदली' }
        : c ? { en: 'replaced ' + c.name.toLowerCase() + ' (' + c.code + ')', hi: titleCase(c.name) + ' बदला (' + c.code + ')' }
          : { en: r.text, hi: r.text };
      if (m) draft.partId = m.id;
    }
  }

  function jobCard(draft) {
    const row = (label, val) => `<dt>${esc(label)}</dt><dd class="${val ? '' : 'missing'}">${esc(val || t('missing'))}</dd>`;
    ui.card(`<dl class="kv">${row(t('owner'), draft.owner)}${row(t('vehicle'), draft.vehicle && vName(draft.vehicle))}
      ${row(t('work'), draft.work && pick(draft.work))}${row(t('amount'), draft.amount && money(draft.amount))}</dl>`);
  }

  async function mechanicFlow() {
    startLog([t('stepJob'), t('stepConfirm'), t('stepSaved')]);
    if (!(await signedIn('mechanic'))) return;
    const draft = { owner: null, vehicle: null, work: null, partId: null, amount: null };
    let first = true;
    for (;;) {
      setStep(0);
      const r = await askFree(first ? t('askJob') : t('askJobAgain'));
      first = false;
      const p = await ask('/api/parse-job', { text: r.text });
      if (p.ok) ['owner', 'vehicle', 'work', 'partId', 'amount'].forEach((k) => { if (p.data[k]) draft[k] = p.data[k]; }); // keep earlier details
      for (const k of ['owner', 'vehicle', 'work', 'amount']) { while (!draft[k]) await fillField(k, draft); }
      setStep(1);
      jobCard(draft);
      if (await confirmSay(t('jobRead', draft.owner, vName(draft.vehicle), pick(draft.work), spoken(draft.amount)))) break;
    }
    const saved = await ask('/api/service-log', { owner: draft.owner, vehicle: draft.vehicle, work: draft.work.en, partId: draft.partId || '', amount: draft.amount });
    if (!saved.ok) { await say(t('netErr')); return; }
    setStep(2);
    await say(t('jobSaved'));
    const bill = t('bill', draft.owner, vName(draft.vehicle), pick(draft.work), draft.amount);
    ui.card(`<h3>${esc(t('billReady'))}</h3><a class="btn-link" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(bill)}">${ic('share', 18)}${esc(t('shareBill'))}</a>`);
    const h = await ask(`/api/history?vehicle=${encodeURIComponent(draft.vehicle)}&owner=${encodeURIComponent(draft.owner)}`);
    if (h.ok && h.data.length) {
      ui.card(`<h3>${esc(t('history'))}</h3><ul class="hist">${h.data.map((j) => `<li>${esc(j.createdAt.slice(0, 10))} · ${esc(j.work)} · ${money(j.amount)}</li>`).join('')}</ul>`);
    }
    if (await confirmSay(t('askReminder'))) {
      const rm = await ask('/api/reminders', { jobId: saved.data.id, months: 3 });
      if (rm.ok) await say(t('reminderSet'));
    }
    ui.status('');
    await chooseOne([{ icon: 'plus', label: t('nextJob'), value: 'next' }]);
    return mechanicFlow();
  }

  // ------------------------------------------------------------ settings ----
  function fillSheet() {
    $('#sheetTitle').textContent = t('settings');
    $('#lblLang').textContent = t('langLbl');
    $('#lblState').textContent = t('stateLbl');
    $('#lblVoiceGroup').textContent = t('voiceGroup');
    const states = (S.cfg && S.cfg.states) || [];
    $('#stateSelect').innerHTML = `<option value="" disabled${S.state ? '' : ' selected'}>${esc(t('chooseState'))}</option>` + states.map((s) => `<option value="${esc(s)}">${esc(stateName(s))}</option>`).join('');
    if (S.state) $('#stateSelect').value = S.state;
    $('#lblVoice').textContent = t('voice');
    $('#lblSpeed').textContent = t('speed');
    $('#lblStudio').textContent = t('studio');
    $('#testVoice').textContent = t('testVoice');
    $('#closeSheet').textContent = t('close');
    // One list, no repeats: studio voices (if the server has them), then Indian phone voices, then the rest.
    const sel = $('#voiceSelect');
    const gender = (g) => (g === 'f' ? t('female') : g === 'm' ? t('male') : '');
    const label = (name, g, region) => [name, gender(g), region].filter(Boolean).join(' · ');
    const opt = (value, text) => `<option value="${esc(value)}">${esc(text)}</option>`;
    const group = (title, items) => (items.length ? `<optgroup label="${esc(title)}">${items.join('')}</optgroup>` : '');
    const studioOn = !!(S.cfg && S.cfg.tts);
    const list = Voice.voicesFor(S.lang);
    const isIndian = (v) => /-in$/i.test(v.lang.replace('_', '-'));
    const devLabel = (v) => { const b = voiceBase(v.name); return label(b, FEMALE.test(b) ? 'f' : MALE.test(b) ? 'm' : '', isIndian(v) ? '' : REGION[v.lang.toLowerCase().replace('_', '-')]); };
    sel.innerHTML = (studioOn ? group(t('voiceStudioGroup'), Voice.studioVoices().map((v) => opt('studio:' + v.id, label(v.name, v.gender)))) : '')
      + group(t('voiceIndian'), list.filter(isIndian).map((v) => opt('device:' + v.name, devLabel(v))))
      + group(t('voiceOther'), list.filter((v, i, all) => !isIndian(v) && all.findIndex((w) => !isIndian(w) && voiceBase(w.name) === voiceBase(v.name)) === i).map((v) => opt('device:' + v.name, devLabel(v))));
    if (!sel.options.length) sel.innerHTML = opt('', t('voiceNone'));
    const cur = Voice.chosenVoice(S.lang);
    sel.value = studioOn && S.studio ? 'studio:' + (Voice.studioVoice() || {}).id : (cur ? 'device:' + cur.name : '');
    if (sel.selectedIndex < 0) sel.selectedIndex = 0;
    $('#speedRange').value = S.rate;
    $('#studioRow').hidden = true; // picking a studio or phone voice above is the switch
    $('#sttRow').hidden = !(S.cfg && S.cfg.stt);
    if (S.cfg && S.cfg.stt) { $('#lblStt').textContent = t('sttUse', STT_NAMES[S.cfg.stt.primary] || S.cfg.stt.primary); $('#sttToggle').checked = S.cloudStt; }
    $('#sttHint').textContent = Voice.chain() ? t('sttChain', Voice.chain()) : '';
    const v = Voice.chosenVoice(S.lang);
    $('#voiceHint').textContent = (studioOn && S.studio && !(Voice.studioPauseUntil > Date.now())) ? t('hintStudio') : (v ? t('hintUsing', v.name) : t('hintNone'));
  }
  function bindSettings() {
    $('#settingsBtn').onclick = () => { fillSheet(); $('#sheet').hidden = false; };
    const close = () => { $('#sheet').hidden = true; Voice.stopSpeak(); };
    $('#closeSheet').onclick = close; $('#sheetBack').onclick = close;
    $('#voiceSelect').onchange = (e) => {
      const [kind, ...rest] = e.target.value.split(':'); const v = rest.join(':');
      Voice.ttsDead = 0; Voice.stopSpeak();
      if (kind === 'studio') { S.studio = true; S.studioVoice = v; store.set('studio_voice', v); }
      else if (kind === 'device') { S.studio = false; S.voicePref[S.lang] = v; store.set('voice_' + S.lang, v); }
      store.set('studio', S.studio ? '1' : '0');
      fillSheet(); Voice.speak(t('testPhrase'), S.lang); // let them hear the voice they just picked
    };
    $('#speedRange').oninput = (e) => { S.rate = parseFloat(e.target.value); store.set('rate', S.rate); };
    $('#studioToggle').onchange = (e) => { S.studio = e.target.checked; Voice.studioFails = 0; Voice.studioPauseUntil = 0; store.set('studio', S.studio ? '1' : '0'); fillSheet(); };
    $('#sttToggle').onchange = (e) => { S.cloudStt = e.target.checked; Voice.cloudPauseUntil = 0; Voice.cloudFails = 0; store.set('stt', S.cloudStt ? '1' : '0'); fillSheet(); };
    $('#testVoice').onclick = () => { Voice.ttsDead = 0; Voice.speak(t('testPhrase'), S.lang); };
  }

  // ------------------------------------------------- AI check-up with media ----
  // Speak, type, or attach a sound clip, a video or photos. Everything heavy happens on the phone:
  // sound (also a video's sound) -> 16 kHz mono WAV (first 60 s), video -> 5 JPEG frames, photos -> JPEG <= 1024 px.
  const AI_FILE_MAX = 25 * 1024 * 1024; const AI_CLIP_S = 60; const AI_PHOTOS = 4; const AI_FRAMES = 5;

  function toast(msg) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('show');
    clearTimeout(el._h); el._h = setTimeout(() => el.classList.remove('show'), 3600);
  }

  /** Any sound the browser can decode (mp3, m4a, ogg, wav, the sound of mp4 / webm video) -> 16 kHz mono WAV. */
  async function clipToWav(file) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('no_audio');
    const ctx = new AC();
    try {
      const bytes = await file.arrayBuffer();
      const ab = await new Promise((res, rej) => { const p = ctx.decodeAudioData(bytes, res, rej); if (p && p.then) p.then(res, rej); });
      const n = Math.min(ab.length, Math.floor(ab.sampleRate * AI_CLIP_S));
      if (n < ab.sampleRate * 0.3) throw new Error('too_short');
      const mono = new Float32Array(n);
      for (let c = 0; c < ab.numberOfChannels; c++) { const ch = ab.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += ch[i] / ab.numberOfChannels; }
      return { wav: wavBase64(downsample(mono, ab.sampleRate, 16000), 16000), seconds: Math.round(n / ab.sampleRate) };
    } finally { if (ctx.close) ctx.close().catch(() => {}); }
  }

  /** Draws an image or video frame to a JPEG (max 1024 px), returns base64 without the data: prefix. */
  function toJpeg(src, w, h) {
    const k = Math.min(1, 1024 / Math.max(w, h)); const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    let q = 0.72; let out = c.toDataURL('image/jpeg', q);
    while (out.length > 1400000 && q > 0.35) { q -= 0.15; out = c.toDataURL('image/jpeg', q); }
    return out.replace(/^data:image\/jpeg;base64,/, '');
  }

  function photoToJpeg(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => { try { resolve(toJpeg(img, img.naturalWidth, img.naturalHeight)); } catch (e) { reject(e); } URL.revokeObjectURL(url); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad_image')); };
      img.src = url;
    });
  }

  /** A handful of frames spread over the first 60 s of a video. */
  function videoFrames(file, count) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file); const v = document.createElement('video');
      const out = []; let i = 0; let dur = 0; let over = false;
      const end = (err) => { if (over) return; over = true; clearTimeout(timer); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); if (out.length) resolve(out); else reject(err || new Error('bad_video')); };
      const timer = setTimeout(() => end(new Error('timeout')), 30000);
      const next = () => { if (i >= count) return end(); v.currentTime = Math.max(0.1, dur * (i + 0.5) / count); };
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.onerror = () => end(new Error('bad_video'));
      v.onloadeddata = () => { dur = Math.min(Number.isFinite(v.duration) ? v.duration : 0, AI_CLIP_S); if (!dur) count = 1; next(); };
      v.onseeked = () => { try { if (v.videoWidth) out.push(toJpeg(v, v.videoWidth, v.videoHeight)); } catch (e) { /* skip this frame */ } i++; next(); };
      v.src = url;
    });
  }

  async function aiPage(jobId) {
    ui.dock(false); syncLangUi();
    const me = window.GMPortal && window.GMPortal.user();
    const mech = !!(me && me.role === 'mechanic');
    const files = []; // { kind: 'audio' | 'video' | 'photo', name, wav, seconds, images: [] }
    setStage(`<section class="ai-page">
      <h1>${ic('bolt', 26)} ${esc(t('aiTitle'))}</h1>
      <p class="lede">${esc(t(mech ? 'aiLedeMech' : 'aiLedeCust'))}</p>
      ${mech ? `<p class="badge ok ai-mode">${ic('wrench', 14)}${esc(t('aiMechMode'))}</p>` : ''}
      ${me ? '' : `<p class="muted small-note">${esc(t('aiSignNote'))}</p>`}
      <form class="card form ai-form" id="aiForm" novalidate>
        <button class="btn big ai-mic" id="aiDictate" type="button">${ic('mic', 26)}<span>${esc(t('aiSpeakBig'))}</span></button>
        <button class="btn ghost ai-typetoggle" id="aiTypeToggle" type="button" aria-expanded="false" aria-controls="aiTypeArea">${esc(t('aiTypeInstead'))}</button>
        ${mech ? '' : `<div class="ai-starters"><span class="muted small-note">${esc(t('aiTryThese'))}</span>${symptomChips().slice(0, 4).map((c) => `<button type="button" class="chip" data-start="${esc(c.text)}"><span class="chip-ic">${ic(c.icon, 20)}</span><span>${esc(c.label)}</span></button>`).join('')}</div>`}
        <div class="ai-typearea" id="aiTypeArea" hidden>
        <label class="field"><span>${esc(t('aiVehicle'))}</span><input id="aiVehicle" name="vehicle" maxlength="40" autocomplete="off"></label>
        <div class="ai-vchips" role="group" aria-label="${esc(t('aiVehicle'))}">${vehicleChips().slice(0, 6).map((v) => `<button type="button" class="chip" data-veh="${esc(v.text)}"><span class="chip-ic">${ic(v.icon, 20)}</span><span>${esc(v.label)}</span></button>`).join('')}</div>
        <label class="field"><span>${esc(t('aiProblem'))}</span><textarea id="aiText" name="text" rows="3" maxlength="500" placeholder="${esc(t('aiProblemPh'))}"></textarea></label>
        <div class="ai-row">
          <label class="btn ghost small file-btn">${ic('camera', 18)}<span>${esc(t('aiMediaOne'))}</span><input id="aiFiles" type="file" accept="audio/*,video/*,image/*" multiple class="visually-hidden-input"></label>
        </div>
        <p class="muted small-note">${esc(t('aiLimits'))}</p>
        <p class="muted small-note" id="aiHint" hidden>${esc(t('aiAttachHint'))}</p>
        <ul class="ai-files" id="aiList" aria-live="polite"></ul>
        </div>
        <button class="btn big" id="aiGo" type="submit" hidden>${ic('check', 20)}${esc(t('aiSubmit'))}</button>
      </form>
      <div class="ai-chathead" id="aiChatHead" hidden><span class="ai-vehtag" id="aiVehTag"></span><button class="btn ghost small" id="aiNewCheck" type="button">${ic('refresh', 18)}${esc(t('aiAgain'))}</button></div>
      <div id="aiChat" class="ai-chat" aria-live="polite"></div>
      <div id="aiQuick" class="ai-quick"></div>
      <form class="ai-chatform" id="aiChatForm" hidden novalidate>
        <input id="aiChatText" maxlength="500" autocomplete="off" placeholder="${esc(t('aiChatPh'))}" aria-label="${esc(t('aiChatPh'))}">
        <button class="btn ai-mic-small" id="aiChatMic" type="button">${ic('mic', 22)}<span>${esc(t('aiSpeakBig'))}</span></button>
        <button class="btn small" id="aiChatGo" type="submit">${esc(t('aiSend'))}</button>
      </form>
      <p class="ai-status" id="aiStatus" role="status" aria-live="polite"></p>
      <button class="btn ghost small" id="aiCancel" type="button" hidden>${esc(t('aiCancel'))}</button>
      <div id="aiActions" class="ai-row ai-actions"></div>
      <div id="aiResult"></div></section>`);
    const status = (m) => { const el = $('#aiStatus'); if (!el) return; el.textContent = m || ''; el.classList.remove('is-alert'); };
    /** A problem the person must know about: shown as an alert and spoken (many drivers listen, not read). */
    const alertMsg = (k) => { const el = $('#aiStatus'); if (!el) return; el.textContent = t(k); el.classList.add('is-alert'); try { Voice.speak(t(k), S.lang); } catch (e) { /* no voice */ } };
    const busy = (on) => { if (!$('#aiForm')) return; ['#aiGo', '#aiFiles', '#aiDictate'].forEach((q) => { if ($(q)) $(q).disabled = on; }); $('#aiForm').classList.toggle('is-busy', on); };
    let preparing = 0;

    if (jobId) {
      const r = await api('/api/jobs/' + encodeURIComponent(jobId));
      if (r.ok && r.data) { $('#aiText').value = String(r.data.problem || '').slice(0, 500); $('#aiVehicle').value = String(r.data.vehicle || '').slice(0, 40); }
    }

    const fileMsg = (k) => { alertMsg(k); }; // stays until the next action, unlike a 3 s toast
    const openType = () => { $('#aiTypeArea').hidden = false; $('#aiTypeToggle').setAttribute('aria-expanded', 'true'); };
    const syncGo = () => { $('#aiGo').hidden = !($('#aiText').value.trim().length >= 4 || files.length); }; // "Check now" only once there is something to check
    const paint = () => {
      $('#aiHint').hidden = !files.length; syncGo();
      $('#aiList').innerHTML = files.map((f, k) => `<li><span class="ai-file-ic">${ic(f.kind === 'photo' ? 'image' : f.kind === 'video' ? 'video' : 'speaker', 18)}</span>
        <span class="ai-file-name"><b>${esc(t(f.kind === 'audio' ? 'aiKindAudio' : f.kind === 'video' ? 'aiKindVideo' : 'aiKindPhoto'))}</b> ${esc(f.name)}
        <small class="muted">${[f.seconds ? t('aiSecs', f.seconds) : '', ''].filter(Boolean).join(' · ')}</small></span>
        <button class="link-btn" type="button" data-rm="${k}" aria-label="${esc(t('aiRemove') + ' ' + f.name)}">${esc(t('aiRemove'))}</button></li>`).join('');
      document.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { files.splice(Number(b.dataset.rm), 1); paint(); }; });
    };

    const add = async (list) => {
      for (const file of list) {
        const type = file.type || '';
        const kind = type.startsWith('image/') ? 'photo' : type.startsWith('video/') ? 'video' : type.startsWith('audio/') ? 'audio' : /\.(mp4|mov|webm|3gp|mkv)$/i.test(file.name) ? 'video' : /\.(mp3|m4a|aac|wav|ogg|opus|amr)$/i.test(file.name) ? 'audio' : null;
        if (!kind) { fileMsg('aiBadFile'); continue; }
        if (file.size > AI_FILE_MAX) { fileMsg('aiTooBig'); continue; }
        if (kind !== 'photo' && files.some((f) => f.kind !== 'photo')) { fileMsg('aiOneClip'); continue; }
        if (kind === 'photo' && files.filter((f) => f.kind === 'photo').length >= AI_PHOTOS) { fileMsg('aiTooMany'); continue; }
        preparing++; busy(true); status(t('aiPreparing'));
        try {
          const item = { kind, name: file.name.slice(0, 60), wav: null, seconds: 0, images: [] };
          if (kind === 'photo') item.images = [await photoToJpeg(file)];
          if (kind === 'video') item.images = await videoFrames(file, AI_FRAMES).catch(() => []);
          if (kind !== 'photo') {
            try { const a = await clipToWav(file); item.wav = a.wav; item.seconds = a.seconds; } catch (e) { if (kind === 'video' && item.images.length) toast(t('aiNoAudioTrack')); else throw e; }
          }
          if (!item.wav && !item.images.length) throw new Error('empty');
          files.push(item); paint();
        } catch (e) { fileMsg('aiBadFile'); }
        preparing--; if (!preparing) { busy(false); status(''); }
      }
    };
    $('#aiFiles').onchange = (e) => { add([...e.target.files]); e.target.value = ''; };

    $('#aiDictate').onclick = async () => {
      if (!Voice.supported) { $('#aiText').focus(); return; }
      const b = $('#aiDictate');
      if (b.classList.contains('listening')) { Voice.finish(); return; } // tap again: done speaking
      Voice.stopSpeak(); b.classList.add('listening'); b.querySelector('span').textContent = t('aiListening');
      const r = await Voice.listen(S.lang);
      if (!$('#aiDictate')) return; // left the page meanwhile
      b.classList.remove('listening'); b.querySelector('span').textContent = t('aiSpeakBig');
      if (r && r.text) S.autoListen = true; // the mic works: after this, it reopens by itself after each question
      if (r && r.error) {
        alertMsg(r.error === 'not-allowed' || r.error === 'service-not-allowed' ? 'micDenied' : ['audio-capture', 'network', 'start-failed', 'language-not-supported'].includes(r.error) ? 'micProblem' : 'aiNoSpeech');
        return;
      }
      if (r && r.text) {
        const ta = $('#aiText'); const wasEmpty = !ta.value.trim();
        ta.value = ((ta.value ? ta.value.trim() + ' ' : '') + r.text).slice(0, 500);
        openType(); syncGo();
        if (wasEmpty && Number(r.confidence) >= 0.8 && !preparing) $('#aiForm').requestSubmit(); // spoke clearly: check now, no extra tap
        else alertMsg('aiConfirmSaid'); // unsure: let them see and confirm it
      }
    };
    // vehicle and symptom chips fill the form with a tap
    document.querySelectorAll('[data-veh]').forEach((b) => { b.onclick = () => { const inp = $('#aiVehicle'); inp.value = b.querySelector('span:last-child').textContent; inp.dataset.canon = b.dataset.veh; document.querySelectorAll('[data-veh]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }; });
    document.querySelectorAll('[data-start]').forEach((b) => { b.onclick = () => { $('#aiText').value = b.dataset.start; if (!preparing) $('#aiForm').requestSubmit(); }; }); // one tap checks it
    $('#aiTypeToggle').onclick = () => { openType(); $('#aiText').focus(); };
    $('#aiText').addEventListener('input', syncGo);
    if (jobId || mech) openType(); // a mechanic's job is prefilled text
    // a short spoken welcome, once per visit, for someone who cannot read the page
    if (!mech && !jobId && !sessionStorage.getItem('gm-ai-intro')) { sessionStorage.setItem('gm-ai-intro', '1'); try { Voice.speak(t('aiIntro'), S.lang); } catch (e) { /* no voice */ } }

    // ---- chat with the agent (server keeps the conversation; falls back to the one-shot check when it is off)
    let sid = null; let lastProblem = ''; let lastVehicle = '';
    const history = []; // what was said in this chat, replayed above the card when the voice flow takes over
    const bubble = (who, text) => {
      const d = document.createElement('div'); d.className = 'ai-msg ai-msg-' + who;
      const body = document.createElement('span');
      const who2 = document.createElement('span'); who2.className = 'sr-only'; who2.textContent = t(who === 'me' ? 'aiYou' : 'aiBot') + ': '; // screen readers hear who said it
      body.append(who2, document.createTextNode(text)); d.appendChild(body);
      if (who === 'ai') { // a question missed over traffic noise can be played again
        const r = document.createElement('button'); r.type = 'button'; r.className = 'ai-replay'; r.setAttribute('aria-label', t('aiReplay')); r.innerHTML = ic('speaker', 18);
        r.onclick = () => { try { Voice.stopSpeak(); Voice.speak(text, S.lang); } catch (e) { /* no voice */ } };
        d.appendChild(r);
      }
      history.push({ who, text, el: d });
      $('#aiChat').appendChild(d); d.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return d;
    };
    let pending = null; // { el, typed }: the message being sent, taken back if it does not get through
    const sendMine = (text, typed) => { pending = { el: bubble('me', text), typed: typed ? text : '' }; };
    let typingEl = null; let typingTimer = null;
    /** "…" in the chat while the agent works, with the seconds after 8 s so a long wait is visibly alive. */
    const showTyping = () => {
      hideTyping(); const started = Date.now();
      typingEl = document.createElement('div'); typingEl.className = 'ai-msg ai-msg-ai ai-typing'; typingEl.setAttribute('aria-hidden', 'true');
      typingEl.innerHTML = '<span class="dots"><i></i><i></i><i></i></span><small></small>';
      $('#aiChat').appendChild(typingEl); typingEl.scrollIntoView({ block: 'nearest' });
      let told = false;
      typingTimer = setInterval(() => {
        const n = Math.round((Date.now() - started) / 1000);
        if (n >= 8 && typingEl) typingEl.querySelector('small').textContent = t('aiSeconds', n);
        if (n >= 8 && !told) { told = true; try { Voice.speak(t('aiStill'), S.lang); } catch (e) { /* no voice */ } } // a long silent wait sounds broken
      }, 1000);
    };
    const hideTyping = () => { clearInterval(typingTimer); if (typingEl) typingEl.remove(); typingEl = null; };
    let lastQuick = []; // the answer chips on screen, put back if a tap does not get through
    const drawQuick = (list) => {
      $('#aiQuick').innerHTML = '';
      (list || []).forEach((q) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; const icon = answerIcon(q); b.innerHTML = `${icon ? `<span class="chip-ic">${ic(icon, 18)}</span>` : ''}<span>${esc(q)}</span>`; b.onclick = () => { if (inFlight) return; sendMine(q, false); agentSend({ text: q, vehicle: '' }); }; $('#aiQuick').appendChild(b); });
    };
    let lastActions = [];
    const takeBack = () => {
      drawQuick(lastQuick); showActions(lastActions);
      if (!pending) return;
      pending.el.remove();
      const k = history.map((h) => h.el).lastIndexOf(pending.el); if (k >= 0) history.splice(k, 1); // not replayed later either
      if (pending.typed && sid) $('#aiChatText').value = pending.typed; // Hindi typing is slow: never lose it
      pending = null;
    };
    let inFlight = false; // one turn at a time: a double tap on a chip must not send twice
    const chatBusy = (on) => { if (!$('#aiChatForm')) return; ['#aiChatText', '#aiChatMic', '#aiChatGo'].forEach((q) => { $(q).disabled = on; }); document.querySelectorAll('#aiQuick button, #aiActions button').forEach((b) => { b.disabled = on; }); };
    const showActions = (list) => {
      const box = $('#aiActions'); box.innerHTML = '';
      (list || []).forEach((a) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = a.type === 'call_mechanic' ? 'btn ai-call' : 'btn ghost small';
        b.textContent = a.label || t(a.type === 'open_job' ? 'aiActJob' : 'aiActCall');
        b.onclick = () => {
          if (a.type === 'open_job' && a.params && a.params.id) location.hash = '#/job/' + encodeURIComponent(a.params.id);
          else if (a.type === 'call_mechanic') {
            if (window.GMPortal) window.GMPortal.setPendingHelp({ problem: lastProblem.slice(0, 200), symptomId: 'ai', light: 'amber', estimate: null, vehicle: lastVehicle });
            location.hash = '#/help';
          }
        };
        box.appendChild(b);
      });
    };
    /** One chat turn. Returns true when handled; false = agent not available on the first turn, use the one-shot check instead. */
    const agentSend = async (args) => {
      if (inFlight) return true;
      inFlight = true;
      try { return await agentTurn(args); } finally { inFlight = false; }
    };
    let turnToken = 0; // bumped by Cancel or the time cap: an answer that arrives after that is ignored
    const WAIT_CAP = 45000;
    const giveUp = (msg) => { turnToken++; busy(false); chatBusy(false); hideTyping(); $('#aiCancel').hidden = true; takeBack(); if (msg) { alertMsg(msg); offerMechanic(); } else status(''); return true; };
    /** "Call a mechanic" next to any "try again" message, unless one is already there. */
    const offerMechanic = () => {
      if (document.querySelector('#aiActions .ai-call')) return;
      const c = document.createElement('button'); c.type = 'button'; c.className = 'btn ai-call'; c.innerHTML = `${ic('wrench', 18)}${esc(t('getMechanic'))}`;
      c.onclick = () => { if (window.GMPortal) window.GMPortal.setPendingHelp({ problem: (lastProblem || '').slice(0, 200), symptomId: 'ai', light: 'amber', estimate: null, vehicle: lastVehicle }); location.hash = '#/help'; };
      $('#aiActions').appendChild(c);
    };
    const agentTurn = async (args) => {
      const turnId = Math.random().toString(36).slice(2) + Date.now().toString(36);
      const tok = ++turnToken; const started = Date.now();
      let cancel; const cancelled = new Promise((r) => { cancel = r; });
      const btn = $('#aiCancel'); btn.hidden = false; btn.onclick = () => cancel('cancel');
      const capTimer = setTimeout(() => cancel('cap'), WAIT_CAP);
      try {
        for (;;) { // a dropped answer on 2G: ask again for the SAME turn, never run it twice
          const res = await Promise.race([agentTurnOnce(args, turnId, tok), cancelled]);
          if (res === 'cancel') return giveUp('');
          if (res === 'cap') return giveUp('aiTooLong');
          if (res !== 'again') return res;
          if (Date.now() - started + 4000 >= WAIT_CAP) return giveUp('aiTooLong');
          status(t('aiWait'));
          const r2 = await Promise.race([new Promise((r) => setTimeout(r, 4000)), cancelled]);
          if (r2 === 'cancel') return giveUp('');
          if (r2 === 'cap') return giveUp('aiTooLong');
        }
      } finally { clearTimeout(capTimer); btn.hidden = true; }
    };
    const agentTurnOnce = async ({ text, vehicle, clip, images, voice }, turnId, tok) => {
      lastProblem = lastProblem || text; lastVehicle = lastVehicle || vehicle || '';
      busy(true); chatBusy(true); status(t('aiThinking')); $('#aiQuick').innerHTML = ''; $('#aiActions').innerHTML = '';
      showTyping(); if (!sid) { try { Voice.speak(t('aiWait'), S.lang); } catch (e) { /* no voice */ } } // a listening driver hears the wait
      const r = await api('/api/agent/turn', { sessionId: sid || undefined, turnId, text, vehicle, lang: S.lang, state: S.state, jobId: jobId || undefined,
        audio: clip && clip.wav ? clip.wav : undefined, images: images && images.length ? images : undefined, mediaKind: clip ? clip.kind : (images && images.length ? 'photo' : undefined), voice: voice ? true : undefined });
      hideTyping();
      if (!$('#aiChat')) return 'stale'; // the person left this page while waiting
      if (tok !== turnToken) return 'stale'; // cancelled or timed out meanwhile: the screen has moved on
      busy(false); chatBusy(false); status('');
      if (sid && (r.status === 0 || r.status >= 500 || (r.ok && r.data && r.data.status === 'in_progress'))) return 'again'; // mid-chat: resend the same turn
      if (!r.ok) {
        const err = r.status === 413 ? 'aiServerBig' : r.status === 429 ? 'aiSlow' : ['bad_audio', 'bad_image', 'too_many_images'].includes(r.data && r.data.error) ? 'aiBadFile' : r.status === 0 ? 'netErr' : r.status >= 500 ? 'aiDown' : 'aiOff';
        takeBack(); alertMsg(err); offerMechanic(); return true;
      }
      const d = r.data;
      if (d.status === 'no_speech') { takeBack(); alertMsg('aiNoSpeech'); (sid ? $('#aiChatText') : $('#aiText')).focus(); return true; }
      if (d.status === 'busy' && !sid) { takeBack(); return false; } // daily agent budget used up: the one-shot check answers instead
      if (d.status === 'busy' || d.status === 'in_progress') { takeBack(); alertMsg('aiBusy'); offerMechanic(); return true; }
      if (d.status === 'session_full' || d.status === 'expired') { const draft = pending && pending.typed; takeBack(); chatOver(draft); return true; }
      if (d.status === 'unavailable' || d.status === 'unsupported_role') { takeBack(); if (!sid) return false; alertMsg('aiDown'); offerMechanic(); return true; }
      if (voice && pending && d.input && d.input.transcript) { // the spoken answer: show the words the server heard
        const h = history.find((x) => x.el === pending.el);
        const node = pending.el.querySelector('span') && pending.el.querySelector('span').lastChild;
        if (node) node.textContent = d.input.transcript;
        if (h) h.text = d.input.transcript;
      }
      pending = null;
      if (!sid) { sid = d.sessionId; $('#aiForm').hidden = true; $('#aiChatForm').hidden = false; showHead(); }
      if (!lastProblem && d.input && d.input.transcript) lastProblem = d.input.transcript; // a voice clip: the mechanic still gets the problem
      if (d.reply) {
        bubble('ai', d.reply);
        if (!d.diagnosis) {
          try {
            const spoken = Voice.speak(d.reply, S.lang);
            // the mic opens by itself after a question once the person has used it (no hunting for the button each turn)
            if (d.asking && S.autoListen && spoken && spoken.then) spoken.then(() => { if (!inFlight && sid && !$('#aiChatForm').hidden) $('#aiChatMic').click(); });
          } catch (e) { /* no voice on this device */ }
        }
      }
      lastQuick = d.quickReplies || [];
      drawQuick(lastQuick);
      saveChat();
      lastActions = d.actions || []; showActions(lastActions);
      if (d.diagnosis) {
        const dg = d.diagnosis;
        $('#aiChatForm').hidden = true;
        if (dg.persona === 'mechanic') { clearChat(); if (dg.status === 'danger') { try { Voice.speak(t('dangerDo1') + ' ' + t('dangerDo2'), S.lang); } catch (e) { /* no voice */ } } showMechAi(dg, jobId); }
        else { clearChat(); dg.fromChat = true; showResultHere(dg); }
      } else if (d.turnsLeft === 0) chatOver();
      return true;
    };
    /** The driver's card on this page, under the chat: the conversation stays where it was (the dock brings the actions). */
    function showResultHere(dg) {
      $('#aiChatForm').hidden = true; $('#aiQuick').innerHTML = '';
      $('#aiResult').innerHTML = '<div class="log" id="log" aria-live="polite"></div>';
      ui.dock(true);
      runFlow(async () => {
        await showDiagnosis(dg);
        if (dg.status !== 'danger') await say(t('aiNote'));
        await driverActions(dg);
      });
    }
    /** The chat cannot go on: no dead composer, a clear way to start again. */
    const chatOver = (draft) => {
      $('#aiChatForm').hidden = true; alertMsg('aiChatFull'); clearChat();
      if (!document.querySelector('#aiActions .ai-call')) { // the honest next step when the AI could not decide
        const c = document.createElement('button'); c.type = 'button'; c.className = 'btn ai-call'; c.innerHTML = `${ic('wrench', 18)}${esc(t('getMechanic'))}`;
        c.onclick = () => { if (window.GMPortal) window.GMPortal.setPendingHelp({ problem: lastProblem.slice(0, 200), symptomId: 'ai', light: 'amber', estimate: null, vehicle: lastVehicle }); location.hash = '#/help'; };
        $('#aiActions').appendChild(c);
      }
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost'; b.innerHTML = `${ic('refresh', 18)}${esc(t('aiAgain'))}`;
      // a new check starts with what they had just typed, so it is not lost
      b.onclick = async () => { await aiPage(jobId); if (draft && $('#aiText')) $('#aiText').value = draft; };
      $('#aiActions').appendChild(b); // next to any call-mechanic / open-job button, not instead of it
    };
    $('#aiChatForm').onsubmit = (e) => {
      e.preventDefault();
      const v = $('#aiChatText').value.trim(); if (v.length < 2 || inFlight) return;
      $('#aiChatText').value = ''; sendMine(v, true); agentSend({ text: v, vehicle: '' });
    };
    $('#aiChatMic').onclick = async () => {
      if (!Voice.supported) { $('#aiChatText').focus(); return; }
      const b = $('#aiChatMic'); const label = b.querySelector('span');
      if (b.classList.contains('listening')) { Voice.finish(); return; } // tap again: done speaking
      Voice.stopSpeak(); // never record the app's own voice reading the question
      b.classList.add('listening'); label.textContent = t('aiListening'); status(t('aiListening'));
      ['#aiChatText', '#aiChatGo'].forEach((q) => { $(q).disabled = true; });
      if (sid && Voice.useCloud()) { // one request: the agent's own route turns the speech into words (no separate /api/stt round trip)
        const rec = await Voice.record();
        if (!$('#aiChatMic')) return;
        b.classList.remove('listening'); ['#aiChatText', '#aiChatGo'].forEach((q) => { $(q).disabled = false; }); label.textContent = t('aiSpeakBig'); status('');
        if (rec.error === 'aborted') return;
        if (rec.error) { S.autoListen = false; alertMsg(rec.error === 'not-allowed' ? 'micDenied' : 'micProblem'); return; }
        if (!rec.spoke) { alertMsg('aiNoSpeech'); return; }
        S.autoListen = true;
        if (inFlight) return;
        sendMine('…', false);
        agentSend({ text: '', vehicle: '', clip: { wav: wavBase64(rec.pcm, rec.rate), kind: 'audio' }, voice: true });
        return;
      }
      const r = await Voice.listen(S.lang);
      if (!$('#aiChatMic')) return;
      b.classList.remove('listening'); ['#aiChatText', '#aiChatGo'].forEach((q) => { $(q).disabled = false; }); label.textContent = t('aiSpeakBig'); status('');
      if (r && r.text) S.autoListen = true;
      if (r && r.error) { // same wording as the main flow: permission, a broken mic or network, or simply nothing heard
        alertMsg(r.error === 'not-allowed' || r.error === 'service-not-allowed' ? 'micDenied' : ['audio-capture', 'network', 'start-failed', 'language-not-supported'].includes(r.error) ? 'micProblem' : 'aiNoSpeech');
        return;
      }
      if (r && r.text && !(Number(r.confidence) >= 0.8)) { $('#aiChatText').value = r.text.slice(0, 500); alertMsg('aiConfirmSaid'); $('#aiChatGo').focus(); return; } // unsure: let them check it
      if (r && r.text) { $('#aiChatText').value = r.text.slice(0, 500); $('#aiChatForm').requestSubmit ? $('#aiChatForm').requestSubmit() : $('#aiChatForm').dispatchEvent(new Event('submit', { cancelable: true })); }
    };

    // ---- the chat survives a reload or the phone killing the tab (sessionStorage), and has a head with vehicle + New check
    const STORE = 'gm-ai-chat';
    function saveChat() { try { sessionStorage.setItem(STORE, JSON.stringify({ jobId: jobId || '', sid, lastQuick, lastActions, lastProblem, lastVehicle, msgs: history.map((h) => ({ who: h.who, text: h.text })) })); } catch (e) { /* storage full or off */ } }
    function clearChat() { try { sessionStorage.removeItem(STORE); } catch (e) { /* ignore */ } }
    function showHead() { $('#aiChatHead').hidden = false; $('#aiVehTag').textContent = lastVehicle || ''; }
    $('#aiNewCheck').onclick = () => { turnToken++; clearChat(); aiPage(jobId); }; // the old turn's answer is then ignored
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      if (saved && saved.sid && saved.jobId === (jobId || '')) {
        sid = saved.sid; lastProblem = saved.lastProblem || ''; lastVehicle = saved.lastVehicle || ''; lastQuick = saved.lastQuick || [];
        (saved.msgs || []).forEach((m) => bubble(m.who, m.text));
        lastActions = saved.lastActions || [];
        $('#aiForm').hidden = true; $('#aiChatForm').hidden = false; showHead(); drawQuick(lastQuick); showActions(lastActions);
      }
    } catch (e) { clearChat(); }

    $('#aiForm').onsubmit = async (e) => {
      e.preventDefault();
      if (preparing) return;
      const vi = $('#aiVehicle'); const text = $('#aiText').value.trim();
      const picked = document.querySelector('[data-veh][aria-pressed="true"] span:last-child');
      const vehicle = picked && vi.dataset.canon && picked.textContent === vi.value.trim() ? vi.dataset.canon : vi.value.trim(); // a Hindi chip label still sends the canonical name
      const clip = files.find((f) => f.kind !== 'photo');
      const images = [...(clip ? clip.images : []), ...files.filter((f) => f.kind === 'photo').flatMap((f) => f.images)].slice(0, 6);
      if (text.length < 4 && !clip && !images.length) { status(t('aiNeedInput')); $('#aiText').focus(); return; }
      // a danger the rules know needs no sign-in: the stop screen comes first, sign-in only for the AI follow-up
      if (text.length >= 4) {
        const pre = await api('/api/diagnose', { text, vehicleText: vehicle, state: S.state });
        if (pre.ok && pre.data && pre.data.status === 'danger') {
          const dg = { ...pre.data, fromChat: true };
          $('#aiForm').hidden = true; return showResultHere(dg);
        }
      }
      const u = window.GMPortal ? await window.GMPortal.ensureLogin() : null;
      if (!u) { alertMsg('loginNeeded'); return; }
      if (S.cfg.agent && (u.role === 'customer' || u.role === 'mechanic')) {
        sendMine(text || (clip ? t(clip.kind === 'video' ? 'aiKindVideo' : 'aiKindAudio') : t('aiKindPhoto')), false);
        if (await agentSend({ text, vehicle, clip, images })) return;
        $('#aiChat').innerHTML = ''; // the agent is off: carry on with the one-shot check below
      }
      busy(true); status(t('aiSending'));
      const r = await api('/api/diagnose-ai', { text, vehicle, lang: S.lang, state: S.state, audio: clip && clip.wav ? clip.wav : undefined, images: images.length ? images : undefined, mediaKind: clip ? clip.kind : (images.length ? 'photo' : undefined) });
      busy(false); status('');
      if (!r.ok) {
        const err = r.status === 413 ? 'aiServerBig' : r.status === 429 ? 'aiSlow' : ['bad_audio', 'bad_image', 'too_many_images'].includes(r.data && r.data.error) ? 'aiBadFile' : r.status === 0 ? 'netErr' : r.status >= 500 ? 'aiDown' : 'aiOff';
        status(t(err)); return;
      }
      const d = r.data;
      if (d.status === 'quota') { // stay on the page with the problem kept: a paywall must not replace a breakdown
        status(t('aiQuota')); $('#aiActions').innerHTML = '';
        const call = document.createElement('button'); call.type = 'button'; call.className = 'btn'; call.innerHTML = `${ic('wrench', 18)}${esc(t('getMechanic'))}`;
        call.onclick = () => { if (window.GMPortal) window.GMPortal.setPendingHelp({ problem: text.slice(0, 200), symptomId: 'ai', light: 'amber', estimate: null, vehicle }); location.hash = '#/help'; };
        const plans = document.createElement('button'); plans.type = 'button'; plans.className = 'btn ghost'; plans.textContent = t('seePlans'); plans.onclick = () => { location.hash = '#/plans'; };
        $('#aiActions').append(call, plans); return;
      }
      if (d.status === 'not_vehicle') { status(t('aiNotVehicle')); return; }
      if (d.status === 'no_speech') { status(t('aiNoSpeech')); $('#aiText').focus(); return; }
      if (d.status === 'unavailable') { status(t('aiOff')); return; }
      if (d.persona === 'mechanic') { if (d.status === 'danger') { try { Voice.speak(t('dangerDo1') + ' ' + t('dangerDo2'), S.lang); } catch (e) { /* no voice */ } } return showMechAi(d, jobId); }
      runFlow(async () => {
        startLog([t('stepProblem'), t('stepVehicle'), t('stepResult'), t('stepPart')]);
            await showDiagnosis(d);
        if (d.status !== 'danger') await say(t('aiNote') + (d.remaining != null ? ' ' + t('aiLeft', d.remaining) : ''));
        await driverActions(d);
      });
    };
  }

  /** The mechanic's answer: checks to confirm each cause, repair steps, parts with spec, time and pitfalls. */
  function showMechAi(d, jobId) {
    const verdict = { green: t('verdictGreen'), amber: t('verdictAmber'), red: t('verdictRed') }[d.light];
    const li = (xs) => xs.map((x) => `<li>${esc(x)}</li>`).join('');
    const causes = d.causes.map((c, i) => `<details class="ai-cause" ${i === 0 ? 'open' : ''}><summary><span class="n">${i + 1}</span><b>${esc(pick(c))}</b>
        <span class="cause-price">${c.cost ? money(c.cost.min) + '–' + money(c.cost.max) : ''}</span></summary>
        ${c.checks && c.checks.length ? `<h4>${esc(t('aiChecks'))}</h4><ol>${li(c.checks)}</ol>` : ''}
        ${c.fixSteps && c.fixSteps.length ? `<h4>${esc(t('aiFix'))}</h4><ol>${li(c.fixSteps)}</ol>` : ''}
        ${c.parts && c.parts.length ? `<h4>${esc(t('aiParts'))}</h4><ul class="ai-parts">${c.parts.map((p) => `<li><span>${esc(titleCase(p.name))}${p.spec ? ` <small class="muted">${esc(p.spec)}</small>` : ''} × ${p.qty}</span><b>${money(p.price * p.qty)}</b></li>`).join('')}</ul>` : ''}
        ${c.timeHours ? `<p class="muted">${ic('clock', 14)} ${esc(t('aiTime', c.timeHours[0], c.timeHours[1]))}</p>` : ''}</details>`).join('');
    const box = $('#aiResult'); if (!box) return;
    box.innerHTML = `<section class="card board board-${esc(d.light)} ai-mech">
      <div class="board-head">${signSvg(d.light)}<div><div class="board-sub">${esc(pick(d.symptom))}${d.vehicle ? ' · ' + esc(vName(d.vehicle)) : ''}</div><div class="board-verdict">${esc(verdict)}</div></div></div>
      <div class="board-body">
        ${d.cost ? `<div class="estimate"><div class="estimate-label">${esc(t('aiEstimate'))}</div><div class="estimate-val">${money(d.cost.min)} – ${money(d.cost.max)}</div>${d.status === 'danger' ? '' : `<div class="estimate-note">${esc(t('aiNote'))}</div>`}</div>` : ''}
        ${aiExtras(d)}
        <div><h3>${esc(t('causes'))}</h3>${causes}</div>
        ${d.pitfalls && d.pitfalls.length ? `<div><h3>${esc(t('aiPitfalls'))}</h3><ul>${li(d.pitfalls)}</ul></div>` : ''}
        ${catBlock(d)}
        ${d.remaining != null ? `<p class="muted">${esc(t('aiLeft', d.remaining))}</p>` : ''}
        <div class="ai-row">${jobId ? `<button class="btn" type="button" id="aiBack">${esc(t('aiBackJob'))}</button>` : ''}<button class="btn ghost" type="button" id="aiAgain">${ic('refresh', 18)}${esc(t('aiAgain'))}</button></div>
      </div></section>`;
    if ($('#aiBack')) $('#aiBack').onclick = () => { location.hash = '#/job/' + jobId; };
    $('#aiAgain').onclick = () => aiPage(jobId);
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------------------------------------------------------------- boot ----
  async function route() {
    if (location.hash === '#admin') { location.hash = '#/admin'; return; }
    const ai = location.hash.match(/^#\/ai(?:\/([\w-]{1,40}))?$/);
    if (ai) { leaveFlow(); if (window.GMPortal) window.GMPortal.leave(); return S.cfg ? aiPage(ai[1] || '') : undefined; }
    if (location.hash.startsWith('#/') && window.GMPortal) { leaveFlow(); return window.GMPortal.handle(location.hash); }
    if (window.GMPortal) window.GMPortal.leave();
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

    $('#accountBtn').onclick = () => { location.hash = window.GMPortal && window.GMPortal.user() ? '#/me' : '#/login'; };
    $('#homeBtn').onclick = () => { if (location.hash) location.hash = ''; else if (S.cfg) renderHome(); };
    document.querySelectorAll('[data-l]').forEach((b) => {
      b.onclick = () => {
        if (S.lang === b.dataset.l) return;
        S.lang = b.dataset.l; store.set('lang', S.lang); syncLangUi(); fillSheet();
        if (S.cfg && !S.pending && !document.querySelector('#lf2') && !(/^#\/ai/.test(location.hash) && sessionStorage.getItem('gm-ai-chat'))) route(); // redraw in the new language (not over a sign-in code being typed)
      };
    });
    $('#stateSelect').onchange = (e) => { S.state = e.target.value; store.set('state', S.state); if (S.cfg && !location.hash) renderHome(); };
    $('#mic').onclick = () => {
      if (!Voice.supported) { $('#typeInput').focus(); return; }
      if (!S.pending) { Voice.stopSpeak(); S.autoListen = true; return; } // tap while the app talks = skip ahead and listen
      if (S.pending.listening) { Voice.finish(); return; }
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
    window.addEventListener('offline', () => { S.offline = true; ui.banner(); });
    window.addEventListener('online', () => { S.offline = false; ui.banner(); });
    S.offline = navigator.onLine === false;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--dock-h', $('#dock').offsetHeight + 'px'));
    ro.observe($('#dock'));

    // Installable app + works as a shell when the network drops. Only on https or localhost.
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw.js').catch(() => { /* optional */ });
    }

    await startWithConfig();
  }

  /** Fetches the server settings and opens the app. Offline or on a bad link it starts from the last good copy, or shows a retry. */
  let booting = false;
  async function startWithConfig() {
    let cfg = await api('/api/config');
    if (cfg.ok) { try { localStorage.setItem('gm_cfg', JSON.stringify(cfg.data)); } catch (e) { /* private mode */ } } else {
      let saved = null; try { saved = JSON.parse(localStorage.getItem('gm_cfg') || 'null'); } catch (e) { /* ignore */ }
      if (saved) cfg = { ok: true, data: saved };
    }
    if (!cfg.ok) {
      setStage(`<h1>${esc(t('netDownTitle'))}</h1><p class="lede">${esc(t('netDownBody'))}</p><div class="btn-row"><button class="btn" id="bootRetry" type="button">${esc(t('retry'))}</button></div>`);
      const again = () => { window.removeEventListener('online', again); if (booting) return; booting = true; startWithConfig().finally(() => { booting = false; }); };
      $('#bootRetry').onclick = (e) => { e.currentTarget.disabled = true; again(); }; window.addEventListener('online', again);
      return;
    }
    S.cfg = cfg.data;
    // the stop-now warning must play the moment it is needed, not after a voice download
    setTimeout(() => Voice.warmStudio(['hi', 'en'].map((l) => [speakable(T[l].danger), l])), 3000);

    if (!window.isSecureContext) S.bannerKey = 'insecure';
    else if (!Voice.supported) S.bannerKey = 'noVoice';
    else setTimeout(() => { if ('speechSynthesis' in window && !Voice.chosenVoice(S.lang) && !(S.cfg.tts && S.studio)) { S.bannerKey = 'noTts'; ui.banner(); } }, 1800);
    ui.banner();
    route();
  }

  // shared with portal.js (accounts, live tracking, payments, ratings)
  window.GMApp = { S, t, esc, api, ic, money, pick, vName, titleCase, stateName, ui, Voice, setStage, syncLangUi, renderHome, store, signSvg, AVATAR, STAR, mechanicFlow: () => runFlow(mechanicFlow), startPartOrder: () => runFlow(orderEntryFlow), aiCheck: (jobId) => { location.hash = '#/ai' + (jobId ? '/' + jobId : ''); } };

  boot();
})();
