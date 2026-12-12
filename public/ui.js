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
      roleDriverSub: 'दिक्कत बताएँ, खर्च जानें, पार्ट मँगाएँ',
      roleMechSub: 'पास के काम लें, लाइव लोकेशन, बिल और पेमेंट',
      sosTitle: 'गाड़ी रुकी? मैकेनिक बुलाएँ', sosSub: 'पास का मैकेनिक, लाइव लोकेशन के साथ', alsoFor: 'इनके लिए भी:', roleShop: 'पार्ट दुकान', roleRider: 'डिलीवरी', roleAdmin: 'एडमिन',
      how1: 'बोलिए', how1s: 'अपनी भाषा में दिक्कत बताइए',
      how2: 'जानिए', how2s: 'संभावित कारण, सुरक्षा और अंदाज़न खर्च',
      how3: 'मँगाइए', how3s: 'सही पार्ट, उसी बातचीत में',
      change: 'बदलें', privacy: 'गोपनीयता',
      stepProblem: 'दिक्कत', stepVehicle: 'गाड़ी', stepResult: 'नतीजा', stepPart: 'पार्ट',
      stepVehicleAsk: 'गाड़ी चुनें', cancelFlow: 'रद्द करें',
      stepJob: 'काम', stepConfirm: 'पुष्टि', stepSaved: 'दर्ज',
      askProblem: 'गाड़ी में क्या दिक्कत है? माइक दबाकर बोलिए।',
      askProblemAgain: 'फिर से बताइए। जैसे: इंजन से खट-खट की आवाज़ आ रही है।',
      unknownSymptom: 'यह दिक्कत मुझे समझ नहीं आई।', askAi: (n) => `AI से जाँच करवाएँ? इसमें आपकी ${n} में से एक जाँच लगेगी।`, aiThinking: 'AI देख रहा है…', aiQuota: 'इस महीने की मुफ़्त AI जाँच खत्म। प्लान लेकर और जाँच पाएँ।', aiOff: 'अभी AI जाँच उपलब्ध नहीं है। थोड़ा अलग तरह से बताइए।', aiNotVehicle: 'यह गाड़ी की दिक्कत नहीं लगी। गाड़ी की दिक्कत बताइए।', aiTag: 'AI अनुमान', aiNote: 'यह AI का अनुमान है, पक्का निदान नहीं। पार्ट और कीमत मैकेनिक से पक्की करवाइए।', aiLeft: (n) => `अब ${n} AI जाँच बाकी`, seePlans: 'प्लान देखें',
      aiAsk: 'गाड़ी जाँच', aiHomeTitle: 'AI जाँच', aiHomeSub: 'बोलें, लिखें या इंजन की आवाज़ / वीडियो / फ़ोटो भेजें', aiTitle: 'गाड़ी की जाँच',
      aiLedeCust: 'बोलिए, गाड़ी में क्या हुआ।',
      aiLedeMech: 'खराबी लिखिए या बोलिए, या आवाज़, वीडियो या फ़ोटो जोड़िए। AI जाँचने के तरीके, ठीक करने के कदम और पार्ट बताएगा।',
      aiVehicle: 'गाड़ी (जैसे टाटा ऐस)', aiProblem: 'दिक्कत क्या है?', aiProblemPh: 'जैसे: ठंडे इंजन में खटखट की आवाज़', aiSpeak: 'बोलकर लिखें', aiListening: 'सुन रहे हैं…',
      aiAttach: 'आवाज़ / वीडियो / फ़ोटो जोड़ें', aiCamera: 'फ़ोटो / वीडियो लें', aiAttachHint: 'एक आवाज़ या वीडियो और 4 फ़ोटो तक भेज सकते हैं। आवाज़ और तस्वीरें सिर्फ़ संकेत हैं।',
      aiSubmit: 'जाँच करें', aiPreparing: 'फ़ाइल तैयार हो रही है…', aiSending: 'भेज रहे हैं, AI देख रहा है…', aiNeedInput: 'दिक्कत बताइए या कोई फ़ाइल जोड़िए।',
      aiTooBig: 'फ़ाइल बहुत बड़ी है (25 MB तक)।', aiOneClip: 'एक ही आवाज़ या वीडियो जोड़ सकते हैं।', aiTooMany: '4 फ़ोटो तक जोड़ सकते हैं।', aiBadFile: 'यह फ़ाइल नहीं खुली। दूसरी फ़ाइल आज़माइए।',
      aiNoAudioTrack: 'वीडियो की आवाज़ नहीं पढ़ पाए, सिर्फ़ तस्वीरें भेजेंगे।', aiNoSpeech: 'आवाज़ साफ़ नहीं आई। बटन दबाकर फिर से बोलिए, या लिखकर बताइए।', aiServerBig: 'फ़ाइल बहुत बड़ी है, छोटी क्लिप भेजिए।', aiSlow: 'एक घंटे में बहुत जाँचें हो गईं। थोड़ी देर बाद कोशिश करें।',
      aiKindAudio: 'आवाज़', aiKindVideo: 'वीडियो', aiKindPhoto: 'फ़ोटो', aiFrames: (n) => `${n} तस्वीरें`, aiSecs: (n) => `${n} सेकंड`, aiRemove: 'हटाएँ',
      aiSafeLabel: 'गाड़ी चलाना', aiSafe_yes: 'चला सकते हैं', aiSafe_short_distance: 'धीरे, पास के गैराज तक ही', aiSafe_no: 'गाड़ी न चलाएँ',
      aiUrgLabel: 'कब ठीक कराएँ', aiUrg_now: 'अभी', aiUrg_today: 'आज ही', aiUrg_this_week: 'इस हफ़्ते', aiUrg_when_convenient: 'जब सुविधा हो',
      aiNextStep: 'अगला कदम', aiAdvice: 'अभी क्या करें', aiMediaNotes: 'आवाज़ / तस्वीरों से', aiHeard: 'रिकॉर्डिंग में सुना', aiChecks: 'पक्का करने के लिए जाँचें', aiFix: 'ठीक करने के कदम', aiParts: 'पार्ट',
      aiTime: (a, b) => `समय: ${a}–${b} घंटे`, aiPitfalls: 'ध्यान रखें', aiBackJob: 'काम पर वापस', aiAgain: 'नई जाँच', aiChatPh: 'अपना जवाब लिखें…', aiWait: 'एक मिनट, देख रहा हूँ।', aiSend: 'भेजें', aiChatFull: 'पक्का नहीं कह पाए। मैकेनिक से दिखवाइए, या नई जाँच शुरू कीजिए।', aiBusy: 'अभी बहुत भीड़ है। थोड़ी देर बाद कोशिश करें।', aiActCall: 'मैकेनिक बुलाएँ', aiActJob: 'काम खोलें', aiMechMode: 'मैकेनिक के लिए तकनीकी जवाब', aiEstimate: 'खर्च का अंदाज़ा',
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
      danger: 'गाड़ी को तुरंत किसी सुरक्षित जगह रोक दीजिए।', dangerTitle: 'रुकिए', dangerDo1: 'गाड़ी तुरंत किसी सुरक्षित जगह रोक दीजिए।', dangerDo2: 'इंजन बंद कीजिए। गाड़ी मत चलाइए।', dangerCall: 'मैकेनिक को यहाँ बुलाएँ', dangerWhy: 'क्यों? (वजह और खर्च)',
      aiSpeakBig: 'बोलिए', aiStill: 'अभी देख रहा हूँ…', aiTypeInstead: 'लिखकर बताइए', aiMediaOne: 'फ़ोटो / वीडियो / आवाज़ भेजें', aiLimits: '1 आवाज़ या वीडियो, 4 फ़ोटो तक',
      hazFire: 'गाड़ी से दूर हटिए। बीड़ी-सिगरेट या आग पास न लाइए।', hazBrake: 'हैज़र्ड लाइट जलाइए, पीछे चेतावनी तिकोन रखिए।', hazTyre: 'धीरे से किनारे लगाइए, हैज़र्ड लाइट जलाइए।', hazGeneric: 'हैज़र्ड लाइट जलाइए और सड़क से हटकर खड़े रहिए।',
      call112: '112 पर कॉल', call101: '101 फ़ायर', moreDetails: 'और जानकारी (पार्ट और गैराज)', aiDown: 'AI अभी बंद है। मैकेनिक बुलाएँ या थोड़ी देर बाद कोशिश कीजिए।', aiSignNote: 'पहली बार आपका फ़ोन नंबर चाहिए होगा।',
      aiYou: 'आप', aiBot: 'गाड़ी मित्र', aiIntro: 'गाड़ी में क्या हुआ? बड़ा बटन दबाकर बोलिए।', aiSeconds: (n) => `${n} सेकंड…`, aiConfirmSaid: 'यही कहा? ठीक हो तो भेजें दबाइए।',
      fbYes: 'मदद मिली', fbNo: 'मदद नहीं मिली', signStop: 'रुकिए', signWarn: 'सावधान', signOk: 'ठीक है', aiTryThese: 'या इनमें से चुनें', aiReplay: 'फिर से सुनें', aiCancel: 'रद्द करें', aiTooLong: 'जवाब आने में बहुत देर हो रही है। मैकेनिक बुलाएँ या फिर से कोशिश कीजिए।',
      lightGreen: 'गाड़ी चलाना ठीक है।', lightAmber: 'जल्दी किसी गैराज में दिखाइए।', lightRed: 'गाड़ी तुरंत रोकिए।',
      verdictGreen: 'चलाना ठीक है', verdictAmber: 'जल्दी गैराज में दिखाएँ', verdictRed: 'तुरंत रुकिए',
      causes: 'संभावित कारण और खर्च', causesSay: 'संभावित कारण हैं:',
      mostLikely: 'सबसे संभावित',
      estLabel: 'अंदाज़न खर्च (पार्ट + मज़दूरी)',
      estSub: (x) => `सबसे संभावित कारण: ${x}`,
      estParts: (n) => `इसमें लगभग ${n} का पार्ट शामिल है`,
      estNote: 'रायपुर की आम कीमतें। असली खर्च गैराज और पार्ट की कंपनी पर निर्भर करता है।', estNoteList: 'पार्ट की कीमत हमारी सूची से (छूट और GST सहित) + मज़दूरी का अनुमान।', listTag: 'सूची कीमत',
      noPrice: 'इस हालत में मरम्मत नहीं, मदद बुलाएँ और गाड़ी बंद रखिए।',
      costSay: (a, b) => `सबसे संभावित कारण पर अंदाज़न खर्च ${a} से ${b} रुपये।`,
      garages: 'पास के भरोसेमंद गैराज', garagesSoon: 'इस शहर के गैराज जल्द जुड़ेंगे।',
      getMechanic: 'मैकेनिक बुलाएँ', loginNeeded: 'आगे बढ़ने के लिए पहले लॉग इन कीजिए।',
      dispatching: 'मैकेनिक बुला रहा हूँ…', dispatchAsk: 'क्या मैं मैकेनिक बुलाऊँ? आपकी लाइव लोकेशन भेजी जाएगी।',
      dispatchSent: 'मैकेनिक बुला लिया गया है। लाइव ट्रैकिंग खोल रहा हूँ।', dispatchFailed: 'मैकेनिक बुलाया नहीं जा सका। फॉर्म खोल रहा हूँ।',
      dispatchNoLoc: 'लोकेशन नहीं मिली। फॉर्म में खुद लोकेशन साझा कीजिए।', activeJob: 'आपका मैकेनिक पहले से बुला हुआ है। उसी की ट्रैकिंग खोल रहा हूँ।',
      needLoc: 'कृपया लोकेशन की अनुमति दीजिए।', nearGarages: 'पास के गैराज', garagesFinding: 'आस-पास के गैराज ढूँढ रहा हूँ…',
      garagesSay: (n) => `${n} गैराज या पार्ट्स की दुकानें मिलीं।`, garagesNone: 'इतनी दूरी में कोई गैराज नहीं मिला।',
      garagesTop: (list) => `सबसे पास में: ${list}।`, garagesOpenAsk: 'पूरी सूची और नक्शा खोलूँ?',
      typeShop: 'पार्ट्स दुकान', typeGarage: 'गैराज',
      catTitle: (v) => (v ? `कैटलॉग में ${v} के लिए पार्ट` : 'कैटलॉग के यूनिवर्सल पार्ट'),
      catNote: 'CI कैटलॉग 2025, सूची कीमत 1 अक्टूबर 2026 की। GST अलग से।', inclGst: 'GST सहित', off: (p) => `${p}% छूट`, plusGst: '+ GST', payable: 'कुल देय',
      fitExact: 'इस गाड़ी के लिए', fitRelated: 'मिलते मॉडल का, जाँच लें', fitUniversal: 'यूनिवर्सल',
      pickCatalogue: 'कैटलॉग में ये पार्ट मिले। सही वाला चुनिए।',
      catOrderRead: (veh, part, code, qty, when, total) => `${veh ? veh + ' के लिए ' : ''}${part}, कोड ${code}, ${qty} नग, डिलीवरी ${when}। ${total ? `छूट के बाद कुल ${total} रुपये, GST मिलाकर।` : 'कीमत दुकानें बताएँगी।'} ऑर्डर करें?`,
      catOrderDone: (digits, priced) => `ऑर्डर दर्ज हो गया। ऑर्डर नंबर ${digits}। ${priced ? 'वेयरहाउस पुष्टि करके भेजेगा।' : 'पास की दुकानें कीमत भेजेंगी, आप चुन लीजिए।'}`,
      code: 'कोड', pack: 'पैक', fitsLabel: 'फ़िट', price: 'कीमत', pricePending: 'दुकानें कीमत बताएँगी',
      fbAsk: 'क्या यह मददगार था?', fbThanks: 'धन्यवाद! इससे हम और बेहतर बनेंगे।',
      orderBtn: 'पार्ट मँगाएँ', newIssue: 'नई दिक्कत',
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
      phoneBad: 'दस अंक नहीं मिले। फिर से बोलिए।', waitDone: 'ठीक है, सेवा शुरू होते ही बताएँगे।',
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
      noVoice: 'इस ब्राउज़र में आवाज़ पहचान नहीं है। Chrome या Edge इस्तेमाल करें, या नीचे लिखकर बताएँ।',
      insecure: 'इस पेज पर आवाज़ नहीं चलेगी। आप लिखकर बता सकते हैं।',
      micDenied: 'माइक की अनुमति नहीं मिली। ऊपर ताले के निशान पर दबाकर माइक चालू कीजिए, या लिखकर बताइए।',
      micProblem: 'माइक या नेटवर्क में दिक्कत है। माइक दबाइए या लिखकर बताइए।',
      noTts: 'हिंदी आवाज़ नहीं मिली। जवाब स्क्रीन पर पढ़िए, या सेटिंग देखिए।',
      netErr: 'नेटवर्क में दिक्कत है। फिर से कोशिश कीजिए।', netDownTitle: 'सर्वर से जुड़ नहीं पाए', netDownBody: 'इंटरनेट देखिए और नीचे का बटन दबाइए। नेटवर्क आते ही ऐप अपने-आप खुल जाएगा।', retryBtn: 'फिर कोशिश करें',
      offline: 'इंटरनेट नहीं है। जवाब के लिए नेटवर्क चाहिए।',
      busy: 'अभी बहुत लोग इस्तेमाल कर रहे हैं। थोड़ी देर बाद कोशिश कीजिए।',
      settings: 'सेटिंग', langLbl: 'भाषा', stateLbl: 'राज्य', voiceGroup: 'आवाज़ और बोलना', voice: 'आवाज़', speed: 'बोलने की रफ़्तार', studio: 'स्टूडियो आवाज़ इस्तेमाल करें',
      testVoice: 'आवाज़ सुनिए', close: 'ठीक है', voiceIndian: 'भारतीय आवाज़ें (फ़ोन की)', voiceOther: 'दूसरी अंग्रेज़ी आवाज़ें', voiceStudioGroup: 'स्टूडियो आवाज़ें (भारतीय)', female: 'महिला', male: 'पुरुष', voiceNone: 'इस फ़ोन में आवाज़ नहीं है',
      testPhrase: 'नमस्ते! मैं गाड़ी मित्र हूँ। बताइए, गाड़ी में क्या दिक्कत है?',
      hintNone: 'इस डिवाइस में हिंदी आवाज़ नहीं मिली। Chrome या Edge में बेहतर आवाज़ें मिलती हैं।',
      hintUsing: (n) => `अभी इस्तेमाल हो रही आवाज़: ${n}`,
      hintStudio: 'स्टूडियो आवाज़ सर्वर से आ रही है।',
      askYes: 'हाँ', askNo: 'नहीं', closeLbl: 'बंद करें',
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
      how2: 'Know it', how2s: 'Likely cause, safety and estimated cost',
      how3: 'Get it', how3s: 'The right part, same conversation',
      change: 'Change', privacy: 'Privacy',
      stepProblem: 'Problem', stepVehicle: 'Vehicle', stepResult: 'Result', stepPart: 'Part',
      stepVehicleAsk: 'Pick your vehicle', cancelFlow: 'Cancel',
      stepJob: 'Job', stepConfirm: 'Confirm', stepSaved: 'Saved',
      askProblem: 'What is wrong with the vehicle? Tap the mic and speak.',
      askProblemAgain: 'Tell me again. For example: knocking noise from the engine.',
      unknownSymptom: "I couldn't understand this problem.", askAi: (n) => `Check this with AI? It uses one of your ${n} check-ups.`, aiThinking: 'AI is looking…', aiQuota: 'Your free AI check-ups for this month are used up. Get a plan for more.', aiOff: 'AI check-up is not available right now. Try describing it differently.', aiNotVehicle: 'That does not sound like a vehicle problem. Describe the problem with the vehicle.', aiTag: 'AI estimate', aiNote: 'This is an AI estimate, not a certain diagnosis. Confirm the part and price with a mechanic.', aiLeft: (n) => `${n} AI check-ups left`, seePlans: 'See plans',
      aiAsk: 'Vehicle check', aiHomeTitle: 'AI check-up', aiHomeSub: 'Speak, type, or send the engine sound / a video / photos', aiTitle: 'Vehicle check',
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
      insecure: "Voice isn't available on this page. You can type instead.",
      micDenied: 'Mic permission was not given. Tap the lock icon at the top to allow the mic, or type instead.',
      micProblem: 'Mic or network problem. Tap the mic again or type.',
      noTts: 'No English voice found. Read the replies on screen, or check settings.',
      netErr: 'Network problem. Please try again.', netDownTitle: 'Could not reach the server', netDownBody: 'Check the internet and tap the button. The app opens by itself when the network is back.', retryBtn: 'Try again',
      offline: 'You are offline. A network connection is needed for answers.',
      busy: 'Many people are using the app right now. Please try again shortly.',
      settings: 'Settings', langLbl: 'Language', stateLbl: 'State', voiceGroup: 'Voice and speech', voice: 'Voice', speed: 'Speaking speed', studio: 'Use studio voice',
      testVoice: 'Hear it', close: 'Done', voiceIndian: 'Indian voices (on this phone)', voiceOther: 'Other English voices', voiceStudioGroup: 'Studio voices (Indian)', female: 'female', male: 'male', voiceNone: 'No voice on this phone',
      testPhrase: 'Hello! I am Gaadi Mitra. Tell me, what is wrong with the vehicle?',
      hintNone: 'No voice found for this language on this device. Chrome and Edge usually have better voices.',
      hintUsing: (n) => `Voice in use: ${n}`,
      hintStudio: 'The studio voice is streamed from the server.',
      askYes: 'Yes', askNo: 'No', closeLbl: 'Close',
    },
  };
  // ---- strings added in the 2026-12 UX pass: one block per area, so parallel edits never touch the same lines ----
  // [area: home, onboarding, driver voice flow, diagnosis card, settings]
  Object.assign(T.hi, {
    homeLede: 'बोलकर बताइए, संभावित कारण और अंदाज़न खर्च जानिए।',
    adminLink: 'एडमिन', dangerMovingTitle: 'अभी ये कीजिए', checkTitle: 'गाड़ी जाँच', checkSub: 'दिक्कत बोलिए, संभावित कारण और अंदाज़न खर्च जानिए', photoCheck: 'फ़ोटो या आवाज़ भेजें',
    forMech: 'मैकेनिक के लिए', forShop: 'पार्ट दुकान के लिए', stateNow: (s) => `राज्य: ${s}`,
    nextPick: 'आगे क्या करें? नीचे से चुनिए।',
    resumeTitle: 'जहाँ छोड़ा था, वहीं से आगे बढ़ें?', resumeGo: 'आगे बढ़ें', resumeNew: 'नई जाँच शुरू करें', resumeSaid: (x) => `आपने बताया था: “${x}”`,
    sttBetter: 'बेहतर आवाज़ पहचान (इंटरनेट से)',
    helpLbl: 'सहायता', helpTitle: 'सहायता', helpEmergency: 'दुर्घटना, आग या चोट हो तो तुरंत 112 पर कॉल कीजिए।',
    helpSupport: 'गाड़ी मित्र सहायता', helpCall: 'सहायता को कॉल करें', helpWa: 'WhatsApp पर लिखें', helpTipsTitle: 'कैसे करें',
    tipCall: 'गाड़ी रुक गई? होम पर पीला बटन “मैकेनिक बुलाएँ” दबाइए। पास का मैकेनिक आपकी लोकेशन पर आएगा।',
    tipCheck: '“गाड़ी जाँच” दबाइए और माइक पर दिक्कत बोलिए। चाहें तो लिखकर भी बता सकते हैं।',
    tipPay: 'काम पूरा होने पर बिल आता है। ऑनलाइन पे कीजिए, या नकद / UPI दीजिए; मैकेनिक उसे दर्ज करेगा, फिर आप पुष्टि कीजिए।',
    tipCancel: 'रद्द करना हो तो मैकेनिक के काम शुरू करने से पहले ट्रैकिंग पेज पर “अनुरोध रद्द करें” दबाइए।',
    tipLang: 'भाषा बदलनी हो तो ऊपर “EN” बटन दबाइए। राज्य, दिखावट और आवाज़ सेटिंग में बदलिए।',
    homeLbl: 'गाड़ी मित्र होम', acctLbl: 'खाता', settingsLbl: 'सेटिंग, भाषा और राज्य', micLbl: 'बोलें', typeLbl: 'लिखकर बताइए',
    errBelowMin: (min) => `कम से कम ${min} रुपये का ऑर्डर होना चाहिए, इसलिए यह ऑर्डर नहीं हुआ।`,
    errNotServiceable: 'आपके राज्य में अभी पार्ट की डिलीवरी नहीं होती। सेटिंग में अपना राज्य देखिए।',
    errSeparately: 'दुकानें पहले इस पार्ट की कीमत बताएँगी, इसलिए इसका ऑर्डर अलग से कीजिए।',
    errUnknownPart: 'यह पार्ट हमारी सूची में नहीं मिला। नाम फिर से बताइए।',
    errBlocked: 'आपका खाता अभी रोका गया है। ऊपर सहायता बटन दबाकर हमसे बात कीजिए।',
    errNotApproved: 'आपका खाता अभी मंज़ूरी का इंतज़ार कर रहा है। मंज़ूरी मिलते ही यह काम हो पाएगा।',
    errOutOfStock: 'यह पार्ट अभी किसी दुकान में स्टॉक में नहीं है। थोड़ी देर बाद फिर कोशिश कीजिए।',
    errOwnerReq: 'गाड़ी के मालिक का नाम नहीं मिला।', errVehicleReq: 'गाड़ी का नाम नहीं मिला।',
    errBadAmount: 'रकम सही नहीं लगी। 1 रुपये से 5 लाख रुपये के बीच बताइए।',
    errRateLimited: 'बहुत बार कोशिश हुई। एक मिनट रुककर फिर कीजिए।',
    errForbidden: 'यह काम आपके खाते से नहीं हो सकता।', errBadQty: 'संख्या 1 से 50 के बीच बताइए।',
    errServer: 'हमारी तरफ़ से कुछ गड़बड़ हुई। थोड़ी देर बाद फिर कोशिश कीजिए।',
    orderNoLoc: 'आपकी लोकेशन नहीं मिली। ऑर्डर हो जाएगा, डिलीवरी के लिए ऑर्डर पेज से अपनी लोकेशन भेज दीजिए।',
    logSaved: 'दर्ज हो गया', logDone: 'हो गया, काम पर लौटें', logRetry: 'दर्ज नहीं हो पाया। फिर से कोशिश करूँ?', logLast: 'इस गाड़ी के पिछले काम',
    whyMech: 'मैकेनिक आपको फ़ोन कर सके, इसलिए आपका नंबर चाहिए।', whyOrder: 'पार्ट पहुँचाने के लिए आपका नंबर चाहिए।',
    whyGarages: 'पास के गैराज दिखाने के लिए एक बार अपना नंबर डालिए।', whyAi: 'गाड़ी जाँच आगे बढ़ाने के लिए एक बार अपना नंबर डालिए।', whyLog: 'काम दर्ज करने के लिए अपने मैकेनिक खाते से लॉग इन कीजिए।',
    looks: 'दिखावट', themeAuto: 'अपने-आप', themeDay: 'दिन', themeNight: 'रात', bigText: 'बड़े अक्षर',
    slow: 'धीरे', fast: 'तेज़', trySpeed: 'सुनकर देखें', speedSample: 'मैं इस रफ़्तार से बोलूँगा।',
    langSwitch: 'हिन्दी में बदलें', stepsLbl: 'कदम', stepOf: (a, b) => `कदम ${a}, कुल ${b}`, stepDoneSr: '(पूरा)',
    acctShort: 'खाता', setShort: 'सेटिंग', backOut: 'वापस होम पर',
    leaveCheckT: 'गाड़ी जाँच छोड़ें?', leaveCheckB: 'आपने जो बताया है वह रखा रहेगा; बाद में वहीं से आगे बढ़ सकते हैं।',
    leaveLogT: 'काम दर्ज करना छोड़ें?', leaveLogB: 'यह काम अभी दर्ज नहीं हुआ है।', leaveYes: 'हाँ, छोड़ें', leaveNo: 'नहीं, जारी रखें',
    tipMOnline: '“काम” पेज पर “ऑनलाइन हों” दबाइए। पास का अनुरोध आते ही “काम लें” दबाइए।',
    tipMBill: 'काम पूरा होने पर “बिल भेजें” दबाइए। अपने लिए काम “बोलकर काम दर्ज करें” से भी लिख सकते हैं।',
    tipMCash: 'ग्राहक ने नकद या सीधे UPI दिया? “पेमेंट दर्ज करें” दबाइए, फिर ग्राहक पुष्टि करेगा।',
    tipMCustomer: 'ग्राहक को फ़ोन करना हो या रास्ता देखना हो, तो काम खोलकर फ़ोन या नक्शे का बटन दबाइए।',
    tipSAccept: 'नया ऑर्डर आए तो “ऑर्डर लें” दबाइए, या कीमत भेजिए। समय पर जवाब न मिले तो ऑर्डर दूसरी दुकान को चला जाता है।',
    tipSPack: 'पार्ट पैक करके “पैक हो गया दर्ज करें”, फिर “राइडर को दें” दबाइए। चाहें तो खुद भी पहुँचा सकते हैं।',
    tipSCash: 'राइडर के लाए नकद को “राइडर से नकद” में मिलाकर दर्ज कीजिए।',
    tipSReturn: 'ग्राहक पार्ट लौटाए तो दुकान पेज पर दर्ज कीजिए कि पार्ट मिल गया, और वह दोबारा बिक सकता है या नहीं।',
    tipROnline: 'डिलीवरी अनुरोध देखने के लिए “ऑनलाइन हों” दबाइए, फिर “डिलीवरी लें”।',
    tipRCode: 'पार्ट देते समय ग्राहक से 4 अंकों का डिलीवरी कोड पूछिए और डालिए।',
    tipRCash: 'ग्राहक से लिया नकद “दुकान को सौंपें” वाले हिसाब से दुकान को दीजिए।',
    tipAAttn: '“ध्यान दीजिए” में अटके काम, ऑर्डर और पेमेंट सबसे ऊपर दिखते हैं; पहले उन्हें देखिए।',
    tipARefund: '“वापसी” में लौटा पार्ट दुकान पर पहुँच जाए, तब “रिफ़ंड करें” दबाइए।',
    tipAReconcile: '“खाते” में हर पेमेंट को बैंक से “मिलान करें”, फिर CSV निकालिए।',
  });
  Object.assign(T.en, {
    adminLink: 'Admin', dangerMovingTitle: 'Do this now',
    homeLede: 'Say what is wrong. Get the likely cause and a cost estimate.',
    checkTitle: 'Vehicle check', checkSub: 'Say the problem, get the likely cause and estimated cost', photoCheck: 'Send a photo or sound',
    forMech: 'For mechanics', forShop: 'For parts shops', stateNow: (s) => `State: ${s}`,
    nextPick: 'What next? Pick one below.',
    resumeTitle: 'Continue where you left off?', resumeGo: 'Continue', resumeNew: 'Start a new check', resumeSaid: (x) => `You said: “${x}”`,
    sttBetter: 'Better voice recognition (uses the internet)',
    helpLbl: 'Help', helpTitle: 'Help', helpEmergency: 'Accident, fire or injury? Call 112 right away.',
    helpSupport: 'Gaadi Mitra support', helpCall: 'Call support', helpWa: 'Message on WhatsApp', helpTipsTitle: 'How to',
    tipCall: 'Vehicle stopped? Tap the yellow “Call a mechanic” button on home. A nearby mechanic comes to your location.',
    tipCheck: 'Tap “Vehicle check” and say the problem into the mic. You can also type it.',
    tipPay: 'When the work is done, you get the bill. Pay online, or pay the mechanic in cash or UPI; he records it and you confirm.',
    tipCancel: 'To cancel, tap “Cancel request” on the tracking screen before the mechanic starts work.',
    tipLang: 'To change the language, tap “हिं” at the top. State, appearance and voice are in settings.',
    homeLbl: 'Gaadi Mitra home', acctLbl: 'Account', settingsLbl: 'Settings, language and state', micLbl: 'Speak', typeLbl: 'Type instead',
    errBelowMin: (min) => `The minimum order is ${min} rupees, so this order was not placed.`,
    errNotServiceable: "We don't deliver parts in your state yet. Check your state in settings.",
    errSeparately: 'Stores quote a price for this part first, so order it on its own.',
    errUnknownPart: 'That part is not in our list. Say the name again.',
    errBlocked: 'Your account is on hold. Tap Help at the top to contact us.',
    errNotApproved: 'Your account is still waiting for approval. You can do this once it is approved.',
    errOutOfStock: 'No store has this part in stock right now. Please try again a little later.',
    errOwnerReq: "I didn't get the owner's name.", errVehicleReq: "I didn't get the vehicle.",
    errBadAmount: 'That amount does not look right. Say an amount between 1 rupee and 5 lakh rupees.',
    errRateLimited: 'Too many tries in a short time. Wait a minute and try again.',
    errForbidden: 'Your account cannot do this.', errBadQty: 'Say a quantity between 1 and 50.',
    errServer: 'Something went wrong on our side. Please try again in a little while.',
    orderNoLoc: "I couldn't get your location. The order will go ahead; send your location for delivery from the order screen.",
    logSaved: 'Saved', logDone: 'Done, back to work', logRetry: 'It was not saved. Shall I try again?', logLast: 'Earlier jobs on this vehicle',
    whyMech: 'We need your number so the mechanic can call you.', whyOrder: 'We need your number to deliver the part.',
    whyGarages: 'Enter your number once to see garages near you.', whyAi: 'Enter your number once to continue the vehicle check.', whyLog: 'Sign in with your mechanic account to log jobs.',
    looks: 'Appearance', themeAuto: 'Auto', themeDay: 'Day', themeNight: 'Night', bigText: 'Larger text',
    slow: 'Slow', fast: 'Fast', trySpeed: 'Try', speedSample: 'This is how fast I will speak.',
    langSwitch: 'Switch to English', stepsLbl: 'Steps', stepOf: (a, b) => `Step ${a} of ${b}`, stepDoneSr: '(done)',
    acctShort: 'Account', setShort: 'Settings', backOut: 'Back to home',
    leaveCheckT: 'Leave the vehicle check?', leaveCheckB: 'What you said is kept; you can carry on from there later.',
    leaveLogT: 'Stop logging this job?', leaveLogB: 'This job is not saved yet.', leaveYes: 'Yes, leave', leaveNo: 'No, carry on',
    tipMOnline: 'On the Work screen tap “Go online”. When a nearby request comes, tap “Accept job”.',
    tipMBill: 'When the work is done, tap “Send bill”. You can also keep your own record with “Log a job by voice”.',
    tipMCash: 'Paid in cash or direct UPI? Tap “Record a payment”; the customer then confirms it.',
    tipMCustomer: 'To call the customer or see the way, open the job and tap the phone or map button.',
    tipSAccept: 'When a new order comes, tap “Accept order” or send a price. If you do not answer in time, it goes to another store.',
    tipSPack: 'Pack the parts, tap “Mark packed”, then “Give to rider”. You can also deliver it yourselves.',
    tipSCash: 'Check cash brought by riders under “Cash from riders” and record it.',
    tipSReturn: 'When a customer returns a part, record on the Shop screen that it arrived, and whether it can be sold again.',
    tipROnline: 'Tap “Go online” to see delivery requests, then “Accept”.',
    tipRCode: 'When you hand over the parts, ask the customer for the 4-digit delivery code and enter it.',
    tipRCash: 'Hand the cash you collected to the store, as shown under “Hand over to the store”.',
    tipAAttn: 'Stuck jobs, orders and payments show first under “Needs attention”: start there.',
    tipARefund: 'Under “Returns”, tap “Refund” once the returned part has reached the store.',
    tipAReconcile: 'In the Ledger, “Reconcile” each payment against the bank, then export the CSV.',
  });
  // [area: AI agent chat (#/ai)]
  Object.assign(T.hi, {
    aiTitle: 'गाड़ी जाँच', aiMechMode: 'गाड़ी जाँच · मैकेनिक के लिए', aiSignNote: 'जाँच के लिए एक बार अपना फ़ोन नंबर डालना होगा।',
    aiOff: 'अभी AI जाँच नहीं हो पा रही। मैकेनिक बुलाइए या थोड़ी देर बाद फिर कोशिश कीजिए।',
    agBack: 'वापस', agOffTitle: 'AI से गाड़ी जाँच अभी चालू नहीं है।', agOffBody: 'आप अपनी दिक्कत सीधे मैकेनिक को बता सकते हैं।', agOffMech: 'काम के पन्ने पर लौटकर ग्राहक से बात कीजिए।',
    agChecked: 'देखा:', agSrc_rules: 'आम खराबियाँ', agSrc_parts: 'पार्ट सूची', agSrc_status: 'आपका काम/ऑर्डर', agSrc_jobs: 'पिछले काम', agSrc_vehicles: 'आपकी गाड़ी',
    agRetry: 'फिर कोशिश करें', agFollow: 'और पूछें', agNoAccept: 'अभी किसी मैकेनिक ने आपकी मांग नहीं ली है। ज़रूरत हो तो 112 पर कॉल कीजिए।',
    agRateQ: 'क्या यह जवाब काम आया?', agRateYes: 'हाँ, काम आया', agRateNo: 'नहीं', agRateWhy: 'क्या गलत था?', agRateThanks: 'धन्यवाद। इससे जवाब बेहतर होंगे।', agRateFail: 'राय नहीं भेज पाए। बाद में फिर कोशिश कीजिए।',
    agWhy_wrong_cause: 'गलत कारण', agWhy_wrong_price: 'गलत दाम', agWhy_wrong_part: 'गलत पार्ट', agWhy_not_clear: 'समझ नहीं आया', agWhy_other: 'कुछ और',
    agWaitTitle: (s) => `${s} में पार्ट आने पर बताएँ?`, agWaitBody: (p) => `आपके इलाके में पार्ट की डिलीवरी शुरू होते ही हम ${p} पर एक SMS भेजेंगे।`, agWaitYes: 'हाँ, बताइए', agWaitNo: 'अभी नहीं',
    agProblemH: 'क्या दिक्कत है?', agVehicleH: 'कौन सी गाड़ी?', agVehPick: 'गाड़ी चुनें (ज़रूरी नहीं)', agYours: 'आपकी', agChange: 'बदलें',
    aiSafe_unknown: 'जाँच तक: लोड और हाईवे नहीं', aiCheckFirst: 'पहले देखें', mechVerdict_red: 'गाड़ी न चलने दें', mechVerdict_amber: 'आज ही ठीक करें', mechVerdict_green: 'अभी कोई खतरा नहीं',
    aiNoteMech: 'AI का अंदाज़ा: पार्ट के दाम कैटलॉग से मिलाइए।', mechSafeLabel: 'चलाना', mechSafe_yes: 'चल सकती है', mechSafe_short_distance: 'सिर्फ़ थोड़ी दूर, बिना लोड', mechSafe_no: 'न चलाएँ', mechSafe_unknown: 'जाँच तक: लोड और हाईवे नहीं', agDegraded: 'AI अभी व्यस्त है: यह जवाब ऐप की अपनी जाँच से है।', agAskAiAgain: 'AI से फिर पूछें', agOrderThis: 'मँगाएँ', aboutPrice: (a, b) => `अंदाज़न ${a}–${b}`, agUseBill: 'बिल में डालें', agBillDone: 'पार्ट बिल में डाल दिए। भेजने से पहले दाम जाँच लीजिए।', agElse: 'कुछ और पूछना है',
    agMovingTitle: 'गाड़ी रुक नहीं रही: पहले यह कीजिए', agUnsafe: 'यह गाड़ी अभी चलाने लायक नहीं है।', agHearAll: 'पूरा सुनें', agAttach: 'फ़ोटो, आवाज़ या वीडियो जोड़ें',
    agComposerPh: 'लिखें या बोलें…', agCheckOrder: 'जाँच का क्रम', agHearStep: (n) => `कदम ${n} सुनें`, agFirst: (x) => `पहले: ${x}`, agWhy: 'क्यों',
  });
  Object.assign(T.en, {
    aiTitle: 'Vehicle check', aiMechMode: 'Vehicle check · for mechanics', aiSignNote: 'You will need to enter your phone number once.',
    aiOff: 'The AI check is not working right now. Call a mechanic, or try again in a little while.',
    agBack: 'Back', agOffTitle: "Vehicle check by AI isn't switched on.", agOffBody: 'You can describe the problem to a mechanic.', agOffMech: 'Go back to the job and ask the customer.',
    agChecked: 'Checked:', agSrc_rules: 'common faults', agSrc_parts: 'parts list', agSrc_status: 'your job/order', agSrc_jobs: 'your past jobs', agSrc_vehicles: 'your vehicle',
    agRetry: 'Try again', agFollow: 'Ask a follow-up', agNoAccept: 'No mechanic has accepted your request yet. Call 112 if you need to.',
    agRateQ: 'Was this answer helpful?', agRateYes: 'Yes, helpful', agRateNo: 'No', agRateWhy: 'What was wrong?', agRateThanks: 'Thank you. This helps us improve the answers.', agRateFail: 'Could not send that. Please try again later.',
    agWhy_wrong_cause: 'Wrong cause', agWhy_wrong_price: 'Wrong price', agWhy_wrong_part: 'Wrong part', agWhy_not_clear: 'Not clear', agWhy_other: 'Something else',
    agWaitTitle: (s) => `Tell you when parts reach ${s}?`, agWaitBody: (p) => `We will send one SMS to ${p} when parts delivery starts in your area.`, agWaitYes: 'Yes, tell me', agWaitNo: 'Not now',
    agProblemH: "What's wrong?", agVehicleH: 'Which vehicle?', agVehPick: 'Pick the vehicle (optional)', agYours: 'yours', agChange: 'change',
    aiSafe_unknown: 'Until checked: no load, no highway', aiCheckFirst: 'Check first', mechVerdict_red: 'Do not let it be driven', mechVerdict_amber: 'Fix it today', mechVerdict_green: 'No danger right now',
    aiNoteMech: 'AI estimate: check part prices against the catalogue.', mechSafeLabel: 'Driving', mechSafe_yes: 'Can be driven', mechSafe_short_distance: 'Short distance only, no load', mechSafe_no: 'Not to be driven', mechSafe_unknown: 'Until checked: no load, no highway', agDegraded: 'The AI is busy right now: this answer is from the app\'s own checks.', agAskAiAgain: 'Ask the AI again', agOrderThis: 'Order', aboutPrice: (a, b) => `about ${a}–${b}`, agUseBill: 'Use in bill', agBillDone: 'Parts added to the bill draft. Check the prices before you send it.', agElse: 'Ask something else',
    agMovingTitle: "The vehicle won't stop: do this first", agUnsafe: 'This vehicle is not safe to drive right now.', agHearAll: 'Hear it all', agAttach: 'Add a photo, sound or video',
    agComposerPh: 'Type or speak…', agCheckOrder: 'Check in this order', agHearStep: (n) => `Hear step ${n}`, agFirst: (x) => `First: ${x}`, agWhy: 'Why',
  });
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
  // "ENGINE OIL 15W40" -> "Engine Oil 15W40": grades, specs and acronyms (15W40, 12V, BS6, AdBlue, CNG) keep their capitals
  const KEEP_CASE = { adblue: 'AdBlue', cng: 'CNG', lpg: 'LPG', crdi: 'CRDI', bs4: 'BS4', bs6: 'BS6', abs: 'ABS', led: 'LED', ac: 'AC', dc: 'DC', ecu: 'ECU' };
  const titleCase = (x) => String(x || '').toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase())
    .replace(/\b(?:\d+[a-z]+\d*|[a-z]{1,3}\d+[a-z]?)\b/gi, (w) => w.toUpperCase()).replace(/\b[a-z]+\b/gi, (w) => KEEP_CASE[w.toLowerCase()] || w);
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
  // Catalogue names are English trade names ("FUEL TANK CAP", "CAP ONLY FOR"): in Hindi, the stocked part's own Hindi
  // name when it is the same part, else word by word from a small parts glossary (words it does not know stay as they are).
  const PART_HI = { clutch: 'क्लच', cable: 'केबल', plate: 'प्लेट', pressure: 'प्रेशर', brake: 'ब्रेक', pad: 'पैड', liner: 'लाइनर', shoe: 'शू', spring: 'स्प्रिंग',
    fuel: 'फ्यूल', diesel: 'डीज़ल', tank: 'टंकी', cap: 'ढक्कन', handle: 'हैंडल', door: 'दरवाज़ा', lock: 'लॉक', latch: 'लैच', key: 'चाबी', keys: 'चाबी',
    mirror: 'मिरर', glass: 'कांच', window: 'खिड़की', winder: 'वाइंडर', regulator: 'रेगुलेटर', wiper: 'वाइपर', blade: 'ब्लेड', arm: 'आर्म', motor: 'मोटर',
    horn: 'हॉर्न', switch: 'स्विच', relay: 'रिले', bulb: 'बल्ब', lamp: 'लैंप', light: 'लाइट', headlight: 'हेडलाइट', head: 'हेड', tail: 'टेल', side: 'साइड',
    indicator: 'इंडिकेटर', flasher: 'फ्लैशर', filter: 'फ़िल्टर', oil: 'ऑयल', air: 'एयर', hose: 'पाइप', pipe: 'पाइप', radiator: 'रेडिएटर', water: 'वाटर',
    pump: 'पंप', belt: 'बेल्ट', fan: 'फैन', bearing: 'बेयरिंग', seal: 'सील', gasket: 'गैसकेट', shock: 'शॉक', absorber: 'एब्ज़ॉर्बर', shocker: 'शॉकर',
    paddle: 'पैडल', pedal: 'पैडल', accelerator: 'एक्सीलेटर', gear: 'गियर', lever: 'लीवर', knob: 'नॉब', bush: 'बुश', seat: 'सीट', cover: 'कवर',
    bonnet: 'बोनट', silencer: 'साइलेंसर', exhaust: 'एग्ज़ॉस्ट', engine: 'इंजन', mounting: 'माउंटिंग', rubber: 'रबर', kit: 'किट', set: 'सेट', wheel: 'व्हील',
    cylinder: 'सिलेंडर', master: 'मास्टर', sensor: 'सेंसर', battery: 'बैटरी', terminal: 'टर्मिनल', starter: 'स्टार्टर', cabin: 'केबिन', outer: 'बाहरी',
    inner: 'अंदरूनी', front: 'आगे', rear: 'पीछे', and: 'और', with: 'के साथ', outside: 'बाहरी', inside: 'अंदरूनी', fluid: 'फ़्लूइड', bottle: 'बोतल',
    big: 'बड़ा', small: 'छोटा', long: 'लंबा', chrome: 'क्रोम', black: 'काला' };
  const DANGLE = /\s*\b(for|of|with|w\/|and|&|to)$/i;
  const cleanCat = (name) => String(name || '').replace(/\s+/g, ' ').trim().replace(/[.,/-]+$/, '').replace(/\bASSY\b\.?/gi, '').replace(/\s+\bonly\b(?=\s|$)/gi, '').replace(/\s+/g, ' ').trim();
  /** Hindi word by word: known part words translated, the rest (models, sizes) kept; brackets and commas stay where they were. */
  const hiWords = (s) => String(s).split(' ').map((w) => {
    const m = w.match(/^([^a-z0-9]*)(.*?)([^a-z0-9]*)$/i); const k = m[2].toLowerCase();
    return Object.prototype.hasOwnProperty.call(PART_HI, k) ? m[1] + PART_HI[k] + m[3] : titleCase(w);
  }).filter(Boolean).join(' ');
  /** A catalogue part's name for chips and cards, in the reader's language: no "ASSY.", and a name that stops at "… ONLY FOR"
   *  takes its object from the spec ("CAP ONLY FOR" + "CLUTCH FLUID BOTTLE …" → "Cap for Clutch Fluid Bottle"). */
  function catName(c, lang) {
    let n = cleanCat(c && c.name);
    let dangled = false;
    for (let i = 0; i < 3 && DANGLE.test(n); i++) { n = n.replace(DANGLE, '').trim(); dangled = true; }
    const what = dangled && c.spec ? String(c.spec).replace(/[(),]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 3).join(' ') : '';
    if ((lang || S.lang) !== 'hi') return titleCase(n) + (what ? ' for ' + titleCase(what) : '');
    const kb = ((S.cfg && S.cfg.parts) || []).find((p) => p.en && p.en.toLowerCase() === n.toLowerCase());
    const base = kb && kb.hi ? kb.hi : hiWords(n);
    return what ? `${hiWords(what)} का ${base}` : base;
  }
  /** Shortened on a word boundary with an ellipsis, never mid-word. */
  const clipWords = (s, max) => {
    const x = String(s || '').trim();
    if (x.length <= max) return x;
    const cut = x.lastIndexOf(' ', max - 1);
    return x.slice(0, cut > max * 0.4 ? cut : max - 1).replace(/[\s,.·/(-]+$/, '') + '…';
  };
  // chips name the part (and its fit, briefly); the catalogue code is for the order card and the trade, not for a chip
  const catChip = (c) => {
    const named = catName(c); const usedSpec = DANGLE.test(cleanCat(c.name));
    return { icon: catIcon(c.name), label: clipWords(`${named}${c.spec && !usedSpec ? ' · ' + titleCase(c.spec) : ''}`, 34), cat: c };
  };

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
      // a rate limit says when to come back (seconds); screens that retry by themselves wait that long
      return { ok: r.ok, status: r.status, data, ...(r.status === 429 ? { retryAfter: Number(r.headers.get('retry-after')) || null } : {}) };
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
    minus: '<path d="M5 12h14"/>',
    dots: '<circle cx="5.5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18.5" cy="12" r="1.4"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.5l2-2.5M20 20v-5h-5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    stop: '<path d="M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3z"/><path d="M12 7.5v5.5M12 16.5v.01"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    phone: '<path d="M5 3.5h3.5l2 5-2.5 1.6a11.5 11.5 0 0 0 5.4 5.4l1.6-2.5 5 2V18a2.5 2.5 0 0 1-2.5 2.5A16.5 16.5 0 0 1 2.5 6 2.5 2.5 0 0 1 5 3.5z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    infinity: '<path d="M7 8a4 4 0 1 0 0 8c3 0 7-8 10-8a4 4 0 1 1 0 8c-3 0-7-8-10-8z"/>',
    hazard: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>',
    home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/>',
    qr: '<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><path d="M6.5 6.5h1M16.5 6.5h1M6.5 16.5h1M14 14h2.5v2.5M20.5 14v.5M14 20.5h.5M17.5 17.5h3v3"/>',
    card: '<rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="M2.5 10h19M6 15h4"/>',
    store: '<path d="M4 9.5V20h16V9.5"/><path d="M3 9.5 5 4h14l2 5.5c0 1.4-1.1 2.5-2.5 2.5S16 10.9 16 9.5c0 1.4-1.1 2.5-2.5 2.5S11 10.9 11 9.5c0 1.4-1.1 2.5-2.5 2.5S6 10.9 6 9.5c0 1.4-1.3 2.5-3 0z"/><path d="M10 20v-5h4v5"/>',
    gift: '<rect x="3.5" y="8.5" width="17" height="4" rx="1"/><path d="M5 12.5V20h14v-7.5M12 8.5V20"/><path d="M12 8.5C10.5 5 7.5 4.5 7 6.5s2.5 2 5 2zM12 8.5c1.5-3.5 4.5-4 5-2s-2.5 2-5 2z"/>',
    rupee: '<path d="M7 4.5h10M7 9h10M7 4.5h3.5a4.5 4.5 0 0 1 0 9H7l7.5 7"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.8v.4M12 16.6v.4"/>',
    book: '<path d="M5 4.5h11a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8.5h6"/>',
    clutch: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><circle cx="12" cy="6.2" r=".9"/><circle cx="17.8" cy="12" r=".9"/><circle cx="12" cy="17.8" r=".9"/><circle cx="6.2" cy="12" r=".9"/>',
    gearshift: '<circle cx="6" cy="5" r="1.7"/><circle cx="12" cy="5" r="1.7"/><circle cx="18" cy="5" r="1.7"/><circle cx="6" cy="19" r="1.7"/><circle cx="12" cy="19" r="1.7"/><path d="M6 6.7v10.6M12 6.7v10.6M18 6.7V12H6"/>',
    steering: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><path d="M3.2 11h6.6M14.2 11h6.6M12 14.2V21"/>',
    chat: '<path d="M4.5 19.5 5.6 16A8 8 0 1 1 8.4 18.6z"/><path d="M9 10.5h6M9 13.5h4"/>',
    signpost: '<path d="M12 21v-9M12 5V3"/><path d="M5 5h12.5l3 3.5-3 3.5H5z"/>',
    stetho: '<path d="M5 3h2M13 3h2M6 3v5a4 4 0 0 0 8 0V3"/><path d="M10 12v3a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="11" r="2"/>',
    route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  };
  const ic = (name, size) => `<svg viewBox="0 0 24 24" width="${size || 22}" height="${size || 22}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.box}</svg>`;
  const STAR = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="m12 2.8 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.2l-5.7 3.1 1.1-6.3L2.8 9.5l6.4-.9z"/></svg>';
  const AVATAR = '<svg viewBox="0 0 40 40" width="28" height="28" aria-hidden="true"><rect width="40" height="40" rx="11" fill="#0d6b43"/><rect x="3" y="3" width="34" height="34" rx="8" fill="none" stroke="#fff" stroke-width="1.5"/><g fill="#ffc21a"><rect x="9" y="16" width="3" height="8" rx="1.5"/><rect x="14.5" y="12" width="3" height="16" rx="1.5"/><rect x="20" y="9" width="3" height="22" rx="1.5"/><rect x="25.5" y="13" width="3" height="14" rx="1.5"/></g></svg>';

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
    /**
     * Makes a sheet or modal behave like a dialog: focus moves in (the first control, which is the safe
     * choice in a confirm), Tab stays inside, Esc calls onEsc, and focus goes back where it was afterwards.
     * Returns release(), which the caller runs when it closes the dialog any other way.
     */
    modal(panel, onEsc) {
      const back = document.activeElement;
      if (!panel.hasAttribute('role')) panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      const focusables = () => [...panel.querySelectorAll('button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
      let done = false;
      const key = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (onEsc) onEsc(); return; }
        if (e.key !== 'Tab') return;
        const f = focusables(); if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      };
      document.addEventListener('keydown', key, true);
      // leaving the page (a link, Back, a redirect) closes the sheet too: a dialog never stays over the next screen
      const onNav = () => { if (onEsc) onEsc(); };
      window.addEventListener('hashchange', onNav);
      setTimeout(() => {
        if (done) return;
        const target = panel.querySelector('[autofocus]') || focusables()[0];
        if (target) target.focus({ preventScroll: true }); else { panel.setAttribute('tabindex', '-1'); panel.focus({ preventScroll: true }); }
      }, 40);
      return () => { if (done) return; done = true; document.removeEventListener('keydown', key, true); window.removeEventListener('hashchange', onNav); if (back && back.focus && document.contains(back)) back.focus({ preventScroll: true }); };
    },
    /** An in-app yes/no question in the app's language (never the browser's OK/Cancel). Resolves true or false. */
    ask({ title, body, yes, no, danger }) {
      return new Promise((resolve) => {
        const wrap = document.createElement('div'); wrap.className = 'sheet ask-sheet';
        wrap.innerHTML = `<div class="sheet-back"></div><div class="sheet-panel" role="alertdialog" aria-labelledby="askT"${body ? ' aria-describedby="askB"' : ''}><div class="sheet-grab"></div><h2 id="askT">${esc(title)}</h2>${body ? `<p id="askB" class="ask-body">${esc(body)}</p>` : ''}<div class="sheet-actions"><button class="btn ghost" type="button" data-a="no">${esc(no || t('askNo'))}</button><button class="btn${danger ? ' red' : ''}" type="button" data-a="yes">${esc(yes || t('askYes'))}</button></div></div>`;
        document.body.appendChild(wrap);
        let release = () => {};
        const finish = (v) => { if (!wrap.isConnected) return; wrap.remove(); window.removeEventListener('hashchange', onNav); release(); resolve(v); };
        const onNav = () => finish(false); // leaving the screen answers "no": a question never floats over another page
        window.addEventListener('hashchange', onNav);
        release = ui.modal(wrap.querySelector('.sheet-panel'), () => finish(false));
        wrap.querySelector('.sheet-back').onclick = () => finish(false);
        wrap.querySelector('[data-a="no"]').onclick = () => finish(false);
        wrap.querySelector('[data-a="yes"]').onclick = () => finish(true);
      });
    },
    status(s) { const n = $('#status'); if (n) n.textContent = s || ''; },
    mic(on) { const m = $('#mic'); if (m) m.classList.toggle('listening', on); if (on) ui.status(t('listening')); },
    dock(show) { $('#dock').hidden = !show; document.body.classList.toggle('no-dock', !show); },
    chips(items, onPick) {
      const box = $('#chips');
      box.innerHTML = '';
      const n = (items || []).length;
      box.hidden = !n;
      // up to four choices sit in a grid, all visible at once; longer lists scroll sideways with a fade that shows there is more
      box.className = 'chips' + (!n ? '' : n <= 4 ? ' chips-grid' + (n % 2 ? ' chips-odd' : '') : ' chips-scroll');
      (items || []).forEach((it) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chip' + (it.tone ? ' chip-' + it.tone : '');
        b.innerHTML = `<span class="chip-ic">${ic(it.icon || 'box', 22)}</span><span>${esc(it.label)}</span>`;
        b.onclick = () => onPick(it);
        box.appendChild(b);
      });
      box.scrollLeft = 0;
      const edge = () => { box.classList.toggle('at-end', box.scrollLeft + box.clientWidth >= box.scrollWidth - 4); box.classList.toggle('scrolled', box.scrollLeft > 4); };
      box.onscroll = n > 4 ? edge : null;
      if (n > 4) requestAnimationFrame(edge);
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
    bubble(kind, text, opts) {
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
        r.type = 'button'; r.className = 'replay'; r.setAttribute('aria-label', t('aiReplay')); r.innerHTML = ic('speaker', 16);
        r.onclick = () => Voice.speak(text, S.lang);
        b.appendChild(r);
      }
      row.appendChild(b);
      $('#log').appendChild(row);
      if (!(opts && opts.noScroll)) row.scrollIntoView({ block: 'end', behavior: 'smooth' });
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
      if (r.status === 429) { await say(t(/^\/api\/(agent|diagnose)/.test(path) ? 'busy' : 'errRateLimited')); r.said = true; }
      return r;
    } finally { ui.typing(false); }
  }

  // Server error codes the voice steps can meet, said so the person knows what to do next.
  const ERR_KEYS = { not_serviceable: 'errNotServiceable', order_separately: 'errSeparately', unknown_part: 'errUnknownPart', blocked: 'errBlocked', not_approved: 'errNotApproved',
    out_of_stock: 'errOutOfStock', owner_required: 'errOwnerReq', vehicle_required: 'errVehicleReq', bad_amount: 'errBadAmount', rate_limited: 'errRateLimited',
    login_required: 'loginNeeded', forbidden: 'errForbidden', bad_quantity: 'errBadQty', bad_phone: 'phoneBad' };
  /** "Network problem" only when no answer came back at all; otherwise what the server actually said. */
  function errText(r) {
    if (!r || r.status === 0) return t('netErr');
    const e = r.data && r.data.error;
    if (e === 'below_minimum') return t('errBelowMin', r.data.min);
    return ERR_KEYS[e] ? t(ERR_KEYS[e]) : t('errServer');
  }
  async function sayErr(r) { if (!(r && r.said)) await say(errText(r)); }

  // ----------------------------------------------- one turn of conversation --
  /** Bot says something: shown as text and spoken aloud. */
  async function say(text) {
    const ep = S.epoch;
    ui.bubble('bot', text);
    ui.status(t('speaking'));
    await Voice.speak(text, S.lang);
    if (ep !== S.epoch) throw ABORT;
  }
  /** Spoken only: for what a card on screen already shows, so no bubble pushes the card away. */
  async function narrate(text) {
    const ep = S.epoch;
    if (!text) return;
    ui.status(t('speaking'));
    try { await Voice.speak(text, S.lang); } catch (e) { /* no voice: the card does the talking */ }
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
      if (r.yes !== undefined) { ui.bubble('me', r.yes ? t('askYes') : t('askNo')); return r.yes; }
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
  function setStage(html) {
    if (document.body.classList.contains('lang-pick')) { document.body.classList.remove('lang-pick'); if ($('#helpLbl')) $('#helpLbl').textContent = t('helpLbl'); }
    document.body.classList.remove('has-tabbar'); $('#stage').innerHTML = html; window.scrollTo(0, 0);
  }
  function syncLangUi() {
    document.documentElement.lang = S.lang;
    document.querySelectorAll('[data-l]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.l === S.lang)));
    $('#typeInput').placeholder = t('typeHint');
    $('#privacyLink').textContent = t('privacy');
    // the header and dock are static HTML: their names follow the language too, for screen readers
    [['#homeBtn', 'homeLbl'], ['#accountBtn', 'acctLbl'], ['#settingsBtn', 'settingsLbl'], ['#mic', 'micLbl'], ['#noBtn', 'askNo'], ['#yesBtn', 'askYes'], ['#typeInput', 'typeLbl'], ['#typeForm .send', 'aiSend']]
      .forEach(([sel, key]) => { const el = $(sel); if (el) el.setAttribute('aria-label', t(key)); });
    if ($('#helpLbl')) $('#helpLbl').textContent = document.body.classList.contains('lang-pick') ? 'सहायता · Help' : t('helpLbl');
    if ($('#acctWord')) $('#acctWord').textContent = t('acctShort');
    if ($('#setWord')) $('#setWord').textContent = t('setShort');
    if ($('#adminFoot')) $('#adminFoot').textContent = t('adminLink');
    // the header toggle shows the language it switches TO, named in that language
    const to = S.lang === 'hi' ? 'en' : 'hi'; const lb = $('#langBtn');
    if (lb) { lb.setAttribute('lang', to); lb.setAttribute('aria-label', T[to].langSwitch); $('#langBtnLbl').textContent = to === 'en' ? 'EN' : 'हिं'; }
    ui.banner();
  }

  function renderLang() {
    ui.dock(false);
    // before a language is chosen everything is in both; a breakdown is one tap away even here
    setStage(`<h1>${esc(T.hi.chooseLang)}<span class="sub-h1" lang="en">${esc(T.en.chooseLang)}</span></h1>
      <div class="pick-grid">
        <button class="pick big" data-lang="hi" type="button" lang="hi">हिन्दी</button>
        <button class="pick big alt" data-lang="en" type="button" lang="en">English</button>
      </div>
      <button class="me-cta hazard lang-sos" id="sosBtn" type="button"><span class="me-cta-ic">${ic('hazard', 28)}</span><span><b lang="hi">${esc(T.hi.sosTitle)}</b><small lang="en">${esc(T.en.sosTitle)}</small></span>${ic('chev', 22)}</button>`);
    document.querySelectorAll('[data-lang]').forEach((b) => {
      b.onclick = () => { S.lang = b.dataset.lang; store.set('lang', S.lang); syncLangUi(); renderHome(); };
    });
    $('#sosBtn').onclick = () => { location.hash = '#/help'; };
    // no language picked yet: the header's toggle would ask the same question, and Help is named in both
    document.body.classList.add('lang-pick'); syncLangUi();
  }

  /** The state picker, behind "Change" on home (the state defaults to the first configured one). */
  function renderState() {
    ui.dock(false);
    setStage(`<h1>${esc(t('chooseState'))}</h1>
      <div class="pick-grid">${S.cfg.states.map((s) => `<button class="pick${s === S.state ? ' on' : ''}" data-state="${esc(s)}" type="button"${s === S.state ? ' aria-current="true"' : ''}>${esc(stateName(s))}</button>`).join('')}</div>`);
    document.querySelectorAll('[data-state]').forEach((b) => {
      b.onclick = () => { S.state = b.dataset.state; store.set('state', S.state); renderHome(); };
    });
  }

  function renderHome() {
    S.epoch++; S.queued = null; S.flow = ''; Voice.stop(); Voice.stopSpeak();
    if (S.pending) S.pending.settle({ abort: true });
    syncLangUi(); ui.dock(false);
    // the task order: a breakdown first, then the voice check, then everything else
    const tiles = [
      // Vehicle check IS the chat (it takes photos and sounds too): no second tile for it; without AI the wizard is the check
      ['garagesBtn', 'pin', t('nearGarages'), '#/garages'],
      ['roleMechanic', 'wrench', t('forMech'), '#/work'],
      ['roleShop', 'store', t('forShop'), '#/shop'],
    ];
    setStage(`<section class="home-head"><h1>${esc(t('heroTitle'))}</h1><p class="lede">${esc(t('homeLede'))}</p></section>
      <div class="me-primary home-primary">
        <button class="me-cta hazard" id="sosBtn" type="button"><span class="me-cta-ic">${ic('hazard', 28)}</span><span><b>${esc(t('sosTitle'))}</b><small>${esc(t('sosSub'))}</small></span>${ic('chev', 22)}</button>
        <button class="me-cta" id="roleDriver" type="button"><span class="me-cta-ic">${ic('mic', 28)}</span><span><b>${esc(t('checkTitle'))}</b><small>${esc(t('checkSub'))}</small></span>${ic('chev', 22)}</button>
      </div>
      <div class="home-more${tiles.length === 4 ? ' four' : ''}">${tiles.map(([id, icon, label, go]) => `<button class="home-tile" id="${id}" data-go="${go}" type="button"><span class="ti">${ic(icon, 20)}</span><span>${esc(label)}</span></button>`).join('')}</div>
      <div class="state-line"><span>${esc(t('stateNow', stateName(S.state || 'Other')))}</span><button class="pill-btn" id="changeSetup" type="button">${esc(t('change'))}</button></div>`);
    $('#roleDriver').onclick = startDriverFlow;
    $('#sosBtn').onclick = () => { location.hash = '#/help'; };
    document.querySelectorAll('.home-more [data-go]').forEach((b) => { b.onclick = () => { location.hash = b.dataset.go; }; });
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

  /** Vehicle check (the voice flow) lives at #voice, so a reload or the back button can return to it. */
  function startDriverFlow() {
    // with AI on, Vehicle check is the conversation (#/ai); an old wizard session left half-way is still offered at #voice
    if (S.cfg && (S.cfg.agent || S.cfg.ai) && !loadDrive()) {
      try { sessionStorage.removeItem('gm_voice_go'); } catch (e) { /* ignore */ } // the mark is for #voice: a later trip home must not land there
      if (location.hash === '#/ai') route(); else location.hash = '#/ai';
      return;
    }
    const saved = loadDrive();
    // a check left half-way (said something, no result yet) is offered again ("continue where you left off"); otherwise a fresh start
    S.freshDrive = !(S.cfg && (S.cfg.agent || S.cfg.ai)) && !(saved && saved.text && !saved.d);
    if (location.hash === '#voice') route(); else location.hash = '#voice';
  }

  const STEP_ICONS = { 4: ['mic', 'truck', 'signpost', 'box'], 3: ['wrench', 'chat', 'book'] };
  /** The conversation's stepper: an icon for every step, the current step's name, and "2/4". Steps a conversation
   *  jumps over (no vehicle question for a stop-now) are skipped, not ticked. */
  function startLog(labels, icons) {
    const icn = icons || STEP_ICONS[labels.length] || labels.map(() => 'chev');
    setStage(`<div class="stepper" id="stepper"><button class="back-btn step-back" id="stepBack" type="button" aria-label="${esc(t('backOut'))}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><ol aria-label="${esc(t('stepsLbl'))}">${labels.map((l, i) => `<li data-icon="${esc(icn[i] || 'chev')}"><span class="dot" aria-hidden="true">${ic(icn[i] || 'chev', 14)}</span><span class="lab">${esc(l)}</span><span class="sr-only st-sr"></span></li>`).join('')}</ol><span class="step-count" aria-hidden="true"></span></div><div class="log" id="log" aria-live="polite"></div>`);
    $('#stepBack').onclick = leaveConversation;
    ui.dock(true);
    syncLangUi();
    setStep(0);
    ui.status(t('tapMic'));
  }
  /** The stepper's back button: home (the role's home when signed in). Asks first only when an answer is half-given. */
  async function leaveConversation() {
    const typed = !!($('#typeInput') && $('#typeInput').value.trim());
    const listening = !!(S.pending && S.pending.listening);
    const s = S.flow === 'driver' ? loadDrive() : null;
    const half = typed || listening || (S.flow === 'driver' && s && s.text && !s.d) || (S.flow === 'mechanic' && S.logHalf);
    if (half) {
      const log = S.flow === 'mechanic';
      if (!(await ui.ask({ title: t(log ? 'leaveLogT' : 'leaveCheckT'), body: t(log ? 'leaveLogB' : 'leaveCheckB'), yes: t('leaveYes'), no: t('leaveNo') }))) return;
    }
    if (typed) $('#typeInput').value = '';
    const u = window.GMPortal && window.GMPortal.user && window.GMPortal.user();
    const home = u ? roleHome(u) : '';
    leaveFlow();
    if (location.hash === home && window.GMPortal && home) window.GMPortal.handle(home);
    else if (!home && atRoot()) route(); else location.hash = home;
  }
  function stepCount() {
    const all = [...document.querySelectorAll('#stepper li')]; const shown = all.filter((li) => !li.hidden);
    const cur = shown.findIndex((li) => li.classList.contains('is-active'));
    const box = document.querySelector('#stepper .step-count'); if (box) box.textContent = `${cur + 1}/${shown.length}`;
    const ol = document.querySelector('#stepper ol'); if (ol && cur >= 0) ol.setAttribute('aria-label', `${t('stepsLbl')}: ${t('stepOf', cur + 1, shown.length)}`);
  }
  function setStep(n) {
    document.querySelectorAll('#stepper li').forEach((li, k) => {
      if (k === n) li.dataset.seen = '1';
      const skipped = k < n && !li.dataset.seen;
      li.hidden = skipped;
      li.className = skipped ? 'is-skipped' : k < n ? 'is-done' : (k === n ? 'is-active' : '');
      if (k === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
      const dot = li.querySelector('.dot');
      if (dot) dot.innerHTML = ic(li.dataset.icon || 'chev', 14); // every step keeps its picture; done ones are filled green
      const sr = li.querySelector('.st-sr'); if (sr) sr.textContent = k < n && !skipped ? ' ' + t('stepDoneSr') : '';
    });
    stepCount();
  }
  /** A stop-now result has nothing to buy: the "Part" step goes away. */
  function dropPartStep() {
    const steps = document.querySelectorAll('#stepper li');
    if (steps.length === 4) { steps[3].remove(); stepCount(); }
  }

  /** Stop any voice conversation (used when switching to a portal page). */
  function leaveFlow() {
    S.epoch++; S.queued = null; S.flow = ''; Voice.stop(); Voice.stopSpeak();
    if (S.pending) S.pending.settle({ abort: true });
    ui.dock(false);
  }

  async function runFlow(fn, name) {
    const ep = ++S.epoch;
    S.flow = name || 'flow';
    try { await fn(); } catch (e) { if (e !== ABORT) console.error(e); }
    if (ep === S.epoch) { ui.status(''); S.flow = ''; }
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
      [/engine|इंजन/i, 'engine'], [/clutch|क्लच/i, 'clutch'], [/gear|गियर/i, 'gearshift'], [/light|batti|लाइट|बत्ती/i, 'light'], [/steering|स्टीयरिंग/i, 'steering']];
    const hit = map.find(([re]) => re.test(q)); return hit ? hit[1] : null;
  };
  // Signed-in customers' own registered vehicles go first; picking one sends its model (and year) to the job/order.
  const registeredVehicleChips = () => {
    const u = window.GMPortal && window.GMPortal.user && window.GMPortal.user();
    return ((u && u.vehicles) || []).map((v) => ({ icon: 'truck', label: `${v.model}${v.reg ? ` (${v.reg})` : ''}`, text: [v.model, v.year].filter(Boolean).join(' '), reg: v.reg || '' }));
  };
  const CHIP_ICON = { clutch: 'clutch', gearbox: 'gearshift' }; // the server gives both the same gear; they are different problems
  const symptomChips = () => S.cfg.symptomChips.map((c) => ({ icon: CHIP_ICON[c.id] || c.icon, label: pick(c), text: c.text }));

  // A check in progress survives a reload or a trip to another screen (this tab only): what was said, the vehicle, the result.
  const DRIVE_KEY = 'gm_drive';
  const keepDrive = (patch) => {
    try { const cur = JSON.parse(sessionStorage.getItem(DRIVE_KEY) || '{}'); sessionStorage.setItem(DRIVE_KEY, JSON.stringify({ ...cur, ...patch, at: Date.now() })); } catch (e) { /* storage full or blocked */ }
  };
  const loadDrive = () => {
    try { const s = JSON.parse(sessionStorage.getItem(DRIVE_KEY) || 'null'); return s && (s.text || s.d) && Date.now() - s.at < 6 * 3600000 ? s : null; } catch (e) { return null; }
  };
  const dropDrive = () => { try { sessionStorage.removeItem(DRIVE_KEY); } catch (e) { /* ignore */ } };

  /** "Continue where you left off?" with what was said (or the result), and a way to start over. */
  function renderResume(s) {
    ui.dock(false);
    const d = s.d;
    const verdict = d ? (d.status === 'danger' ? t('dangerTitle') : { green: t('verdictGreen'), amber: t('verdictAmber'), red: t('verdictRed') }[d.safeToDrive === 'no' ? 'red' : d.light]) : '';
    const veh = (d && d.vehicle) || s.vehicleText;
    setStage(`<section class="card resume">
        <h1>${esc(t('resumeTitle'))}</h1>
        ${d ? `<div class="resume-sum">${signSvg(d.status === 'danger' || d.safeToDrive === 'no' ? 'red' : d.light)}<div><b>${esc(verdict)}</b><small>${esc(pick(d.symptom))}${veh ? ' · ' + esc(vName(veh)) : ''}</small></div></div>`
    : `<p class="lede">${esc(t('resumeSaid', s.text))}${veh ? ' · ' + esc(vName(veh)) : ''}</p>`}
        <div class="resume-actions"><button class="btn big" id="resumeGo" type="button">${esc(t('resumeGo'))}${ic('chev', 20)}</button>
        <button class="btn ghost big" id="resumeNew" type="button">${ic('refresh', 20)}${esc(t('resumeNew'))}</button></div>
      </section>`);
    $('#resumeGo').onclick = () => runFlow(() => driverFlow(s), 'driver');
    $('#resumeNew').onclick = () => { dropDrive(); runFlow(() => driverFlow(), 'driver'); };
    try { $('#resumeGo').focus({ preventScroll: true }); } catch (e) { /* old browser */ }
  }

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

  async function driverFlow(resume) {
    startLog([t('stepProblem'), t('stepVehicle'), t('stepResult'), t('stepPart')]);
    const r0 = resume || {};
    if (!resume) dropDrive();
    if (r0.text) ui.bubble('me', r0.text);
    if (r0.d) { // the result was already on screen before the reload: show it again (quietly) with its next steps
      if (r0.vehicleText) setStep(1); // the vehicle was asked before the reload: a done step, not a skipped one
      setStep(2);
      await showDiagnosis(r0.d, { quiet: true });
      return driverActions(r0.d);
    }
    const sess = { vehicleText: r0.vehicleText || '', whenText: r0.whenText || '' };
    if (r0.forceVehicle) { setStep(1); sess.vehicleText = await askVehicle(); keepDrive({ text: r0.text, sure: true, confirmed: true, vehicleText: sess.vehicleText, whenText: sess.whenText, d: null }); } // "change the vehicle" on the result
    let text = r0.text || ''; let sure = !!r0.sure; let confirmed = !!r0.confirmed; let first = !text; let d = null;
    for (;;) {
      if (!text) {
        setStep(0);
        const a = await askFree(first ? t('askProblem') : t('askProblemAgain'), { chips: symptomChips(), alwaysChips: true }); // the pictures from the start: tapping beats two failed tries
        text = a.text; sure = sureOf(a); confirmed = false; first = false;
        keepDrive({ text, sure, confirmed: false, vehicleText: sess.vehicleText, whenText: sess.whenText, d: null });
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
      confirmed = true; keepDrive({ confirmed: true });
      if (d.status === 'need_vehicle') { setStep(1); sess.vehicleText = await askVehicle(); keepDrive({ vehicleText: sess.vehicleText }); continue; }
      if (d.status === 'need_when') { setStep(1); sess.whenText = await askWhen(); keepDrive({ whenText: sess.whenText }); continue; }
      break;
    }
    keepDrive({ d });
    // the vehicle on the result can be corrected: the same words, checked again for the vehicle picked
    await showDiagnosis(d, { changeVehicle: () => runFlow(() => driverFlow({ text, sure: true, confirmed: true, whenText: sess.whenText, forceVehicle: true }), 'driver') });
    return driverActions(d);
  }

  /**
   * The rules did not recognise the problem: talk it through with the AI agent (free, no check-up used).
   * Its questions are spoken and answered here like any other question in the flow (voice, typing or chips).
   * Returns 'done' | 'retry' | 'fallback' (agent off: use the one-shot check below).
   */
  async function tryAgent(said, sess) {
    if (!(await signedIn('customer', 'whyAi'))) return 'retry'; // signedIn() already said why
    let sid; let text = said; let retried = false; let turnId = ''; let firstTry = 0;
    const newTurnId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
    for (let i = 0; ; i++) { // every answer is sent; the server ends the chat (diagnosis, plain reply or turn cap)
      ui.status(t('aiThinking'));
      if (!retried) turnId = newTurnId(); // a resend keeps its id, so the server returns the stored answer instead of running it twice
      const req = ask('/api/agent/turn', { sessionId: sid, turnId, text, vehicle: i === 0 ? sess.vehicleText || '' : '', lang: S.lang, state: S.state, actions: AGENT_ACTS });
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
      if (d.status === 'expired') { await say(t('aiChatFull')); return 'retry'; }
      if (d.status === 'busy' || d.status === 'in_progress') { await say(t('aiBusy')); return 'retry'; }
      if (d.status === 'no_speech') { await say(t('aiNoSpeech')); return 'retry'; }
      if (d.status === 'session_full') { await say(t('aiChatFull')); return 'retry'; }
      sid = d.sessionId;
      if (d.diagnosis) {
        const dg = d.diagnosis;
        if (dg.vehicle) sess.vehicleText = dg.vehicle;
        keepDrive({ d: dg, vehicleText: sess.vehicleText });
        await showDiagnosis(dg, { note: true }); // "only an estimate" is spoken there, never after a stop-now
        await driverActions(dg, d.actions);
        return 'done';
      }
      if (!d.reply) return 'retry';
      const asks = d.asking === true || !!(d.quickReplies && d.quickReplies.length);
      if (!asks) { // a plain answer: the chat goes on (anything said next stays in it); its buttons are only offers
        if (i >= 25) { await say(d.reply); return 'retry'; }
        const r2 = await askFree(d.reply, { chips: [...agentChips(d.actions || [], false), { icon: 'refresh', label: t('newIssue'), value: 'new' }], alwaysChips: !!(d.actions && d.actions.length) });
        if (r2.choice && r2.choice.value === 'agent') { await runAgentAction(r2.choice.act, { problem: said, vehicle: sess.vehicleText || '' }); return 'done'; }
        if (r2.choice && r2.choice.value === 'new') return 'retry';
        text = r2.text; continue;
      }
      if (i >= 25) { await say(d.reply); return 'retry'; } // runaway guard: a very long chat ends
      setStep(1);
      const chips = (d.quickReplies || []).map((q) => ({ icon: answerIcon(q) || 'chev', label: q, text: q }));
      text = (await askFree(d.reply, chips.length ? { chips, alwaysChips: true } : {})).text;
    }
  }

  /** The rules did not recognise the problem: the agent if it is on, else an AI check-up (free allowance, then a plan). */
  async function tryAi(said, sess) {
    const vehicleText = sess.vehicleText;
    const cfg = S.cfg;
    if (!cfg || !(cfg.ai || cfg.agent) || !window.GMPortal || !said || said.length < 4) return 'no';
    if (cfg.agent) { const a = await tryAgent(said, sess); if (a !== 'fallback') return a; }
    if (!cfg.ai) { await say(t('aiOff')); return 'retry'; } // only the agent was on, and it could not answer now
    if (!(await confirmSay(t('askAi', cfg.ai.freeLimit)))) return 'no';
    if (!(await signedIn('customer', 'whyAi'))) return 'no';
    if (!vehicleText) { setStep(1); sess.vehicleText = await askVehicle(); } // the answer depends on the vehicle: ask first, not after
    ui.status(t('aiThinking'));
    const r = await ask('/api/diagnose-ai', { text: said, vehicle: sess.vehicleText || '', lang: S.lang, state: S.state });
    ui.status('');
    if (!r.ok) { await say(t('aiOff')); return 'retry'; }
    const d = r.data;
    if (d.status === 'quota') { await say(t('aiQuota')); location.hash = '#/plans'; return 'done'; }
    if (d.status === 'not_vehicle') { await say(t('aiNotVehicle')); return 'retry'; }
    if (d.status === 'unavailable') { await say(t('aiOff')); return 'retry'; }
    keepDrive({ d, vehicleText: sess.vehicleText });
    await showDiagnosis(d, { note: true });
    await driverActions(d);
    return 'done';
  }

  /** Help comes to the vehicle: hand the problem to the call-a-mechanic screen. */
  /**
   * The plate of the person's registered vehicle a request is about, so the help form selects exactly that one: a plate (or its
   * last 4, as "…1102") said in the chat, else the one registered vehicle whose model matches; '' when unsure.
   */
  function vehicleRegFor(vehicle, said) {
    const u = window.GMPortal && window.GMPortal.user && window.GMPortal.user();
    const vs = ((u && u.vehicles) || []).filter((v) => v && v.reg);
    if (!vs.length) return '';
    const plate = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const words = `${vehicle || ''} ${said || ''}`; const flat = plate(words);
    const tails = (words.match(/…\s?([0-9]{4})/g) || []).map((x) => x.replace(/\D/g, ''));
    const byPlate = vs.filter((v) => flat.includes(plate(v.reg)) || tails.includes(plate(v.reg).slice(-4)));
    if (byPlate.length === 1) return byPlate[0].reg;
    const low = String(vehicle || '').toLowerCase().trim();
    const byModel = low ? vs.filter((v) => v.model && (low.includes(String(v.model).toLowerCase()) || String(v.model).toLowerCase().includes(low))) : [];
    return byModel.length === 1 ? byModel[0].reg : '';
  }
  function callMechanicFor(d, reg) {
    if (window.GMPortal) window.GMPortal.setPendingHelp({ problem: pick(d.symptom) + (d.vehicle ? ' · ' + d.vehicle : ''), symptomId: d.symptom.id, light: d.light, estimate: d.cost && d.status !== 'danger' ? { min: d.cost.min, max: d.cost.max } : null, vehicle: d.vehicle || '', vehicleReg: reg || vehicleRegFor(d.vehicle) || undefined });
    location.hash = '#/help'; // leaving the flow also stops any narration still playing
  }

  /** A price: an AI estimate reads as one ("about ₹X–Y"), a list or rules price as it is. */
  const priceText = (cost) => (!cost ? '' : cost.priceSource === 'ai' ? t('aboutPrice', money(cost.min), money(cost.max)) : money(cost.min) + '–' + money(cost.max));
  /**
   * The emergency plan of a danger card (public/shared/emergency.js, the same for the wizard, the chat and what is spoken): from the
   * server, or for an older saved card from its symptom.
   */
  const emergencyOf = (d) => d.emergency || (window.GMEmergency ? window.GMEmergency.plan({ symptomId: d.symptom && d.symptom.id, moving: d.moving ? true : undefined,
    extra: d.ai && !d.stopAdvice && d.advice && d.advice.hi && d.advice.en ? d.advice : null }) : null);
  const emergencyBody = (e, d, help) => window.GMEmergency.html(e, d, { lang: S.lang, esc, icon: ic, sign: signSvg, money, price: priceText, vName, help });
  const emergencySpoken = (e) => (e ? [...(e.steps[S.lang === 'en' ? 'en' : 'hi'] || []), ...(e.after ? [pick(e.after)] : [])] : [t('dangerDo1'), t('dangerDo2')]);

  /**
   * A stop-now result is its own screen: the sign, two things to do, one big button. Causes and cost fold behind "Why?".
   * It is painted BEFORE anything is spoken (the studio voice can take seconds on 2G) and has nothing to buy on it.
   */
  async function dangerScreen(d) {
    setStep(2); dropPartStep();
    // still moving (brakes gone, throttle stuck): switching off first would take the power steering and brake help away; air brakes
    // are not pumped. The steps, the card and the voice all come from one plan.
    const e = emergencyOf(d);
    const card = e ? ui.card(emergencyBody(e, d, true), 'board board-red danger-screen')
      : ui.card(`<div class="board-head">${signSvg('red')}<div><h2 class="board-verdict" role="alert">${esc(t('dangerTitle'))}</h2></div></div><div class="board-body"><ol class="danger-steps"><li>${esc(t('dangerDo1'))}</li><li>${esc(t('dangerDo2'))}</li></ol><div class="danger-hazard"><a href="tel:112">${ic('phone', 20)}${esc(t('call112'))}</a></div><button class="btn big danger-call" type="button" data-help>${ic('hazard', 24)}<span>${esc(t('dangerCall'))}</span></button></div>`, 'board board-red danger-screen');
    card.querySelector('[data-help]').onclick = () => callMechanicFor(d);
    // keep the sign in view and give it focus: no narration bubbles are added under it
    card.tabIndex = -1; card.scrollIntoView({ block: 'start', behavior: 'smooth' }); try { card.focus({ preventScroll: true }); } catch (err) { /* old browser */ }
    const speakOnly = async (x) => { try { await Voice.speak(x, S.lang); } catch (err) { /* no voice */ } };
    for (const x of emergencySpoken(e)) await speakOnly(x); // "stop in a safe place", "switch off"… or, still moving, "keep the engine on…"
  }

  async function showDiagnosis(d, opts) {
    const o = opts || {};
    if (d.status === 'danger') return dangerScreen(d);
    if (d.safeToDrive === 'no' && d.light !== 'red') d = { ...d, light: 'red' }; // "Do not drive" never sits under a green or amber sign
    setStep(2);
    if (d.light === 'red') dropPartStep();
    const aiOnly = d.ai && !d.rules && !d.degraded; // the app's own check (degraded) is not "AI"
    // the board's "Call a mechanic": as the caller says (the chat passes the agent's own: an open job, or none in an advice-only chat)
    const help = o.help === undefined ? {} : o.help;
    const verdict = { green: t('verdictGreen'), amber: t('verdictAmber'), red: t('verdictRed') }[d.light];
    const spokenLight = { green: t('lightGreen'), amber: t('lightAmber'), red: t('lightRed') }[d.light];
    const top = d.causes[0];
    const left = d.remaining != null ? `<div class="estimate-note">${esc(t('aiLeft', d.remaining))}</div>` : '';
    const estimate = d.cost
      ? `<div class="estimate"><div class="estimate-label">${esc(t('estLabel'))}</div>
          <div class="estimate-val">${esc(d.cost.priceSource === 'ai' ? t('aboutPrice', money(d.cost.min), money(d.cost.max)) : money(d.cost.min) + ' – ' + money(d.cost.max))}</div>
          <div class="estimate-sub">${esc(t('estSub', pick(top)))}${d.cost.includesParts ? ' · ' + esc(t('estParts', money(d.cost.parts))) : ''}</div>
          <div class="estimate-note">${esc(aiOnly ? t('aiNote') : t(d.cost.priceSource === 'list' ? 'estNoteList' : 'estNote'))}</div>${left}</div>`
      : `<div class="estimate"><div class="estimate-sub">${esc(t('noPrice'))}</div>${aiOnly ? `<div class="estimate-note">${esc(t('aiNote'))}</div>` : ''}${left}</div>`;
    const causes = d.causes.map((c, i) => `<li class="${i === 0 ? 'top' : ''}"><span class="n">${i + 1}</span>
        <div><div class="cause-text">${esc(pick(c))}${aiOnly && i === 0 ? ` <span class="ai-tag">${esc(t('aiTag'))}</span>` : ''}</div>${i === 0 ? `<span class="cause-tag">${esc(t('mostLikely'))}</span>` : ''}
        ${c.why || (c.checks && c.checks[0]) ? `<div class="cause-why">${c.why ? esc(c.why) : ''}${c.checks && c.checks[0] ? `${c.why ? '<br>' : ''}<b>${esc(t('aiCheckFirst'))}:</b> ${esc(c.checks[0])}` : ''}</div>` : ''}</div>
        <span class="cause-price">${c.cost ? esc(priceText(c.cost)) : '—'}${c.cost && c.cost.priceSource === 'list' ? `<small class="list-tag">${esc(t('listTag'))}</small>` : ''}</span></li>`).join('');
    const garages = d.garages.length
      ? `<div><h3>${esc(t('garages'))}</h3>${d.garages.map((g) => `<div class="garage"><span class="pin">${ic('pin', 20)}</span><span><div class="garage-name">${esc(g.name)}</div><div class="garage-area">${esc(g.area)}</div></span><span class="stars">${STAR}${g.rating}</span></div>`).join('')}</div>`
      : `<p class="muted">${esc(t('garagesSoon'))}</p>`;
    const card = ui.card(`
      <div class="board-head">${signSvg(d.light)}<div><div class="board-sub">${esc(pick(d.symptom))}${d.vehicle ? (o.changeVehicle ? ` · <button type="button" class="link-btn board-veh" data-veh-change>${esc(vName(d.vehicle))} · ${esc(t('agChange'))}</button>` : ' · ' + esc(vName(d.vehicle))) : ''}</div><h2 class="board-verdict">${esc(verdict)}</h2></div></div>
      <div class="board-body">
        ${aiExtras(d)}
        ${help ? `<button class="btn ${help.secondary ? 'ghost ai-card-call' : 'board-call' + (d.light === 'red' ? ' red' : '')}" type="button" data-help>${ic(help.icon || 'hazard', 20)}<span>${esc(help.label || t('getMechanic'))}</span></button>` : ''}
        ${estimate}
        <div><h3>${esc(t('causes'))}</h3><ol class="causes">${causes}</ol></div>
        ${catBlock(d) || d.garages.length ? `<details class="fold"><summary>${esc(t('moreDetails'))}</summary>${catBlock(d)}${garages}</details>` : garages}
        <div class="fb"><span>${esc(t('fbAsk'))}</span>
          <button type="button" data-fb="1" aria-label="${esc(t('fbYes'))}">${ic('thumb', 20)}</button>
          <button type="button" data-fb="0" aria-label="${esc(t('fbNo'))}" class="down">${ic('thumb', 20)}</button></div>
      </div>`, 'board board-' + d.light);
    card.scrollIntoView({ block: 'start', behavior: 'smooth' }); // the sign and the verdict lead, not the bottom of a tall card
    const vc = card.querySelector('[data-veh-change]'); if (vc) vc.onclick = () => o.changeVehicle();
    const hb = card.querySelector('[data-help]'); if (hb) hb.onclick = () => (help.run ? help.run() : callMechanicFor(d)); // no need to sit through the narration first
    card.querySelectorAll('[data-fb]').forEach((b) => {
      b.onclick = async () => {
        const helpful = b.dataset.fb === '1';
        const row = b.parentNode;
        row.innerHTML = `<span>${esc(t('fbThanks'))}</span>`;
        api('/api/feedback', { helpful, symptom: d.symptom.id, vehicle: d.vehicle || '', light: d.light });
      };
    });
    // Everything below is on the card already, so it is spoken without adding bubbles that would push the card away.
    await narrate(spokenLight);
    if (!o.quiet) {
      if (d.ai && d.advice && pick(d.advice)) await narrate(pick(d.advice)); // e.g. "do not open the radiator cap while hot"
      await narrate(`${t('causesSay')} ${d.causes.map((c) => pick(c)).join(', ')}.`);
      if (d.cost) await narrate(t('costSay', spoken(d.cost.min), spoken(d.cost.max)));
      if (d.ai && d.safeToDrive) await narrate(t('aiSafe_' + d.safeToDrive));
      if (d.ai && d.nextStep && pick(d.nextStep) && pick(d.nextStep) !== pick(d.advice || {})) await narrate(pick(d.nextStep)); // not the same sentence twice
      if (o.note && d.ai) await narrate(t('aiNote') + (d.remaining != null ? ' ' + t('aiLeft', d.remaining) : ''));
    }
    ui.bubble('bot', t('nextPick'), { noScroll: true }); // the one line under the card: where to go next (the dock below)
    await narrate(t('nextPick'));
  }

  /** AI answers: safe to drive, urgency, next step, what the sound / pictures suggested. */
  function aiExtras(d, mech) {
    if (!d.ai || !d.safeToDrive) return '';
    const heard = d.input && d.input.transcript;
    return `${d.advice && pick(d.advice) ? `<p class="ai-advice"><b>${esc(t('aiAdvice'))}:</b> ${esc(pick(d.advice))}</p>` : ''}
      <dl class="kv ai-kv"><dt>${esc(t(mech ? 'mechSafeLabel' : 'aiSafeLabel'))}</dt><dd class="safe-${esc(d.safeToDrive)}">${esc(t((mech ? 'mechSafe_' : 'aiSafe_') + d.safeToDrive))}</dd>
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
        <div><div class="cat-name">${esc(catName(c))}</div><div class="cat-spec">${esc(titleCase(c.spec || c.fitsText))}</div>${trade ? `<span class="cat-code">${esc(c.code)}</span>` : ''}</div>
        <span class="cat-side">${c.price ? (trade ? priceTag(c.price) : `<b class="pt">${money(c.price.total)}</b>`) : ''}<span class="fit fit-${esc(c.fit)}">${esc(fitLabel(c.fit))}</span></span></li>`).join('')}</ul>
      ${trade ? `<p class="estimate-note">${esc(t('catNote'))}</p>` : ''}</div>`;
  }

  async function driverActions(d, acts) {
    // a card from the chat agent brings its own buttons (fitted, priced, with the card's urgency): one bar, no second set
    const agentActs = Array.isArray(acts) && acts.length ? acts : null;
    for (;;) {
      ui.status('');
      const unsafe = d.status === 'danger' || d.light === 'red' || d.safeToDrive === 'no'; // the vehicle must not move: no "order a part" next to "stop"
      if (agentActs && d.status === 'danger' && agentActs.some((a) => a.type === 'open_job' && a.params && a.params.status === 'requested')) ui.status(t('agNoAccept'));
      // the card on screen has its own "Call a mechanic" (the board's button): the bar below does not repeat it
      const c = await chooseOne(agentActs
        ? [...agentChips(agentActs.filter((a) => a.type !== 'call_mechanic'), unsafe), ...(agentActs.some((a) => a.type === 'nearby_garages') ? [] : [{ icon: 'pin', label: t('nearGarages'), value: 'garages' }]), { icon: 'refresh', label: t('newIssue'), value: 'new' }]
        : unsafe
          ? [{ icon: 'pin', label: t('nearGarages'), value: 'garages' }, { icon: 'refresh', label: t('newIssue'), value: 'new' }]
          : [{ icon: 'box', label: t('orderBtn'), value: 'order' }, { icon: 'pin', label: t('nearGarages'), value: 'garages' }, { icon: 'refresh', label: t('newIssue'), value: 'new' }]);
      if (c.value === 'new') { if (d.fromChat) { setTimeout(() => aiPage(''), 0); return; } return driverFlow(); } // a chat result: a new AI check, not the rules flow
      if (c.value === 'garages') { await garageSearch(); continue; }
      if (c.value === 'help' || (c.value === 'agent' && c.act.type === 'call_mechanic')) {
        if (await dispatchMechanic(d)) return;
        fallbackHelp(d);
        return;
      }
      if (c.value === 'agent') { if (await runAgentAction(c.act, { problem: pick(d.symptom), vehicle: d.vehicle || '' })) return; continue; }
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
    if (!(await signedIn('customer', 'whyMech'))) return false;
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
    dropDrive(); // the job screen keeps the problem from here on
    await say(t('dispatchSent'));
    location.hash = '#/job/' + r.data.id;
    return true;
  }

  /** Fallback: hand the diagnosis to the portal's call-a-mechanic form, as before. */
  function fallbackHelp(d) {
    if (window.GMPortal) window.GMPortal.setPendingHelp({ problem: pick(d.symptom) + (d.vehicle ? ' · ' + d.vehicle : ''), symptomId: d.symptom.id, light: d.light, estimate: d.cost ? { min: d.cost.min, max: d.cost.max } : null, vehicleReg: vehicleRegFor(d.vehicle) || undefined, vehicle: d.vehicle || '' });
    location.hash = '#/help';
  }

  /** Voice garage search: locate the customer, list nearby garages and part shops, speak the nearest. */
  async function garageSearch() {
    if (!(await signedIn('customer', 'whyGarages'))) return;
    const loc = await getLoc();
    if (!loc) { await say(t('needLoc')); return; }
    ui.status(t('garagesFinding'));
    const r = await api(`/api/garages/nearby?lat=${loc.lat}&lng=${loc.lng}`);
    ui.status('');
    if (!r.ok || !r.data.count) { await say(t('garagesNone')); return; }
    const gs = r.data.garages;
    const km = (n) => (S.lang === 'hi' ? `${n} किमी` : `${n} km`);
    ui.card(`<div><h3>${esc(t('garages'))}</h3>${gs.slice(0, 5).map((g) => `<div class="garage"><span class="pin">${ic('pin', 20)}</span><span><div class="garage-name">${esc(g.name)}</div><div class="garage-area">${esc(km(g.km))} · ${esc(g.type === 'shop' ? t('typeShop') : t('typeGarage'))}</div></span></div>`).join('')}</div>`);
    await say(`${t('garagesSay', gs.length)} ${t('garagesTop', gs.slice(0, 3).map((g) => `${g.name}, ${km(g.km)}`).join(', '))}`);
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
      if (!p.ok) { await sayErr(p); continue; }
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
      if (!(await signedIn('customer', 'whyOrder'))) return;
      const loc = await orderLoc();
      let r;
      for (;;) {
        r = await ask('/api/orders', { state: S.state, items: cart.map((l) => ({ partId: l.part.id, qty: l.qty })), vehicle, delivery: ord.delivery, loc });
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
      if (!r.ok) { await sayErr(r); return; }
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
    if (!p.ok) { await sayErr(p); return null; }
    if (!p.data.matches.length) { await say(t('noPart')); return null; }
    const part = p.data.clear ? p.data.matches[0] : await pickPart(p.data.matches);
    return part ? { part, qty: p.data.qty || 1 } : null;
  }

  /** Orders and help requests need an account: ask the person to sign in without losing the conversation. */
  async function signedIn(role, why) {
    if (!window.GMPortal) return false;
    // say why the number is needed before the sign-in sheet asks for it (only when it will actually ask)
    const cur = window.GMPortal.user && window.GMPortal.user();
    if (!cur && why) await say(t(why));
    const u = await window.GMPortal.ensureLogin(role || 'customer', why ? t(why) : undefined);
    if (!u) { await say(t('loginNeeded')); return false; }
    return true;
  }

  /** Where the parts go: the phone's position now (asked for if needed). The order still goes ahead without it. */
  async function orderLoc() {
    const loc = await getLoc();
    if (!loc) await say(t('orderNoLoc'));
    return loc || null;
  }

  /** Order a part from the CI catalogue. The catalogue has no prices, so the store confirms the price. */
  async function orderCatalogue(c, vehicle, qty, delivery) {
    const when = t(delivery);
    const name = catName(c);
    if (S.state !== S.cfg.orderState) return joinWaitlist(name, c.code, vehicle);
    ui.card(`<dl class="kv"><dt>${esc(t('part'))}</dt><dd>${esc(name)}${c.spec ? ' · ' + esc(titleCase(c.spec)) : ''}</dd>
      <dt>${esc(t('code'))}</dt><dd>${esc(c.code)}</dd>
      <dt>${esc(t('fitsLabel'))}</dt><dd>${esc(fitLabel(c.fit) || '—')}</dd>
      <dt>${esc(t('vehicle'))}</dt><dd>${esc(vehicle ? vName(vehicle) : '—')}</dd><dt>${esc(t('qty'))}</dt><dd>${qty}</dd>
      <dt>${esc(t('price'))}</dt><dd>${c.price ? priceLines(c.price, qty) : esc(t('pricePending'))}</dd><dt>${esc(t('delivery'))}</dt><dd>${esc(when)}</dd></dl>`);
    if (!(await confirmSay(t('catOrderRead', vehicle ? vName(vehicle) : '', name, codeDigits(c.code), qty, when, c.price ? c.price.total * qty : 0)))) { await say(t('orderCancelled')); return; }
    if (!(await signedIn('customer', 'whyOrder'))) return;
    const loc = await orderLoc();
    const r = await ask('/api/orders', { state: S.state, catalogueCode: c.code, qty, vehicle, delivery, loc });
    if (!r.ok) { await sayErr(r); return; }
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
    if (!w.ok) { await sayErr(w); return; }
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
        : c ? { en: 'replaced ' + catName(c, 'en').toLowerCase() + ' (' + c.code + ')', hi: catName(c, 'hi') + ' बदला (' + c.code + ')' }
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
    if (!(await signedIn('mechanic', 'whyLog'))) return;
    const draft = { owner: null, vehicle: null, work: null, partId: null, amount: null };
    let first = true; S.logHalf = false;
    for (;;) {
      setStep(0);
      const r = await askFree(first ? t('askJob') : t('askJobAgain'));
      first = false; S.logHalf = true; // something is said and not saved yet: leaving asks first
      const p = await ask('/api/parse-job', { text: r.text });
      if (p.ok) ['owner', 'vehicle', 'work', 'partId', 'amount'].forEach((k) => { if (p.data[k]) draft[k] = p.data[k]; }); // keep earlier details
      for (const k of ['owner', 'vehicle', 'work', 'amount']) { while (!draft[k]) await fillField(k, draft); }
      setStep(1);
      jobCard(draft);
      if (await confirmSay(t('jobRead', draft.owner, vName(draft.vehicle), pick(draft.work), spoken(draft.amount)))) break;
    }
    // a refused entry names what is wrong and asks for just that; a dropped connection can be tried again
    let saved;
    for (;;) {
      const both = draft.work.hi && draft.work.en && draft.work.hi !== draft.work.en; // a known part: both languages are known
      saved = await ask('/api/service-log', { owner: draft.owner, vehicle: draft.vehicle, work: pick(draft.work), workI18n: both ? { hi: draft.work.hi, en: draft.work.en } : undefined, partId: draft.partId || '', amount: draft.amount });
      if (saved.ok) { S.logHalf = false; break; }
      await sayErr(saved);
      const field = { owner_required: 'owner', vehicle_required: 'vehicle', bad_amount: 'amount' }[saved.data && saved.data.error];
      if (field) { draft[field] = null; while (!draft[field]) await fillField(field, draft); jobCard(draft); continue; }
      const transient = saved.status === 0 || saved.status >= 500;
      if (!transient || !(await confirmSay(t('logRetry')))) return mechanicNext();
    }
    setStep(2);
    ui.card(`<div class="receipt-top"><span class="ok">${ic('check', 20)}</span><div><div class="muted">${esc(t('logSaved'))}</div><div class="receipt-no">${money(draft.amount)} · ${esc(vName(draft.vehicle))}</div><div class="muted">${esc(draft.owner)} · ${esc(pick(draft.work))}</div></div></div>`, 'card receipt');
    await say(t('jobSaved'));
    const bill = t('bill', draft.owner, vName(draft.vehicle), pick(draft.work), draft.amount);
    ui.card(`<h3>${esc(t('billReady'))}</h3><a class="btn-link" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(bill)}">${ic('share', 18)}${esc(t('shareBill'))}</a>`);
    const h = await ask(`/api/history?vehicle=${encodeURIComponent(draft.vehicle)}&owner=${encodeURIComponent(draft.owner)}`);
    if (h.ok && h.data.length > 1) { // the entry just saved plus earlier ones on this vehicle
      ui.card(`<h3>${esc(t('logLast'))}</h3><ul class="hist">${h.data.slice(0, 5).map((j) => `<li>${esc(j.createdAt.slice(0, 10))} · ${esc((j.workI18n && j.workI18n[S.lang]) || j.work)} · ${money(j.amount)}</li>`).join('')}</ul>`);
    }
    if (await confirmSay(t('askReminder'))) {
      const rm = await ask('/api/reminders', { jobId: saved.data.id, months: 3 });
      if (rm.ok) await say(t('reminderSet')); else await sayErr(rm);
    }
    return mechanicNext();
  }
  /** After an entry: log the next job, or go back to the work screen. */
  async function mechanicNext() {
    ui.status('');
    const c = await chooseOne([{ icon: 'plus', label: t('nextJob'), value: 'next', tone: 'primary' }, { icon: 'check', label: t('logDone'), value: 'done' }]);
    if (c.value === 'done') { location.hash = '#/work'; return; }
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
    $('#testVoice').textContent = t('trySpeed');
    $('#lblSlow').textContent = t('slow'); $('#lblFast').textContent = t('fast');
    $('#speedRange').setAttribute('aria-valuetext', S.rate < 0.9 ? t('slow') : S.rate > 1.0 ? t('fast') : Math.round(S.rate * 100) + '%');
    $('#lblLooks').textContent = t('looks');
    const looks = window.GMLooks ? window.GMLooks.theme() : 'auto';
    document.querySelectorAll('[data-theme-set]').forEach((b) => {
      b.querySelector('span').textContent = t({ auto: 'themeAuto', light: 'themeDay', dark: 'themeNight' }[b.dataset.themeSet]);
      b.setAttribute('aria-pressed', String(b.dataset.themeSet === looks));
    });
    $('#lblBig').textContent = t('bigText');
    $('#bigToggle').checked = !!(window.GMLooks && window.GMLooks.big());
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
    if (S.cfg && S.cfg.stt) { $('#lblStt').textContent = t('sttBetter'); $('#sttToggle').checked = S.cloudStt; }
    // which services and which phone voice are in use is for support, not for drivers: only with ?debug=1
    const debug = /[?&]debug=1\b/.test(location.search);
    $('#sttHint').textContent = debug && Voice.chain() ? t('sttChain', Voice.chain()) : '';
    $('#sttHint').hidden = !$('#sttHint').textContent;
    const v = Voice.chosenVoice(S.lang);
    $('#voiceHint').textContent = (studioOn && S.studio && !(Voice.studioPauseUntil > Date.now())) ? (debug ? t('hintStudio') : '') : (v ? (debug ? t('hintUsing', v.name) : '') : t('hintNone'));
    $('#voiceHint').hidden = !$('#voiceHint').textContent;
  }
  function bindSettings() {
    let release = null;
    const close = () => { $('#sheet').hidden = true; Voice.stopSpeak(); if (release) { release(); release = null; } };
    $('#settingsBtn').onclick = () => { fillSheet(); $('#sheet').hidden = false; release = ui.modal($('#sheet .sheet-panel'), close); };
    $('#closeSheet').onclick = close; $('#sheetBack').onclick = close;
    $('#voiceSelect').onchange = (e) => {
      const [kind, ...rest] = e.target.value.split(':'); const v = rest.join(':');
      Voice.ttsDead = 0; Voice.stopSpeak();
      if (kind === 'studio') { S.studio = true; S.studioVoice = v; store.set('studio_voice', v); }
      else if (kind === 'device') { S.studio = false; S.voicePref[S.lang] = v; store.set('voice_' + S.lang, v); }
      store.set('studio', S.studio ? '1' : '0');
      fillSheet(); Voice.speak(t('testPhrase'), S.lang); // let them hear the voice they just picked
    };
    $('#speedRange').oninput = (e) => { S.rate = parseFloat(e.target.value); store.set('rate', S.rate); e.target.setAttribute('aria-valuetext', S.rate < 0.9 ? t('slow') : S.rate > 1.0 ? t('fast') : Math.round(S.rate * 100) + '%'); };
    $('#speedRange').onchange = () => { Voice.ttsDead = 0; Voice.stopSpeak(); Voice.speak(t('speedSample'), S.lang); }; // hear the new speed straight away
    document.querySelectorAll('[data-theme-set]').forEach((b) => { b.onclick = () => { if (window.GMLooks) window.GMLooks.set({ theme: b.dataset.themeSet }); fillSheet(); }; });
    $('#bigToggle').onchange = (e) => { if (window.GMLooks) window.GMLooks.set({ big: e.target.checked }); };
    $('#studioToggle').onchange = (e) => { S.studio = e.target.checked; Voice.studioFails = 0; Voice.studioPauseUntil = 0; store.set('studio', S.studio ? '1' : '0'); fillSheet(); };
    $('#sttToggle').onchange = (e) => { S.cloudStt = e.target.checked; Voice.cloudPauseUntil = 0; Voice.cloudFails = 0; store.set('stt', S.cloudStt ? '1' : '0'); fillSheet(); };
    $('#testVoice').onclick = () => { Voice.ttsDead = 0; Voice.stopSpeak(); Voice.speak(t('testPhrase'), S.lang); };
  }

  /** Help sheet (header button, and GMApp.openHelp() from any screen): 112, our support line when set, and how-to tips. */
  function openHelp() {
    if (document.querySelector('.help-sheet')) return;
    const sup = (S.cfg && S.cfg.support) || {};
    const wrap = document.createElement('div'); wrap.className = 'sheet help-sheet';
    const role = (window.GMPortal && window.GMPortal.user && window.GMPortal.user() || {}).role || 'customer';
    // tips for the work this person actually does; 112 and our support line stay on top for everyone
    const TIPS = {
      customer: [['hazard', 'tipCall'], ['mic', 'tipCheck'], ['rupee', 'tipPay'], ['close', 'tipCancel'], ['help', 'tipLang']],
      mechanic: [['wrench', 'tipMOnline'], ['book', 'tipMBill'], ['rupee', 'tipMCash'], ['phone', 'tipMCustomer'], ['help', 'tipLang']],
      shop: [['store', 'tipSAccept'], ['box', 'tipSPack'], ['rupee', 'tipSCash'], ['refresh', 'tipSReturn'], ['help', 'tipLang']],
      rider: [['pin', 'tipROnline'], ['key', 'tipRCode'], ['rupee', 'tipRCash'], ['help', 'tipLang']],
      staff: [['clock', 'tipAAttn'], ['refresh', 'tipARefund'], ['book', 'tipAReconcile'], ['help', 'tipLang']],
    };
    const tips = TIPS[role === 'admin' || role === 'accountant' ? 'staff' : role] || TIPS.customer;
    wrap.innerHTML = `<div class="sheet-back"></div><div class="sheet-panel" role="dialog" aria-labelledby="helpT"><div class="sheet-grab"></div>
      <h2 id="helpT" tabindex="-1" autofocus>${esc(t('helpTitle'))}</h2>
      <section class="help-sos"><p>${esc(t('helpEmergency'))}</p><div class="danger-hazard"><a href="tel:112">${ic('phone', 20)}${esc(t('call112'))}</a></div></section>
      ${sup.phone || sup.whatsapp ? `<section class="help-us"><h3>${esc(t('helpSupport'))}</h3><div class="help-links">
        ${sup.phone ? `<a class="btn ghost" href="tel:${esc(sup.phone)}">${ic('phone', 20)}${esc(t('helpCall'))}</a>` : ''}
        ${sup.whatsapp ? `<a class="btn ghost" href="https://wa.me/${esc(sup.whatsapp)}" target="_blank" rel="noopener">${ic('chat', 20)}${esc(t('helpWa'))}</a>` : ''}</div></section>` : ''}
      <section><h3>${esc(t('helpTipsTitle'))}</h3><ul class="help-tips">${tips.map(([icon, key]) => `<li><span class="ti">${ic(icon, 18)}</span><span>${esc(t(key))}</span></li>`).join('')}</ul></section>
      <div class="sheet-actions"><button class="btn" type="button" data-close>${esc(t('close'))}</button></div></div>`;
    document.body.appendChild(wrap);
    let release = () => {};
    const close = () => { if (!wrap.isConnected) return; wrap.remove(); window.removeEventListener('hashchange', close); release(); };
    window.addEventListener('hashchange', close); // a link inside the sheet (or Back) moves on: the sheet never stays over the next page
    release = ui.modal(wrap.querySelector('.sheet-panel'), close);
    wrap.querySelector('.sheet-back').onclick = close;
    wrap.querySelector('[data-close]').onclick = close;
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

  // --------------------------------------------------- the agent's buttons ----
  /** The buttons this app version can run. Sent with every agent turn, so the server never offers one it cannot (shared/agent-actions.js). */
  const AGENT_ACTS = window.GMAgentActions ? window.GMAgentActions.TYPES.slice() : ['call_mechanic', 'open_job'];
  const agentLabel = (a) => (window.GMAgentActions && window.GMAgentActions.label(a.type, S.lang, a.params)) || a.label || '';
  const agentIcon = (a) => ((window.GMAgentActions && window.GMAgentActions.ACTIONS[a.type]) || {}).icon || 'chev';
  /** Agent buttons as dock choices (voice flow, a driver's card): the main one first. */
  const agentChips = (acts, unsafe) => (acts || []).map((a, i) => ({ icon: agentIcon(a), label: agentLabel(a), value: 'agent', act: a, ...(i === 0 ? { tone: unsafe ? 'danger' : 'primary' } : {}) }));
  /**
   * Runs one of the agent's buttons after the person tapped it; nothing runs before. The server checked it is theirs and that the
   * part fits; the APIs behind each one check again. ctx = { problem, vehicle } when there is no card. Returns true when it left the page.
   */
  async function runAgentAction(a, ctx) {
    const p = a.params || {}; const c = ctx || {};
    switch (a.type) {
      case 'call_mechanic': { // the card's urgency goes with the request: a red card files a red job
        const problem = p.problem ? pick(p.problem) : String(c.problem || '');
        const vehicle = p.vehicle || c.vehicle || '';
        const vehicleReg = c.vehicleReg || vehicleRegFor(vehicle, c.said) || undefined; // the registered vehicle, matched by plate in the help form
        if (window.GMPortal) window.GMPortal.setPendingHelp({ source: 'agent', problem: (problem + (vehicle && problem.indexOf(vehicle) < 0 ? ' · ' + vehicle : '')).slice(0, 200), symptomId: p.symptomId || 'ai', light: p.light || 'amber', estimate: p.estimate || null, vehicle, vehicleReg });
        location.hash = '#/help'; return true;
      }
      case 'open_job':
        if (!p.id) return false;
        location.hash = '#/job/' + encodeURIComponent(p.id); return true;
      case 'order_part': // the order sheet shows the part, fresh price, delivery fee, total and day, and asks before it orders
        if (window.GMPortal && typeof window.GMPortal.orderPart === 'function') {
          window.GMPortal.orderPart({ code: p.code, partId: p.kind === 'part' ? p.code : undefined, kind: p.kind, qty: p.qty || 1, vehicle: p.vehicle || c.vehicle || '', source: 'agent' });
          return false;
        }
        location.hash = '#/orders'; return true;
      case 'join_waitlist': {
        const u = window.GMPortal && window.GMPortal.user();
        if (!u || !u.phone) { toast(t('loginNeeded')); return false; }
        if (!(await ui.ask({ title: t('agWaitTitle', stateName(S.state || '')), body: t('agWaitBody', u.phone), yes: t('agWaitYes'), no: t('agWaitNo') }))) return false;
        const r = await api('/api/waitlist', { phone: u.phone, state: S.state, partId: p.code || '', vehicle: p.vehicle || c.vehicle || '', consent: true });
        toast(r.ok ? t('waitDone') : t('netErr')); return false;
      }
      default: {
        const hash = window.GMAgentActions && (window.GMAgentActions.ACTIONS[a.type] || {}).hash;
        if (!hash) return false;
        location.hash = hash; return true;
      }
    }
  }

  async function aiPage(jobId) {
    ui.dock(false); syncLangUi();
    // the mode (driver or mechanic) needs the signed-in person: a refresh must not show a mechanic the driver's page
    let me = window.GMPortal && window.GMPortal.user();
    if (!me && window.GMPortal) {
      setStage(`<section class="ai-page" aria-busy="true"><div class="ai-top"><h1>${ic('stetho', 26)} ${esc(t('aiTitle'))}</h1></div></section>`);
      me = await whoAmI();
      if (!/^#\/ai/.test(location.hash)) return; // left meanwhile
    }
    const mech = !!(me && me.role === 'mechanic');
    const goBack = () => {
      if (jobId) { location.hash = '#/job/' + encodeURIComponent(jobId); return; }
      if (history.length > 1) history.back(); else location.hash = me && me.role !== 'customer' ? roleHome(me) : '';
    };
    const backBtn = `<button class="back-btn ai-back${jobId ? ' with-text' : ''}" id="aiBackBtn" type="button"${jobId ? '' : ` aria-label="${esc(t('agBack'))}"`}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>${jobId ? `<span>${esc(t('aiBackJob'))}</span>` : ''}</button>`;
    const head = `<div class="ai-top">${backBtn}<h1>${ic('stetho', 26)} ${esc(t('aiTitle'))}</h1></div>`;
    // neither the chat agent nor the one-shot check is on: say so plainly, with the way forward
    if (!S.cfg || !(S.cfg.agent || S.cfg.ai)) {
      setStage(`<section class="ai-page">${head}
        <div class="card ai-off"><p class="ai-off-title">${esc(t('agOffTitle'))}</p><p class="muted">${esc(t(mech ? 'agOffMech' : 'agOffBody'))}</p>
          <div class="ai-actions">${mech ? '' : `<button class="btn ai-act-main" type="button" id="aiOffCall">${ic('wrench', 20)}<span>${esc(t('getMechanic'))}</span></button>`}
          <button class="btn ghost ai-act" type="button" id="aiOffBack">${esc(jobId ? t('aiBackJob') : t('agBack'))}</button></div></div></section>`);
      $('#aiBackBtn').onclick = goBack; $('#aiOffBack').onclick = goBack;
      if ($('#aiOffCall')) $('#aiOffCall').onclick = () => { location.hash = '#/help'; };
      return;
    }
    const files = []; // { kind: 'audio' | 'video' | 'photo', name, wav, seconds, images: [] }
    // the person's own vehicles first, then the common ones
    const vchips = [...(mech ? [] : registeredVehicleChips()), ...vehicleChips()].filter((v, k, a) => a.findIndex((x) => x.text === v.text) === k).slice(0, 6);
    setStage(`<section class="ai-page">
      ${head}
      <div class="ai-unsafe" id="aiUnsafe" role="status" hidden>${ic('hazard', 22)}<span>${esc(t('agUnsafe'))}</span><a class="btn small red" href="tel:112">${ic('phone', 16)}112</a></div>
      <div class="ai-chathead" id="aiChatHead" hidden><span class="ai-vehtag" id="aiVehTag"></span><button class="btn ghost small" id="aiNewCheck" type="button">${ic('refresh', 18)}${esc(t('aiAgain'))}</button></div>
      <div class="ai-intro" id="aiIntro">
        <p class="lede">${esc(t(mech ? 'aiLedeMech' : 'aiLedeCust'))}</p>
        ${mech ? `<p class="badge ok ai-mode">${ic('wrench', 14)}${esc(t('aiMechMode'))}</p>` : ''}
        <button class="btn big ai-mic" id="aiDictate" type="button">${ic('mic', 26)}<span>${esc(t('aiSpeakBig'))}</span></button>
        ${mech ? '' : `<h2 class="ai-group-h" id="aiProbH">${esc(t('agProblemH'))}</h2><div class="ai-starters" role="group" aria-labelledby="aiProbH">${symptomChips().slice(0, 4).map((c) => `<button type="button" class="chip" data-start="${esc(c.text)}"><span class="chip-ic">${ic(c.icon, 20)}</span><span>${esc(c.label)}</span></button>`).join('')}</div>`}
        <h2 class="ai-group-h" id="aiVehH">${esc(t('agVehicleH'))}</h2>
        <button type="button" class="chip ai-veh-cur" id="aiVehCur" aria-expanded="false" aria-controls="aiVehList" aria-describedby="aiVehH"><span class="chip-ic">${ic('truck', 20)}</span><span id="aiVehCurText"></span></button>
        <div class="ai-vchips" id="aiVehList" role="group" aria-labelledby="aiVehH" hidden>${vchips.map((v) => `<button type="button" class="chip" data-veh="${esc(v.text)}" data-reg="${esc(v.reg || '')}" data-label="${esc(v.label)}" aria-pressed="false"><span class="chip-ic">${ic(v.icon, 20)}</span><span>${esc(v.label)}</span></button>`).join('')}</div>
        ${me ? '' : `<p class="muted small-note">${esc(t('aiSignNote'))}</p>`}
      </div>
      <div id="aiChat" class="ai-chat" aria-live="polite"></div>
      <div id="aiQuick" class="ai-quick"></div>
      <p class="ai-status" id="aiStatus" role="status" aria-live="polite"></p>
      <button class="btn ghost small" id="aiCancel" type="button" hidden>${esc(t('aiCancel'))}</button>
      <div id="aiActions" class="ai-actions"></div>
      <div id="aiAfter" class="ai-after"></div>
      <p class="muted small-note" id="aiHint" hidden>${esc(t('aiAttachHint'))}</p>
      <ul class="ai-files" id="aiList" aria-live="polite"></ul>
      <form class="ai-chatform" id="aiChatForm" novalidate>
        <label class="ai-round ai-attach"><span class="sr-only">${esc(t('agAttach'))}</span>${ic('camera', 22)}<input id="aiFiles" type="file" accept="audio/*,video/*,image/*" multiple class="visually-hidden-input"></label>
        <input id="aiChatText" maxlength="500" autocomplete="off" placeholder="${esc(t('agComposerPh'))}" aria-label="${esc(t('agComposerPh'))}">
        <button class="ai-round ai-mic-small" id="aiChatMic" type="button" aria-label="${esc(t('aiSpeakBig'))}" hidden>${ic('mic', 22)}</button>
        <button class="ai-round ai-send" id="aiChatGo" type="submit" aria-label="${esc(t('aiSend'))}">${ic('chev', 22)}</button>
      </form></section>`);
    $('#aiBackBtn').onclick = goBack;
    const status = (m) => { const el = $('#aiStatus'); if (!el) return; el.textContent = m || ''; el.classList.remove('is-alert'); };
    /** A problem the person must know about: shown as an alert and spoken (many drivers listen, not read). */
    const alertMsg = (k) => { const el = $('#aiStatus'); if (!el) return; el.textContent = t(k); el.classList.add('is-alert'); try { Voice.speak(t(k), S.lang); } catch (e) { /* no voice */ } };
    let preparing = 0;
    let pickedVehicle = ''; let vehicleSent = ''; let pickedReg = ''; // a registered vehicle's chip carries its plate

    if (jobId) { // a mechanic's job: its problem and vehicle are ready to send
      const r = await api('/api/jobs/' + encodeURIComponent(jobId));
      if (!$('#aiChatText')) return; // left meanwhile
      if (r.ok && r.data) { $('#aiChatText').value = String(r.data.problem || '').slice(0, 500); pickedVehicle = String(r.data.vehicle || '').slice(0, 60); }
    }

    // ---- attachments: a photo, the engine sound or a short video go with the next message
    const fileMsg = (k) => { alertMsg(k); };
    const paint = () => {
      $('#aiHint').hidden = !files.length;
      $('#aiList').innerHTML = files.map((f, k) => `<li><span class="ai-file-ic">${ic(f.kind === 'photo' ? 'image' : f.kind === 'video' ? 'video' : 'speaker', 18)}</span>
        <span class="ai-file-name"><b>${esc(t(f.kind === 'audio' ? 'aiKindAudio' : f.kind === 'video' ? 'aiKindVideo' : 'aiKindPhoto'))}</b> ${esc(f.name)}
        <small class="muted">${f.seconds ? esc(t('aiSecs', f.seconds)) : ''}</small></span>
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
        preparing++; status(t('aiPreparing'));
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
        preparing--; if (!preparing) status('');
      }
    };
    $('#aiFiles').onchange = (e) => { add([...e.target.files]); e.target.value = ''; };
    const takeFiles = () => {
      const clip = files.find((f) => f.kind !== 'photo');
      const images = [...(clip ? clip.images : []), ...files.filter((f) => f.kind === 'photo').flatMap((f) => f.images)].slice(0, 6);
      files.length = 0; paint();
      return { clip: clip ? { wav: clip.wav, kind: clip.kind } : null, images };
    };

    // vehicle chips set the vehicle (said exactly so); a symptom chip is sent like a message
    // the vehicle: one chip, pre-filled with the person's own vehicle when they have one ("Tata Ace (आपकी) · बदलें"); it opens the list.
    // Not needed to start: the agent asks after the first message when it matters.
    const mine = mech ? [] : registeredVehicleChips();
    const vehCur = (label, own) => { const x = $('#aiVehCurText'); if (x) x.textContent = label ? `${label}${own ? ' (' + t('agYours') + ')' : ''} · ${t('agChange')}` : t('agVehPick'); };
    if (mine.length === 1 && !jobId) { pickedVehicle = mine[0].text; pickedReg = mine[0].reg || ''; vehCur(mine[0].text, true); const own = document.querySelector('[data-reg]:not([data-reg=""])'); if (own) own.setAttribute('aria-pressed', 'true'); } else vehCur('');
    $('#aiVehCur').onclick = () => { const l = $('#aiVehList'); l.hidden = !l.hidden; $('#aiVehCur').setAttribute('aria-expanded', String(!l.hidden)); if (!l.hidden) { const f = l.querySelector('button'); if (f) f.focus(); } };
    document.querySelectorAll('[data-veh]').forEach((b) => { b.onclick = () => { pickedVehicle = b.dataset.veh; pickedReg = b.dataset.reg || ''; document.querySelectorAll('[data-veh]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); vehCur(b.dataset.reg ? b.dataset.veh : b.dataset.label, !!b.dataset.reg); $('#aiVehList').hidden = true; $('#aiVehCur').setAttribute('aria-expanded', 'false'); showHead(); }; });
    document.querySelectorAll('[data-start]').forEach((b) => { b.onclick = () => send(b.querySelector('span:last-child').textContent, { text: b.dataset.start }); });
    if (!mech && !jobId && !sessionStorage.getItem('gm-ai-intro')) { sessionStorage.setItem('gm-ai-intro', '1'); try { Voice.speak(t('aiIntro'), S.lang); } catch (e) { /* no voice */ } }

    // ---- one chronological stream: bubbles and cards in the order they happened; the composer is always open
    // a new chat's own id (the server keeps its first turn under it): a resent first turn finds the chat it already started
    const chatId = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    let sid = null; let lastProblem = ''; let lastVehicle = ''; let lastTurn = 0; let turnsLeft = 1; let rated = false; let lastArgs = null; let usedVoice = false; let unsafe = false;
    const history = []; // { who: 'me' | 'ai' | 'card', text, steps, d, acts, el }
    const saidSoFar = () => history.filter((h) => h.who === 'me').map((h) => h.text).join(' ').slice(-600);
    const low = (x) => String(x || '').toLowerCase().trim();
    /** The plate of the registered vehicle this chat is about: the chip picked (while the chat is still about it), else matched. */
    const regNow = () => (pickedReg && (!lastVehicle || low(lastVehicle).includes(low(pickedVehicle)) || low(pickedVehicle).includes(low(lastVehicle))) ? pickedReg : vehicleRegFor(lastVehicle || pickedVehicle, saidSoFar()));
    const checkedLine = (steps) => ((steps || []).length ? `${t('agChecked')} ${steps.map((s) => t('agSrc_' + s)).filter(Boolean).join(' · ')}` : '');
    const hideIntro = () => { const i = $('#aiIntro'); if (i) i.hidden = true; const m = $('#aiChatMic'); if (m) m.hidden = false; };
    const bubble = (who, text, steps) => {
      hideIntro();
      const d = document.createElement('div'); d.className = 'ai-msg ai-msg-' + who;
      const body = document.createElement('span');
      const who2 = document.createElement('span'); who2.className = 'sr-only'; who2.textContent = t(who === 'me' ? 'aiYou' : 'aiBot') + ': ';
      body.append(who2, document.createTextNode(text)); d.appendChild(body);
      const line = who === 'ai' ? checkedLine(steps) : '';
      if (line) { const s = document.createElement('small'); s.className = 'ai-checked'; s.textContent = line; body.appendChild(s); }
      if (who === 'ai') { // missed over traffic noise: play it again
        const r = document.createElement('button'); r.type = 'button'; r.className = 'ai-replay'; r.setAttribute('aria-label', t('aiReplay')); r.innerHTML = ic('speaker', 18);
        r.onclick = () => { try { Voice.stopSpeak(); Voice.speak(text, S.lang); } catch (e) { /* no voice */ } };
        d.appendChild(r);
      }
      history.push({ who, text, steps: steps || [], el: d });
      $('#aiChat').appendChild(d); d.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return d;
    };
    let pending = null; // { el, typed }: the message being sent, taken back if it does not get through
    const sendMine = (text, typed) => { pending = { el: bubble('me', text), typed: typed ? text : '' }; };
    let typingEl = null; let typingTimer = null;
    const showTyping = () => {
      hideTyping(); const started = Date.now();
      typingEl = document.createElement('div'); typingEl.className = 'ai-msg ai-msg-ai ai-typing'; typingEl.setAttribute('aria-hidden', 'true');
      typingEl.innerHTML = '<span class="dots"><i></i><i></i><i></i></span><small></small>';
      $('#aiChat').appendChild(typingEl); typingEl.scrollIntoView({ block: 'nearest' });
      let told = false;
      typingTimer = setInterval(() => {
        const n = Math.round((Date.now() - started) / 1000);
        if (n >= 8 && typingEl) typingEl.querySelector('small').textContent = t('aiSeconds', n);
        if (n >= 8 && !told) { told = true; try { Voice.speak(t('aiStill'), S.lang); } catch (e) { /* no voice */ } }
      }, 1000);
    };
    const hideTyping = () => { clearInterval(typingTimer); if (typingEl) typingEl.remove(); typingEl = null; };
    /** "The AI is busy: this answer is from the app's own checks", with "Ask the AI again" (the same words) when the AI failed this turn. */
    const degradedNote = (el, kind) => {
      const body = el && el.querySelector('span'); if (!body) return;
      const p = document.createElement('small'); p.className = 'ai-degraded'; p.textContent = t('agDegraded');
      if (kind === 'unavailable' && lastArgs) {
        const args = lastArgs; const b = document.createElement('button'); b.type = 'button'; b.className = 'link-btn ai-ask-again'; b.textContent = t('agAskAiAgain');
        b.onclick = () => { if (inFlight) return; b.remove(); sendMine(args.shown || args.text || '…', false); agentSend(args); };
        p.append(' ', b);
      }
      body.appendChild(p);
    };
    let lastQuick = []; // suggested answers: optional, free text and voice always work too
    const drawQuick = (list) => {
      $('#aiQuick').innerHTML = '';
      (list || []).forEach((q) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; const icon = answerIcon(q); b.innerHTML = `${icon ? `<span class="chip-ic">${ic(icon, 18)}</span>` : ''}<span>${esc(q)}</span>`; b.onclick = () => send(q, { text: q }); $('#aiQuick').appendChild(b); });
    };
    let lastActions = [];
    const takeBack = () => {
      drawQuick(lastQuick); showActions(lastActions);
      if (!pending) return;
      pending.el.remove();
      const k = history.map((h) => h.el).lastIndexOf(pending.el); if (k >= 0) history.splice(k, 1);
      if (pending.typed) $('#aiChatText').value = pending.typed; // Hindi typing is slow: never lose it
      pending = null;
      if (!history.length && $('#aiIntro')) $('#aiIntro').hidden = false; // nothing said yet: the vehicle chips come back
    };
    let inFlight = false;
    const chatBusy = (on) => { if (!$('#aiChatForm')) return; ['#aiChatText', '#aiChatMic', '#aiChatGo', '#aiDictate'].forEach((q) => { if ($(q)) $(q).disabled = on; }); document.querySelectorAll('#aiQuick button, #aiActions button, #aiAfter button, .ai-intro .chip').forEach((b) => { b.disabled = on; }); };
    const actBtn = (html, main, onclick) => { const b = document.createElement('button'); b.type = 'button'; b.className = main ? 'btn ai-act-main' : 'btn ghost ai-act'; b.innerHTML = html; b.onclick = onclick; return b; };
    const actionRow = (list) => {
      const box = document.createElement('div'); box.className = 'ai-actions';
      (list || []).forEach((a, i) => {
        box.appendChild(actBtn(`${ic(agentIcon(a), 20)}<span>${esc(agentLabel(a))}</span>`, i === 0, async (e) => {
          const b = e.currentTarget; b.disabled = true;
          try { await runAgentAction(a, { problem: lastProblem, vehicle: lastVehicle, vehicleReg: regNow(), said: saidSoFar() }); } finally { b.disabled = false; }
        }));
        if (a.type === 'open_job' && a.params && a.params.status === 'requested' && unsafe) { const p = document.createElement('p'); p.className = 'ai-note'; p.textContent = t('agNoAccept'); box.appendChild(p); }
      });
      return box;
    };
    /** The agent's buttons under a plain reply (a card carries its own). */
    const showActions = (list) => { const box = $('#aiActions'); if (!box) return; box.innerHTML = ''; if ((list || []).length) box.append(...actionRow(list).childNodes); };
    // the sticky "not safe to drive" banner: cards scroll in below it (scroll-margin-top uses its height), never under it
    const setUnsafe = (on) => { unsafe = !!on; const b = $('#aiUnsafe'); if (b) b.hidden = !unsafe; document.documentElement.style.setProperty('--ai-banner-h', unsafe && b ? b.offsetHeight + 12 + 'px' : '0px'); };
    setUnsafe(false);

    // ---- cards, inside the stream
    const sentencesOf = (x) => String(x || '').split(/(?<=[.!?।])\s+/).filter(Boolean);
    const speakNow = (text) => { try { Voice.stopSpeak(); Voice.speak(text, S.lang); } catch (e) { /* no voice */ } };
    const summaryOf = (d) => [pick(d.symptom), d.causes && d.causes.length ? `${t('causesSay')} ${d.causes.map((c) => pick(c)).join(', ')}.` : '', d.cost ? t('costSay', spoken(d.cost.min), spoken(d.cost.max)) : '', d.nextStep && pick(d.nextStep) ? pick(d.nextStep) : ''].filter(Boolean).join(' ');
    /** A stop card in the chat: what to do first (moving or stopped), 112, and the one "call a mechanic" button. */
    /** A stop card in the chat: the shared emergency plan (moving or stopped, the brake system), 112, and one "call a mechanic". */
    const stopCardHtml = (d) => { const e = emergencyOf(d); return `<section class="card board board-red danger-screen ai-stop${e && e.moving ? ' ai-moving' : ''}">${emergencyBody(e, d, !mech)}</section>`; };
    function renderCard(dg, acts, silent) {
      hideIntro();
      const item = document.createElement('div'); item.className = 'ai-item';
      $('#aiChat').appendChild(item);
      history.push({ who: 'card', d: dg, acts: acts || [], el: item });
      const open = (acts || []).filter((a) => a.type !== 'call_mechanic'); // the card has its own "Call a mechanic"
      if (dg.status === 'danger') {
        item.innerHTML = stopCardHtml(dg);
        const help = item.querySelector('[data-help]');
        if (help) help.onclick = () => callMechanicFor(dg, regNow()); // a new request; with one already open the jobs API answers and the app opens it
        if (!silent) { const e = emergencyOf(dg); speakNow(e ? pick(e.say) : `${t('dangerDo1')} ${t('dangerDo2')}`); } // spoken first: the same words as the card's first steps
      } else if (dg.persona === 'mechanic') {
        showMechAi(dg, jobId, { actions: acts || [], box: item, silent, orderAsked: !!dg.orderAsked });
      } else {
        const old = $('#log'); if (old) old.removeAttribute('id');
        item.innerHTML = '<div class="log" id="log"></div>';
        // the card's own button is the agent's: an open job, a mechanic (offered, or a red card), or none ("only advice")
        const job = (acts || []).find((a) => a.type === 'open_job'); const call = (acts || []).find((a) => a.type === 'call_mechanic');
        const help = job ? { icon: 'route', label: agentLabel(job), run: () => runAgentAction(job) }
          : call ? { secondary: dg.light !== 'red' && dg.safeToDrive !== 'no', run: () => runAgentAction(call, { problem: lastProblem, vehicle: lastVehicle, vehicleReg: regNow(), said: saidSoFar() }) }
            : !dg.adviceOnly && (dg.light === 'red' || dg.safeToDrive === 'no') ? { run: () => callMechanicFor(dg, regNow()) } : null;
        runFlow(() => showDiagnosis(dg, { quiet: true, help })); // paints the card at once
        S.epoch++; Voice.stopSpeak(); // its narration gives way to one short summary in the chat
        const rest = open.filter((a) => a !== job);
        if (rest.length) item.appendChild(actionRow(rest));
        const all = actBtn(`${ic('speaker', 18)}<span>${esc(t('agHearAll'))}</span>`, false, () => speakNow(summaryOf(dg)));
        all.classList.add('ai-hear'); item.appendChild(all);
      }
      if (!silent) item.scrollIntoView({ block: 'start', behavior: 'smooth' });
      return item;
    }
    /** Under the latest final answer: "Was this answer helpful?", once per chat. */
    /** "Was this answer helpful?" appears under the first answer card and stays (through follow-ups and a reload) until it is answered. */
    function showAfter(final) {
      const box = $('#aiAfter'); if (!box || !sid) return;
      if (rated) { if (!box.querySelector('.ai-rate-q')) box.innerHTML = ''; return; }
      // never under a stop card: "was this helpful?" is for an answer, not for an emergency
      if ((final || history.some((h) => h.who === 'card' && h.d && h.d.status !== 'danger')) && !box.querySelector('.ai-rate')) box.appendChild(rateRow());
    }
    function rateRow() {
      const row = document.createElement('div'); row.className = 'ai-rate'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', t('agRateQ'));
      row.innerHTML = `<span class="ai-rate-q">${esc(t('agRateQ'))}</span><div class="ai-rate-btns"><button type="button" class="btn ghost ai-act" data-r="1">${ic('thumb', 20)}<span>${esc(t('agRateYes'))}</span></button><button type="button" class="btn ghost ai-act" data-r="0"><span class="down">${ic('thumb', 20)}</span><span>${esc(t('agRateNo'))}</span></button></div>`;
      const sendRate = async (helpful, reason) => {
        row.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        const r = await api('/api/agent/feedback', { sessionId: sid, turn: lastTurn, helpful, reason });
        rated = r.ok || (r.data && r.data.error === 'already_rated'); saveChat();
        row.innerHTML = `<span class="ai-rate-q">${esc(t(rated ? 'agRateThanks' : 'agRateFail'))}</span>`;
      };
      row.querySelector('[data-r="1"]').onclick = () => sendRate(true);
      row.querySelector('[data-r="0"]').onclick = () => {
        row.innerHTML = `<span class="ai-rate-q">${esc(t('agRateWhy'))}</span><div class="ai-rate-btns">${['wrong_cause', 'wrong_price', 'wrong_part', 'not_clear', 'other'].map((k) => `<button type="button" class="chip" data-why="${k}">${esc(t('agWhy_' + k))}</button>`).join('')}</div>`;
        row.querySelectorAll('[data-why]').forEach((b) => { b.onclick = () => sendRate(false, b.dataset.why); });
        const first = row.querySelector('[data-why]'); if (first) first.focus();
      };
      return row;
    }

    // ---- sending
    const agentSend = async (args) => {
      if (inFlight) return true;
      inFlight = true; lastArgs = args;
      try { return await agentTurn(args); } finally { inFlight = false; }
    };
    let turnToken = 0;
    const WAIT_CAP = 45000;
    const giveUp = (msg) => { turnToken++; chatBusy(false); hideTyping(); $('#aiCancel').hidden = true; takeBack(); if (msg) failed(msg, true); else status(''); return true; };
    /** A turn that did not get through: say why; "Try again" (the same words, clip and photos) first, "Call a mechanic" next to it. */
    const failed = (msg, again) => {
      alertMsg(msg);
      const box = $('#aiActions'); if (!box) return;
      box.innerHTML = '';
      const call = actBtn(`${ic('wrench', 20)}<span>${esc(t('getMechanic'))}</span>`, unsafe || !again, () => { if (window.GMPortal) window.GMPortal.setPendingHelp({ problem: (lastProblem || '').slice(0, 200), symptomId: 'ai', light: unsafe ? 'red' : 'amber', estimate: null, vehicle: lastVehicle, vehicleReg: regNow() || undefined }); location.hash = '#/help'; });
      if (again && lastArgs) {
        const args = lastArgs;
        const retry = actBtn(`${ic('refresh', 20)}<span>${esc(t('agRetry'))}</span>`, !unsafe, () => {
          if (inFlight) return;
          status(''); box.innerHTML = '';
          if ($('#aiChatText').value.trim() === String(args.text || '').trim()) $('#aiChatText').value = '';
          sendMine(args.shown || args.text || '…', !!args.text && !args.voice);
          agentSend(args);
        });
        if (mech) box.append(retry); else if (unsafe) box.append(call, retry); else box.append(retry, call); // after a stop card, help stays first; a mechanic is the help
      } else if (!mech) box.append(call);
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
      } finally { clearTimeout(capTimer); if (btn.isConnected) btn.hidden = true; }
    };
    const agentTurnOnce = async ({ text, clip, images, voice }, turnId, tok) => {
      lastProblem = lastProblem || text;
      const vehicle = pickedVehicle && pickedVehicle !== vehicleSent ? pickedVehicle : '';
      chatBusy(true); status(t('aiThinking')); $('#aiQuick').innerHTML = ''; $('#aiActions').innerHTML = '';
      showTyping(); if (!sid) speakNow(t('aiWait'));
      const r = await api('/api/agent/turn', { sessionId: sid || undefined, chatId: sid ? undefined : chatId, turnId, text, vehicle, lang: S.lang, state: S.state, jobId: jobId || undefined, actions: AGENT_ACTS,
        audio: clip && clip.wav ? clip.wav : undefined, images: images && images.length ? images : undefined, mediaKind: clip ? clip.kind : (images && images.length ? 'photo' : undefined), voice: voice ? true : undefined });
      hideTyping();
      if (!$('#aiChat') || tok !== turnToken) return 'stale';
      chatBusy(false); status('');
      // a dropped answer, or the same turn still running (a double tap, another phone on the demo sign-in): ask again for THIS turn
      if ((sid || chatId) && (r.status === 0 || r.status >= 500 || (r.ok && r.data && r.data.status === 'in_progress'))) return 'again';
      if (!r.ok) {
        const bad = ['bad_audio', 'bad_image', 'too_many_images'].includes(r.data && r.data.error);
        takeBack(); failed(r.status === 413 ? 'aiServerBig' : r.status === 429 ? 'aiSlow' : bad ? 'aiBadFile' : r.status === 0 ? 'netErr' : r.status >= 500 ? 'aiDown' : 'aiOff', r.status === 0 || r.status >= 500); return true;
      }
      const d = r.data;
      if (d.status === 'no_speech') { takeBack(); alertMsg('aiNoSpeech'); $('#aiChatText').focus(); return true; }
      if (d.status === 'busy' || d.status === 'in_progress') { takeBack(); failed('aiBusy', true); return true; }
      if (d.status === 'session_full' || d.status === 'expired') { const draft = pending && pending.typed; takeBack(); chatOver(draft); return true; }
      if (d.status === 'unavailable' || d.status === 'unsupported_role') { if (d.sessionId) sid = d.sessionId; takeBack(); if (!sid && d.status === 'unsupported_role') return false; failed('aiDown', true); return true; } // never hand a failed turn to the one-shot check: it would use up the person's free checks
      if (voice && pending && d.input && d.input.transcript) { // the spoken answer: the words the server heard
        const h = history.find((x) => x.el === pending.el);
        const node = pending.el.querySelector('span') && pending.el.querySelector('span').lastChild;
        if (node) node.textContent = d.input.transcript;
        if (h) h.text = d.input.transcript;
      }
      pending = null;
      if (!sid) sid = d.sessionId;
      if (vehicle) vehicleSent = vehicle;
      if (d.lang && d.lang !== S.lang) { S.lang = d.lang; store.set('lang', S.lang); syncLangUi(); } // "answer in Hindi" holds for the chat, the card and the voice
      if (!lastProblem && d.input && d.input.transcript) lastProblem = d.input.transcript;
      if (d.vehicle) lastVehicle = d.vehicle;
      showHead(); setUnsafe(d.unsafe);
      lastTurn = d.turn || lastTurn + 1; turnsLeft = d.turnsLeft != null ? d.turnsLeft : turnsLeft;
      const dg = d.diagnosis;
      const replyEl = d.reply && !(dg && dg.status === 'danger') ? bubble('ai', d.reply, d.steps) : null; // a stop card speaks for itself
      if (d.degraded) degradedNote(replyEl, d.degraded); // answered by the app's own checks: said so, and the AI can be asked again
      lastQuick = d.quickReplies || []; drawQuick(lastQuick);
      if (dg) {
        lastActions = [];
        if (d.adviceOnly) dg.adviceOnly = true; // kept with the card (a reload draws it the same)
        renderCard(dg, d.actions || [], false);
        if (dg.status !== 'danger') {
          // one short line out loud; a mechanic who spoke hears the first check too
          const first = dg.persona === 'mechanic' && dg.checkOrder && dg.checkOrder[0] ? ' ' + t('agFirst', dg.checkOrder[0]) : '';
          speakNow((d.speak || d.reply || '') + (first && (voice || usedVoice) ? first : '')); // speak: the Devanagari of a Roman Hinglish line
        }
      } else {
        lastActions = d.actions || []; showActions(lastActions);
        try {
          const said = Voice.speak(d.speak || d.reply, S.lang);
          // the mic opens by itself after a question once the person has used it
          if (d.asking && S.autoListen && said && said.then) said.then(() => { if (!inFlight && $('#aiChatMic')) $('#aiChatMic').click(); });
        } catch (e) { /* no voice */ }
      }
      saveChat();
      if (d.turnsLeft === 0) chatOver(); else showAfter(!!dg && dg.status !== 'danger' && !d.asking); // asked once, under an answer card
      return true;
    };
    /** The chat cannot go on: a clear way to start again (and help). */
    const chatOver = (draft) => {
      alertMsg('aiChatFull'); clearChat();
      const box = $('#aiActions'); box.innerHTML = '';
      if (!mech) box.appendChild(actBtn(`${ic('wrench', 20)}<span>${esc(t('getMechanic'))}</span>`, true, () => { if (window.GMPortal) window.GMPortal.setPendingHelp({ problem: lastProblem.slice(0, 200), symptomId: 'ai', light: 'amber', estimate: null, vehicle: lastVehicle, vehicleReg: regNow() || undefined }); location.hash = '#/help'; }));
      box.appendChild(actBtn(`${ic('refresh', 20)}<span>${esc(t('aiAgain'))}</span>`, false, async () => { await aiPage(jobId); if (draft && $('#aiChatText')) $('#aiChatText').value = draft; }));
    };
    /**
     * Sends one message, whatever its form (typed, spoken, a chip, a clip or photos). Before sign-in, a danger the rules know
     * still gets its stop card at once; everything else needs the person signed in.
     */
    async function send(shown, args) {
      if (inFlight || preparing) return;
      const text = String(args.text || '').trim();
      const media = args.clip || (args.images && args.images.length) ? args : takeFiles();
      const full = { text, clip: media.clip || null, images: media.images || [], voice: !!args.voice, shown };
      if (!text && !full.clip && !full.images.length) return;
      if (!sid && !me && text) { // not signed in yet: the free rules check first
        const pre = await api('/api/diagnose', { text, vehicleText: pickedVehicle, state: S.state });
        if (pre.ok && pre.data && pre.data.status === 'danger') { bubble('me', shown || text); setUnsafe(true); renderCard({ ...pre.data, fromChat: true }, [], false); return; }
      }
      const u = window.GMPortal ? await window.GMPortal.ensureLogin(undefined, t('whyAi')) : null;
      if (!u) { alertMsg('loginNeeded'); return; }
      me = u;
      sendMine(shown || text || (full.clip ? t(full.clip.kind === 'video' ? 'aiKindVideo' : 'aiKindAudio') : t('aiKindPhoto')), !!text && !args.voice && !args.chip);
      if (S.cfg.agent && (u.role === 'customer' || u.role === 'mechanic')) {
        if (await agentSend(full)) return;
        if (pending) { pending.el.remove(); pending = null; }
      }
      if (!S.cfg.ai) { failed('aiOff', false); return; }
      oneShot(full);
    }
    /** No agent: the one-shot AI check (free allowance, then a plan), shown in the same stream. */
    async function oneShot({ text, clip, images }) {
      chatBusy(true); status(t('aiSending'));
      const r = await api('/api/diagnose-ai', { text, vehicle: pickedVehicle, lang: S.lang, state: S.state, audio: clip && clip.wav ? clip.wav : undefined, images: images.length ? images : undefined, mediaKind: clip ? clip.kind : (images.length ? 'photo' : undefined) });
      chatBusy(false); status('');
      if (!r.ok) { failed(r.status === 413 ? 'aiServerBig' : r.status === 429 ? 'aiSlow' : r.status === 0 ? 'netErr' : r.status >= 500 ? 'aiDown' : 'aiOff', false); return; }
      const d = r.data;
      if (d.status === 'quota') {
        status(t('aiQuota')); const box = $('#aiActions'); box.innerHTML = '';
        box.append(actBtn(`${ic('wrench', 20)}<span>${esc(t('getMechanic'))}</span>`, true, () => { if (window.GMPortal) window.GMPortal.setPendingHelp({ problem: text.slice(0, 200), symptomId: 'ai', light: 'amber', estimate: null, vehicle: pickedVehicle }); location.hash = '#/help'; }),
          actBtn(esc(t('seePlans')), false, () => { location.hash = '#/plans'; }));
        return;
      }
      if (d.status === 'not_vehicle') { status(t('aiNotVehicle')); return; }
      if (d.status === 'no_speech') { status(t('aiNoSpeech')); return; }
      if (d.status === 'unavailable') { status(t('aiOff')); return; }
      renderCard({ ...d, fromChat: true }, [], false);
      if (d.status !== 'danger') speakNow(pick(d.advice || {}) || summaryOf(d));
    }
    $('#aiChatForm').onsubmit = (e) => {
      e.preventDefault();
      const v = $('#aiChatText').value.trim();
      if ((!v && !files.length) || inFlight) return; // one word ("आग", "2") is enough
      $('#aiChatText').value = '';
      send(v, { text: v });
    };
    /** Speak: the first message through the phone's recognition, later ones as a recording the server turns into words. */
    const listen = async (btn) => {
      if (!Voice.supported && !Voice.canRecord()) { $('#aiChatText').focus(); return; }
      if (btn.classList.contains('listening')) { Voice.finish(); return; } // tap again: done speaking
      Voice.stopSpeak(); // never record the app's own voice
      btn.classList.add('listening'); status(t('aiListening'));
      if (sid && Voice.useCloud()) {
        const rec = await Voice.record();
        if (!btn.isConnected) return;
        btn.classList.remove('listening'); status('');
        if (rec.error === 'aborted') return;
        if (rec.error) { S.autoListen = false; alertMsg(rec.error === 'not-allowed' ? 'micDenied' : 'micProblem'); return; }
        if (!rec.spoke) { alertMsg('aiNoSpeech'); return; }
        S.autoListen = true; usedVoice = true;
        send('…', { text: '', clip: { wav: wavBase64(rec.pcm, rec.rate), kind: 'audio' }, images: [], voice: true });
        return;
      }
      const r = await Voice.listen(S.lang);
      if (!btn.isConnected) return;
      btn.classList.remove('listening'); status('');
      if (r && r.error) { alertMsg(r.error === 'not-allowed' || r.error === 'service-not-allowed' ? 'micDenied' : ['audio-capture', 'network', 'start-failed', 'language-not-supported'].includes(r.error) ? 'micProblem' : 'aiNoSpeech'); return; }
      if (!(r && r.text)) return;
      S.autoListen = true; usedVoice = true;
      if (!(Number(r.confidence) >= 0.8)) { $('#aiChatText').value = r.text.slice(0, 500); alertMsg('aiConfirmSaid'); $('#aiChatGo').focus(); return; } // unsure: let them check it
      send(r.text, { text: r.text.slice(0, 500) });
    };
    $('#aiChatMic').onclick = () => listen($('#aiChatMic'));
    $('#aiDictate').onclick = () => listen($('#aiDictate'));

    // ---- the chat (cards included) survives a reload or the phone killing the tab
    const STORE = 'gm-ai-chat';
    function saveChat() {
      try {
        sessionStorage.setItem(STORE, JSON.stringify({ jobId: jobId || '', sid, lastQuick, lastActions, lastProblem, lastVehicle, lastTurn, turnsLeft, rated, unsafe, pickedVehicle, vehicleSent, pickedReg,
          items: history.map((h) => (h.who === 'card' ? { who: 'card', d: h.d, acts: h.acts } : { who: h.who, text: h.text, steps: h.steps })) }));
      } catch (e) { /* storage full or off */ }
    }
    function clearChat() { try { sessionStorage.removeItem(STORE); } catch (e) { /* ignore */ } }
    function showHead() { const h = $('#aiChatHead'); if (!h) return; const v = lastVehicle || pickedVehicle; h.hidden = !sid && !v; $('#aiVehTag').textContent = v ? vName(v) : ''; }
    $('#aiNewCheck').onclick = () => { turnToken++; clearChat(); Voice.stopSpeak(); aiPage(jobId); }; // "New check" is the only way the chat ends
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      if (saved && saved.sid && saved.jobId === (jobId || '')) {
        sid = saved.sid; lastProblem = saved.lastProblem || ''; lastVehicle = saved.lastVehicle || ''; lastQuick = saved.lastQuick || [];
        lastTurn = saved.lastTurn || 0; turnsLeft = saved.turnsLeft != null ? saved.turnsLeft : 1; rated = !!saved.rated;
        pickedVehicle = saved.pickedVehicle || ''; vehicleSent = saved.vehicleSent || ''; pickedReg = saved.pickedReg || '';
        setUnsafe(saved.unsafe);
        (saved.items || saved.msgs || []).forEach((m) => { if (m.who === 'card') renderCard(m.d, m.acts, true); else bubble(m.who, m.text, m.steps); });
        lastActions = saved.lastActions || [];
        showHead(); drawQuick(lastQuick); showActions(lastActions); showAfter(false);
        const lastCard = [...document.querySelectorAll('#aiChat .ai-item')].pop() || $('#aiChat').lastElementChild; // back where they were: the last card, its heading in view
        if (lastCard) requestAnimationFrame(() => lastCard.scrollIntoView({ block: 'start' }));
      }
    } catch (e) { clearChat(); }
  }

  /**
   * The mechanic's answer: ranked causes with why, the check order (each step can be heard), repair steps, parts with spec,
   * time and pitfalls. opts.box = where (a chat item); opts.actions = the agent's buttons; with a job, "Use in bill" puts the
   * most likely cause's parts into that job's bill draft.
   */
  function showMechAi(d, jobId, opts) {
    const o = opts || {};
    const verdict = t('mechVerdict_' + (d.light || 'amber')); // a mechanic's words, not the driver's "show it to a garage soon"
    const li = (xs) => xs.map((x) => `<li>${esc(x)}</li>`).join('');
    const causes = d.causes.map((c, i) => `<details class="ai-cause" ${i === 0 ? 'open' : ''}><summary><span class="n">${i + 1}</span><b>${esc(pick(c))}</b>
        <span class="cause-price">${esc(priceText(c.cost))}</span></summary>
        ${c.why ? `<p class="ai-why"><b>${esc(t('agWhy'))}:</b> ${esc(c.why)}</p>` : ''}
        ${c.checks && c.checks.length ? `<h4>${esc(t('aiChecks'))}</h4><ol>${li(c.checks)}</ol>` : ''}
        ${c.fixSteps && c.fixSteps.length ? `<h4>${esc(t('aiFix'))}</h4><ol>${li(c.fixSteps)}</ol>` : ''}
        ${c.parts && c.parts.length ? `<h4>${esc(t('aiParts'))}</h4><ul class="ai-parts">${c.parts.map((p) => `<li><span>${esc(titleCase(p.name))}${p.spec ? ` <small class="muted">${esc(p.spec)}</small>` : ''} × ${p.qty}</span><b>${money(p.price * p.qty)}</b></li>`).join('')}</ul>` : ''}
        ${c.timeHours ? `<p class="muted">${ic('clock', 14)} ${esc(t('aiTime', c.timeHours[0], c.timeHours[1]))}</p>` : ''}</details>`).join('');
    const order = (d.checkOrder || []).slice(0, 8);
    const box = o.box || $('#aiResult'); if (!box) return;
    const acts = o.actions || [];
    const billParts = jobId && d.status !== 'danger' && d.causes[0] && d.causes[0].parts && d.causes[0].parts.length ? d.causes[0].parts : null;
    box.innerHTML = `<section class="card board board-${esc(d.light)} ai-mech">
      <div class="board-head">${signSvg(d.light)}<div><div class="board-sub">${esc(pick(d.symptom))}${d.vehicle && !pick(d.symptom).toLowerCase().includes(String(d.vehicle).toLowerCase()) ? ' · ' + esc(vName(d.vehicle)) : ''}</div><div class="board-verdict">${esc(verdict)}</div></div></div>
      <div class="board-body">
        ${order.length ? `<div class="ai-order"><h3>${esc(t('agCheckOrder'))}</h3><ol>${order.map((x, i) => `<li><span>${esc(x)}</span><button type="button" class="ai-replay" data-step="${i}" aria-label="${esc(t('agHearStep', i + 1))}">${ic('speaker', 18)}</button></li>`).join('')}</ol></div>` : ''}
        ${d.cost ? `<div class="estimate"><div class="estimate-label">${esc(t('aiEstimate'))}</div><div class="estimate-val">${esc(d.cost.priceSource === 'ai' ? t('aboutPrice', money(d.cost.min), money(d.cost.max)) : money(d.cost.min) + ' – ' + money(d.cost.max))}</div>${d.status === 'danger' ? '' : `<div class="estimate-note">${esc(t('aiNoteMech'))}</div>`}</div>` : ''}
        ${aiExtras(d, true)}
        <div><h3>${esc(t('causes'))}</h3>${causes}</div>
        ${d.pitfalls && d.pitfalls.length ? `<div><h3>${esc(t('aiPitfalls'))}</h3><ul>${li(d.pitfalls)}</ul></div>` : ''}
        ${catBlock(d)}
        ${d.remaining != null ? `<p class="muted">${esc(t('aiLeft', d.remaining))}</p>` : ''}
        <div class="ai-actions">${acts.map((a, i) => `<button class="btn ${i === 0 ? 'ai-act-main' : 'ghost ai-act'}" type="button" data-act="${i}">${ic(agentIcon(a), 20)}<span>${esc(agentLabel(a))}</span></button>`).join('')}
          ${billParts ? `<button class="btn ${acts.length ? 'ghost ai-act' : 'ai-act-main'}" type="button" data-bill>${ic('rupee', 20)}<span>${esc(t('agUseBill'))}</span></button>` : ''}
          ${jobId && !o.box ? `<button class="btn ghost ai-act" type="button" data-backjob>${esc(t('aiBackJob'))}</button>` : ''}</div>
      </div></section>`;
    const q = (sel) => box.querySelector(sel);
    box.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => runAgentAction(acts[Number(b.dataset.act)], { problem: pick(d.symptom), vehicle: d.vehicle || '' }); });
    // catalogue parts are references (part, code, price) on a first hypothesis: an "Order" link only when they asked to order, or for the
    // part the agent offered (the order sheet shows price, delivery and total and asks first)
    const offered = new Set(acts.filter((a) => a.type === 'order_part').map((a) => a.params && a.params.code));
    if (d.status !== 'danger' && window.GMPortal && typeof window.GMPortal.orderPart === 'function') {
      box.querySelectorAll('.catlist > li').forEach((li, i) => {
        const c = (d.catalogue || [])[i]; if (!c || !c.code || !c.price || !(o.orderAsked || offered.has(c.code))) return;
        const b = document.createElement('button'); b.type = 'button'; b.className = 'link-btn ai-cat-order';
        b.innerHTML = `${ic('box', 18)}<span>${esc(t('agOrderThis'))}</span>`; b.setAttribute('aria-label', t('agOrderThis') + ': ' + titleCase(c.name));
        b.onclick = () => window.GMPortal.orderPart({ code: c.code, qty: 1, vehicle: d.vehicle || '', source: 'agent' });
        li.appendChild(b);
      });
    }
    box.querySelectorAll('[data-step]').forEach((b) => { b.onclick = () => { try { Voice.stopSpeak(); Voice.speak(order[Number(b.dataset.step)], S.lang); } catch (e) { /* no voice */ } }; });
    if (q('[data-backjob]')) q('[data-backjob]').onclick = () => { location.hash = '#/job/' + encodeURIComponent(jobId); };
    if (q('[data-bill]')) {
      q('[data-bill]').onclick = () => {
        // prices only where the part is matched to the stock list or the catalogue; the mechanic fills the rest in the bill form
        const items = billParts.map((p) => {
          const name = String(p.name || '').toLowerCase();
          const stock = (S.cfg.parts || []).find((x) => String(x.en || '').toLowerCase() === name);
          const cat = !stock && (d.catalogue || []).find((c) => c.price && String(c.name || '').toLowerCase().includes(name));
          return { label: titleCase(p.name) + (p.spec ? ' ' + p.spec : ''), qty: p.qty || 1, price: stock ? stock.price : cat ? cat.price.total : null, ...(cat ? { catalogueCode: cat.code } : {}) };
        });
        try { localStorage.setItem('gm-bill-draft:' + jobId, JSON.stringify({ items, labour: null, source: 'ai', at: new Date().toISOString(), expires: Date.now() + 86400000 })); } catch (e) { /* storage off */ }
        toast(t('agBillDone'));
        location.hash = '#/job/' + encodeURIComponent(jobId);
      };
    }
    if (!o.silent) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---------------------------------------------------------------- boot ----
  const ROLE_HOME = { customer: '#/me', mechanic: '#/work', shop: '#/shop', rider: '#/deliveries', admin: '#/admin', accountant: '#/ledger' };
  const roleHome = (u) => ROLE_HOME[u.role] || '#/me';
  const atRoot = () => !location.hash || location.hash === '#';
  /** Who is signed in. The first visit asks the server once (the portal may still be loading); after that the portal's copy is current. */
  let meAsked = null;
  function whoAmI() {
    const P = window.GMPortal;
    if (!P) return Promise.resolve(null);
    if (P.user()) return Promise.resolve(P.user());
    if (!meAsked) { meAsked = (P.whoAmI ? P.whoAmI() : api('/api/me').then((r) => (r.ok && r.data ? r.data : null))).then((x) => (x && x.role ? x : null)); return meAsked; }
    return Promise.resolve(null);
  }

  async function route() {
    if (location.hash === '#admin') { location.hash = '#/admin'; return; }
    const ai = location.hash.match(/^#\/ai(?:\/([\w-]{1,40}))?$/);
    if (ai) { leaveFlow(); if (window.GMPortal) window.GMPortal.leave(); return S.cfg ? aiPage(ai[1] || '') : undefined; }
    if (location.hash === '#voice') { // Vehicle check: a fresh start from a button, or "continue where you left off" after a reload / back
      try { sessionStorage.removeItem('gm_voice_go'); } catch (e) { /* ignore */ }
      if (window.GMPortal) window.GMPortal.leave();
      if (!S.cfg) return;
      const fresh = S.freshDrive; S.freshDrive = false;
      if (S.flow === 'driver' && !fresh) return; // already running here
      leaveFlow();
      const saved = fresh ? null : loadDrive();
      if (fresh) dropDrive();
      return saved ? renderResume(saved) : runFlow(() => driverFlow(), 'driver');
    }
    if (location.hash.startsWith('#/') && window.GMPortal) { leaveFlow(); return window.GMPortal.handle(location.hash); }
    if (window.GMPortal) window.GMPortal.leave();
    if (!S.cfg) return;
    leaveFlow(); // back from #voice (or any screen) to the root ends a conversation still running there
    // the portal's "voice order" buttons empty the address and wait for the home page: send them straight to the voice flow
    let voiceGo = 0; try { voiceGo = Number(sessionStorage.getItem('gm_voice_go') || 0); sessionStorage.removeItem('gm_voice_go'); } catch (e) { /* ignore */ }
    if (voiceGo && Date.now() - voiceGo < 5000) { S.freshDrive = true; location.replace('#voice'); return; }
    // signed-in people have their own home; this page is for people who are not signed in
    const me = whoAmI();
    const quick = await Promise.race([me, new Promise((res) => setTimeout(() => res(undefined), 600))]);
    if (!atRoot() || S.flow) return; // moved on meanwhile
    if (quick) { location.replace(roleHome(quick)); return; }
    if (!store.get('lang')) renderLang(); else renderHome();
    if (quick === undefined) me.then((u) => { if (u && atRoot() && !S.flow && document.querySelector('.home-head, [data-lang]')) location.replace(roleHome(u)); });
  }

  async function boot() {
    S.lang = store.get('lang') || 'hi';
    S.state = store.get('state');
    Voice.init();
    syncLangUi();
    bindSettings();

    $('#accountBtn').onclick = () => { location.hash = window.GMPortal && window.GMPortal.user() ? '#/me' : '#/login'; };
    $('#homeBtn').onclick = () => {
      const u = window.GMPortal && window.GMPortal.user();
      if (u) { const h = roleHome(u); if (location.hash === h) window.GMPortal.handle(h); else location.hash = h; return; }
      if (!atRoot()) location.hash = ''; else if (S.cfg) route();
    };
    $('#helpBtn').onclick = openHelp;
    // portal.js starts a voice order by emptying the address and clicking #roleDriver; mark it so route() goes to #voice instead
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest && e.target.closest('[data-go="#voice"]');
      if (b) { try { sessionStorage.setItem('gm_voice_go', String(Date.now())); } catch (err) { /* ignore */ } }
    }, true);
    const setLang = (l) => {
      if (S.lang === l) return;
      S.lang = l; store.set('lang', S.lang); syncLangUi(); fillSheet();
      if (S.cfg && !S.pending && !S.flow && !document.querySelector('#lf2') && !(/^#\/ai/.test(location.hash) && sessionStorage.getItem('gm-ai-chat'))) route(); // redraw in the new language (not over a sign-in code being typed, nor mid-conversation)
    };
    document.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => setLang(b.dataset.l); });
    $('#langBtn').onclick = () => setLang(S.lang === 'hi' ? 'en' : 'hi');
    $('#stateSelect').onchange = (e) => { S.state = e.target.value; store.set('state', S.state); if (S.cfg && atRoot() && document.querySelector('.home-head')) renderHome(); };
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
      setStage(`<h1>${esc(t('netDownTitle'))}</h1><p class="lede">${esc(t('netDownBody'))}</p><div class="btn-row"><button class="btn" id="bootRetry" type="button">${esc(t('retryBtn'))}</button></div>`);
      const again = () => { window.removeEventListener('online', again); if (booting) return; booting = true; startWithConfig().finally(() => { booting = false; }); };
      $('#bootRetry').onclick = (e) => { e.currentTarget.disabled = true; again(); }; window.addEventListener('online', again);
      return;
    }
    S.cfg = cfg.data;
    // no state question up front: the first configured state until the person changes it on home or in settings
    if (!S.state || !(S.cfg.states || []).includes(S.state)) S.state = (S.cfg.states || [])[0] || null;
    // the stop-now warning must play the moment it is needed, not after a voice download
    setTimeout(() => Voice.warmStudio(['hi', 'en'].map((l) => [speakable(T[l].danger), l])), 3000);

    if (!window.isSecureContext) S.bannerKey = 'insecure';
    else if (!Voice.supported) S.bannerKey = 'noVoice';
    else setTimeout(() => { if ('speechSynthesis' in window && !Voice.chosenVoice(S.lang) && !(S.cfg.tts && S.studio)) { S.bannerKey = 'noTts'; ui.banner(); } }, 1800);
    ui.banner();
    route();
  }

  // shared with portal.js (accounts, live tracking, payments, ratings)
  window.GMApp = { S, t, esc, api, ic, money, pick, vName, titleCase, stateName, ui, Voice, setStage, syncLangUi, renderHome, store, signSvg, AVATAR, STAR, mechanicFlow: () => runFlow(mechanicFlow, 'mechanic'), aiCheck: (jobId) => { location.hash = '#/ai' + (jobId ? '/' + jobId : ''); },
    startDriverFlow, openHelp, startPartOrder: () => runFlow(orderEntryFlow) };

  boot();
})();
