/*
 * Gaadi Mitra portal: accounts and the work of every persona.
 *   #/login  #/me                      sign-in and profile (all)
 *   #/help   #/job/<id>                call a mechanic, live tracking, bill, pay, rate (customer and mechanic)
 *   #/work                             mechanic: go online, nearby requests, active jobs, earnings
 *   #/orders                           customer: parts orders, rider tracking, pay, rate
 *   #/garages                          customer: nearby garages and parts shops on a map
 *   #/shop   #/deliveries              parts shop queue, rider deliveries
 *   #/admin  #/ledger                  owner console, accountant ledger
 * Google Maps is used when a key is configured; otherwise a distance and arrival card with a
 * "Open in Google Maps" link (which needs no key) is shown. Live location is shared only while a
 * job or delivery page is open and the job is active.
 */
(() => {
  'use strict';
  const A = window.GMApp;
  if (!A) return;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const { esc, ic, money } = A;

  // ------------------------------------------------------------- strings ----
  const TT = {
    hi: {
      loginTitle: 'लॉग इन', loginSub: 'अपना मोबाइल नंबर डालिए। हम एक कोड भेजेंगे।', phone: 'मोबाइल नंबर', sendCode: 'कोड भेजें', sending: 'भेज रहे हैं…', checking: 'जाँच रहे हैं…', resend: 'कोड दोबारा भेजें', resendIn: (n) => `दोबारा भेजें (${n} सेकंड)`, changeNumber: 'नंबर बदलें', codeGone: 'कोड की समय सीमा खत्म हो गई या बहुत गलत कोशिशें हुईं। नया कोड मँगवाइए।', somethingWrong: 'कुछ गड़बड़ हुई। फिर कोशिश कीजिए।', acctIsDriver: 'यह नंबर ड्राइवर खाते का है, इसलिए ड्राइवर पेज खुला है।', acctIsPartner: 'यह नंबर पार्टनर खाते का है, इसलिए पार्टनर पेज खुला है।', oneRole: 'एक नंबर पर एक ही खाता बनता है। दूसरे काम के लिए दूसरा नंबर इस्तेमाल कीजिए।', netTitle: 'नेटवर्क में दिक्कत', netBody: 'आपका खाता सुरक्षित है। इंटरनेट देखकर फिर कोशिश कीजिए।', retry: 'फिर कोशिश करें', pickOne: 'ऊपर से एक चुनिए।',
      code: '6 अंकों का कोड', verify: 'आगे बढ़ें', yourName: 'आपका नाम', whoAreYou: 'आप कौन हैं?', whatBusiness: 'आपका काम क्या है?', partnerTitle: 'पार्टनर लॉग इन', partnerSub: 'मैकेनिक, गैराज और पार्ट्स दुकानों के लिए। मोबाइल नंबर डालिए, हम कोड भेजेंगे।', partnerLink: 'मैकेनिक, गैराज या पार्ट्स दुकान चलाते हैं? पार्टनर लॉग इन →', driverLink: 'गाड़ी चलाते हैं? यहाँ लॉग इन करें →', sentWa: 'कोड आपके WhatsApp पर भेजा है।', sentSms: 'कोड SMS से भेजा है।', smsInstead: 'WhatsApp नहीं है? SMS से भेजें',
      pDriver: 'ड्राइवर / गाड़ी मालिक', pDriverS: 'मैकेनिक बुलाएं, पार्ट मंगाएं', pFleet: 'फ़्लीट मैनेजर', pFleetS: 'कई गाड़ियाँ, एक जगह',
      pMech: 'मैकेनिक', pMechS: 'पास के काम लें, कमाएं', pGarage: 'गैराज मालिक', pGarageS: 'टीम और ग्राहक संभालें',
      pShop: 'पार्ट दुकान / गोदाम', pShopS: 'ऑर्डर की कीमत, पैकिंग', pRider: 'डिलीवरी राइडर', pRiderS: 'डिलीवरी और कैश',
      roles: { customer: 'ग्राहक', mechanic: 'मैकेनिक', shop: 'पार्ट दुकान', rider: 'राइडर', admin: 'एडमिन', accountant: 'अकाउंटेंट' },
      appNav: 'मुख्य मेन्यू', tabs: { me: 'होम', orders: 'ऑर्डर', help: 'मैकेनिक बुलाएँ', rewards: 'इनाम', work: 'काम', shop: 'दुकान', stock: 'स्टॉक', deliveries: 'डिलीवरी', admin: 'एडमिन', ledger: 'खाते', garage: 'सर्विस बुक' },
      logout: 'लॉग आउट', deleteAccount: 'मेरा खाता हटाएं', deleteConfirm: 'आपका नाम, नंबर और गाड़ियाँ हटा दी जाएंगी। बिल और पेमेंट का रिकॉर्ड बिना नाम के रखा जाएगा। हटाएं?', deleted: 'खाता हट गया।', save: 'सेव करें', saved: 'सेव हो गया', back: 'वापस', cancel: 'रद्द करें', close: 'बंद करें',
      helpTitle: 'मैकेनिक बुलाइए', problem: 'दिक्कत', vehicle: 'गाड़ी', request: 'मैकेनिक बुलाएं', findingLoc: 'आपकी लोकेशन ढूंढ रहे हैं…',
      speakProblem: 'बोलकर बताइए', polishing: 'साफ़ कर रहे हैं…', micFail: 'आवाज़ सुनाई नहीं दी। दोबारा दबाइए या लिखकर बताइए।',
      locFound: (m) => `लोकेशन मिल गई (लगभग ${m} मीटर)`, nearby: (n) => `${n} मैकेनिक पास में ऑनलाइन`, noneNearby: 'अभी पास में कोई मैकेनिक ऑनलाइन नहीं है। फिर भी अनुरोध भेजिए, जैसे ही कोई ऑनलाइन होगा उसे दिखेगा।',
      nearGarages: 'पास के गैराज', nearGaragesS: 'गैराज और पार्ट दुकानें, लोकेशन के साथ', garagesTitle: 'पास के गैराज और दुकानें',
      gGarage: 'गैराज', gShop: 'पार्ट दुकान', garagesFound: (n) => `${n} गैराज/दुकानें मिलीं`, noneGarages: 'इतनी दूरी में कोई गैराज या दुकान नहीं मिली।', onlineNow: 'अभी ऑनलाइन',
      shareConsent: 'मैकेनिक तक पहुँचने के लिए आपकी लाइव लोकेशन इस काम के दौरान ही शेयर होगी।',
      live: 'लाइव लोकेशन शेयर हो रही है', stop: 'बंद करें', geoDenied: 'लोकेशन की अनुमति नहीं मिली। फ़ोन की सेटिंग में अनुमति दीजिए।', geoFail: 'लोकेशन नहीं मिली। खुले में आकर फिर कोशिश कीजिए।', retry: 'फिर कोशिश करें', noGeo: 'इस फ़ोन में लोकेशन नहीं है।',
      jobStatus: { requested: 'मैकेनिक खोज रहे हैं', accepted: 'मैकेनिक ने काम लिया', en_route: 'मैकेनिक रास्ते में है', arrived: 'मैकेनिक पहुँच गया', working: 'काम चल रहा है', billed: 'बिल तैयार है', completed: 'काम पूरा', cancelled: 'रद्द' },
      orderStatus: { awaiting_store: 'दुकान का जवाब बाकी', quoting: 'कीमतें आ रही हैं', no_store: 'दुकान नहीं मिली', price_pending: 'कीमत आनी बाकी', placed: 'ऑर्डर हुआ', packed: 'पैक हो गया', out_for_delivery: 'डिलीवरी पर', delivered: 'पहुँच गया', cancelled: 'रद्द' },
      payStatus: { created: 'शुरू', captured: 'मिल गया', failed: 'फ़ेल', recorded: 'दर्ज (पुष्टि बाकी)', confirmed: 'पुष्टि हुई', disputed: 'विवाद', void: 'नहीं माना गया' },
      methods: { cash: 'नकद', upi_direct: 'सीधा UPI', bank_transfer: 'बैंक ट्रांसफ़र', cheque: 'चेक', razorpay: 'ऑनलाइन (Razorpay)' },
      away: (km, eta) => `${km < 0.1 ? '<0.1' : km} किमी दूर · लगभग ${eta} मिनट`, kmOnly: (km) => `${km < 0.1 ? '<0.1' : km} किमी दूर`, openMaps: 'Google Maps में खोलें', navigate: 'रास्ता देखें', call: 'कॉल करें',
      waiting: 'पास के मैकेनिक को अनुरोध भेजा गया है। कोई काम लेते ही यहाँ दिखेगा।', verified: 'जांचा हुआ', newUser: 'नया',
      accept: 'काम लें', startDrive: 'निकल पड़ा', arrivedBtn: 'पहुँच गया', startWork: 'काम शुरू', release: 'काम छोड़ें', cancelJob: 'अनुरोध रद्द करें', cancelJobAsk: 'क्या आप वाकई यह अनुरोध रद्द करना चाहते हैं? मिले हुए मैकेनिक को भी सूचित कर दिया जाएगा।', removeLine: 'यह लाइन हटाएं',
      billTitle: 'बिल बनाइए', item: 'पार्ट / काम', qty: 'संख्या', price: 'कीमत', labour: 'मज़दूरी', addItem: 'लाइन जोड़ें', makeBill: 'बिल भेजें', total: 'कुल', paid: 'मिल चुका', due: 'बाकी',
      payOnline: 'ऑनलाइन पे करें (UPI / कार्ड)', payCashNote: 'नकद या सीधे UPI दिया? मैकेनिक उसे दर्ज करेगा, फिर आप पुष्टि कीजिए।', onlineOff: 'नकद या सीधे UPI से पेमेंट कीजिए।',
      recordPay: 'पेमेंट दर्ज करें', method: 'तरीका', amount: 'रकम', reference: 'रेफ़रेंस (वैकल्पिक)', record: 'दर्ज करें', confirm: 'हाँ, मैंने दिया', dispute: 'गलत है',
      paidOk: 'पेमेंट मिल गया, धन्यवाद!', payFailed: 'पेमेंट नहीं हुआ। फिर कोशिश कीजिए या दूसरा तरीका चुनिए।', payLoadFail: 'पेमेंट पेज नहीं खुला। इंटरनेट देखिए।',
      rateTitle: (n) => `${n} को रेटिंग दीजिए`, rateNote: 'कुछ लिखना चाहें (वैकल्पिक)', send: 'भेजें', thanks: 'धन्यवाद!', rated: 'रेटिंग दे दी',
      workTitle: 'मेरा काम', online: 'ऑनलाइन', offline: 'ऑफ़लाइन', goOnline: 'ऑनलाइन हों', goOffline: 'ऑफ़लाइन हों', notApproved: 'आपका खाता एडमिन की मंज़ूरी का इंतज़ार कर रहा है। तब तक आप बोलकर काम दर्ज कर सकते हैं।',
      requests: 'पास के अनुरोध', noRequests: 'अभी पास में कोई अनुरोध नहीं।', activeJobs: 'चल रहे काम', earnings: 'इस महीने की कमाई', rating: 'रेटिंग', voiceLog: 'बोलकर काम दर्ज करें', radius: 'कितनी दूर तक काम लेंगे (किमी)',
      myJobs: 'मेरे काम', myOrders: 'मेरे ऑर्डर', noOrders: 'अभी कोई ऑर्डर नहीं।', noJobs: 'अभी कोई काम नहीं।', priceNeeded: 'कीमत चाहिए', toPack: 'पैक करना है', toDispatch: 'भेजना है', onTheWay: 'रास्ते में', done: 'पूरे',
      setPrice: 'कीमत रखें', unitPrice: 'एक नग की कीमत', packed: 'पैक हो गया', dispatch: 'राइडर को दें', pickRider: 'राइडर चुनें', selfDeliver: 'हम खुद पहुँचाएँगे', selfAsk: 'आप खुद पहुँचाएँगे? फिर यह ऑर्डर किसी राइडर को नहीं मिलेगा।', orRider: 'या राइडर को दें', selfOut: 'आपकी दुकान पहुँचा रही है',
      deliveries: 'मेरी डिलीवरी', delivered: 'डिलीवर हो गया', dCode: 'डिलीवरी कोड', dCodeTell: 'पार्ट हाथ में आने के बाद ही यह कोड डिलीवरी करने वाले को बताइए।', dCodeAsk: 'ग्राहक से 4 अंकों का कोड पूछिए', shareLoc: 'लाइव लोकेशन शेयर करें', shareDelivery: 'डिलीवरी के लिए अपनी लोकेशन भेजें', locSent: 'लोकेशन भेज दी',
      shopTitle: 'दुकान के ऑर्डर', adminTitle: 'एडमिन', ledgerTitle: 'पेमेंट खाता', users: 'लोग', jobs: 'काम', payments: 'पेमेंट', ratings: 'रेटिंग', overview: 'सारांश',
      approve: 'मंज़ूर करें', approved: 'मंज़ूर', block: 'ब्लॉक', unblock: 'अनब्लॉक', hide: 'छिपाएं', hidden: 'छिपा', resolvePaid: 'पैसा मिला था', resolveVoid: 'पैसा नहीं मिला', reconcile: 'मिलान करें', reconciled: 'मिलान हुआ', csv: 'CSV डाउनलोड',
      vehicles: 'मेरी गाड़ियाँ', addVehicle: 'गाड़ी जोड़ें', model: 'मॉडल', reg: 'नंबर', needRole: (r) => `यह हिस्सा ${r} के लिए है।`, loginFirst: 'पहले लॉग इन कीजिए।',
      photoAdd: 'फोटो से जोड़ें', photoHint: 'गाड़ी की फोटो भेजिए — AI मॉडल और साल खुद भर देगा। सेव करने से पहले सुधार सकते हैं।', identifying: 'गाड़ी पहचानी जा रही है…', cantIdentify: 'फोटो से पहचान नहीं हो पाई। विवरण खुद भर दीजिए।',
      year: 'साल', fuel: 'ईंधन', pickVehicle: 'कौन सी गाड़ी?', otherVehicle: 'दूसरी गाड़ी…',
      garage: 'सर्विस बुक', garageS: 'सेवा इतिहास, खर्च और रिमाइंडर',
      payUpiTitle: 'सीधा UPI से भुगतान करें', payUpiNote: 'यूपीआई ऐप में भुगतान करने के बाद UTR नंबर भरें।', utr: 'UTR / ट्रांज़ैक्शन नंबर', upiPaid: 'भुगतान दर्ज हुआ — पुष्टि बाकी', upiId: 'UPI ID (जैसे name@upi)',
      onDuty: 'काम पर (ऑन-ड्यूटी)', onDutySub: 'लाइव लोकेशन भेजते हैं; पास के काम पहले दिखेंगे', openNear: (n) => `${n} काम पास में`,
      spendAll: 'कुल खर्च', thisMonth: 'इस महीने', lastService: 'पिछली सर्विस', upNext: 'अगली सर्विस', noService: 'अभी कोई सर्विस रिकॉर्ड नहीं।', noVehRec: 'अभी कोई वाहन नहीं — सर्विस रिकॉर्ड नहीं बनते।', repairs: 'मरम्मत', partsCount: 'पार्ट्स',
      hello: (n) => `नमस्ते, ${n}`, liveNow: 'अभी चल रहे', voiceDiag: 'बोलकर जांच', voiceDiagS: 'दिक्कत बोलिए, कारण और खर्च जानिए', callMechS: 'पास का मैकेनिक, लाइव ट्रैकिंग', ordersS: 'वेयरहाउस और पास की दुकानों से',
      recent: 'हाल की गतिविधि', profile: 'प्रोफ़ाइल और सेटिंग', min: 'मिनट', arriving: 'पहुँचने में', timeline: 'काम का ब्योरा', billTitle2: 'बिल',
      step: { requested: 'अनुरोध', accepted: 'तय', en_route: 'रास्ते में', arrived: 'पहुँचा', working: 'काम', billed: 'बिल', completed: 'पूरा', cancelled: 'रद्द', released: 'छोड़ा', paid: 'पेमेंट' },
      todayEarn: 'आज की कमाई', todayJobs: 'आज के काम', continueJob: 'काम जारी रखें', view: 'देखें', onlineSub: 'पास के काम आपको मिल रहे हैं', offlineSub: 'काम लेने के लिए ऑनलाइन हों',
      newOffers: 'नए ऑर्डर', quoteReqs: 'कीमत के अनुरोध', quoteSend: 'कीमत भेजें', pass: 'मना करें', acceptOrder: 'ऑर्डर लें', etaHours: 'कितने घंटे में', timeLeft: 'बचा समय', alertNewOrder: '🔔 नया ऑर्डर: {part} × {qty}',
      storeSetup: 'दुकान की सेटिंग', setLoc: 'दुकान की लोकेशन सेट करें', locSet: 'लोकेशन सेट', deliveryRadius: 'डिलीवरी दूरी (किमी)', warehouse: 'वेयरहाउस', salesToday: 'आज की बिक्री', pendingOffers: 'पैक / भेजना बाकी',
      waitingStore: (n) => `ऑर्डर ${n} को भेजा गया`, waitingQuotes: 'पास की दुकानें कीमत भेज रही हैं', cheapest: 'सबसे सस्ता', fastest: 'सबसे जल्दी', choose: 'चुनें', hoursEta: (h) => `${h} घंटे में`,
      pastOrders: 'पुराने ऑर्डर', off: (p) => `${p}% छूट`, inclGst: (r) => `${r}% GST सहित`, noStore: 'अभी कोई दुकान यह ऑर्डर नहीं ले सकी। थोड़ी देर बाद फिर कोशिश कीजिए।', orderNew: 'नया ऑर्डर',
      feeRev: 'प्लेटफ़ॉर्म फीस', planRev: 'AI प्लान से कमाई', dashboard: 'डैशबोर्ड', gmv: 'कुल कारोबार (14 दिन)', repairs: 'मरम्मत', partsSales: 'पार्ट', medianAccept: 'मैकेनिक मिलने में', avgRating: 'औसत रेटिंग', onlineMech: 'ऑनलाइन मैकेनिक', onlinePay: 'ऑनलाइन पेमेंट',
      jobsPerDay: 'रोज़ के काम', gmvPerDay: 'रोज़ का कारोबार', storeSales: 'दुकानों की बिक्री', topMech: 'टॉप मैकेनिक', days: 'दिन',
     
      rewards: 'इनाम', plansTitle: 'AI जांच प्लान', kycTitle: 'KYC (पहचान)', kycNone: 'KYC पूरा करें: फीस कम होगी और बैज मिलेगा', kycSubmitted: 'जांच चल रही है', kycVerified: 'KYC पूरा', kycRejected: 'KYC रद्द: दोबारा भेजें',
      idType: 'पहचान पत्र', idLast4: 'नंबर के आख़िरी 4 अंक', legalName: 'पूरा नाम (पहचान पत्र जैसा)', bizName: 'गैराज / दुकान का नाम', address: 'पता', city: 'शहर', submit: 'भेजें', kycNote: 'हम पूरा नंबर नहीं रखते, सिर्फ़ आख़िरी 4 अंक।',
      feeNow: 'आपकी प्लेटफ़ॉर्म फीस', feeOwn: 'आपके जोड़े ग्राहकों के काम पर फीस', feeHow: 'फीस कैसे घटाएं', feeKyc: 'KYC सत्यापित', feeProfile: 'प्रोफ़ाइल पूरी', feeReferrals: 'KYC-सत्यापित रेफरल', feeOnboarded: 'आपके जोड़े ग्राहक', feeRating: 'कम से कम 10 रिव्यू में 4.5 या अधिक रेटिंग', feeOwnCustomer: 'अपना जोड़ा ग्राहक',
      feeApplied: 'लागू फीस कटौती', feeReduction: (n) => `${n} प्रतिशत अंक कम`,
      feeReferralReduction: (n, off) => `${n} रेफरल: ${off} प्रतिशत अंक कम`,
      feeOnboardedReduction: (n, off) => `${n} ग्राहक: ${off} प्रतिशत अंक कम`,
      refTitle: 'दोस्त जोड़ें, इनाम पाएं', refShare: 'WhatsApp पर भेजें', refText: (code, bonus) => `Gaadi Mitra पर जुड़िए, मेरा कोड ${code}। जब आपका KYC पूरा होगा, मुझे ₹${bonus} का बोनस मिलेगा।`, refCode: 'आपका कोड',
      refStats: (a, b) => `${a} जुड़े · ${b} KYC पूरे`, walletTitle: 'आपका खाता', balance: 'बाकी रकम', bonus: 'बोनस', feesPaid: 'कटी फीस', paidOut: 'मिल चुका', online: 'ऑनलाइन', cash: 'नकद/सीधा',
      addCustomer: 'अपना ग्राहक जोड़ें', custName: 'ग्राहक का नाम', custPhone: 'मोबाइल नंबर', custVeh: 'गाड़ी', addBtn: 'जोड़ें और बिल बनाएं', custHint: (r, b) => `इनके अगले काम पर सिर्फ़ ${r}% फीस। ग्राहक पहली बार चलने पर आपको ₹${b} बोनस।`,
      jobProblem: 'क्या काम किया / करना है', walkInDone: 'ग्राहक जुड़ गया। अब बिल बनाइए।', existingCust: 'यह नंबर पहले से जुड़ा है।', tier: { bronze: 'ब्रॉन्ज़', silver: 'सिल्वर', gold: 'गोल्ड', platinum: 'प्लैटिनम' }, repScore: 'ऐप स्कोर', repOverall: 'कुल रेटिंग',
      repHow: 'कुल रेटिंग = ऐप स्कोर (KYC, काम, भरोसा, रेफरल) + ग्राहकों की रेटिंग', myPlan: 'आपकी AI जांच', left: 'बाकी', free: 'मुफ़्त', perMonth: 'प्रति माह', buyPlan: 'लें', checks: 'जांच', days: 'दिन', planNote: 'AI जांच उन दिक्कतों के लिए है जो हमारे नियमों में नहीं हैं। यह अनुमान है, पक्का निदान नहीं।', planUntil: 'तक',
      warranty: 'वारंटी', warrantyUntil: (d) => `ऐप से बिल पर ${d} तक वारंटी`, feeLine: (p, a) => `प्लेटफ़ॉर्म फीस ${p}% = ₹${a}`, kycTab: 'KYC', moneyTab: 'हिसाब', settle: 'भुगतान किया', verify: 'पास', reject: 'रद्द', noKyc: 'कोई KYC इंतज़ार में नहीं।',
      kycDigi: 'DigiLocker से KYC करें', kycDigiHint: 'Aadhaar से तुरंत, कोई इंतज़ार नहीं। हम सिर्फ़ नाम, जन्मतिथि और आख़िरी 4 अंक रखते हैं।', kycOr: 'या', kycStart: 'पूरा करें', kycView: 'देखें', kycWhy: 'KYC से फीस 2% कम होती है और आपको भरोसे का बैज मिलता है।', refMore: 'अगला इनाम और इनाम की सीढ़ी', sessionGone: 'आप साइन आउट हो गए। फिर से लॉग इन कीजिए, हम आपको वहीं वापस ले आएँगे।', kycChoose: 'पहचान कैसे जांचें?', kycWayDigi: 'DigiLocker से', kycWayDigiSub: 'Aadhaar से तुरंत', kycWayUp: 'पहचान पत्र की फ़ोटो', kycWayUpSub: 'हमारी टीम जांचेगी', kycBest: 'सुझाया गया', kycDigiGo: 'DigiLocker पर जाएँ', kycIdGroup: 'आपका पहचान पत्र', kycYouGroup: 'आपकी जानकारी', kycUpload: 'पहचान पत्र की फ़ोटो भेजें (टीम जांचेगी)',
      kycFront: 'आगे की फ़ोटो', kycBack: 'पीछे की फ़ोटो (अगर हो)', kycUploadNote: 'फ़ोटो सिर्फ़ हमारी जांच टीम देखती है और फ़ैसले के बाद मिटा दी जाती है। JPG, PNG, WebP या PDF, 2 MB तक।', kycVia: (m) => (m === 'digilocker' ? 'DigiLocker से सत्यापित' : 'ID फ़ोटो से'), kycDocsGone: 'फ़ोटो मिटा दी गई, सिर्फ़ आख़िरी 4 अंक रखे गए।', kycReason: 'वजह', kycSending: 'भेज रहे हैं…', kycRejectWhy: 'रद्द करने की वजह', openDoc: 'खोलें', docPdf: 'PDF',
      refTiers: 'रेफरल इनाम की सीढ़ी', refNow: (n, a) => `आपका अगला (${n}वां) सत्यापित रेफरल: ₹${a}`, refNext: (at, a) => `${at}वें रेफरल से ₹${a}`, refTop: 'आप सबसे ऊंची सीढ़ी पर हैं', refRange: (f, t) => (t ? `${f}–${t}` : `${f}+`),
      refAs: 'इनाम कैसे लें', asCash: 'नकद', asCredits: 'ऐप क्रेडिट', asChecks: (rs) => `AI जांच (₹${rs} = 1)`, creditsLbl: 'क्रेडिट', freeChecks: 'मुफ़्त जांच', creditsNote: 'क्रेडिट निकाले नहीं जा सकते; इनसे AI जांच प्लान लें।', payCredits: (n) => `₹${n} क्रेडिट से लें`,
      emiBtn: 'EMI / बाद में चुकाएं', emiTitle: 'EMI या बाद में भुगतान', noCost: 'नो-कॉस्ट EMI', months: 'महीने', perMonth2: '/माह', aprIs: 'ब्याज दर (APR)', kfs: 'Key Fact Statement देखें', lenderIs: 'ऋण देने वाला', applyBtn: 'आवेदन करें', emiTotal: 'कुल चुकाना', emiNoExtra: 'कोई अतिरिक्त ब्याज नहीं', emiDone: 'मंज़ूर हो गया। भुगतान दर्ज।', emiRejected: 'इस बार मंज़ूर नहीं हुआ। आप ऑनलाइन या नकद दे सकते हैं।', emiPending: 'आवेदन भेजा गया। लेंडर के जवाब का इंतज़ार।', emiNote: 'पैसा आप लेंडर को सीधे चुकाते हैं, Gaadi Mitra को नहीं।', creditCost: 'EMI सब्सिडी खर्च', creditVol: 'EMI से भुगतान',
      itemsLine: (i, d) => `सामान ${money(i)} · डिलीवरी ${d ? money(d) : 'मुफ़्त'}`, invoice: 'GST इनवॉइस', returnBtn: 'वापसी / गलत पार्ट', returnTitle: 'पार्ट वापस करें', reasons: { wrong_fit: 'गाड़ी में फिट नहीं हुआ', damaged: 'टूटा / खराब आया', not_as_described: 'जैसा बताया वैसा नहीं', not_needed: 'ज़रूरत नहीं रही (10% कटौती)' },
      retQty: 'कितने नग', retNote: 'बताइए क्या हुआ', retSend: 'अनुरोध भेजें', retSent: 'अनुरोध भेज दिया।', retStatus: { requested: 'वापसी: जवाब बाकी', approved: 'वापसी मंज़ूर: पार्ट लौटाइए', rejected: 'वापसी नामंज़ूर', received: 'पार्ट मिला: रिफ़ंड बाकी', refunded: 'रिफ़ंड हो गया' }, retWindow: (d) => `डिलीवरी के ${d} दिन के अंदर`,
      stockTitle: 'स्टॉक', storesTitle: 'मेरी दुकानें', workingIn: 'अभी इस दुकान में', mainStore: 'मुख्य दुकान', addStore: 'नई दुकान जोड़ें', storeName: 'दुकान का नाम', storeCity: 'शहर', storeAddedLoc: 'नई दुकान की लोकेशन आपकी अभी की लोकेशन होगी — दुकान पर खड़े होकर जोड़ें।', storeAdded: 'दुकान जुड़ गई', stockFor: (n) => `${n} का स्टॉक`, stockLedger: 'स्टॉक का हिसाब', ledgerEmpty: 'अभी कोई बदलाव नहीं।', ledgerWhy: { count: 'गिनती', untrack: 'ट्रैक बंद', sale: 'बिक्री', transfer: 'दूसरी दुकान को भेजा', cancel: 'रद्द, वापस', return: 'वापसी', rollback: 'वापस रखा' }, fromStore: (n) => `${n} से मँगाना है`, arriveAt: 'पुष्टि के लिए ऊपर “{s}” दुकान चुनिए।', partsArrived: 'पार्ट आ गए', waitTransfer: 'दूसरी दुकान से पार्ट आने के बाद पैक करें', moreItems: (n) => `+ ${n} और`, cartProblem: 'ये पार्ट किसी एक दुकान के पास पूरे नहीं हैं। इन्हें हटाएँ या अलग से ऑर्डर करें:', pickLine: 'कौन-सा पार्ट वापस करना है?', otherState: 'दूसरे राज्य की दुकान के लिए अलग GST रजिस्ट्रेशन चाहिए — अपने CA से पूछें।', stockHelp: 'हर लाइन: कोड, संख्या (जैसे CI-40-9751, 12)। संख्या खाली छोड़ें तो ट्रैक नहीं होगा।', searchParts: 'खोजें — कोड या नाम', lowStock: 'कम है', stockUnits: 'यूनिट स्टॉक में', stockParts: 'पार्ट ट्रैक में', stockEmpty: 'कोई पार्ट ट्रैक नहीं है — नीचे बोलकर या टाइप करके जोड़ें।', stockManual: 'टाइप करके बदलाव', speakPart: 'बोलें: \"बत्तरी 12 जोड़ो\" या \"फिल्टर 2 कम\"', speak: 'बोलें', listening: 'सुन रहे हैं…', speakBad: 'आवाज़ नहीं आई — नीचे टाइप कीजिए।', speakMatchQ: 'यह सही पार्ट है? पुष्टि कीजिए', actAdd: 'जोड़ें (+)', actRemove: 'घटाएँ (−)', actSet: 'नई संख्या', stockQty: 'संख्या', confirmChange: 'पुष्टि करें और सेव करें', changeN: (n) => `बदलाव ${n}`, confirmAll: (n) => `${n} बदलाव पुष्टि करें और सेव करें`, customPart: 'नया पार्ट', newPartName: 'नए पार्ट का नाम', noMatch: 'कोई पार्ट नहीं मिला — नीचे \"टाइप करके बदलाव\" से जोड़ें।', nowHas: 'अभी स्टॉक में', willBe: 'सेव होने पर', recentAct: 'हाल में इस पार्ट पर', noRecent: 'कोई हाल की हलचल नहीं', untracked: 'अभी ट्रैक नहीं है', stockSave: 'स्टॉक सेव करें', stockSaved: (n) => `${n} पार्ट सेव`, returnsTitle: 'वापसी के अनुरोध', approve: 'मंज़ूर', rejectBtn: 'नामंज़ूर', gotBack: 'पार्ट वापस मिला', resell: 'दोबारा बिक सकता है?', refundRetry: 'पिछला रिफ़ंड अधूरा रहा ({n} लौट चुके)।', retryRefund: 'फिर से रिफ़ंड करें', refundBtn: 'रिफ़ंड करें', returnsTab: 'वापसी', retRate: 'वापसी दर', wrongFitTitle: 'सबसे ज़्यादा गलत-फिट', gstin: 'GSTIN (अगर है)', refRef: 'रिफ़ंड का रेफरेंस (नकद / UPI)', rejNote: 'नामंज़ूर करने की वजह',
      callMech: 'मैकेनिक बुलाएं', partsOrders: 'पार्ट ऑर्डर', staffOnly: 'यह हिस्सा स्टाफ़ के लिए है।', estimate: 'अंदाज़न खर्च',
      payoutTitle: 'UPI पर पैसा निकालें', available: 'निकाल सकते हैं', held: 'डिलीवरी बाकी', refunds: 'रिफ़ंड', upiId: 'आपकी UPI ID', withdraw: 'पैसा निकालें',
      payoutKyc: 'पैसा निकालने के लिए पहले KYC पूरा कीजिए।', payoutMin: (n) => `कम से कम ₹${n} होने पर निकाल सकते हैं।`, payoutHist: 'पिछले भुगतान',
      payoutOpen: (a, upi) => `₹${a} का अनुरोध ${upi} पर भेजा गया। स्टाफ़ जल्द भेजेगा।`, payoutSent: 'अनुरोध भेज दिया', payoutHow: 'ऑनलाइन मिले पैसे और बोनस, फीस, रिफ़ंड और राइडर ट्रिप घटाकर।',
      poStatus: { requested: 'बाकी', paid: 'भेजा गया', rejected: 'नामंज़ूर' }, poAsked: (a, upi) => `₹${a} माँगे · ${upi}`, payRequest: (a) => `₹${a} भेजे, दर्ज करें`, utrAsk: 'UTR / रेफरेंस नंबर',
      rTrips: 'आज की ट्रिप', rCash: 'आपके पास नकद', rCashSub: 'दुकान को सौंपें', rOffers: 'डिलीवरी अनुरोध', rWeek: 'इस हफ़्ते की कमाई', rTripsWeek: 'ट्रिप', rEarnWeek: 'कमाई', rKm: 'दूरी',
      rOn: 'आप ऑनलाइन हैं', rOnSub: 'पास की डिलीवरी यहाँ आएँगी', rOff: 'आप ऑफ़लाइन हैं', rOffSub: 'डिलीवरी पाने के लिए ऑनलाइन हों', rGoOnline: 'पास के डिलीवरी अनुरोध देखने के लिए ऑनलाइन हों।',
      rLooking: 'डिलीवरी खोज रहे हैं…', rLookingSub: 'ऐप खुला रखें, नया अनुरोध यहीं दिखेगा।', rItems: (n) => `${n} सामान`, rDrop: 'ग्राहक तक', rTrip: (km) => `दुकान से ${km} किमी`,
      rCollect: (a) => `दरवाज़े पर ₹${a} नकद लेना है`, rAccept: 'डिलीवरी लें', rSkip: 'छोड़ें', rStep1: 'दुकान जाएँ', rStep2: 'पार्ट लें', rStep3: 'पहुँचाएँ',
      rPickupAt: 'यहाँ से लेना है', rDeliverTo: 'यहाँ पहुँचाना है', rYouEarn: 'आपकी कमाई', rAtStore: 'दुकान पहुँच गया', rShowId: 'काउंटर पर यह ऑर्डर नंबर बताइए',
      rShowIdSub: 'पैकेट पर लिखा नंबर मिलाकर ही लें।', rWaitStore: 'दुकान पार्ट सौंपेगी', rWaitStoreSub: 'दुकान के पार्ट सौंपने की पुष्टि करते ही डिलीवरी शुरू होगी।', rHanded: (n) => `${n} को सौंप दिया`, rDropRider: 'राइडर नहीं आया? हटाकर दूसरा खोजें', rDropAsk: (n) => `${n} को इस डिलीवरी से हटाएँ? दूसरे राइडर खोजे जाएँगे।`, rHandAsk: (n) => `पार्ट ${n} को दे दिए? ग्राहक को डिलीवरी कोड अभी भेजा जाएगा।`, rTripGone: 'यह डिलीवरी अब आपके पास नहीं है।', rRelease: 'नहीं आ पाएँगे? यह ट्रिप वापस करें', rReleaseAsk: 'ट्रिप वापस करें? यह दूसरे राइडर को मिल जाएगी।',
      rDone: (n) => `ट्रिप पूरी · +₹${n}`, rTook: 'डिलीवरी मिल गई। दुकान की ओर चलिए।', rRate: (n) => `${n} को रेटिंग दें`, rRecent: 'पिछली ट्रिप', rNoTrips: 'अभी कोई ट्रिप नहीं।',
      callStore: 'दुकान को कॉल', rFinding: 'पास में राइडर खोज रहे हैं…', rNone: 'अभी किसी राइडर ने नहीं लिया।', rFind: 'राइडर खोजें', rNoneNear: 'अभी पास में कोई राइडर ऑनलाइन नहीं।',
      rComing: (n) => `${n} पार्ट लेने आ रहे हैं`, rHere: (n) => `${n} दुकान पर हैं। पार्ट सौंपिए।`, rPicking: (n) => `${n} दुकान से आपके पार्ट ले रहे हैं`,
      rEarned: 'ट्रिप की कमाई', rCashHold: 'दुकान को देना है', payoutHowRider: 'ट्रिप की कमाई और बोनस, पहले मिले भुगतान घटाकर।', payoutCash: (a) => `पैसा निकालने से पहले ₹${a} नकद दुकानों को सौंपिए।`,
      rHandTo: (a, n) => `₹${a} ${n} को सौंपें`, rWallet: 'आपका बैलेंस', rWithdraw: 'पैसा निकालें', cashRiders: 'राइडर से नकद', cashFrom: (n, c) => `${c} डिलीवरी का नकद`,
      cashGot: (a) => `₹${a} मिल गए`, cashGotAsk: (a, n) => `${n} से ₹${a} नकद मिल गए?`, cashHeldBy: 'राइडर के पास नकद', cashClear: (a) => `₹${a} नकद लौटा`, eraseBtn: 'निजी जानकारी मिटाएँ', eraseAsk: (n) => `${n} की निजी जानकारी मिटाएँ? यह वापस नहीं होगा। वजह लिखिए (जैसे: ईमेल पर अनुरोध, तारीख):`, erased: 'निजी जानकारी मिटा दी गई', cashClearAsk: 'दुकान से पूछकर लिखिए: नकद कैसे और कब लौटा?', riderCost: 'राइडर ट्रिप',
    },
    en: {
      loginTitle: 'Sign in', loginSub: 'Enter your mobile number. We will send you a code.', phone: 'Mobile number', sendCode: 'Send code', sending: 'Sending…', checking: 'Checking…', resend: 'Send the code again', resendIn: (n) => `Send again (${n}s)`, changeNumber: 'Change number', codeGone: 'The code expired or had too many wrong tries. Ask for a new one.', somethingWrong: 'Something went wrong. Please try again.', acctIsDriver: 'This number belongs to a driver account, so the driver page opened.', acctIsPartner: 'This number belongs to a partner account, so the partner page opened.', oneRole: 'One number can have one account. Use another number for the other work.', netTitle: 'Network problem', netBody: 'Your account is safe. Check the internet and try again.', retry: 'Try again', pickOne: 'Choose one above.',
      code: '6-digit code', verify: 'Continue', yourName: 'Your name', whoAreYou: 'Who are you?', whatBusiness: 'What is your business?', partnerTitle: 'Partner sign in', partnerSub: 'For mechanics, garages and parts shops. Enter your mobile number and we will send a code.', partnerLink: 'Run a garage or parts shop? Partner sign in →', driverLink: 'Drive a vehicle? Sign in here →', sentWa: 'We sent the code to your WhatsApp.', sentSms: 'We sent the code by SMS.', smsInstead: 'No WhatsApp? Send by SMS',
      pDriver: 'Driver / vehicle owner', pDriverS: 'Call a mechanic, order parts', pFleet: 'Fleet manager', pFleetS: 'Many vehicles, one place',
      pMech: 'Mechanic', pMechS: 'Take nearby jobs, earn', pGarage: 'Garage owner', pGarageS: 'Your team and customers',
      pShop: 'Parts shop / godown', pShopS: 'Price, pack and dispatch orders', pRider: 'Delivery rider', pRiderS: 'Deliveries and cash',
      roles: { customer: 'Customer', mechanic: 'Mechanic', shop: 'Parts shop', rider: 'Rider', admin: 'Admin', accountant: 'Accountant' },
      appNav: 'Main menu', tabs: { me: 'Home', orders: 'Orders', help: 'Call mechanic', rewards: 'Rewards', work: 'Work', shop: 'Shop', stock: 'Stock', deliveries: 'Deliveries', admin: 'Admin', ledger: 'Ledger', garage: 'Service book' },
      logout: 'Sign out', deleteAccount: 'Delete my account', deleteConfirm: 'Your name, number and vehicles will be removed. Bills and payment records are kept without your name. Delete?', deleted: 'Account deleted.', save: 'Save', saved: 'Saved', back: 'Back', cancel: 'Cancel', close: 'Close',
      helpTitle: 'Call a mechanic', problem: 'Problem', vehicle: 'Vehicle', request: 'Call a mechanic', findingLoc: 'Finding your location…',
      speakProblem: 'Speak it', polishing: 'Cleaning up…', micFail: "Couldn't hear that. Tap again or type.",
      locFound: (m) => `Location found (about ${m} m)`, nearby: (n) => `${n} mechanics online nearby`, noneNearby: 'No mechanic is online nearby right now. Send the request anyway: the next one to come online will see it.',
      nearGarages: 'Nearby garages', nearGaragesS: 'Garages and parts shops with locations', garagesTitle: 'Nearby garages & shops',
      gGarage: 'Garage', gShop: 'Parts shop', garagesFound: (n) => `${n} garages/shops found`, noneGarages: 'No garage or parts shop found within this distance.', onlineNow: 'Online now',
      shareConsent: 'Your live location is shared with the mechanic only while this job is open.',
      live: 'Sharing live location', stop: 'Stop', geoDenied: 'Location permission was denied. Allow it in your phone settings.', geoFail: 'Could not get your location. Try again in the open.', retry: 'Try again', noGeo: 'This device has no location.',
      jobStatus: { requested: 'Finding a mechanic', accepted: 'Mechanic assigned', en_route: 'Mechanic on the way', arrived: 'Mechanic has arrived', working: 'Work in progress', billed: 'Bill ready', completed: 'Job done', cancelled: 'Cancelled' },
      orderStatus: { awaiting_store: 'Waiting for store', quoting: 'Collecting quotes', no_store: 'No store', price_pending: 'Waiting for price', placed: 'Ordered', packed: 'Packed', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' },
      payStatus: { created: 'Started', captured: 'Received', failed: 'Failed', recorded: 'Recorded (to confirm)', confirmed: 'Confirmed', disputed: 'Disputed', void: 'Not accepted' },
      methods: { cash: 'Cash', upi_direct: 'UPI (direct)', bank_transfer: 'Bank transfer', cheque: 'Cheque', razorpay: 'Online (Razorpay)' },
      away: (km, eta) => `${km < 0.1 ? '<0.1' : km} km away · about ${eta} min`, kmOnly: (km) => `${km < 0.1 ? '<0.1' : km} km away`, openMaps: 'Open in Google Maps', navigate: 'Directions', call: 'Call',
      waiting: 'Your request went to nearby mechanics. You will see them here as soon as one accepts.', verified: 'Verified', newUser: 'New',
      accept: 'Accept job', startDrive: 'On my way', arrivedBtn: 'I have arrived', startWork: 'Start work', release: 'Give up job', cancelJob: 'Cancel request', cancelJobAsk: 'Cancel this request for real? Any mechanic already assigned will be informed.', removeLine: 'Remove this line',
      billTitle: 'Make the bill', item: 'Part / work', qty: 'Qty', price: 'Price', labour: 'Labour', addItem: 'Add line', makeBill: 'Send bill', total: 'Total', paid: 'Paid', due: 'Due',
      payOnline: 'Pay online (UPI / card)', payCashNote: 'Paid in cash or direct UPI? The mechanic records it, then you confirm.', onlineOff: 'Pay in cash or by UPI directly.',
      recordPay: 'Record a payment', method: 'Method', amount: 'Amount', reference: 'Reference (optional)', record: 'Record', confirm: 'Yes, I paid this', dispute: 'This is wrong',
      paidOk: 'Payment received, thank you!', payFailed: 'Payment failed. Try again or choose another method.', payLoadFail: 'Could not open the payment page. Check the internet.',
      rateTitle: (n) => `Rate ${n}`, rateNote: 'Anything to add (optional)', send: 'Send', thanks: 'Thank you!', rated: 'Rated',
      workTitle: 'My work', online: 'Online', offline: 'Offline', goOnline: 'Go online', goOffline: 'Go offline', notApproved: 'Your account is waiting for admin approval. Meanwhile you can log jobs by voice.',
      requests: 'Nearby requests', noRequests: 'No requests nearby right now.', activeJobs: 'Active jobs', earnings: 'Earned this month', rating: 'Rating', voiceLog: 'Log a job by voice', radius: 'How far will you travel (km)',
      myJobs: 'My jobs', myOrders: 'My orders', noOrders: 'No orders yet.', noJobs: 'No jobs yet.', priceNeeded: 'Needs a price', toPack: 'To pack', toDispatch: 'To dispatch', onTheWay: 'On the way', done: 'Done',
      setPrice: 'Set price', unitPrice: 'Price per piece', packed: 'Packed', dispatch: 'Give to rider', pickRider: 'Choose a rider', selfDeliver: 'Deliver it ourselves', selfAsk: 'Deliver this yourselves? It will no longer go to a rider.', orRider: 'or give to a rider', selfOut: 'Your store is delivering',
      deliveries: 'My deliveries', delivered: 'Delivered', dCode: 'Delivery code', dCodeTell: 'Give this code to the person delivering only after you have the parts in hand.', dCodeAsk: 'Ask the customer for the 4-digit code', shareLoc: 'Share live location', shareDelivery: 'Send my location for delivery', locSent: 'Location sent',
      shopTitle: 'Shop orders', adminTitle: 'Admin', ledgerTitle: 'Payments ledger', users: 'People', jobs: 'Jobs', payments: 'Payments', ratings: 'Ratings', overview: 'Overview',
      approve: 'Approve', approved: 'Approved', block: 'Block', unblock: 'Unblock', hide: 'Hide', hidden: 'Hidden', resolvePaid: 'Was paid', resolveVoid: 'Not paid', reconcile: 'Reconcile', reconciled: 'Reconciled', csv: 'Download CSV',
      vehicles: 'My vehicles', addVehicle: 'Add vehicle', model: 'Model', reg: 'Number', needRole: (r) => `This section is for: ${r}.`, loginFirst: 'Please sign in first.',
      photoAdd: 'Add from photo', photoHint: 'Send a photo of your vehicle — AI fills model and year. You can correct it before saving.', identifying: 'Identifying your vehicle…', cantIdentify: 'Could not identify from the photo. Please fill in the details.',
      year: 'Year', fuel: 'Fuel', pickVehicle: 'Which vehicle?', otherVehicle: 'Other vehicle…',
      garage: 'Service book', garageS: 'Service history, spend and reminders',
      payUpiTitle: 'Pay by direct UPI', payUpiNote: 'After paying in your UPI app, enter the UTR number.', utr: 'UTR / transaction number', upiPaid: 'Payment recorded — awaiting confirmation', upiId: 'UPI ID (e.g. name@upi)',
      onDuty: 'On duty', onDutySub: 'Sends live location; nearby jobs come to you first', openNear: (n) => `${n} open jobs nearby`,
      spendAll: 'Total spend', thisMonth: 'This month', lastService: 'Last service', upNext: 'Up next', noService: 'No service records yet.', noVehRec: 'No vehicles yet — nothing to service.', repairs: 'Repairs', partsCount: 'Parts',
      hello: (n) => `Hello, ${n}`, liveNow: 'live now', voiceDiag: 'Voice check-up', voiceDiagS: 'Say the problem, get the cause and cost', callMechS: 'Nearby mechanic, live tracking', ordersS: 'From the warehouse and nearby stores',
      recent: 'Recent activity', profile: 'Profile and settings', min: 'min', arriving: 'Arriving in', timeline: 'Job timeline', billTitle2: 'Bill',
      step: { requested: 'Requested', accepted: 'Assigned', en_route: 'On the way', arrived: 'Arrived', working: 'Working', billed: 'Bill', completed: 'Done', cancelled: 'Cancelled', released: 'Released', paid: 'Paid' },
      todayEarn: "Today's earnings", todayJobs: 'Jobs today', continueJob: 'Continue job', view: 'View', onlineSub: 'Nearby jobs are coming to you', offlineSub: 'Go online to get jobs',
      newOffers: 'New orders', quoteReqs: 'Quote requests', quoteSend: 'Send quote', pass: 'Pass', acceptOrder: 'Accept order', etaHours: 'Delivery in (hours)', timeLeft: 'Time left', alertNewOrder: '🔔 New order: {part} × {qty}',
      storeSetup: 'Store settings', setLoc: 'Set store location', locSet: 'Location set', deliveryRadius: 'Delivery radius (km)', warehouse: 'Warehouse', salesToday: "Today's sales", pendingOffers: 'To pack or dispatch',
      waitingStore: (n) => `Order sent to ${n}`, waitingQuotes: 'Nearby stores are sending prices', cheapest: 'Cheapest', fastest: 'Fastest', choose: 'Choose', hoursEta: (h) => `in ${h} h`,
      pastOrders: 'Past orders', off: (p) => `${p}% off`, inclGst: (r) => `incl. ${r}% GST`, noStore: 'No store could take this order right now. Please try again shortly.', orderNew: 'New order',
      feeRev: 'Platform fees', planRev: 'AI plan revenue', dashboard: 'Dashboard', gmv: 'GMV (14 days)', repairs: 'Repairs', partsSales: 'Parts', medianAccept: 'Time to assign', avgRating: 'Avg rating', onlineMech: 'Mechanics online', onlinePay: 'Paid online',
      jobsPerDay: 'Jobs per day', gmvPerDay: 'Revenue per day', storeSales: 'Store sales', topMech: 'Top mechanics', days: 'days',
     
      rewards: 'Rewards', plansTitle: 'AI check-up plans', kycTitle: 'KYC (identity)', kycNone: 'Complete KYC: lower fee and a verified badge', kycSubmitted: 'Under review', kycVerified: 'KYC verified', kycRejected: 'KYC rejected: send again',
      idType: 'ID document', idLast4: 'Last 4 characters of the number', legalName: 'Full name (as on the ID)', bizName: 'Garage / shop name', address: 'Address', city: 'City', submit: 'Submit', kycNote: 'We keep only the last 4 characters, not the full number.',
      feeNow: 'Your platform fee', feeOwn: 'Fee for jobs with customers you added', feeHow: 'How to lower your fee', feeKyc: 'Verified KYC', feeProfile: 'Complete profile', feeReferrals: 'KYC-verified referrals', feeOnboarded: 'Customers you added', feeRating: 'Rating of 4.5 or higher with at least 10 reviews', feeOwnCustomer: 'Your own customer',
      feeApplied: 'Applied fee reductions', feeReduction: (n) => `${n} percentage ${n === 1 ? 'point' : 'points'} lower`,
      feeReferralReduction: (n, off) => `${n} referrals: ${off} percentage ${off === 1 ? 'point' : 'points'} lower`,
      feeOnboardedReduction: (n, off) => `${n} customers: ${off} percentage ${off === 1 ? 'point' : 'points'} lower`,
      refTitle: 'Invite people, earn rewards', refShare: 'Share on WhatsApp', refText: (code, bonus) => `Join Gaadi Mitra with my code ${code}. When your KYC is verified I get a ₹${bonus} bonus.`, refCode: 'Your code',
      refStats: (a, b) => `${a} joined · ${b} KYC verified`, walletTitle: 'Your account', balance: 'Balance', bonus: 'Bonus', feesPaid: 'Fees', paidOut: 'Paid out', online: 'Online', cash: 'Cash / direct',
      addCustomer: 'Add your own customer', custName: 'Customer name', custPhone: 'Mobile number', custVeh: 'Vehicle', addBtn: 'Add and make a bill', custHint: (r, b) => `Only ${r}% fee on their jobs with you. ₹${b} bonus once they sign in and pay.`,
      jobProblem: 'Work done / to do', walkInDone: 'Customer added. Now make the bill.', existingCust: 'This number is already on the app.', tier: { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', platinum: 'Platinum' }, repScore: 'App score', repOverall: 'Overall rating',
      repHow: 'Overall rating = app score (KYC, work, reliability, referrals) + customer ratings', myPlan: 'Your AI check-ups', left: 'left', free: 'free', perMonth: 'per month', buyPlan: 'Get', checks: 'check-ups', days: 'days', planNote: 'AI check-ups are for problems our rules do not cover. They are estimates, not a certain diagnosis.', planUntil: 'until',
      warranty: 'Warranty', warrantyUntil: (d) => `Warranty on this in-app bill until ${d}`, feeLine: (p, a) => `Platform fee ${p}% = ₹${a}`, kycTab: 'KYC', moneyTab: 'Money', settle: 'Mark paid', verify: 'Verify', reject: 'Reject', noKyc: 'No KYC waiting.',
      kycDigi: 'Verify with DigiLocker', kycDigiHint: 'Instant with your Aadhaar, no waiting. We keep only your name, date of birth and the last 4 digits.', kycOr: 'or', kycStart: 'Verify now', kycView: 'View', kycWhy: 'KYC lowers your fee by 2% and gives you a verified badge.', refMore: 'Next reward and reward tiers', sessionGone: 'You were signed out. Sign in again and we will bring you back here.', kycChoose: 'How would you like to verify?', kycWayDigi: 'DigiLocker', kycWayDigiSub: 'Instant, with your Aadhaar', kycWayUp: 'Photo of your ID', kycWayUpSub: 'Checked by our team', kycBest: 'Recommended', kycDigiGo: 'Continue to DigiLocker', kycIdGroup: 'Your ID', kycYouGroup: 'Your details', kycUpload: 'Upload ID for manual check',
      kycFront: 'Front photo', kycBack: 'Back photo (optional)', kycUploadNote: 'Only our review team sees the photo, and it is deleted as soon as a decision is made. JPG, PNG, WebP or PDF, up to 2 MB.', kycVia: (m) => (m === 'digilocker' ? 'Verified with DigiLocker' : 'By ID photo'), kycDocsGone: 'Photos deleted; only the last 4 characters are kept.', kycReason: 'Reason', kycSending: 'Sending…', kycRejectWhy: 'Reason for rejecting', openDoc: 'Open', docPdf: 'PDF',
      refTiers: 'Referral reward tiers', refNow: (n, a) => `Your next verified referral (#${n}): ₹${a}`, refNext: (at, a) => `From referral #${at}: ₹${a}`, refTop: 'You are on the top tier', refRange: (f, t) => (t ? `${f}–${t}` : `${f}+`),
      refAs: 'Take rewards as', asCash: 'Cash', asCredits: 'Credits', asChecks: (rs) => `AI checks (₹${rs} each)`, creditsLbl: 'Credits', freeChecks: 'Free check-ups', creditsNote: 'Credits cannot be withdrawn; use them for AI check-up plans.', payCredits: (n) => `Use ₹${n} credits`,
      emiBtn: 'EMI / Pay later', emiTitle: 'EMI or pay later', noCost: 'No-cost EMI', months: 'months', perMonth2: '/month', aprIs: 'Interest rate (APR)', kfs: 'Read the Key Fact Statement', lenderIs: 'Lender', applyBtn: 'Apply', emiTotal: 'You repay in total', emiNoExtra: 'No extra interest', emiDone: 'Approved. Payment recorded.', emiRejected: 'Not approved this time. You can still pay online or in cash.', emiPending: 'Application sent. Waiting for the lender.', emiNote: 'You repay the lender directly, not Gaadi Mitra.', creditCost: 'No-cost EMI subsidy', creditVol: 'Paid by EMI',
      itemsLine: (i, d) => `Items ${money(i)} · Delivery ${d ? money(d) : 'free'}`, invoice: 'GST invoice', returnBtn: 'Return / wrong part', returnTitle: 'Return a part', reasons: { wrong_fit: 'Does not fit my vehicle', damaged: 'Arrived damaged', not_as_described: 'Not as described', not_needed: 'No longer needed (10% fee)' },
      retQty: 'How many', retNote: 'Tell us what happened', retSend: 'Send request', retSent: 'Request sent.', retStatus: { requested: 'Return: waiting for reply', approved: 'Return approved: send the part back', rejected: 'Return declined', received: 'Part received: refund pending', refunded: 'Refunded' }, retWindow: (d) => `within ${d} days of delivery`,
      stockTitle: 'Stock', storesTitle: 'My stores', workingIn: 'Working in', mainStore: 'Main store', addStore: 'Add a store', storeName: 'Store name', storeCity: 'City', storeAddedLoc: 'The new store uses your current location, so add it while you are at that store.', storeAdded: 'Store added', stockFor: (n) => `Stock at ${n}`, stockLedger: 'Stock history', ledgerEmpty: 'No changes yet.', ledgerWhy: { count: 'Count', untrack: 'Stopped tracking', sale: 'Sale', transfer: 'Sent to another store', cancel: 'Cancelled, back', return: 'Returned', rollback: 'Put back' }, fromStore: (n) => `bring from ${n}`, arriveAt: 'To confirm, switch to “{s}” above.', partsArrived: 'Parts have arrived', waitTransfer: 'Pack after the parts from your other store arrive', moreItems: (n) => `+ ${n} more`, cartProblem: 'No single store has all of these. Remove them or order them separately:', pickLine: 'Which part are you returning?', otherState: 'A store in another state needs its own GST registration. Check with your CA first.', stockHelp: 'One line per part: code, quantity (e.g. CI-40-9751, 12). Leave the quantity empty to stop tracking.', searchParts: 'Search — code or name', lowStock: 'Low', stockUnits: 'Units in stock', stockParts: 'Parts tracked', stockEmpty: 'Nothing tracked yet — speak or type below to add parts.', stockManual: 'Change by typing', speakPart: 'Speak: “add 12 batteries” or “2 filters less”', speak: 'Speak', listening: 'Listening…', speakBad: 'Did not catch that — type it below instead.', speakMatchQ: 'The right part? Please confirm', actAdd: 'Add (+)', actRemove: 'Remove (−)', actSet: 'Set to', stockQty: 'Qty', confirmChange: 'Confirm & save', changeN: (n) => `Change ${n}`, confirmAll: (n) => `Confirm & save ${n} changes`, customPart: 'new part', newPartName: 'Name of the new part', noMatch: 'No part matched — add it via “Change by typing” below.', nowHas: 'In stock now', willBe: 'After saving', recentAct: 'Recent activity on this part', noRecent: 'Nothing recent', untracked: 'Not tracked yet', stockSave: 'Save stock', stockSaved: (n) => `${n} parts saved`, returnsTitle: 'Return requests', approve: 'Approve', rejectBtn: 'Decline', gotBack: 'Part received', resell: 'Can it be resold?', refundRetry: 'Last refund did not finish ({n} already returned).', retryRefund: 'Retry refund', refundBtn: 'Refund', returnsTab: 'Returns', retRate: 'Return rate', wrongFitTitle: 'Most wrong-fit returns', gstin: 'GSTIN (if you have one)', refRef: 'Refund reference (cash / UPI)', rejNote: 'Why are you declining?',
      callMech: 'Call a mechanic', partsOrders: 'Parts orders', staffOnly: 'This section is for staff.', estimate: 'Estimate',
      payoutTitle: 'Withdraw to UPI', available: 'Available', held: 'Awaiting delivery', refunds: 'Refunds', upiId: 'Your UPI ID', withdraw: 'Withdraw',
      payoutKyc: 'Finish KYC to withdraw money.', payoutMin: (n) => `You can withdraw once you have at least ₹${n}.`, payoutHist: 'Past payouts',
      payoutOpen: (a, upi) => `₹${a} requested to ${upi}. Our team will send it soon.`, payoutSent: 'Request sent', payoutHow: 'Online payments and bonuses, less fees, refunds and rider trips.',
      poStatus: { requested: 'Pending', paid: 'Sent', rejected: 'Declined' }, poAsked: (a, upi) => `Asked ₹${a} · ${upi}`, payRequest: (a) => `Mark ₹${a} sent`, utrAsk: 'UTR / reference number',
      rTrips: 'Trips today', rCash: 'Cash with you', rCashSub: 'Hand over to the store', rOffers: 'Delivery requests', rWeek: 'This week', rTripsWeek: 'Trips', rEarnWeek: 'Earned', rKm: 'Distance',
      rOn: "You're online", rOnSub: 'Deliveries near you will show up here', rOff: "You're offline", rOffSub: 'Go online to get deliveries', rGoOnline: 'Go online to see delivery requests near you.',
      rLooking: 'Looking for deliveries…', rLookingSub: 'Keep the app open. New requests show up here.', rItems: (n) => `${n} item${n === 1 ? '' : 's'}`, rDrop: 'Customer drop', rTrip: (km) => `${km} km from the store`,
      rCollect: (a) => `Collect ₹${a} in cash at the door`, rAccept: 'Accept', rSkip: 'Skip', rStep1: 'Go to store', rStep2: 'Pick up', rStep3: 'Deliver',
      rPickupAt: 'Pick up at', rDeliverTo: 'Deliver to', rYouEarn: 'you earn', rAtStore: "I've reached the store", rShowId: 'Show this order number at the counter',
      rShowIdSub: 'Match it with the number on the packet.', rWaitStore: 'The store will hand over the parts', rWaitStoreSub: 'Your delivery starts when the store confirms it handed them to you.', rHanded: (n) => `Handed to ${n}`, rDropRider: 'Rider not coming? Drop and find another', rDropAsk: (n) => `Take this delivery away from ${n}? Other riders will be asked.`, rHandAsk: (n) => `Handed the parts to ${n}? The customer gets the delivery code now.`, rTripGone: 'This delivery is no longer yours.', rRelease: "Can't make it? Give this trip back", rReleaseAsk: 'Give this trip back? Another rider will get it.',
      rDone: (n) => `Trip complete · +₹${n}`, rTook: 'Delivery accepted. Head to the store.', rRate: (n) => `Rate ${n}`, rRecent: 'Recent trips', rNoTrips: 'No trips yet.',
      callStore: 'Call store', rFinding: 'Finding a rider nearby…', rNone: 'No rider has taken it yet.', rFind: 'Find a rider', rNoneNear: 'No riders online nearby right now.',
      rComing: (n) => `${n} is coming to pick up`, rHere: (n) => `${n} is at your store. Hand over the parts.`, rPicking: (n) => `${n} is picking up your parts from the store`,
      rEarned: 'Trip pay', rCashHold: 'Cash to hand over', payoutHowRider: 'Trip pay and bonuses, less what was already paid out.', payoutCash: (a) => `Hand over ₹${a} cash to the stores before you withdraw.`,
      rHandTo: (a, n) => `Hand ₹${a} to ${n}`, rWallet: 'Your balance', rWithdraw: 'Withdraw', cashRiders: 'Cash from riders', cashFrom: (n, c) => `Cash from ${c} deliver${c === 1 ? 'y' : 'ies'}`,
      cashGot: (a) => `Received ₹${a}`, cashGotAsk: (a, n) => `Did you receive ₹${a} cash from ${n}?`, cashHeldBy: 'Cash with rider', cashClear: (a) => `₹${a} cash returned`, eraseBtn: 'Erase personal data', eraseAsk: (n) => `Erase ${n}'s personal data? This cannot be undone. Write the reason (for example: request by email, date):`, erased: 'Personal data erased', cashClearAsk: 'After checking with the store: how and when was the cash returned?', riderCost: 'Rider trips',
    },
  };
  const tt = (k, ...a) => { const L = A.S.lang; const v = (TT[L] && TT[L][k] != null) ? TT[L][k] : TT.en[k]; return typeof v === 'function' ? v(...a) : v; };
  // fuel whitelist shared with the server (lib/platform.js): value + en/hi label
  const FUELS = [['petrol', 'Petrol', 'पेट्रोल'], ['diesel', 'Diesel', 'डीज़ल'], ['cng', 'CNG', 'सीएनजी'], ['electric', 'Electric', 'इलेक्ट्रिक'], ['hybrid', 'Hybrid', 'हाइब्रिड'], ['lpg', 'LPG', 'एलपीजी']];
  // One display string for a registered vehicle, e.g. "Honda City 2019 · MP04AB1234".
  // Sent to mechanics/shops on jobs and orders; keeps model and reg findable by the server's history match.
  const vehLabel = (v) => [v.model, v.year].filter(Boolean).join(' ') + (v.reg ? ` · ${v.reg}` : '');
  const ERR = {
    hi: { active_order: 'पहले चल रहा ऑर्डर पूरा या रद्द करें।', change_role_first: 'पहले इनकी भूमिका बदलें।', reason_required: 'वजह लिखना ज़रूरी है।', hand_over_cash: 'पहले राइड का नकद दुकानों को सौंपिए।', amount_changed: 'रकम बदल गई है, दोबारा देखिए।', trip_taken: 'यह डिलीवरी किसी और राइडर ने ले ली।', too_far: 'आप इस दुकान से बहुत दूर हैं।', search_open: 'राइडर खोजे जा रहे हैं, थोड़ा रुकिए।', rider_busy: 'यह राइडर अभी दूसरी डिलीवरी पर है।', collect_at_door: 'पैसा पार्ट देते समय दरवाज़े पर लें।', payout_below_min: 'यह रकम न्यूनतम निकासी से कम है।', bad_transition: 'यह अभी नहीं हो सकता। स्क्रीन ताज़ा कीजिए।', tracking_stopped: 'यह ट्रिप खत्म हो चुकी है।', go_online: 'पहले ऑनलाइन हों।', finish_current_trip: 'पहले चल रही ट्रिप पूरी करें।', rider_assigned: 'राइडर आ रहा है, वही पार्ट ले जाएगा।', kyc_required: 'पहले KYC पूरा कीजिए।', bad_upi: 'UPI ID सही नहीं (जैसे name@okaxis)।', payout_pending: 'एक अनुरोध पहले से बाकी है।', reference_required: 'UTR / रेफरेंस डालिए।', refund_failed: 'Razorpay ने रिफ़ंड नहीं किया। थोड़ी देर में दोबारा कोशिश कीजिए।', refund_in_progress: 'रिफ़ंड चल रहा है, एक मिनट रुकिए।', wrong_store: 'यह ऑर्डर दूसरी दुकान से डिलीवर होगा। पहले वह दुकान चुनिए।', dispute_closed: 'शिकायत का समय (3 दिन) निकल गया। सहायता से संपर्क कीजिए।', resolve_dispute_first: 'पहले विवाद सुलझाइए।', bad_delivery_code: 'कोड गलत है। ग्राहक से दोबारा पूछिए।', collect_payment: 'पहले पेमेंट दर्ज कीजिए, फिर डिलीवर कीजिए।', login_required: 'पहले लॉग इन कीजिए।', forbidden: 'यह आपके खाते के लिए नहीं है।', not_approved: 'खाता मंज़ूरी का इंतज़ार कर रहा है।', location_required: 'लोकेशन चाहिए।', already_taken: 'यह काम किसी और ने ले लिया।', online_payments_off: 'ऑनलाइन पेमेंट चालू नहीं है।', rate_limited: 'बहुत जल्दी-जल्दी। थोड़ा रुकिए।', bad_code: 'कोड गलत है।', sms_not_configured: 'SMS चालू नहीं है। एडमिन से बात कीजिए।', nothing_due: 'कुछ बाकी नहीं।', network: 'नेटवर्क में दिक्कत।', bad_phone: 'सही 10 अंकों का नंबर डालिए।', name_required: 'नाम लिखिए।', role_required: 'चुनिए कि आप कौन हैं।', bad_amount: 'रकम सही नहीं।', below_minimum: 'इतने छोटे ऑर्डर नहीं लेते। कम से कम रकम बढ़ाइए।', out_of_stock: 'स्टॉक में नहीं है।', return_closed: 'वापसी का समय निकल गया।', return_exists: 'इस ऑर्डर की वापसी पहले से दर्ज है।', bad_reason: 'वजह चुनिए।', bad_gstin: 'GSTIN सही नहीं।', issued_by_store: 'इनवॉइस दुकान खुद देगी।', not_delivered: 'पहले डिलीवरी होनी चाहिए।', note_required: 'वजह लिखिए।', refund_failed: 'रिफ़ंड नहीं हो पाया। फिर कोशिश कीजिए।', reference_required_for_manual_refund: 'नकद रिफ़ंड का रेफरेंस लिखिए।', credit_off: 'EMI अभी उपलब्ध नहीं।', consent_required: 'पहले सहमति दीजिए।', amount_out_of_range: 'इस रकम पर EMI नहीं मिलेगी।', credit_in_progress: 'इस बिल का आवेदन पहले से चल रहा है।', not_ready: 'दुकान के ऑर्डर लेने के बाद EMI मिलेगी।', bad_offer: 'ऑफ़र सही नहीं।', bad_id: 'पहचान पत्र का विवरण सही नहीं।', address_required: 'पता लिखिए।', already_verified: 'KYC पहले से पूरा है।', own_number: 'अपना नंबर नहीं जोड़ सकते।', bad_plan: 'प्लान सही नहीं।', exceeds_balance: 'रकम बाकी से ज़्यादा है।', offer_gone: 'यह ऑर्डर अब आपके पास नहीं है।', quote_closed: 'कीमत का समय खत्म।', bad_price: 'कीमत सही नहीं।', active_job: 'पहले चल रहा काम पूरा या रद्द कीजिए।', already_rated: 'रेटिंग पहले दे दी।', document_required: 'पहचान पत्र की फ़ोटो लगाइए।', bad_file_type: 'सिर्फ़ JPG, PNG, WebP या PDF।', file_too_large: 'फ़ाइल 2 MB से बड़ी है।', bad_file: 'फ़ाइल पढ़ी नहीं जा सकी।', digilocker_not_configured: 'DigiLocker अभी चालू नहीं।', digilocker_failed: 'DigiLocker से जवाब नहीं मिला। फिर कोशिश कीजिए।', digilocker_denied: 'DigiLocker में अनुमति नहीं दी गई।', digilocker_in_use: 'यह DigiLocker खाता दूसरे खाते से जुड़ा है।', bad_state: 'लिंक पुराना हो गया। फिर कोशिश कीजिए।', not_enough_credits: 'क्रेडिट कम हैं।', bad_reward_form: 'विकल्प सही नहीं।', active_job_exists: 'आपका एक काम पहले से चल रहा है।', already_paid: 'यह पहले ही चुकाया जा चुका है।', bad_location: 'लोकेशन सही नहीं मिली। फिर कोशिश कीजिए।', city_required: 'शहर लिखिए।', problem_required: 'दिक्कत लिखिए या बोलिए।', vehicle_required: 'गाड़ी चुनिए।', not_found: 'यह अब नहीं मिल रहा।', not_serviceable: 'इस जगह अभी सेवा नहीं है।', too_many_stores: 'बहुत सारी दुकानें चुनी हैं। कम कीजिए।', transfers_pending: 'कुछ ट्रांसफर बाकी हैं। थोड़ा रुकिए।', order_separately: 'ये पार्ट अलग-अलग ऑर्डर करने होंगे।', cart_not_coverable: 'ये सारे पार्ट एक दुकान में नहीं हैं।', empty_bill: 'बिल में कुछ जोड़िए।', not_billed: 'अभी बिल नहीं बना।', not_finished: 'काम अभी पूरा नहीं हुआ।', not_your_store: 'यह आपकी दुकान का नहीं है।', bad_quantity: 'मात्रा सही नहीं।', unknown_part: 'यह पार्ट नहीं मिला।', too_many_images: 'फ़ोटो कम कीजिए।', bad_image: 'फ़ोटो पढ़ी नहीं जा सकी।', bad_audio: 'आवाज़ साफ़ नहीं आई। फिर बोलिए।', not_a_customer: 'यह सिर्फ़ ड्राइवर खाते के लिए है।', pin_required: 'एडमिन PIN चाहिए।', admin_disabled: 'एडमिन अभी बंद है।', sms_failed: 'कोड भेज नहीं पाए। थोड़ी देर बाद फिर कोशिश कीजिए।', code_expired: 'कोड की समय सीमा खत्म हो गई या बहुत गलत कोशिशें हुईं। नया कोड मँगवाइए।', blocked: 'यह खाता बंद है। सहायता से बात कीजिए।', server_error: 'सर्वर में दिक्कत है। थोड़ी देर बाद फिर कोशिश कीजिए।', storage_unavailable: 'सर्वर में दिक्कत है। थोड़ी देर बाद फिर कोशिश कीजिए।', bad_json: 'कुछ गड़बड़ हुई। फिर कोशिश कीजिए।', too_large: 'फ़ाइल बहुत बड़ी है।' },
    en: { active_order: 'Finish or cancel the open order first.', change_role_first: 'Change this person\'s role first.', reason_required: 'A reason is required.', hand_over_cash: 'Hand over the cash you collected to the stores first.', amount_changed: 'The amount changed. Check it again.', trip_taken: 'Another rider took this delivery.', too_far: 'You are too far from this store.', search_open: 'Riders are being asked. Please wait.', rider_busy: 'This rider is on another delivery.', collect_at_door: 'Take the money at the door, when you hand over the parts.', payout_below_min: 'This is below the minimum withdrawal.', bad_transition: 'That can\'t be done right now. Refresh the screen.', tracking_stopped: 'This trip has ended.', go_online: 'Go online first.', finish_current_trip: 'Finish your current trip first.', rider_assigned: 'A rider is on the way and will pick it up.', kyc_required: 'Finish KYC first.', bad_upi: 'That UPI ID is not valid (like name@okaxis).', payout_pending: 'You already have a request waiting.', reference_required: 'Enter the UTR / reference.', refund_failed: 'Razorpay did not complete the refund. Try again in a moment.', refund_in_progress: 'A refund is already running. Wait a minute.', wrong_store: 'Another of your stores delivers this order. Switch to it first.', dispute_closed: 'The 3-day window to dispute has passed. Please contact support.', resolve_dispute_first: 'Settle the dispute first.', bad_delivery_code: 'Wrong code. Ask the customer again.', collect_payment: 'Record the payment first, then mark delivered.', login_required: 'Please sign in first.', forbidden: 'This is not for your account.', not_approved: 'Your account is waiting for approval.', location_required: 'Location is needed.', already_taken: 'Another mechanic took this job.', online_payments_off: 'Online payment is not switched on.', rate_limited: 'Too fast. Please wait a moment.', bad_code: 'Wrong code.', sms_not_configured: 'SMS is not set up. Contact the admin.', nothing_due: 'Nothing is due.', network: 'Network problem.', bad_phone: 'Enter a valid 10-digit number.', name_required: 'Enter your name.', role_required: 'Choose who you are.', bad_amount: 'Amount is not valid.', below_minimum: 'This order is below the minimum order value.', out_of_stock: 'Out of stock.', return_closed: 'The return window has closed.', return_exists: 'A return is already open for this order.', bad_reason: 'Please choose a reason.', bad_gstin: 'That GSTIN is not valid.', issued_by_store: 'The store issues its own invoice.', not_delivered: 'The order must be delivered first.', note_required: 'Please write a reason.', refund_failed: 'The refund did not go through. Try again.', reference_required_for_manual_refund: 'Enter a reference for the cash refund.', credit_off: 'EMI is not available right now.', consent_required: 'Please give your consent first.', amount_out_of_range: 'EMI is not available for this amount.', credit_in_progress: 'An application for this bill is already in progress.', not_ready: 'EMI is available once a store has taken the order.', bad_offer: 'That offer is not valid.', bad_id: 'ID details are not valid.', address_required: 'Please enter the address.', already_verified: 'KYC is already verified.', own_number: 'You cannot add your own number.', bad_plan: 'That plan is not valid.', exceeds_balance: 'Amount is more than the balance.', offer_gone: 'This order is no longer with you.', quote_closed: 'The quote window has closed.', bad_price: 'Price is not valid.', active_job: 'Finish or cancel your active job first.', already_rated: 'Already rated.', document_required: 'Please add a photo of your ID.', bad_file_type: 'Only JPG, PNG, WebP or PDF files.', file_too_large: 'The file is larger than 2 MB.', bad_file: 'Could not read that file.', digilocker_not_configured: 'DigiLocker is not switched on yet.', digilocker_failed: 'DigiLocker did not respond. Please try again.', digilocker_denied: 'Permission was not given in DigiLocker.', digilocker_in_use: 'This DigiLocker account is linked to another account.', bad_state: 'That link has expired. Please try again.', not_enough_credits: 'Not enough credits.', bad_reward_form: 'That option is not valid.', active_job_exists: 'You already have a job open.', already_paid: 'This is already paid.', bad_location: 'Could not get a good location. Try again.', city_required: 'Enter the city.', problem_required: 'Describe or say the problem.', vehicle_required: 'Choose the vehicle.', not_found: 'This is no longer available.', not_serviceable: 'We do not serve this place yet.', too_many_stores: 'Too many stores chosen. Pick fewer.', transfers_pending: 'Some transfers are still pending. Wait a moment.', order_separately: 'These parts must be ordered separately.', cart_not_coverable: 'One store does not have all these parts.', empty_bill: 'Add something to the bill.', not_billed: 'The bill is not made yet.', not_finished: 'The work is not finished yet.', not_your_store: "This is not your store's.", bad_quantity: 'Quantity is not valid.', unknown_part: 'That part was not found.', too_many_images: 'Use fewer photos.', bad_image: 'Could not read the photo.', bad_audio: 'The voice was not clear. Please say it again.', not_a_customer: 'This is only for driver accounts.', pin_required: 'The admin PIN is needed.', admin_disabled: 'Admin is switched off.', sms_failed: 'We could not send the code. Try again in a little while.', code_expired: 'The code expired or had too many wrong tries. Ask for a new one.', blocked: 'This account is switched off. Please contact support.', server_error: 'Server problem. Try again in a little while.', storage_unavailable: 'Server problem. Try again in a little while.', bad_json: 'Something went wrong. Please try again.', too_large: 'The file is too large.' },
  };
  const errText = (r) => { const code = r && r.data && r.data.error; return (ERR[A.S.lang] && ERR[A.S.lang][code]) || ERR.en[code] || (code === 'network' ? tt('netBody') : tt('somethingWrong')); };

  // --------------------------------------------------------------- state ----
  const P = { user: null, loaded: false, pendingHelp: null, lastLoc: null, timers: [], page: '', voiceOrder: false };
  // If the session ends mid-page (logged out elsewhere, expired), go to sign-in and come back to the same card.
  const api = async (path, body) => {
    const r = await A.api(path, body);
    if (r.status === 401 && r.data && r.data.error === 'login_required' && P.user && !path.startsWith('/api/auth/')) sessionGone();
    return r;
  };
  function sessionGone() {
    if (P.gone) return; P.gone = true; P.goneAt = Date.now();
    const cards = $$('.portal > section, .portal > .card');
    const y = window.scrollY;
    let idx = cards.findIndex((c) => c.getBoundingClientRect().bottom > 80);
    if (idx < 0) idx = 0;
    const hash = location.hash || '';
    P.returnTo = { hash, idx, off: cards[idx] ? cards[idx].getBoundingClientRect().top : 0, y };
    P.user = null; Track.stop(); const dot = $('#acctDot'); if (dot) dot.hidden = true;
    toast(tt('sessionGone'));
    renderLogin(hash);
    window.scrollTo(0, 0);
  }
  function resumeSpot() {
    const t = P.returnTo; P.returnTo = null; P.gone = false;
    if (!t || location.hash !== t.hash) return;
    const until = Date.now() + 4000;
    const tryIt = () => {
      const cards = $$('.portal > section, .portal > .card');
      if (cards.length > t.idx && !$('.portal .skel')) { window.scrollTo(0, window.scrollY + cards[t.idx].getBoundingClientRect().top - t.off); return; }
      if (Date.now() < until) setTimeout(tryIt, 120);
    };
    setTimeout(tryIt, 60);
  }
  const stars = (v, n) => (v ? `<span class="stars-line">${A.STAR}${v}${n != null ? ` <small>(${n})</small>` : ''}</span>` : `<span class="muted">${esc(tt('newUser'))}</span>`);
  const when = (iso) => { try { return new Date(iso).toLocaleString(A.S.lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return iso; } };
  const roleName = (r) => tt('roles')[r] || r;
  const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; };
  // While signed out mid-session, only the sign-in screen may paint; late page loads must not cover it.
  // ------------------------------------------------------------------- tabs ----
  // One consistent top tab bar per persona so every section is two taps away from anywhere.
  const TABS = {
    customer: [['#/me', 'me'], ['#/orders', 'orders'], ['#/help', 'help'], ['#/garage', 'garage'], ['#/rewards', 'rewards']],
    mechanic: [['#/work', 'work'], ['#/rewards', 'rewards']],
    shop: [['#/shop', 'shop'], ['#/stock', 'stock'], ['#/rewards', 'rewards']],
    rider: [['#/deliveries', 'deliveries'], ['#/rewards', 'rewards']],
    admin: [['#/admin', 'admin'], ['#/ledger', 'ledger'], ['#/rewards', 'rewards']],
    accountant: [['#/ledger', 'ledger']],
  };
  const tabActive = (h) => {
    const hash = location.hash || '';
    return hash === h || (h === '#/me' && hash.startsWith('#/job')) || (h === '#/shop' && hash.startsWith('#/stock'));
  };
  const ptabs = () => {
    const u = P.user;
    if (!u || !TABS[u.role]) return '';
    return `<nav class="ptabs" aria-label="${esc(tt('appNav'))}">${TABS[u.role].map(([h, k]) => `<a href="${h}" class="${tabActive(h) ? 'on' : ''}" ${tabActive(h) ? 'aria-current="page"' : ''}>${esc(tt('tabs')[k])}</a>`).join('')}</nav>`;
  };

  const page = (html) => {
    if (P.gone && !P.painting) return document.createElement('div');
    A.setStage(`<div class="portal">${html}</div>`);
    const root = $('.portal');
    const nav = ptabs(); if (nav) root.insertAdjacentHTML('afterbegin', nav);
    return root;
  };
  const every = (ms, fn) => { const id = setInterval(fn, ms); P.timers.push(id); return id; };
  const clearTimers = () => { P.timers.forEach(clearInterval); P.timers = []; };

  function toast(msg) {
    if (P.goneAt && Date.now() - P.goneAt < 2000 && msg !== tt('sessionGone')) return; // keep the sign-in reason visible
    let t = $('#toast');
    if (!t) { t = el('<div id="toast" class="toast" role="status"></div>'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3200);
  }

  /** In the app: keep an online mechanic's position fresh in the background so nearby jobs reach them by push. */
  const Presence = {
    stop: null, last: 0,
    async start() {
      const NT = window.GMNative;
      if (!NT || !NT.isNative || this.stop) return;
      this.stop = await NT.watch(async (l) => {
        P.lastLoc = l;
        if (Date.now() - this.last < 60000) return;
        this.last = Date.now();
        const r = await api(P.user && P.user.role === 'rider' ? '/api/rider/status' : '/api/mechanic/status', { online: true, ...l });
        if (r.ok) P.user = r.data;
      }, { background: true, message: tt('online') });
    },
    end() { if (this.stop) this.stop(); this.stop = null; },
  };
  const afterSignIn = (u) => {
    const NT = window.GMNative;
    if (!u || !NT || !NT.isNative) return;
    NT.registerPush(A.S.lang);
    if ((u.role === 'mechanic' || u.role === 'rider') && u.online) Presence.start();
  };
  window.addEventListener('gm:push', (e) => { const n = e.detail || {}; toast([n.title, n.body].filter(Boolean).join(': ')); });

  async function loadMe() {
    const r = await api('/api/me');
    if (!r.ok && (r.status === 0 || r.status >= 500)) { P.netFail = true; return P.user; } // network or server trouble is not "signed out"
    P.netFail = false;
    P.user = r.ok ? r.data : null; P.loaded = true;
    if (P.user) P.gone = false;
    afterSignIn(P.user);
    const dot = $('#acctDot'); if (dot) dot.hidden = !P.user;
    const adminFoot = $('#adminFoot'); if (adminFoot) adminFoot.hidden = !(P.user && P.user.role === 'admin');
    const adminDot = $('#adminFootDot'); if (adminDot) adminDot.hidden = !(P.user && P.user.role === 'admin');
    return P.user;
  }

  // ------------------------------------------------------------ location ----
  function getLoc() {
    const NT = window.GMNative;
    if (NT && NT.isNative) return NT.getLoc().then((l) => { if (l) P.lastLoc = l; else toast(tt('geoFail')); return l; });
    return new Promise((resolve) => {
      if (!('geolocation' in navigator)) { toast(tt('noGeo')); return resolve(null); }
      navigator.geolocation.getCurrentPosition(
        (p) => { P.lastLoc = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }; resolve(P.lastLoc); },
        (e) => { toast(e.code === 1 ? tt('geoDenied') : tt('geoFail')); resolve(null); },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
    });
  }

  /** Shares this phone's location with one job or delivery while its page is open. */
  const Track = {
    id: null, target: null, last: 0, onUpdate: null,
    start(target, onUpdate) {
      if (this.target === target) return;
      this.stop();
      if (!('geolocation' in navigator) && !(window.GMNative && window.GMNative.isNative)) { toast(tt('noGeo')); return; }
      this.target = target; this.onUpdate = onUpdate;
      const NT = window.GMNative;
      if (NT && NT.isNative) {
        // keeps sharing while the app is in the background (the phone shows a notification while it does)
        NT.watch((l) => this.send({ coords: { latitude: l.lat, longitude: l.lng, accuracy: l.acc } }), { background: true, message: tt('live') })
          .then((stopFn) => { if (this.target === target) this.nativeStop = stopFn; else if (stopFn) stopFn(); });
        livePill(true);
        return;
      }
      this.id = navigator.geolocation.watchPosition((p) => this.send(p), (e) => toast(e.code === 1 ? tt('geoDenied') : tt('geoFail')), { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
      livePill(true);
    },
    async send(p) {
      P.lastLoc = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
      if (!this.target) return;
      const wait = 5000 - (Date.now() - this.last); // at most one update every 5 seconds...
      if (wait > 0) { clearTimeout(this.later); this.later = setTimeout(() => this.send(p), wait); return; } // ...but never drop the latest one
      this.last = Date.now();
      const r = await api(this.target, P.lastLoc);
      if (r.ok && this.onUpdate) this.onUpdate(r.data);
      if (r.status === 409) this.stop(); // job finished: sharing stops by itself
    },
    stop() {
      if (this.id != null && navigator.geolocation) navigator.geolocation.clearWatch(this.id);
      if (this.nativeStop) { this.nativeStop(); this.nativeStop = null; }
      clearTimeout(this.later); this.id = null; this.target = null; this.onUpdate = null; livePill(false);
    },
  };
  function livePill(on) {
    let pill = $('#livePill');
    if (!on) { if (pill) pill.remove(); return; }
    if (!pill) {
      pill = el(`<div id="livePill" class="live-pill"><span class="pulse"></span><span>${esc(tt('live'))}</span><button type="button">${esc(tt('stop'))}</button></div>`);
      document.body.appendChild(pill);
      $('button', pill).onclick = () => Track.stop();
    }
  }

  // ----------------------------------------------------------------- maps ----
  const Maps = {
    p: null,
    load() {
      const key = A.S.cfg && A.S.cfg.mapsKey;
      if (!key) return Promise.resolve(false);
      if (window.google && window.google.maps) return Promise.resolve(true);
      if (this.p) return this.p;
      this.p = new Promise((resolve) => {
        window.__gmMapsReady = () => resolve(true);
        const s = document.createElement('script');
        s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(key) + '&callback=__gmMapsReady&loading=async&v=weekly';
        s.async = true; s.onerror = () => resolve(false);
        document.head.appendChild(s);
        setTimeout(() => resolve(!!(window.google && window.google.maps)), 12000);
      });
      return this.p;
    },
  };
  const gmLink = (l) => `https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}`;
  // Mobile Maps URLs can hand off to the installed app; desktop links keep our page open.
  const gmTarget = () => (window.GMNative && window.GMNative.isNative) ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? '_self' : '_blank';

  /** Draws you and the other person; falls back to a distance card with a Maps link. `pins` add extra directory markers. */
  async function drawMap(box, { me, other, otherLabel, km, eta, trail, meEmoji, otherEmoji, pins }) {
    if (!box) return;
    const line = km != null ? (eta ? tt('away', km, eta) : tt('kmOnly', km)) : '';
    const ok = await Maps.load();
    if (!ok || !window.google) {
      vectorMap(box, { me, other, trail, otherLabel, otherEmoji });
      let cap = box.nextElementSibling;
      if (cap && cap.classList.contains('map-cap')) cap.innerHTML = line ? `<span>${esc(line)}</span>${other ? `<a target="${gmTarget()}" rel="noopener" href="${gmLink(other)}">${esc(tt('openMaps'))}</a>` : ''}` : '';
      return;
    }
    box.classList.remove('vector');
    const g = window.google.maps;
    if (!box._m) {
      box.innerHTML = '';
      box._m = new g.Map(box, { center: other || me || { lat: 21.25, lng: 81.63 }, zoom: 14, disableDefaultUI: true, zoomControl: true, gestureHandling: 'greedy', clickableIcons: false });
      box._mk = {};
    }
    // Glide a marker from its current position to the new one so live GPS updates look like smooth movement.
    const glide = (mk, to) => {
      const prev = mk.getPosition();
      if (!prev) { mk.setPosition(to); return; }
      const from = { lat: prev.lat(), lng: prev.lng() };
      if (Math.abs(from.lat - to.lat) < 1e-7 && Math.abs(from.lng - to.lng) < 1e-7) return;
      const t0 = performance.now(), dur = 2200;
      cancelAnimationFrame(mk._anim);
      const step = (t) => {
        const k = Math.min(1, (t - t0) / dur);
        mk.setPosition({ lat: from.lat + (to.lat - from.lat) * k, lng: from.lng + (to.lng - from.lng) * k });
        if (k < 1) mk._anim = requestAnimationFrame(step);
      };
      mk._anim = requestAnimationFrame(step);
    };
    const put = (k, pos, label, color, emoji) => {
      if (!pos) return;
      const ll = { lat: pos.lat, lng: pos.lng };
      if (!box._mk[k]) {
        box._mk[k] = emoji
          ? new g.Marker({ map: box._m, position: ll, label: { text: emoji, fontSize: '16px' }, icon: { path: g.SymbolPath.CIRCLE, scale: 14, fillColor: color, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } })
          : new g.Marker({ map: box._m, position: ll, label: { text: label, color: '#fff', fontWeight: '700' }, icon: { path: g.SymbolPath.CIRCLE, scale: 12, fillColor: color, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 } });
      } else glide(box._mk[k], ll);
    };
    put('me', me, A.S.lang === 'hi' ? 'आप' : 'You', '#1b5aa6', meEmoji);
    put('other', other, otherLabel ? otherLabel.slice(0, 1) : 'M', '#0f5a3e', otherEmoji);
    for (const p of pins || []) put(p.k, p.pos, (p.label || '?').slice(0, 1), p.color, p.emoji);
    if (trail && trail.length > 1) {
      const path = trail.map((t) => ({ lat: t.lat, lng: t.lng }));
      if (!box._line) box._line = new g.Polyline({ map: box._m, path, strokeColor: '#0f5a3e', strokeOpacity: 0.6, strokeWeight: 4 });
      else box._line.setPath(path);
    }
    const fitPts = [me, other, ...(pins || []).map((p) => p.pos)].filter(Boolean);
    if (fitPts.length > 1 && !box._fitted) { const b = new g.LatLngBounds(); for (const p of fitPts) b.extend(p); box._m.fitBounds(b, 60); box._fitted = true; }
    let cap = box.nextElementSibling;
    if (cap && cap.classList.contains('map-cap')) cap.textContent = line;
  }

  // ------------------------------------------------------------ payments ----
  function loadRazorpay() {
    if (window.Razorpay) return Promise.resolve(true);
    return new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.onload = () => resolve(true); s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }
  async function payOnline(contextType, contextId, after) {
    const r = await api('/api/payments/razorpay/order', { contextType, contextId });
    if (!r.ok) { toast(errText(r)); return; }
    if (!(await loadRazorpay())) { toast(tt('payLoadFail')); return; }
    const o = r.data;
    const rz = new window.Razorpay({
      key: o.keyId, amount: o.amount, currency: o.currency, order_id: o.orderId, name: o.name, description: o.description, prefill: o.prefill,
      theme: { color: '#0f5a3e' },
      handler: async (resp) => { const v = await api('/api/payments/razorpay/verify', resp); toast(v.ok ? tt('paidOk') : errText(v)); if (after) after(); },
      modal: { ondismiss: () => { if (after) after(); } },
    });
    rz.on('payment.failed', () => toast(tt('payFailed')));
    rz.open();
  }
  /** Offers from the lending partner: lender, tenure, EMI, APR and the Key Fact Statement, then consent, then apply. */
  async function creditSheet(contextType, contextId, after) {
    const r = await api('/api/credit/offers', { contextType, contextId });
    if (!r.ok) { toast(errText(r)); return; }
    const d = r.data; let pick = d.offers.find((o) => o.noCost) || d.offers[0];
    const m = el(`<div class="modal" role="dialog" aria-modal="true"><div class="modal-card">
      <div class="page-head"><h2>${esc(tt('emiTitle'))}</h2><button class="link-btn" data-x type="button" aria-label="close">×</button></div>
      <p class="muted small">${esc(tt('lenderIs'))}: <b>${esc(d.lender)}</b> · ${money(d.amount)}</p>
      <div class="offers">${d.offers.map((o) => `<label class="offer ${o.id === pick.id ? 'on' : ''}"><input type="radio" name="o" value="${esc(o.id)}" ${o.id === pick.id ? 'checked' : ''}>
        <div><b>${money(o.emi)}${esc(tt('perMonth2'))} × ${o.tenureMonths} ${esc(tt('months'))}</b>${o.noCost ? ` <span class="tag green">${esc(tt('noCost'))}</span>` : ''}
        <small>${o.noCost ? esc(tt('emiNoExtra')) : `${esc(tt('aprIs'))} ${o.aprPct}% · ${esc(tt('emiTotal'))} ${money(o.total)}`}</small>
        <small><a href="${esc(o.kfsUrl)}" target="_blank" rel="noopener">${esc(tt('kfs'))}</a></small></div></label>`).join('')}</div>
      <label class="consent"><input type="checkbox" id="cc"><span>${esc(d.consentText)}</span></label>
      <p class="muted small">${esc(tt('emiNote'))}</p>
      <button class="btn big" id="ca" type="button" disabled>${esc(tt('applyBtn'))}</button></div></div>`);
    document.body.appendChild(m);
    const close = () => { m.remove(); if (after) after(); };
    $('[data-x]', m).onclick = close;
    $$('input[name=o]', m).forEach((i) => { i.onchange = () => { pick = d.offers.find((o) => o.id === i.value); $$('.offer', m).forEach((l) => l.classList.toggle('on', l.contains(i) && i.checked)); }; });
    $('#cc', m).onchange = (e) => { $('#ca', m).disabled = !e.target.checked; };
    $('#ca', m).onclick = async () => {
      $('#ca', m).disabled = true;
      const a = await api('/api/credit/apply', { contextType, contextId, offerId: pick.id, consent: true });
      if (!a.ok) { toast(errText(a)); $('#ca', m).disabled = false; return; }
      toast(tt(a.data.status === 'disbursed' ? 'emiDone' : a.data.status === 'rejected' ? 'emiRejected' : 'emiPending'));
      if (a.data.redirectUrl) { window.location.href = a.data.redirectUrl; return; }
      close();
    };
  }
  const creditOn = (due) => { const c = A.S.cfg && A.S.cfg.credit; return !!(c && c.min && due >= c.min && due <= c.max); };

  function returnSheet(o, after) {
    const lines = (o.lines || []).length > 1 ? o.lines : null;
    const m = el(`<div class="modal" role="dialog" aria-modal="true"><div class="modal-card"><div class="page-head"><h2>${esc(tt('returnTitle'))}</h2><button class="link-btn" data-x type="button" aria-label="close">×</button></div>
      <p class="muted small">${esc(A.titleCase(o.part))} × ${o.qty} · ${esc(tt('retWindow', 7))}</p>
      <form class="form" id="rf2">${lines ? `<label class="field"><span>${esc(tt('pickLine'))}</span><select name="code">${lines.map((l) => `<option value="${esc(l.code)}" data-q="${l.qty}">${esc(A.titleCase(l.name))} × ${l.qty}</option>`).join('')}</select></label>` : ''}
      <label class="field"><select name="reason">${Object.entries(tt('reasons')).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
      <label class="field"><span>${esc(tt('retQty'))}</span><input name="qty" type="number" min="1" max="${lines ? lines[0].qty : o.qty}" value="${lines ? lines[0].qty : o.qty}"></label>
      <label class="field"><span>${esc(tt('retNote'))}</span><textarea name="note" rows="2" maxlength="300"></textarea></label>
      <button class="btn big" type="submit">${esc(tt('retSend'))}</button></form></div></div>`);
    document.body.appendChild(m);
    const close = () => { m.remove(); if (after) after(); };
    $('[data-x]', m).onclick = close;
    const f0 = $('#rf2', m);
    if (lines) f0.code.onchange = () => { const q = f0.code.selectedOptions[0].dataset.q; f0.qty.max = q; f0.qty.value = q; };
    f0.onsubmit = async (e) => { e.preventDefault(); const f = e.target; const r = await api(`/api/orders/${o.id}/return`, { reason: f.reason.value, qty: parseInt(f.qty.value, 10), note: f.note.value, code: lines ? f.code.value : undefined }); if (!r.ok) return toast(errText(r)); toast(tt('retSent')); close(); };
  }

  // the parts in a cart, one row each (a single-part order already says it in the title)
  function linesHtml(o) {
    const ls = o.lines || [];
    if (ls.length < 2) return '';
    return `<ul class="plain cart-lines">${ls.map((l) => `<li><span>${esc(A.titleCase(l.name))}</span><small class="muted">× ${l.qty}</small>${l.total != null ? `<b>${money(l.total)}</b>` : ''}</li>`).join('')}</ul>`;
  }

  function offlineForm(contextType, contextId, due, after) {
    const f = el(`<form class="card form pay-form"><h3>${esc(tt('recordPay'))}</h3>
      <div class="row2"><label class="field"><span>${esc(tt('amount'))}</span><input name="amount" type="number" inputmode="numeric" min="1" max="${due}" value="${due}" required></label>
      <label class="field"><span>${esc(tt('method'))}</span><select name="method">${A.S.cfg.payments.offline.map((m) => `<option value="${m}">${esc(tt('methods')[m] || m)}</option>`).join('')}</select></label></div>
      <label class="field"><span>${esc(tt('reference'))}</span><input name="reference" maxlength="60"></label>
      <button class="btn" type="submit">${esc(tt('record'))}</button></form>`);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const r = await api('/api/payments/offline', { contextType, contextId, amount: parseInt(f.amount.value, 10), method: f.method.value, reference: f.reference.value });
      toast(r.ok ? tt('saved') : errText(r)); if (r.ok && after) after();
    };
    return f;
  }

  // Direct-UPI pay: the customer opens their UPI app with the amount pre-filled (UPI intent deep
  // link to the partner's saved UPI ID), then records the UTR here so the partner can confirm.
  function upiForm(contextType, contextId, pay, after) {
    const intent = `upi://pay?pa=${encodeURIComponent(pay.upi)}&pn=${encodeURIComponent(pay.name)}&am=${pay.amount}&cu=INR`;
    const f = el(`<form class="card form pay-form"><h3>${esc(tt('payUpiTitle'))} · ${esc(money(pay.amount))}</h3>
      <a class="btn" href="${intent}">${ic('bolt', 18)}${esc(tt('payUpiTitle'))} — ${esc(pay.name)}</a>
      <p class="muted small">${esc(tt('payUpiNote'))}</p>
      <label class="field"><span>${esc(tt('utr'))}</span><input name="utr" maxlength="35" required></label>
      <button class="btn" type="submit">${esc(tt('record'))}</button></form>`);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const r = await api('/api/payments/offline', { contextType, contextId, amount: pay.amount, method: 'upi_direct', reference: f.utr.value });
      toast(r.ok ? tt('upiPaid') : errText(r)); if (r.ok && after) after();
    };
    return f;
  }

  // -------------------------------------------------------------- ratings ----
  function ratingForm(contextType, contextId, person, after) {
    const f = el(`<form class="card form rate-form"><h3>${esc(tt('rateTitle', person.name))}</h3>
      <div class="star-pick" role="radiogroup">${[1, 2, 3, 4, 5].map((n) => `<button type="button" role="radio" aria-checked="false" data-s="${n}" aria-label="${n}">${A.STAR}</button>`).join('')}</div>
      <label class="field"><span>${esc(tt('rateNote'))}</span><textarea name="comment" maxlength="300" rows="2"></textarea></label>
      <button class="btn" type="submit" disabled>${esc(tt('send'))}</button></form>`);
    let chosen = 0;
    $$('[data-s]', f).forEach((b) => {
      b.onclick = () => {
        chosen = Number(b.dataset.s);
        $$('[data-s]', f).forEach((x) => { x.classList.toggle('on', Number(x.dataset.s) <= chosen); x.setAttribute('aria-checked', String(Number(x.dataset.s) === chosen)); });
        $('button[type=submit]', f).disabled = false;
      };
    });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const r = await api('/api/ratings', { contextType, contextId, toUserId: person.id, stars: chosen, comment: f.comment.value });
      if (r.ok || (r.data && r.data.error === 'already_rated')) { f.replaceWith(el(`<p class="card muted">${esc(tt('thanks'))}</p>`)); if (after) after(); } else toast(errText(r));
    };
    return f;
  }

  const personCard = (p, { phone } = {}) => `<div class="person">
      <span class="person-ic">${ic(p.role === 'mechanic' ? 'wrench' : p.role === 'rider' ? 'pickup' : 'user', 22)}</span>
      <div class="person-main"><b>${esc(p.name)}</b> ${p.verified && p.role !== 'customer' ? `<span class="badge ok">${esc(tt('verified'))}</span>` : ''}<div>${stars(p.rating, p.ratingCount)}</div></div>
      ${phone ? `<a class="btn-icon" href="tel:+91${esc(phone)}">${ic('phone', 18)}${esc(tt('call'))}</a>` : ''}</div>`;

  // --------------------------------------------------------------- sign in ----
  // Drivers sign up in the main app; businesses use the separate partner sign-in (#/partner).
  // Fleet and rider sign-ups are hidden until they launch (existing accounts keep working).
  const PERSONAS = [
    { role: 'customer', kind: 'driver', t: 'pDriver', s: 'pDriverS', i: 'truck', side: 'driver' },
    { role: 'customer', kind: 'fleet', t: 'pFleet', s: 'pFleetS', i: 'truck', side: 'driver', off: true },
    { role: 'mechanic', kind: 'independent', t: 'pMech', s: 'pMechS', i: 'wrench', side: 'partner' },
    { role: 'mechanic', kind: 'garage', t: 'pGarage', s: 'pGarageS', i: 'wrench', side: 'partner' },
    { role: 'shop', kind: 'shop', t: 'pShop', s: 'pShopS', i: 'box', side: 'partner' },
    { role: 'rider', kind: 'rider', t: 'pRider', s: 'pRiderS', i: 'pickup', side: 'partner', off: true },
  ];
  const isPartnerRole = (r) => !!r && r !== 'customer';

  function loginForm(box, { wantRole, onDone, partner, say }) {
    const side = partner || isPartnerRole(wantRole) ? 'partner' : 'driver';
    const choices = PERSONAS.filter((p) => p.side === side && !p.off);
    let phone = ''; let existing = false; let timer = null;
    const stopTimer = () => { if (timer) { clearInterval(timer); timer = null; } };
    /** Locks a button while its request is running, so a second tap on a slow network cannot send a second code. */
    const busyBtn = (btn, text) => { const was = btn.textContent; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = text; return () => { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = was; }; };
    const showErr = (f, msg) => { const e = $('.field-err', f); if (e) { e.textContent = msg; e.hidden = !msg; } if (msg) toast(msg); };
    const step1 = (notice) => {
      stopTimer();
      box.innerHTML = `<form class="form" id="lf1" novalidate><label class="field"><span>${esc(tt('phone'))}</span><input name="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="14" required placeholder="98XXXXXXXX" value="${esc(phone)}"></label>
        <p class="field-err" role="alert" ${notice ? '' : 'hidden'}>${esc(notice || '')}</p>
        <button class="btn" type="submit">${esc(tt('sendCode'))}</button></form>`;
      const f = $('#lf1', box); f.phone.focus();
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (f.phone.value.replace(/\D/g, '').length < 10) return showErr(f, errText({ data: { error: 'bad_phone' } }));
        const done = busyBtn($('.btn', f), tt('sending'));
        const r = await api('/api/auth/otp', { phone: f.phone.value, lang: A.S.lang });
        done();
        if (!r.ok) return showErr(f, errText(r));
        phone = f.phone.value; existing = r.data.existing;
        step2(r.data.devCode, r.data);
      };
    };
    const step2 = (devCode, sent = {}) => {
      stopTimer();
      // Only preselect what the person asked for. If that is not on offer (rider sign-up is off), make them choose, never guess.
      const pick = choices.find((p) => p.role === wantRole) || (choices.length === 1 ? choices[0] : null);
      box.innerHTML = `<form class="form" id="lf2" novalidate>
        <p class="muted small">${esc(phone)} · ${sent.via ? esc(tt(sent.via === 'whatsapp' ? 'sentWa' : 'sentSms')) : ''} <button class="link-btn" id="chNum" type="button">${esc(tt('changeNumber'))}</button></p>
        <label class="field"><span>${esc(tt('code'))}</span><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label>
        ${existing ? '' : `<label class="field"><span>${esc(tt('yourName'))}</span><input name="name" maxlength="60" minlength="2" required autocomplete="name"></label>
        ${choices.length > 1 ? `<fieldset class="persona-pick"><legend>${esc(tt(side === 'partner' ? 'whatBusiness' : 'whoAreYou'))}</legend>
          ${choices.map((p, i) => `<label class="persona-opt"><input type="radio" name="persona" value="${i}" required ${p === pick ? 'checked' : ''}><span class="po-ic">${ic(p.i, 22)}</span><span><b>${esc(tt(p.t))}</b><small>${esc(tt(p.s))}</small></span><span class="po-tick" aria-hidden="true">✓</span></label>`).join('')}
        </fieldset>` : ''}`}
        <p class="field-err" role="alert" hidden></p>
        <button class="btn" type="submit">${esc(tt('verify'))}</button>
        <div class="btn-row"><button class="link-btn" id="resend" type="button" disabled></button></div></form>`;
      const f = $('#lf2', box);
      if (devCode) f.code.value = devCode; else f.code.focus();
      $('#chNum', f).onclick = () => step1();
      // resend after 30 s; the server also ignores a repeat that comes within 20 s
      const rs = $('#resend', f); let left = 30;
      const tick = () => {
        if (!f.isConnected) return stopTimer();
        if (left > 0) { rs.disabled = true; rs.textContent = tt('resendIn', left--); } else { rs.disabled = false; rs.textContent = tt('resend'); stopTimer(); }
      };
      tick(); timer = setInterval(tick, 1000);
      rs.onclick = async () => {
        const done = busyBtn(rs, tt('sending'));
        const r = await api('/api/auth/otp', { phone, lang: A.S.lang, via: sent.via === 'sms' ? 'sms' : undefined });
        done();
        if (!r.ok) return showErr(f, errText(r));
        step2(r.data.devCode, r.data);
      };
      if (sent.via === 'whatsapp' && sent.smsBackup) {
        const b = el(`<button class="link-btn" type="button">${esc(tt('smsInstead'))}</button>`);
        b.onclick = async () => { const done = busyBtn(b, tt('sending')); const r = await api('/api/auth/otp', { phone, via: 'sms', lang: A.S.lang }); done(); if (!r.ok) return showErr(f, errText(r)); step2(r.data.devCode, r.data); };
        $('.btn-row', f).appendChild(b);
      }
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (f.code.value.trim().length !== 6) return showErr(f, errText({ data: { error: 'bad_code' } }));
        if (!existing && f.name && f.name.value.trim().length < 2) return showErr(f, errText({ data: { error: 'name_required' } }));
        if (!existing && f.persona && !f.persona.value) return showErr(f, tt('pickOne'));
        const persona = existing ? null : choices[Number((f.persona && f.persona.value) || 0)];
        const done = busyBtn($('.btn', f), tt('checking'));
        const r = await api('/api/auth/verify', { phone, code: f.code.value.trim(), name: f.name ? f.name.value.trim() : undefined, role: persona && persona.role, kind: persona && persona.kind, ref: myRef() });
        done();
        if (!r.ok) {
          if (r.data && r.data.error === 'code_expired') return step1(tt('codeGone'));
          if (r.data && r.data.error === 'bad_code') { f.code.value = ''; f.code.focus(); }
          return showErr(f, errText(r));
        }
        stopTimer();
        P.user = r.data.user; P.loaded = true;
        afterSignIn(P.user);
        const dot = $('#acctDot'); if (dot) dot.hidden = false;
        // one number is one account: say so when the account is on the other side of the driver / partner split
        if (say && existing && isPartnerRole(P.user.role) !== (side === 'partner')) toast(tt(isPartnerRole(P.user.role) ? 'acctIsPartner' : 'acctIsDriver'));
        onDone(P.user);
      };
    };
    step1();
  }

  /** Used by the voice flows: sign in without leaving the conversation. Resolves to the user or null. With no role, any signed-in user passes. */
  /** Ends the session. On a dead network the cookie would survive, so the screen must not pretend the person is signed out. */
  async function signOut() {
    const r = await api('/api/auth/logout', { deviceToken: window.GMNative && window.GMNative.pushToken });
    if (!r.ok) { toast(errText(r)); return false; }
    Presence.end();
    if (window.GMNative && window.GMNative.resetPush) window.GMNative.resetPush();
    P.user = null; Track.stop();
    const dot = $('#acctDot'); if (dot) dot.hidden = true;
    return true;
  }

  function ensureLogin(role) {
    return new Promise(async (resolve) => {
      const ok = (u) => u && (!role || u.role === role || u.role === 'admin' || (role === 'customer' && ['customer', 'mechanic', 'shop'].includes(u.role)));
      if (!P.loaded) await loadMe();
      if (!P.loaded) { toast(tt('netBody')); return resolve(null); } // a dropped network is not "signed out": do not offer a code that costs an SMS
      if (P.user) { if (ok(P.user)) return resolve(P.user); toast(tt('needRole', roleName(role))); return resolve(null); }
      const sheet = el(`<div class="sheet login-sheet"><div class="sheet-back"></div><div class="sheet-panel"><div class="sheet-grab"></div><h2>${esc(tt('loginTitle'))}</h2><p class="muted">${esc(tt('loginSub'))}</p><div class="lbox"></div><button class="btn ghost" type="button">${esc(tt('close'))}</button></div></div>`);
      document.body.appendChild(sheet);
      const done = (u) => { sheet.remove(); resolve(u && ok(u) ? u : null); };
      $('.sheet-back', sheet).onclick = () => done(null);
      $('.btn.ghost', sheet).onclick = () => done(null);
      loginForm($('.lbox', sheet), { wantRole: role, onDone: done });
    });
  }

  /** Navigate, re-rendering even when the address is already the target. */
  const go = (h) => { if (location.hash === h) handle(h); else location.hash = h; };
  const homeOf = (u) => ({ customer: '#/me', mechanic: '#/work', shop: '#/shop', rider: '#/deliveries', admin: '#/admin', accountant: '#/ledger' }[u.role] || '#/me');

  /** Kick off a voice order from anywhere: home is painted by the legacy UI, so poll until the driver entry exists.
   *  The legacy UI may first show its language/state onboarding, so keep polling (up to ~30 s) and stop if the user navigates away. */
  function startVoiceOrder() {
    // The home page redirects signed-in people away from the landing; this flag lets the
    // landing stay painted once so the driver entry can start the voice flow.
    P.voiceOrder = true;
    if (location.hash) location.hash = '';
    let tries = 0;
    const click = () => {
      const d = $('#roleDriver');
      if (d) d.click();
      else if (tries++ < 120 && !location.hash) setTimeout(click, 250);
    };
    click();
  }
  /** Start a part order from the Orders page: speak the part, AI finds it, the car is asked only when unknown.
   *  Runs over this page (no hash change). Falls back to the legacy voice entry when the UI bundle is old. */
  function startPartOrder() {
    if (window.GMApp && window.GMApp.startPartOrder) return window.GMApp.startPartOrder();
    startVoiceOrder();
  }
  const backBtn = () => `<button class="back-btn" data-back type="button" aria-label="${esc(tt('back'))}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>`;
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest && e.target.closest('[data-back]');
    if (!b) return;
    e.preventDefault();
    if (history.length > 1) history.back(); else location.hash = homeOf(P.user || { role: 'customer' });
  });

  function renderLogin(next, wantRole, partner) {
    const side = partner || isPartnerRole(wantRole);
    P.painting = true;
    let root; try { root = page(`<h1>${esc(tt(side ? 'partnerTitle' : 'loginTitle'))}</h1><p class="lede">${esc(tt(side ? 'partnerSub' : 'loginSub'))}</p>
      <div class="card" id="lbox"></div>
      <a class="side-link" href="${side ? '#/login' : '#/partner'}">${esc(tt(side ? 'driverLink' : 'partnerLink'))}</a>`); } finally { P.painting = false; }
    loginForm($('#lbox', root), { wantRole, partner: side, say: true, onDone: (u) => { go(next || homeOf(u)); resumeSpot(); } });
  }

  /** Page guard: signed in with one of these roles (admin passes everything). */
  async function guard(roles, here) {
    if (!P.loaded) await loadMe();
    if (!P.loaded) {
      page(`<h1>${esc(tt('netTitle'))}</h1><p class="card">${esc(tt('netBody'))}</p><div class="btn-row"><button class="btn" id="netRetry" type="button">${esc(tt('retry'))}</button></div>`);
      $('#netRetry').onclick = (e) => { e.currentTarget.disabled = true; window.dispatchEvent(new Event('hashchange')); };
      return null;
    }
    if (!P.user) { renderLogin(here, roles && roles[0]); return null; }
    if (roles && !roles.includes(P.user.role) && P.user.role !== 'admin') {
      page(`<h1>${esc(roleName(roles[0]))}</h1><p class="card">${esc(tt('needRole', roles.map(roleName).join(', ')))}</p><div class="btn-row"><button class="btn ghost" id="toHome" type="button">${esc(tt('back'))}</button><button class="btn" id="toSwitch" type="button">${esc(tt('logout'))}</button></div><p class="muted small">${esc(tt('oneRole'))}</p>`);
      $('#toHome').onclick = () => { location.hash = homeOf(P.user); };
      $('#toSwitch').onclick = async () => { if (!(await signOut())) return; location.hash = ''; renderLogin(here, roles && roles[0]); };
      return null;
    }
    return P.user;
  }

  // ============================================================ pitch-ready UI ====
  const AGO = { hi: ['अभी', 'मिनट पहले', 'घंटे पहले', 'दिन पहले'], en: ['just now', 'min ago', 'h ago', 'd ago'] };
  function ago(iso) {
    const w = AGO[A.S.lang] || AGO.en; const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    if (m < 1) return w[0]; if (m < 60) return `${m} ${w[1]}`; if (m < 1440) return `${Math.round(m / 60)} ${w[2]}`; return `${Math.round(m / 1440)} ${w[3]}`;
  }
  const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const avatar = (p, size) => `<span class="av av-${esc(p && p.role || 'customer')}${size ? ' av-' + size : ''}" aria-hidden="true">${esc(initials(p && p.name))}</span>`;
  const skeleton = (n) => `<div class="stack">${[...Array(n || 3)].map(() => '<div class="skel"></div>').join('')}</div>`;
  const kpi = (label, value, sub, cls) => `<div class="kpi ${cls || ''}"><small>${esc(label)}</small><b>${value}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
  const compact = (n) => (n >= 100000 ? '₹' + (n / 100000).toFixed(n >= 1000000 ? 1 : 2).replace(/\.0+$/, '') + 'L' : n >= 1000 ? '₹' + (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : '₹' + n);

  /** Live countdown text and bar for offers and quote windows. */
  const typingIn = (sel) => { const a = document.activeElement; return !!(a && a.matches && a.matches('input, textarea, select') && a.closest(sel)); };
  function countdowns(root) {
    const tick = () => $$('[data-until]', root).forEach((el) => {
      const left = Math.max(0, Date.parse(el.dataset.until) - Date.now());
      const total = Number(el.dataset.total || 600000);
      const t = $('.cd-t', el); const bar = $('.cd-bar i', el);
      if (t) t.textContent = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
      if (bar) bar.style.transform = `scaleX(${(left / total).toFixed(3)})`;
      el.classList.toggle('low', left < 120000);
    });
    tick();
    if (!root._cd) root._cd = every(1000, tick); // the container survives repaints: one ticker per screen
  }
  const cd = (until, minutesTotal) => `<div class="cd" data-until="${esc(until)}" data-total="${(minutesTotal || 10) * 60000}"><span>${esc(tt('timeLeft'))}</span><b class="cd-t"></b><div class="cd-bar"><i></i></div></div>`;

  /** Small bar chart (SVG) for the owner dashboard. */
  function bars(series, key, fmt) {
    const W = 320; const H = 120; const max = Math.max(1, ...series.map((d) => d[key]));
    const bw = W / series.length;
    return `<svg class="chart" viewBox="0 0 ${W} ${H + 18}" role="img">${series.map((d, i) => {
      const h = Math.round((d[key] / max) * H);
      return `<rect x="${(i * bw + 3).toFixed(1)}" y="${H - h}" width="${(bw - 6).toFixed(1)}" height="${Math.max(2, h)}" rx="4" class="${i === series.length - 1 ? 'today' : ''}"><title>${esc(d.day)}: ${esc(fmt ? fmt(d[key]) : d[key])}</title></rect>`;
    }).join('')}${series.map((d, i) => (i % 3 === 1 ? `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${H + 14}" text-anchor="middle">${esc(d.day.slice(8))}</text>` : '')).join('')}</svg>`;
  }

  // -------------------------------------------------------- drawn map (no key) ----
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /**
   * A drawn city map used when no Google Maps key is set: streets, a river, the route and live markers
   * that glide as positions update. Positions are real; the streets are decorative.
   */
  function vectorMap(box, { me, other, trail, otherLabel, otherEmoji }) {
    const pts = [me, other, ...(trail || [])].filter(Boolean);
    box.classList.add('vector');
    if (!pts.length) { box.innerHTML = `<div class="map-empty">${ic('pin', 28)}</div>`; return; }
    const W = 400; const H = 260;
    let b = box._b;
    const inFrame = (p) => b && p.lat < b.maxLat - b.sLat * 0.08 && p.lat > b.minLat + b.sLat * 0.08 && p.lng < b.maxLng - b.sLng * 0.08 && p.lng > b.minLng + b.sLng * 0.08;
    if (!b || !pts.every(inFrame)) {
      const lat = pts.map((p) => p.lat); const lng = pts.map((p) => p.lng);
      const span = Math.max(Math.max(...lat) - Math.min(...lat), (Math.max(...lng) - Math.min(...lng)) * 0.62, 0.012);
      const sLat = span * 1.6; const sLng = (sLat * (W / H)) / 0.93;
      const cLat = (Math.max(...lat) + Math.min(...lat)) / 2; const cLng = (Math.max(...lng) + Math.min(...lng)) / 2;
      b = box._b = { minLat: cLat - sLat / 2, maxLat: cLat + sLat / 2, minLng: cLng - sLng / 2, maxLng: cLng + sLng / 2, sLat, sLng };
      const R = rng(Math.round(cLat * 1000) * 7 + Math.round(cLng * 1000));
      const roads = []; const minor = []; const blocks = [];
      for (let i = 0; i < 9; i++) blocks.push(`<rect x="${(R() * W).toFixed(0)}" y="${(R() * H).toFixed(0)}" width="${(30 + R() * 60).toFixed(0)}" height="${(20 + R() * 40).toFixed(0)}" rx="6" class="vm-block"/>`);
      for (let i = 0; i < 4; i++) { const y = (R() * H).toFixed(0); const y2 = (R() * H).toFixed(0); minor.push(`<path d="M-10 ${y} L${W + 10} ${y2}" class="vm-minor"/>`); }
      for (let i = 0; i < 4; i++) { const x = (R() * W).toFixed(0); const x2 = (R() * W).toFixed(0); minor.push(`<path d="M${x} -10 L${x2} ${H + 10}" class="vm-minor"/>`); }
      const ry = H * (0.25 + R() * 0.5);
      roads.push(`<path d="M-10 ${ry.toFixed(0)} C ${W * 0.3} ${(ry - 60).toFixed(0)}, ${W * 0.6} ${(ry + 70).toFixed(0)}, ${W + 10} ${(ry - 20).toFixed(0)}" class="vm-major"/>`);
      const rx = W * (0.3 + R() * 0.4);
      roads.push(`<path d="M${rx.toFixed(0)} -10 C ${(rx + 40).toFixed(0)} ${H * 0.4}, ${(rx - 50).toFixed(0)} ${H * 0.7}, ${(rx + 20).toFixed(0)} ${H + 10}" class="vm-major"/>`);
      const river = `<path d="M-10 ${(H * 0.85).toFixed(0)} C ${W * 0.25} ${(H * 0.7).toFixed(0)}, ${W * 0.55} ${(H * 1.0).toFixed(0)}, ${W + 10} ${(H * 0.82).toFixed(0)}" class="vm-river"/>`;
      box.innerHTML = `<svg class="vm" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(otherLabel || '')}">
        <rect width="${W}" height="${H}" class="vm-land"/>${blocks.join('')}${river}${minor.join('')}${roads.join('')}
        <path class="vm-route" d=""/><polyline class="vm-trail" points=""/>
        <g class="vm-me"><circle r="18" class="vm-halo"/><circle r="8" class="vm-dot"/></g>
        <g class="vm-other"><circle r="22" class="vm-pulse"/><circle r="15" class="vm-badge"/><text class="vm-letter" text-anchor="middle" dy="5">${esc(otherEmoji || initials(otherLabel) || 'M')}</text></g>
      </svg>`;
    }
    const xy = (p) => [((p.lng - b.minLng) / b.sLng) * W, ((b.maxLat - p.lat) / b.sLat) * H];
    const svg = $('svg', box);
    const meG = $('.vm-me', svg); const otG = $('.vm-other', svg);
    if (me) { const [x, y] = xy(me); meG.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; meG.style.display = ''; } else meG.style.display = 'none';
    if (other) { const [x, y] = xy(other); otG.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; otG.style.display = ''; } else otG.style.display = 'none';
    const route = $('.vm-route', svg);
    if (me && other) {
      const [x1, y1] = xy(other); const [x2, y2] = xy(me);
      const mx = (x1 + x2) / 2 + (y2 - y1) * 0.18; const my = (y1 + y2) / 2 - (x2 - x1) * 0.18;
      route.setAttribute('d', `M${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`);
    } else route.setAttribute('d', '');
    $('.vm-trail', svg).setAttribute('points', (trail || []).map((t) => xy(t).map((v) => v.toFixed(1)).join(',')).join(' '));
  }

  // ---------------------------------------------------------- live cards on home ----
  async function homeExtras() {
    if (!P.loaded) await loadMe();
    const u = P.user;
    const stage = $('#stage');
    if (!u || !stage || location.hash.startsWith('#/')) return;
    const [jobs, orders] = await Promise.all([api('/api/jobs/mine'), api('/api/orders/mine')]);
    const liveJob = jobs.ok && jobs.data.find((j) => !['completed', 'cancelled'].includes(j.status));
    const liveOrder = orders.ok && orders.data.find((o) => o.customerId === u.id && ['awaiting_store', 'quoting', 'placed', 'packed', 'out_for_delivery'].includes(o.status));
    if (location.hash.startsWith('#/') || (!liveJob && !liveOrder)) return;
    const card = el(`<div class="live-cards">${liveJob ? `<button class="live-card" data-go="#/job/${esc(liveJob.id)}" type="button"><span class="pulse"></span><div><b>${esc(tt('jobStatus')[liveJob.status])}${liveJob.eta ? ` · ${liveJob.eta} ${esc(tt('min'))}` : ''}</b><small>${esc(liveJob.problem)}</small></div>${ic('chev', 20)}</button>` : ''}
      ${liveOrder ? `<button class="live-card order" data-go="#/orders" type="button"><span class="pulse"></span><div><b>${esc(tt('orderStatus')[liveOrder.status])}</b><small>${esc(A.titleCase(liveOrder.part))}</small></div>${ic('chev', 20)}</button>` : ''}</div>`);
    stage.prepend(card);
    $$('[data-go]', card).forEach((b) => { b.onclick = () => { location.hash = b.dataset.go; }; });
  }

  // ----------------------------------------------------------------- profile ----
  async function renderMe() {
    const u = await guard(null, '#/me');
    if (!u) return;
    if (u.role === 'mechanic') { location.hash = '#/work'; return; }
    if (u.role === 'shop') { location.hash = '#/shop'; return; }
    if (u.role === 'rider') { location.hash = '#/deliveries'; return; }
    if (u.role === 'admin') { location.hash = '#/admin'; return; }
    if (u.role === 'accountant') { location.hash = '#/ledger'; return; }
    const root = page(`<div class="greet">${avatar(u, 'lg')}<div><h1>${esc(tt('hello', u.name.split(' ')[0]))}</h1><p class="muted">${esc(u.kind === 'fleet' ? tt('pFleet') : tt('pDriver'))}${u.rating ? ' · ' + stars(u.rating, u.ratingCount) : ''}</p></div></div>
      <div id="live"></div>
      <div class="actions-grid">
        <button class="action red" data-go="#/help" type="button"><span>${ic('wrench', 26)}</span><b>${esc(tt('callMech'))}</b><small>${esc(tt('callMechS'))}</small></button>
        <button class="action" data-go="#/garages" type="button"><span>${ic('pin', 26)}</span><b>${esc(tt('nearGarages'))}</b><small>${esc(tt('nearGaragesS'))}</small></button>
        <button class="action" data-go="#voice" type="button"><span>${ic('speaker', 26)}</span><b>${esc(tt('voiceDiag'))}</b><small>${esc(tt('voiceDiagS'))}</small></button>
        <button class="action" data-go="#/orders" type="button"><span>${ic('box', 26)}</span><b>${esc(tt('partsOrders'))}</b><small>${esc(tt('ordersS'))}</small></button>
        <button class="action" data-go="#/garage" type="button"><span>${ic('truck', 26)}</span><b>${esc(tt('garage'))}</b><small>${esc(tt('garageS'))}</small></button>
        <button class="action" data-go="#/plans" type="button"><span>${ic('bolt', 26)}</span><b>${esc(tt('plansTitle'))}</b><small>${esc(tt('planNote').split('.')[0])}</small></button>
        <button class="action" data-go="#/rewards" type="button"><span>${ic('share', 26)}</span><b>${esc(tt('refTitle'))}</b><small>${esc(tt('rewards'))}</small></button>
      </div>
      ${u.vehicles.length ? `<section><h2>${esc(tt('vehicles'))}</h2><div class="veh-row">${u.vehicles.map((v) => `<span class="veh">${ic('truck', 18)}<b>${esc(v.model)}</b><small>${esc([v.year, v.fuel, v.reg].filter(Boolean).join(' · '))}</small></span>`).join('')}</div></section>` : ''}
      <section><h2>${esc(tt('recent'))}</h2><div id="hist">${skeleton(3)}</div></section>
      <details class="card more"><summary>${esc(tt('profile'))}</summary>
        <form class="form" id="pf"><label class="field"><span>${esc(tt('yourName'))}</span><input name="name" value="${esc(u.name)}" maxlength="60"></label>
        <label class="field"><span>${esc(tt('gstin'))}</span><input name="gstin" value="${esc(u.gstin || '')}" maxlength="15" autocapitalize="characters"></label>
        <label class="field"><span>${esc(tt('upiId'))}</span><input name="upi" value="${esc(u.upi || '')}" maxlength="60" placeholder="name@upi" autocapitalize="none"></label><button class="btn" type="submit">${esc(tt('save'))}</button></form>
        <h3>${esc(tt('vehicles'))}</h3><ul class="plain" id="vlist">${u.vehicles.map((v, i) => `<li>${esc(v.model)}${v.year ? ` · ${esc(v.year)}` : ''} ${v.reg ? `· ${esc(v.reg)}` : ''}${v.fuel ? ` · ${esc(v.fuel)}` : ''} <button class="link-btn" data-del="${i}" type="button" aria-label="remove">×</button></li>`).join('')}</ul>
        <p class="muted small" id="vHint">${esc(tt('photoHint'))}</p>
        <div class="btn-row"><button class="btn ghost small" id="vPhoto" type="button">${ic('truck', 16)}${esc(tt('photoAdd'))}</button></div>
        <input type="file" id="vFile" accept="image/jpeg,image/png,image/webp" capture="environment" multiple hidden>
        <p class="ok-line" id="vMsg" hidden></p>
        <form class="form" id="vf"><div class="row2"><input name="model" placeholder="${esc(tt('model'))}" maxlength="40" required><input name="reg" placeholder="${esc(tt('reg'))}" maxlength="15" autocapitalize="characters"></div>
          <div class="row2"><input name="year" type="number" min="1980" max="2100" placeholder="${esc(tt('year'))}"><select name="fuel"><option value="">${esc(tt('fuel'))}</option>${FUELS.map((f) => `<option value="${f[0]}">${esc(A.S.lang === 'hi' ? f[2] : f[1])}</option>`).join('')}</select></div>
          <button class="btn small" type="submit">${esc(tt('addVehicle'))}</button></form>
        <div class="btn-row"><button class="btn ghost small" id="logout" type="button">${esc(tt('logout'))}</button><button class="link-btn danger" id="delAcct" type="button">${esc(tt('deleteAccount'))}</button></div>
      </details>`);
    $$('[data-go]', root).forEach((b) => { b.onclick = () => { if (b.dataset.go === '#voice') { startVoiceOrder(); } else location.hash = b.dataset.go; }; });
    bindProfileForms(u);
    const [jobs, orders] = await Promise.all([api('/api/jobs/mine'), api('/api/orders/mine')]);
    const items = [
      ...(jobs.ok ? jobs.data : []).map((j) => ({ at: j.createdAt, html: `<button class="row-card" data-job="${esc(j.id)}" type="button"><span class="ri">${ic('wrench', 18)}</span><div><b>${esc(j.problem)}</b><small>${esc(j.mechanic ? j.mechanic.name + ' · ' : '')}${esc(ago(j.createdAt))}${j.bill ? ' · ' + money(j.bill.total) : ''}</small></div>${statusChip('jobStatus', j.status)}</button>` })),
      ...(orders.ok ? orders.data.filter((o) => o.customerId === u.id) : []).map((o) => ({ at: o.createdAt, html: `<button class="row-card" data-go2="#/orders" type="button"><span class="ri">${ic('box', 18)}</span><div><b>${esc(A.titleCase(o.part))} × ${o.qty}</b><small>${esc(o.shop ? o.shop.name + ' · ' : '')}${esc(ago(o.createdAt))}${o.total ? ' · ' + money(o.total) : ''}</small></div>${statusChip('orderStatus', o.status)}</button>` })),
    ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 8);
    $('#hist').innerHTML = items.length ? `<div class="list">${items.map((x) => x.html).join('')}</div>` : `<p class="empty">${ic('truck', 28)}<span>${esc(tt('noJobs'))}</span></p>`;
    $$('[data-job]', root).forEach((b) => { b.onclick = () => { location.hash = '#/job/' + b.dataset.job; }; });
    $$('[data-go2]', root).forEach((b) => { b.onclick = () => { location.hash = b.dataset.go2; }; });
    const live = (jobs.ok ? jobs.data : []).find((j) => !['completed', 'cancelled'].includes(j.status));
    if (live) {
      $('#live').innerHTML = `<button class="live-card" type="button" data-job="${esc(live.id)}"><span class="pulse"></span><div><b>${esc(tt('jobStatus')[live.status])}${live.eta ? ` · ${live.eta} ${esc(tt('min'))}` : ''}</b><small>${esc(live.problem)}</small></div>${ic('chev', 20)}</button>`;
      $('#live [data-job]').onclick = () => { location.hash = '#/job/' + live.id; };
    }
  }

  function bindProfileForms(u) {
    const pf = $('#pf');
    if (pf) pf.onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target; const body = { name: f.name.value };
      if (f.radiusKm) body.radiusKm = parseInt(f.radiusKm.value, 10);
      if (f.gstin) body.gstin = f.gstin.value;
      if (f.upi) body.upi = f.upi.value;
      const r = await api('/api/me', body); toast(r.ok ? tt('saved') : errText(r)); if (r.ok) P.user = r.data;
    };
    const vf = $('#vf');
    if (vf) {
      const saveVeh = async (veh) => {
        const r = await api('/api/me', { vehicles: [...u.vehicles, veh] });
        if (r.ok) { P.user = r.data; renderMe(); toast(tt('saved')); } else toast(errText(r));
      };
      vf.onsubmit = async (e) => {
        e.preventDefault(); const f = e.target;
        const year = parseInt(f.year.value, 10);
        await saveVeh({ model: f.model.value, reg: f.reg.value, year: year || null, fuel: f.fuel.value || null });
      };
      // Photo-based registration: send 1-3 photos to AI, prefill the editable form with what it finds.
      const vFile = $('#vFile');
      $('#vPhoto').onclick = () => vFile.click();
      vFile.onchange = async () => {
        const files = [...vFile.files].slice(0, 3); vFile.value = '';
        if (!files.length) return;
        const msg = $('#vMsg'); msg.hidden = false; msg.className = 'muted small'; msg.textContent = tt('identifying');
        const images = await Promise.all(files.map((f) => new Promise((res) => { const rd = new FileReader(); rd.onload = () => res(rd.result); rd.readAsDataURL(f); })));
        const r = await api('/api/vehicles/identify', { images });
        const s = r.ok && r.data.identified && r.data.suggestion;
        if (s) {
          // Prefill the confirm form; the person always reviews before saving.
          vf.model.value = s.model || ''; if (s.year) vf.year.value = s.year; if (s.fuel) vf.fuel.value = s.fuel;
          msg.className = 'ok-line'; msg.textContent = `${s.model}${s.year ? ' ' + s.year : ''}${s.color ? ' · ' + s.color : ''}${r.data.reason === 'unconfigured' ? '' : ` (${Math.round((s.confidence || 0) * 100)}%)`}`;
        } else {
          msg.className = 'warn-line'; msg.textContent = tt('cantIdentify');
        }
      };
      $$('[data-del]').forEach((b) => { b.onclick = async () => { const r = await api('/api/me', { vehicles: u.vehicles.filter((v, i) => i !== Number(b.dataset.del)) }); if (r.ok) { P.user = r.data; renderMe(); } }; });
    }
    const del = $('#delAcct');
    if (del) del.onclick = async () => {
      if (!window.confirm(tt('deleteConfirm'))) return;
      const r = await api('/api/me/delete', { confirm: 'DELETE' });
      if (!r.ok) return toast(errText(r));
      Presence.end(); Track.stop(); P.user = null; const dot = $('#acctDot'); if (dot) dot.hidden = true;
      toast(tt('deleted')); location.hash = '';
    };
    const lo = $('#logout');
    if (lo) lo.onclick = async () => { if (!(await signOut())) return; location.hash = ''; };
  }
  const statusChip = (kind, s) => `<span class="chip-status s-${esc(s)}">${esc((tt(kind)[s]) || s)}</span>`;
  const jobRow = (j) => `<button class="row-card" data-job="${esc(j.id)}" type="button"><span class="ri">${ic('wrench', 18)}</span><div><b>${esc(j.problem)}</b><small>${esc(j.id)} · ${esc(ago(j.createdAt))}</small></div>${statusChip('jobStatus', j.status)}</button>`;

  // ------------------------------------------------------------ call a mechanic ----
  async function renderHelp() {
    const u = await guard(['customer', 'mechanic', 'shop'], '#/help');
    if (!u) return;
    const mine = await api('/api/jobs/mine');
    const active = mine.ok && mine.data.find((j) => j.you === 'customer' && !['completed', 'cancelled'].includes(j.status));
    if (active) { location.hash = '#/job/' + active.id; return; }
    const h = P.pendingHelp || {};
    const myVeh = u.vehicles || [];
    const vehOpts = myVeh.map(vehLabel);
    // With registered vehicles, offer a picker (they flow to the mechanic enriched with year/reg);
    // otherwise fall back to free text over the fleet list.
    const vehField = myVeh.length
      ? `<label class="field"><span>${esc(tt('vehicle'))}</span><select name="vehPick" id="vehPick">${vehOpts.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}<option value="">${esc(tt('otherVehicle'))}</option></select><input name="vehicle" maxlength="60" placeholder="${esc(tt('model'))}" hidden></label>`
      : `<label class="field"><span>${esc(tt('vehicle'))}</span><input name="vehicle" maxlength="60" list="vlist2" value="${esc(h.vehicle || '')}"><datalist id="vlist2">${A.S.cfg.vehicles.map((v) => `<option value="${esc(v.name)}">`).join('')}</datalist></label>`;
    const root = page(`<div class="track"><div class="map-box tall" id="hMap"></div>
      <div class="sheet-card">
        <h1>${esc(tt('helpTitle'))}</h1>
        <div class="loc-line" id="locLine"><span class="pulse"></span><span>${esc(tt('findingLoc'))}</span></div>
        <div id="nearList">${skeleton(2)}</div>
        <form class="form" id="hf">
          <label class="field"><span class="lbl-row">${esc(tt('problem'))}<button type="button" class="mic-btn" id="probMic">${ic('mic', 15)}<span>${esc(tt('speakProblem'))}</span></button></span><textarea name="problem" maxlength="300" rows="2" required>${esc(h.problem || '')}</textarea></label>
          ${vehField}
          ${h.estimate ? `<p class="est-line">${esc(tt('estimate'))}: <b>${money(h.estimate.min)} – ${money(h.estimate.max)}</b></p>` : ''}
          <button class="btn big red" type="submit" id="reqBtn" disabled>${ic('wrench', 20)}${esc(tt('request'))}</button>
          <p class="muted small">${esc(tt('shareConsent'))}</p>
        </form>
      </div></div>`);
    // Location gates the submit (the server requires it), so a failure must offer a retry
    // instead of leaving a permanently disabled button with no way out.
    async function initLoc() {
      const l = await getLoc();
      if (P.page !== '#/help') return;
      if (!l) {
        $('#locLine').innerHTML = `${ic('pin', 18)}<span>${esc(tt('geoFail'))}</span>`;
        const retry = el(`<button class="btn small" type="button">${ic('pin', 16)}${esc(tt('retry'))}</button>`);
        retry.onclick = () => initLoc();
        $('#locLine').appendChild(retry);
        $('#nearList').innerHTML = '';
        drawMap($('#hMap'), {});
        return;
      }
      $('#locLine').innerHTML = `${ic('pin', 18)}<span>${esc(tt('locFound', Math.round(l.acc || 0)))}</span>`;
      $('#reqBtn').disabled = false;
      const n = await api(`/api/mechanics/nearby?lat=${l.lat}&lng=${l.lng}`);
      const nearest = n.ok && n.data.mechanics[0];
      drawMap($('#hMap'), { me: l, other: nearest ? nearest.approx : null, otherLabel: nearest ? nearest.name : '', km: nearest && nearest.km, eta: nearest && nearest.eta, otherEmoji: nearest ? '🔧' : null });
      if (n.ok) {
        $('#nearList').innerHTML = n.data.count
          ? `<p class="ok-line">${esc(tt('nearby', n.data.count))}</p><div class="mech-strip">${n.data.mechanics.slice(0, 4).map((m) => `<div class="mech-chip">${avatar(m)}<div><b>${esc(m.name.split(' ')[0])}</b><small>${esc(m.km)} km · ${esc(m.eta)} ${esc(tt('min'))}</small>${m.rating ? `<small class="r">★ ${m.rating}</small>` : ''}</div></div>`).join('')}</div>`
          : `<p class="warn-line">${esc(tt('noneNearby'))}</p>`;
      }
    }
    // Wire the picker: "Other vehicle…" reveals a free-text field; a pending-help vehicle that is not
    // one of the registered ones lands there pre-filled (e.g. from the voice flow).
    const pick = $('#vehPick');
    if (pick) {
      const other = $('input[name="vehicle"]');
      const sync = () => { other.hidden = pick.value !== ''; };
      if (h.vehicle && !vehOpts.some((v) => v.toLowerCase() === h.vehicle.toLowerCase())) {
        pick.value = ''; other.value = h.vehicle; other.hidden = false;
      }
      pick.onchange = sync;
    }
    // Speak the problem: record an utterance, drop the transcript in the box, then let the LLM
    // clean it into one clear line. Any failure (mic, network, model) keeps the text as-is.
    const micBtn = $('#probMic');
    const probBox = $('textarea[name="problem"]');
    const polishProblem = async () => {
      const txt = probBox.value.trim();
      if (txt.length < 3) return;
      const lbl = $('#probMic span');
      if (lbl) lbl.textContent = tt('polishing');
      const r = await api('/api/polish-problem', { text: txt, lang: A.S.lang });
      if (lbl) lbl.textContent = tt('speakProblem');
      if (r.ok && r.data && typeof r.data.text === 'string') probBox.value = r.data.text;
    };
    if (micBtn) micBtn.onclick = async () => {
      micBtn.disabled = true;
      const r = await A.Voice.listen(A.S.lang);
      if (r && r.text) { probBox.value = r.text; await polishProblem(); }
      else toast(tt('micFail'));
      micBtn.disabled = false;
    };
    await initLoc();
    const send = async () => {
      const f = $('#hf'); const loc = P.lastLoc || (await getLoc());
      if (!loc) return;
      const btn = $('#reqBtn'); btn.disabled = true;
      const pk = $('#vehPick');
      const veh = pk ? (pk.value || f.vehicle.value) : f.vehicle.value;
      const r = await api('/api/jobs', { problem: f.problem.value, vehicle: veh, symptomId: h.symptomId, light: h.light, estimate: h.estimate, loc });
      if (r.status === 409 && r.data.jobId) { location.hash = '#/job/' + r.data.jobId; return; }
      btn.disabled = false;
      if (!r.ok) return toast(errText(r));
      P.pendingHelp = null;
      location.hash = '#/job/' + r.data.id;
    };
    $('#hf').onsubmit = (e) => { e.preventDefault(); send(); };
  }

  // ------------------------------------------------- nearby garages & shops ----
  // Directory browse for customers: approved garages (mechanics) and parts shops with a
  // location near you, on a map and as a list. Mechanic positions stay coarse by design.
  async function renderGarages() {
    const u = await guard(null, '#/garages');
    if (!u) return;
    const root = page(`<div class="page-head">${backBtn()}<h1>${esc(tt('garagesTitle'))}</h1></div>
      <div class="map-box tall" id="gMap"></div>
      <p class="muted small" id="gNote">${esc(tt('findingLoc'))}</p>
      <div id="gList">${skeleton(2)}</div>`);
    const l = await getLoc();
    if (P.page !== '#/garages') return;
    if (!l) {
      $('#gNote').textContent = tt('geoFail');
      $('#gList').innerHTML = '';
      drawMap($('#gMap'), {});
      return;
    }
    const r = await api(`/api/garages/nearby?lat=${l.lat}&lng=${l.lng}`);
    if (P.page !== '#/garages') return;
    if (!r.ok) { $('#gNote').textContent = errText(r); $('#gList').innerHTML = ''; drawMap($('#gMap'), { me: l }); return; }
    const list = r.data.garages;
    const pins = list.map((g, i) => ({ k: 'pin' + i, pos: g.loc, label: g.name, color: g.type === 'shop' ? '#6d28d9' : '#a04b00', emoji: g.type === 'shop' ? '🏪' : '🔧' }));
    drawMap($('#gMap'), { me: l, pins });
    $('#gNote').textContent = list.length ? tt('garagesFound', list.length) : tt('noneGarages');
    $('#gList').innerHTML = list.length
      ? `<div class="stack">${list.map((g, i) => `<div class="row-card garage-card" data-g="${i}"><span class="ri">${ic(g.type === 'shop' ? 'box' : 'wrench', 18)}</span><div><b>${esc(g.name)}</b><small>${esc(tt(g.type === 'shop' ? 'gShop' : 'gGarage'))} · ${esc(tt('kmOnly', g.km))}${g.online ? ' · ' + esc(tt('onlineNow')) : ''}${g.rating ? ` · ${A.STAR}${g.rating}` : ''}</small></div><a class="btn-icon garage-map-link" target="${gmTarget()}" rel="noopener" href="${gmLink(g.loc)}">${ic('pin', 18)}${esc(tt('openMaps'))}</a></div>`).join('')}</div>`
      : '';
    // Tapping a row centres the map on that garage or shop.
    $$('[data-g]', root).forEach((row) => {
      row.onclick = () => { const box = $('#gMap'); const g = list[Number(row.dataset.g)]; if (box && box._m && g) box._m.panTo(g.loc); };
    });
  }

  // ---------------------------------------------------------------- job page ----
  const JOB_STEPS = ['requested', 'accepted', 'en_route', 'arrived', 'working', 'billed', 'completed'];

  async function renderJob(id) {
    const u = await guard(null, '#/job/' + id);
    if (!u) return;
    page(skeleton(4));
    let j = (await api('/api/jobs/' + encodeURIComponent(id))).data;
    if (!j || j.error) { page(`<p class="card">${esc(errText({ data: j }))}</p>`); return; }
    const root = page(`<div class="track"><div class="map-box tall" id="jMap"></div>
      <div class="sheet-card" id="jSheet">
        <div class="js-top"><div><small class="muted" id="jId"></small><h1 id="jStatus"></h1></div><div class="eta" id="jEta"></div></div>
        <ol class="steps7" id="jSteps">${JOB_STEPS.map((s) => `<li data-s="${s}"><i></i><span>${esc(tt('step')[s])}</span></li>`).join('')}</ol>
        <div id="jPeople"></div><div id="jActions" class="stack"></div>
      </div></div>
      <div id="jPay" class="stack"></div><div id="jRate"></div>
      <section class="card"><h3>${esc(tt('timeline'))}</h3><ol class="tl" id="jTl"></ol><p class="muted small" id="jProb"></p></section>`);
    let lastStatus = null; let lastPayKey = '';
    const paint = async (job) => {
      j = job;
      $('#jStatus').textContent = tt('jobStatus')[j.status] || j.status;
      $('#jId').textContent = `${j.id} · ${j.vehicle || ''}`;
      $('#jProb').textContent = j.problem;
      $('#jEta').innerHTML = j.eta && ['accepted', 'en_route'].includes(j.status) ? `<small>${esc(tt('arriving'))}</small><b>${j.eta}</b><small>${esc(tt('min'))}</small>` : (j.km != null && j.status === 'requested' ? '' : '');
      $('#jSheet').dataset.status = j.status;
      const idx = JOB_STEPS.indexOf(j.status);
      $$('#jSteps li').forEach((li, i) => { li.className = j.status === 'cancelled' ? 'x' : i < idx ? 'done' : i === idx ? 'now' : ''; });
      $('#jTl').innerHTML = (j.timeline || []).map((x) => `<li><b>${esc(tt('step')[x.s] || tt('jobStatus')[x.s] || x.s)}</b><small>${esc(new Date(x.at).toLocaleTimeString(A.S.lang === 'hi' ? 'hi-IN' : 'en-IN', { hour: '2-digit', minute: '2-digit' }))}</small></li>`).join('');
      const meIsMech = j.you === 'mechanic' || j.you === 'candidate';
      const meLoc = meIsMech ? (j.mechanicLoc || P.lastLoc) : j.customerLoc;
      const other = meIsMech ? j.customerLoc : j.mechanicLoc;
      drawMap($('#jMap'), { me: meLoc, other, otherLabel: meIsMech ? (j.customer && j.customer.name) : (j.mechanic && j.mechanic.name), km: j.km, eta: j.eta, trail: j.trail, meEmoji: meIsMech ? '🔧' : '🏠', otherEmoji: meIsMech ? '🏠' : '🛵' });
      const peer = meIsMech ? j.customer : j.mechanic;
      $('#jPeople').innerHTML = peer ? `<div class="person-row">${avatar(peer, 'lg')}<div class="pr-main"><b>${esc(peer.name)}</b> ${tierBadge(peer)} ${peer.verified && peer.role !== 'customer' ? `<span class="badge ok">${ic('check', 12)}${esc(tt('verified'))}</span>` : ''}<div>${stars(peer.rating, peer.ratingCount)}</div></div>
          ${peer.phone ? `<a class="round-btn" href="tel:+91${esc(peer.phone)}" aria-label="${esc(tt('call'))}">${ic('phone', 20)}</a>` : ''}${j.directions ? `<a class="round-btn blue" target="_blank" rel="noopener" href="${esc(j.directions)}" aria-label="${esc(tt('navigate'))}">${ic('pin', 20)}</a>` : ''}</div>`
        : (j.status === 'requested' ? `<div class="waiting"><span class="radar"></span><p>${esc(tt('waiting'))}</p></div>` : '');
      if (lastStatus !== j.status) { lastStatus = j.status; actions(); }
      const payKey = [j.status, j.paidAmount, j.bill && j.bill.total].join('|');
      if (payKey !== lastPayKey) { lastPayKey = payKey; await payments(); }
      rate();
      const live = ['accepted', 'en_route', 'arrived', 'working', 'billed', 'requested'].includes(j.status) && (j.you === 'customer' || j.you === 'mechanic');
      if (live) Track.start(`/api/jobs/${j.id}/location`, paint); else Track.stop();
    };
    const step = async (status) => { const r = await api(`/api/jobs/${j.id}/status`, { status }); if (r.ok) paint(r.data); else toast(errText(r)); };
    const actions = () => {
      const box = $('#jActions'); box.innerHTML = '';
      const add = (label, fn, cls, icon) => { const b = el(`<button class="btn ${cls || ''}" type="button">${icon ? ic(icon, 20) : ''}${esc(label)}</button>`); b.onclick = fn; box.appendChild(b); };
      if (j.you === 'candidate' && j.status === 'requested') add(tt('accept'), async (e) => {
        const b = e.currentTarget;
        if (b.disabled) return;
        b.disabled = true;
        try {
          const r = await api(`/api/jobs/${j.id}/accept`, {});
          if (r.ok) await paint(r.data); else toast(errText(r));
        } finally { b.disabled = false; }
      }, 'big', 'check');
      if (j.you === 'mechanic') {
        if (j.status === 'accepted') add(tt('startDrive'), () => step('en_route'), 'big', 'truck');
        if (j.status === 'en_route') add(tt('arrivedBtn'), () => step('arrived'), 'big', 'pin');
        if (j.status === 'arrived') add(tt('startWork'), () => step('working'), 'big', 'wrench');
        if (['arrived', 'working'].includes(j.status)) box.appendChild(billForm());
        if (['accepted', 'en_route', 'arrived'].includes(j.status)) add(tt('release'), () => step('released'), 'ghost small');
        if (['accepted', 'en_route', 'arrived', 'working', 'billed'].includes(j.status)) add(A.t('aiAsk'), () => { location.hash = '#/ai/' + j.id; }, 'ghost', 'bolt');
      }
      if (j.you === 'customer' && ['requested', 'accepted', 'en_route'].includes(j.status)) add(tt('cancelJob'), () => { if (!window.confirm(tt('cancelJobAsk'))) return; step('cancelled'); }, 'ghost small');
    };
    const billForm = () => {
      const f = el(`<form class="card form bill-form"><h3>${esc(tt('billTitle'))}</h3><div class="bill-lines"></div>
        <button class="link-btn" type="button" data-add>+ ${esc(tt('addItem'))}</button>
        <label class="field"><span>${esc(tt('labour'))}</span><input name="labour" type="number" inputmode="numeric" min="0" value="${j.estimate ? Math.round(j.estimate.min * 0.4 / 50) * 50 : 0}"></label>
        <div class="bill-total"><span>${esc(tt('total'))}</span><b data-total>₹0</b></div>
        <button class="btn" type="submit">${esc(tt('makeBill'))}</button></form>`);
      const lines = $('.bill-lines', f);
      const syncDels = () => { const n = $$('.bill-line', f).length; $$('[data-del]', f).forEach((b) => { b.style.visibility = n > 1 ? '' : 'hidden'; }); };
      const addLine = () => {
        const line = el(`<div class="bill-line"><input name="label" placeholder="${esc(tt('item'))}" maxlength="80"><input name="qty" type="number" min="1" value="1" aria-label="${esc(tt('qty'))}"><input name="price" type="number" min="0" placeholder="${esc(tt('price'))}" aria-label="${esc(tt('price'))}"><button type="button" class="line-del" data-del aria-label="${esc(tt('removeLine'))}" title="${esc(tt('removeLine'))}">×</button></div>`);
        $('[data-del]', line).onclick = () => { line.remove(); syncDels(); sum(); };
        lines.appendChild(line);
        syncDels();
      };
      const sum = () => {
        let tot = parseInt(f.labour.value, 10) || 0;
        $$('.bill-line', f).forEach((l) => { tot += (parseInt($('[name=qty]', l).value, 10) || 0) * (parseInt($('[name=price]', l).value, 10) || 0); });
        $('[data-total]', f).textContent = money(tot);
      };
      addLine(); $('[data-add]', f).onclick = addLine; f.oninput = sum; sum();
      f.onsubmit = async (e) => {
        e.preventDefault();
        const items = $$('.bill-line', f).map((l) => ({ label: $('[name=label]', l).value.trim(), qty: parseInt($('[name=qty]', l).value, 10), price: parseInt($('[name=price]', l).value, 10) }))
          .filter((x) => x.label && x.price >= 0 && !Number.isNaN(x.price));
        const r = await api(`/api/jobs/${j.id}/bill`, { items, labour: parseInt(f.labour.value, 10) || 0 });
        if (r.ok) paint(r.data); else toast(errText(r));
      };
      return f;
    };
    const payments = async () => {
      const box = $('#jPay'); box.innerHTML = '';
      if (!j.bill) return;
      box.appendChild(el(`<div class="card bill receiptish"><div class="bill-head"><h3>${esc(tt('billTitle2'))}</h3>${j.due > 0 ? statusChip('jobStatus', 'billed') : `<span class="chip-status s-completed">${esc(tt('paid'))}</span>`}</div>
        <ul class="plain">${j.bill.items.map((it) => `<li><span>${esc(it.label)} × ${it.qty}</span><b>${money(it.qty * it.price)}</b></li>`).join('')}<li><span>${esc(tt('labour'))}</span><b>${money(j.bill.labour)}</b></li></ul>
        <div class="bill-total big"><span>${esc(tt('total'))}</span><b>${money(j.bill.total)}</b></div>
        ${j.fee && j.you === 'mechanic' ? `<p class="muted small">${esc(tt('feeLine', j.fee.pct, j.fee.amount))}${j.fee.reasons.some((x) => x.key === 'own_customer') ? ' · ' + esc(tt('feeOwnCustomer')) : ''}</p>` : ''}
        ${j.warrantyUntil ? `<p class="ok-line">${esc(tt('warrantyUntil', new Date(j.warrantyUntil).toLocaleDateString(A.S.lang === 'hi' ? 'hi-IN' : 'en-IN')))}</p>` : ''}
        <div class="bill-total"><span>${esc(tt('paid'))} ${money(j.paidAmount)}</span><b class="${j.due > 0 ? 'due' : ''}">${esc(tt('due'))} ${money(j.due)}</b></div></div>`));
      if (j.due > 0 && j.you === 'customer') {
        if (j.online) { const b = el(`<button class="btn big" type="button">${ic('bolt', 20)}${esc(tt('payOnline'))}</button>`); b.onclick = () => payOnline('job', j.id, refresh); box.appendChild(b); } else box.appendChild(el(`<p class="muted small">${esc(tt('onlineOff'))}</p>`));
        if (j.payUpi) box.appendChild(upiForm('job', j.id, j.payUpi, refresh));
        if (creditOn(j.due)) { const e = el(`<button class="btn ghost big" type="button">${ic('clock', 20)}${esc(tt('emiBtn'))}</button>`); e.onclick = () => creditSheet('job', j.id, refresh); box.appendChild(e); }
        box.appendChild(el(`<p class="muted small">${esc(tt('payCashNote'))}</p>`));
      }
      if (j.due > 0 && j.you === 'mechanic') box.appendChild(offlineForm('job', j.id, j.due, refresh));
      const pays = await api('/api/payments');
      (pays.ok ? pays.data.filter((p) => p.contextId === j.id) : []).forEach((p) => {
        const row = el(`<div class="row-card static"><span class="ri">${ic(p.method === 'razorpay' ? 'bolt' : 'check', 18)}</span><div><b>${money(p.amount)}</b> · ${esc(tt('methods')[p.method] || p.method)}<small>${esc(ago(p.createdAt))}${p.reference ? ' · ' + esc(p.reference) : ''}</small></div>${statusChip('payStatus', p.status)}</div>`);
        if (p.status === 'recorded' && j.you === 'customer' && !(p.disputeUntil && Date.parse(p.disputeUntil) < Date.now())) {
          const c = el(`<div class="btn-row"><button class="btn small" type="button">${esc(tt('confirm'))}</button><button class="btn small ghost" type="button">${esc(tt('dispute'))}</button></div>`);
          $$('button', c)[0].onclick = async () => { const x = await api(`/api/payments/${p.id}/confirm`, {}); if (!x.ok) toast(errText(x)); lastPayKey = null; refresh(); };
          $$('button', c)[1].onclick = async () => { const x = await api(`/api/payments/${p.id}/dispute`, { note: 'customer disputes' }); if (!x.ok) toast(errText(x)); lastPayKey = null; refresh(); };
          row.appendChild(c);
        }
        box.appendChild(row);
      });
    };
    const rate = () => {
      const box = $('#jRate');
      if (j.status !== 'completed' || box.dataset.done) return;
      const peer = j.you === 'customer' ? j.mechanic : j.you === 'mechanic' ? j.customer : null;
      if (!peer) return;
      box.dataset.done = '1';
      box.appendChild(j.rated.includes(peer.id) ? el(`<p class="card muted">${esc(tt('rated'))}</p>`) : ratingForm('job', j.id, peer));
    };
    const refresh = async () => { const r = await api('/api/jobs/' + j.id); if (r.ok) paint(r.data); };
    await paint(j);
    every(3000, () => { if (!['completed', 'cancelled'].includes(j.status)) refresh(); });
  }

  // ---------------------------------------------------------------- mechanic ----
  async function renderWork() {
    const u = await guard(['mechanic'], '#/work');
    if (!u) return;
    const root = page(`<div class="greet">${avatar(u, 'lg')}<div><h1>${esc(tt('hello', u.name.split(' ')[0]))}</h1><p class="muted">${esc(tt('pMech'))}${u.rating ? ' · ' + stars(u.rating, u.ratingCount) : ''}</p></div></div>
      ${u.approved ? '' : `<p class="banner">${esc(tt('notApproved'))}</p>`}
      <div class="hero-card" id="onCard"><div><small id="onSub"></small><b id="onTxt"></b></div><button class="switch" id="onBtn" type="button" role="switch"><span></span></button></div>
      <div class="hero-card" id="bdCard"><div><small id="bdSub">${esc(tt('onDutySub'))}</small><b id="bdTxt">${esc(tt('onDuty'))}</b></div><button class="switch" id="bdBtn" type="button" role="switch" aria-label="${esc(tt('onDuty'))}"><span></span></button></div>
      <div class="kpis">${kpi(tt('todayEarn'), '<span id="earnToday">—</span>')}${kpi(tt('earnings'), '<span id="earn">—</span>')}${kpi(tt('todayJobs'), '<span id="jobsToday">—</span>')}</div>
      <div id="active"></div>
      <section><div class="sec-head"><h2>${esc(tt('requests'))}</h2><span class="live-dot" id="nearLive"></span></div><div class="list" id="near">${skeleton(2)}</div></section>
      <details class="card more" id="walkIn"><summary>${esc(tt('addCustomer'))}</summary><div><p class="muted small" id="custHint"></p>
        <form class="form" id="cf"><label class="field"><span>${esc(tt('custName'))}</span><input name="name" maxlength="60" required></label>
        <label class="field"><span>${esc(tt('custPhone'))}</span><input name="phone" inputmode="numeric" maxlength="10" pattern="[0-9]{10}" required></label>
        <label class="field"><span>${esc(tt('custVeh'))}</span><input name="vehicle" maxlength="60"></label>
        <label class="field"><span>${esc(tt('jobProblem'))}</span><input name="problem" maxlength="200" required></label>
        <button class="btn" type="submit">${esc(tt('addBtn'))}</button></form></div></details>
      <button class="btn ghost" id="voiceLog" type="button">${ic('speaker', 18)}${esc(tt('voiceLog'))}</button>
      <button class="btn ghost" id="aiAskWork" type="button">${ic('bolt', 18)}${esc(A.t('aiAsk'))}</button>
      <details class="card more"><summary>${esc(tt('profile'))}</summary><form class="form" id="pf"><label class="field"><span>${esc(tt('yourName'))}</span><input name="name" value="${esc(u.name)}" maxlength="60"></label><label class="field"><span>${esc(tt('radius'))}</span><input name="radiusKm" type="number" min="1" max="10000" value="${u.radiusKm}"></label><label class="field"><span>${esc(tt('upiId'))}</span><input name="upi" value="${esc(u.upi || '')}" maxlength="60" placeholder="name@upi" autocapitalize="none"></label><button class="btn" type="submit">${esc(tt('save'))}</button></form>
        <div class="btn-row"><button class="btn ghost small" id="logout" type="button">${esc(tt('logout'))}</button><button class="link-btn danger" id="delAcct" type="button">${esc(tt('deleteAccount'))}</button></div></details>`);
    bindProfileForms(u);
    let me = u;
    const paintOnline = () => {
      $('#onTxt').textContent = me.online ? tt('online') : tt('offline');
      $('#onSub').textContent = me.online ? tt('onlineSub') : tt('offlineSub');
      $('#onBtn').setAttribute('aria-checked', String(!!me.online));
      $('#onBtn').classList.toggle('on', !!me.online);
      $('#onCard').classList.toggle('on', !!me.online);
      $('#nearLive').hidden = !me.online;
    };
    paintOnline();
    $('#onBtn').onclick = async () => {
      const want = !me.online;
      const l = want ? await getLoc() : null;
      if (want && !l) return;
      const r = await api('/api/mechanic/status', { online: want, ...(l || {}) });
      if (r.ok) { me = r.data; P.user = r.data; paintOnline(); loadLists(); if (me.online) Presence.start(); else Presence.end(); } else toast(errText(r));
    };
    // On-duty beacon: while on, ping live location every 30 s so nearby customers see fresh
    // positions and SOS/radius alerts keep flowing.
    const paintBeacon = (openJobs) => {
      const on = !!P.beacon;
      $('#bdTxt').textContent = on ? tt('openNear', openJobs || 0) : tt('onDuty');
      $('#bdBtn').setAttribute('aria-checked', String(on));
      $('#bdBtn').classList.toggle('on', on);
      $('#bdCard').classList.toggle('on', on);
    };
    const beaconPing = async () => {
      const l = await getLoc(); if (!l) return null;
      const r = await api('/api/mechanic/beacon', l);
      if (r.ok) paintBeacon(r.data.openJobs);
      return r.ok ? r.data : null;
    };
    paintBeacon(0);
    $('#bdBtn').onclick = async () => {
      if (P.beacon) { P.beacon = false; paintBeacon(0); return; }
      const r = await beaconPing();
      if (!r) return toast(tt('geoFail'));
      P.beacon = true; paintBeacon(r.openJobs);
    };
    every(30000, async () => { if (P.beacon) await beaconPing(); });
    $('#walkIn').ontoggle = async (e) => {
      if (!e.target.open || $('#custHint').textContent) return;
      const x = await api('/api/rewards'); if (x.ok) $('#custHint').textContent = tt('custHint', x.data.incentives.own, x.data.incentives.onboardBonus);
    };
    const cf = $('#cf');
    if (cf) cf.onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      const loc = P.lastLoc || (await getLoc());
      const a = await api('/api/mechanic/customers', { name: f.name.value, phone: f.phone.value, vehicle: f.vehicle.value });
      if (!a.ok) return toast(errText(a));
      if (a.data.existing && !a.data.mine) toast(tt('existingCust'));
      const j = await api('/api/jobs/direct', { customerPhone: f.phone.value, customerName: f.name.value, problem: f.problem.value, vehicle: f.vehicle.value, loc });
      if (!j.ok) return toast(errText(j));
      toast(tt('walkInDone')); location.hash = '#/job/' + j.data.id;
    };

    $('#voiceLog').onclick = () => { history.replaceState(null, '', location.pathname); A.mechanicFlow(); };
    $('#aiAskWork').onclick = () => { location.hash = '#/ai'; };
    const accepting = new Set();
    const loadLists = async () => {
      const mine = await api('/api/jobs/mine');
      if (!$('#near')) return;
      if (mine.ok) {
        const act = mine.data.filter((j) => j.you === 'mechanic' && !['completed', 'cancelled'].includes(j.status));
        $('#active').innerHTML = act.map((j) => `<button class="live-card" data-job="${esc(j.id)}" type="button"><span class="pulse"></span><div><b>${esc(tt('continueJob'))} · ${esc(tt('jobStatus')[j.status])}</b><small>${esc(j.problem)}${j.customer ? ' · ' + esc(j.customer.name) : ''}</small></div>${ic('chev', 20)}</button>`).join('');
        const month = new Date().toISOString().slice(0, 7); const today = new Date().toISOString().slice(0, 10);
        const done = mine.data.filter((j) => j.you === 'mechanic' && j.status === 'completed');
        const at = (j) => ((j.timeline || []).find((t) => t.s === 'completed') || {}).at || j.createdAt;
        $('#earn').textContent = compact(done.filter((j) => at(j).startsWith(month)).reduce((a, j) => a + (j.bill ? j.bill.total : 0), 0));
        $('#earnToday').textContent = money(done.filter((j) => at(j).startsWith(today)).reduce((a, j) => a + (j.bill ? j.bill.total : 0), 0));
        $('#jobsToday').textContent = String(done.filter((j) => at(j).startsWith(today)).length);
      }
      if (me.online && me.approved) {
        const here = P.lastLoc || me.loc;
        const near = await api(`/api/jobs/nearby${here ? `?lat=${here.lat}&lng=${here.lng}` : ''}`);
        $('#near').innerHTML = near.ok && near.data.length
          ? near.data.map((j) => `<div class="req-card l-${esc(j.light || 'amber')}"><div class="rq-top"><b>${esc(j.problem)}</b><span class="dist">${esc(j.km)} km</span></div>
              <small>${esc(j.vehicle || '')} · ${esc(ago(j.createdAt))} · ${esc(tt('away', j.km, j.eta))}</small>
              ${j.estimate ? `<div class="rq-est">${esc(tt('estimate'))}: <b>${money(j.estimate.min)} – ${money(j.estimate.max)}</b></div>` : ''}
              <div class="btn-row"><button class="btn small" data-accept="${esc(j.id)}" type="button">${ic('check', 16)}${esc(tt('accept'))}</button><button class="btn small ghost" data-job="${esc(j.id)}" type="button">${esc(tt('view'))}</button></div></div>`).join('')
          : `<p class="empty">${ic('pin', 26)}<span>${esc(tt('noRequests'))}</span></p>`;
      } else $('#near').innerHTML = `<p class="empty">${ic('bolt', 26)}<span>${esc(me.approved ? tt('goOnline') : tt('notApproved'))}</span></p>`;
      $$('[data-job]', root).forEach((b) => { b.onclick = () => { location.hash = '#/job/' + b.dataset.job; }; });
      $$('[data-accept]', root).forEach((b) => {
        b.disabled = accepting.has(b.dataset.accept);
        b.onclick = async () => {
          const id = b.dataset.accept;
          if (accepting.has(id)) return;
          accepting.add(id); b.disabled = true;
          try {
            const r = await api(`/api/jobs/${id}/accept`, {});
            if (r.ok) location.hash = '#/job/' + id;
            else toast(errText(r));
          } finally {
            accepting.delete(id); b.disabled = false;
            if (location.hash === '#/work') await loadLists();
          }
        };
      });
    };
    await loadLists();
    every(6000, loadLists);
    every(60000, async () => { if (me.online) { const l = await getLoc(); if (l) { const r = await api('/api/mechanic/status', { online: true, ...l }); if (r.ok) me = r.data; } } });
  }

  // ---------------------------------------------------- vehicle service book ----
  async function renderGarage() {
    const u = await guard(['customer'], '#/garage');
    if (!u) return;
    page(`<div class="page-head"><h1>${esc(tt('garage'))}</h1></div><p class="muted small">${esc(tt('garageS'))}</p>
      <div class="kpis" id="gKpis">${skeleton(2)}</div>
      <section><h2>${esc(tt('upNext'))}</h2><div id="gUp">${skeleton(1)}</div></section>
      <section><h2>${esc(tt('vehicles'))}</h2><div class="stack" id="gVeh">${skeleton(2)}</div></section>
      <section><h2>${esc(tt('recent'))}</h2><div id="gHist">${skeleton(3)}</div></section>`);
    const [g, f] = await Promise.all([api('/api/garage'), api('/api/fleet')]);
    if (!$('#gKpis')) return;
    if (!g.ok) { $('#gKpis').innerHTML = ''; $('#gUp').innerHTML = `<p class="empty">${esc(errText(g))}</p>`; return; }
    const t = f.ok ? f.data.totals : null;
    $('#gKpis').innerHTML = t
      ? `${kpi(tt('spendAll'), esc(compact(t.spend)))}${kpi(tt('thisMonth'), esc(compact(t.thisMonth)))}${kpi(tt('repairs'), String(t.repairs))}${kpi(tt('partsCount'), String(t.parts))}`
      : '';
    const up = g.data.upNext || [];
    $('#gUp').innerHTML = up.length
      ? `<div class="list">${up.map((r) => `<div class="row-card static"><span class="ri">${ic('wrench', 18)}</span><div><b>${esc(r.vehicle || '—')}</b><small>${esc(tt('upNext'))}: ${esc(r.due)}</small></div></div>`).join('')}</div>`
      : `<p class="empty">${ic('check', 26)}<span>${esc(tt('noService'))}</span></p>`;
    const veh = g.data.vehicles || [];
    $('#gVeh').innerHTML = veh.length
      ? veh.map((v) => `<div class="card"><div class="person-row"><span class="ri">${ic('truck', 20)}</span><div class="pr-main"><b>${esc(v.model || '—')}</b><small>${esc(v.reg || '')}${v.reg ? ' · ' : ''}${esc(tt('spendAll'))} ${money(v.spend || 0)} · ${v.services} ${esc(tt('repairs'))}${v.lastAt ? ' · ' + esc(tt('lastService')) + ' ' + esc(ago(v.lastAt)) : ''}</small></div></div>
        ${(v.history || []).length ? `<ul class="plain cart-lines">${v.history.slice(0, 5).map((x) => `<li><span>${esc(x.kind === 'part' ? A.titleCase(x.title) : x.title)}</span><b>${money(x.amount || 0)}</b><small class="muted">${esc(ago(x.at))}</small></li>`).join('')}</ul>` : ''}</div>`).join('')
      : `<p class="empty">${ic('truck', 26)}<span>${esc(tt('noVehRec'))}</span></p>`;
    const hist = g.data.history || [];
    $('#gHist').innerHTML = hist.length
      ? `<div class="list">${hist.slice(0, 12).map((x) => `<div class="row-card static"><span class="ri">${ic(x.kind === 'part' ? 'box' : 'wrench', 18)}</span><div><b>${esc(x.kind === 'part' ? A.titleCase(x.title) : x.title)}</b><small>${x.vehicle ? esc(x.vehicle) + ' · ' : ''}${money(x.amount || 0)} · ${esc(ago(x.at))}</small></div><span class="chip-status ${x.kind === 'part' ? 's-delivered' : 's-completed'}">${x.kind === 'part' ? esc(tt('delivered')) : esc(tt('done'))}</span></div>`).join('')}</div>`
      : `<p class="empty">${ic('truck', 26)}<span>${esc(tt('noService'))}</span></p>`;
  }

  // ------------------------------------------------------------- customer orders ----
  const ORDER_STEPS = ['placed', 'packed', 'out_for_delivery', 'delivered'];
  async function renderOrders() {
    const u = await guard(['customer', 'mechanic', 'shop'], '#/orders');
    if (!u) return;
    page(`<div class="page-head"><h1>${esc(tt('myOrders'))}</h1><button class="btn small" id="newOrder" type="button">${ic('plus', 16)}${esc(tt('orderNew'))}</button></div><div id="olist" class="stack">${skeleton(2)}</div>`);
    $('#newOrder').onclick = () => startPartOrder();
    const load = async () => {
      const r = await api('/api/orders/mine');
      const box = $('#olist'); if (!box) return;
      const mine = r.ok ? r.data.filter((o) => o.customerId === u.id) : [];
      if (!mine.length) { box.innerHTML = `<p class="empty">${ic('box', 28)}<span>${esc(tt('noOrders'))}</span></p>`; return; }
      if (typingIn('#olist form')) return;
      const key = JSON.stringify(mine.map((o) => [o.id, o.status, o.due, o.riderLoc, o.offer && o.offer.shopId, (o.quotes || []).map((q) => q.status), o.rated]));
      if (key === box.dataset.key) return;
      box.dataset.key = key;
      const DONE = ['delivered', 'cancelled', 'no_store'];
      const live = mine.filter((o) => !DONE.includes(o.status));
      const recentUnrated = mine.filter((o) => o.status === 'delivered' && Date.now() - Date.parse(o.deliveredAt || o.createdAt) < 3 * 86400000 && [o.rider, o.shop].some((p) => p && !o.rated.includes(p.id))).slice(0, 2);
      const past = mine.filter((o) => DONE.includes(o.status) && !recentUnrated.includes(o)).slice(0, 15);
      box.innerHTML = '';
      [...live, ...recentUnrated].forEach((o) => box.appendChild(orderCard(o, load)));
      if (past.length) {
        box.appendChild(el(`<h2 class="past-head">${esc(tt('pastOrders'))}</h2>`));
        const list = el('<div class="list"></div>');
        past.forEach((o) => list.appendChild(el(`<div class="row-card static"><span class="ri">${ic('box', 18)}</span><div><b>${esc(A.titleCase(o.part))} × ${o.qty}</b><small>${esc(o.shop ? o.shop.name + ' · ' : '')}${esc(ago(o.createdAt))}${o.total ? ' · ' + money(o.total) : ''}</small></div>${statusChip('orderStatus', o.status)}</div>`)));
        box.appendChild(list);
      }
      countdowns(box);
    };
    await load();
    every(4000, load);
  }

  function orderCard(o, reload) {
    const idx = ORDER_STEPS.indexOf(o.status);
    const c = el(`<div class="card order-card"><div class="oc-head"><span class="ri">${ic('box', 20)}</span><div><b>${esc(A.titleCase(o.part))} × ${o.qty}</b><small>${esc(o.id)}${o.catalogueCode ? ' · ' + esc(o.catalogueCode) : ''} · ${esc(ago(o.createdAt))}</small></div>${statusChip('orderStatus', o.status)}</div>
      ${idx >= 0 ? `<ol class="steps4">${ORDER_STEPS.map((s, i) => `<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}"><i></i><span>${esc(tt('orderStatus')[s])}</span></li>`).join('')}</ol>` : ''}${linesHtml(o)}</div>`);
    if (o.status === 'no_store' && o.problems && o.problems.length) c.appendChild(el(`<div class="warn-line"><p>${esc(tt('cartProblem'))}</p><ul class="plain">${o.problems.map((l) => `<li>${esc(A.titleCase(l.name))} × ${l.qty}</li>`).join('')}</ul></div>`));
    if (o.status === 'awaiting_store' && o.offer) {
      c.appendChild(el(`<div class="wait-box"><span class="radar small"></span><div><b>${esc(tt('waitingStore', o.offer.shop ? o.offer.shop.name : ''))}</b>${o.offer.shop && o.offer.shop.warehouse ? `<span class="badge wh">${esc(tt('warehouse'))}</span>` : ''}${cd(o.offer.expiresAt, 10)}</div></div>`));
    }
    if (o.status === 'quoting') {
      const quoted = o.quotes.filter((q) => q.status === 'quoted');
      const cheapest = quoted.length ? Math.min(...quoted.map((q) => q.total)) : null;
      const fastest = quoted.length ? Math.min(...quoted.map((q) => q.etaHours)) : null;
      c.appendChild(el(`<div class="wait-box"><span class="radar small"></span><div><b>${esc(tt('waitingQuotes'))}</b><small class="muted">${quoted.length}/${o.quotes.length}</small>${cd(o.quoteDeadline, 15)}</div></div>`));
      const list = el(`<div class="quotes">${o.quotes.map((q) => `<div class="quote ${q.status}">${avatar(q.shop || { name: '?', role: 'shop' })}<div class="q-main"><b>${esc(q.shop ? q.shop.name : '')}</b>${q.shop && q.shop.warehouse ? ` <span class="badge wh">${esc(tt('warehouse'))}</span>` : ''}
          <small>${q.shop && q.shop.rating ? '★ ' + q.shop.rating + ' · ' : ''}${q.shop && q.shop.km != null ? q.shop.km + ' km · ' : ''}${q.status === 'quoted' ? esc(tt('hoursEta', q.etaHours)) : esc(tt('payStatus').created)}${q.note ? ' · ' + esc(q.note) : ''}</small>
          ${q.status === 'quoted' ? `<div class="q-tags">${q.total === cheapest ? `<span class="tag green">${esc(tt('cheapest'))}</span>` : ''}${q.etaHours === fastest ? `<span class="tag blue">${esc(tt('fastest'))}</span>` : ''}</div>` : ''}</div>
          ${q.status === 'quoted' ? `<div class="q-side"><b>${money(q.total)}</b><button class="btn small" data-choose="${esc(q.shopId)}" type="button">${esc(tt('choose'))}</button></div>` : `<div class="q-side"><span class="dots"><i></i><i></i><i></i></span></div>`}</div>`).join('')}</div>`);
      $$('[data-choose]', list).forEach((b) => { b.onclick = async () => { const r = await api(`/api/orders/${o.id}/choose`, { shopId: b.dataset.choose }); if (!r.ok) toast(errText(r)); reload(); }; });
      c.appendChild(list);
    }
    if (o.status === 'no_store') c.appendChild(el(`<p class="warn-line">${esc(tt('noStore'))}</p>`));
    if (o.shop && ['placed', 'packed', 'out_for_delivery', 'delivered'].includes(o.status)) c.appendChild(el(`<div class="person-row small">${avatar(o.shop)}<div class="pr-main"><b>${esc(o.shop.name)}</b>${o.shop.warehouse ? ` <span class="badge wh">${esc(tt('warehouse'))}</span>` : ''}<div>${stars(o.shop.rating, o.shop.ratingCount)}</div></div></div>`));
    if (o.status === 'packed' && o.rider) c.appendChild(el(`<p class="ok-line">${esc(tt('rPicking', o.rider.name))}</p>`));
    if (o.status === 'out_for_delivery') {
      const m = el('<div class="map-wrap"><div class="map-box small"></div><div class="map-cap"></div></div>');
      c.appendChild(m);
      drawMap($('.map-box', m), { me: o.deliveryLoc, other: o.riderLoc, otherLabel: o.rider ? o.rider.name : o.shop && o.shop.name, km: o.km, eta: o.eta, meEmoji: '🏠', otherEmoji: '🛵' });
      if (o.rider) c.appendChild(el(`<div class="person-row small">${avatar(o.rider)}<div class="pr-main"><b>${esc(o.rider.name)}</b><div>${stars(o.rider.rating, o.rider.ratingCount)}</div></div>${o.rider.phone ? `<a class="round-btn" href="tel:+91${esc(o.rider.phone)}">${ic('phone', 18)}</a>` : ''}</div>`));
    }
    if (o.deliveryCode) c.appendChild(el(`<div class="dcode"><span>${esc(tt('dCode'))}</span><b>${esc(o.deliveryCode)}</b><small>${esc(tt('dCodeTell'))}</small></div>`));
    if (o.listPrice && o.netPrice) c.appendChild(el(`<div class="price-row"><span class="pt"><s>${money(o.listPrice)}</s> <b>${money(o.netPrice)}</b> <small>+ GST</small></span>${o.discountPct ? `<span class="off-tag">${esc(tt('off', o.discountPct))}</span>` : ''}<small class="muted">× ${o.qty}</small></div>`));
    if (o.itemsTotal != null && o.total != null) c.appendChild(el(`<p class="muted small">${esc(tt('itemsLine', o.itemsTotal, o.deliveryFee))}</p>`));
    if (o.total != null) c.appendChild(el(`<div class="bill-total"><span>${esc(tt('total'))} ${money(o.total)}${o.gstRate ? ` <small class="muted">${esc(tt('inclGst', Math.round(o.gstRate * 100)))}</small>` : ''}</span><b class="${o.due > 0 ? 'due' : ''}">${esc(tt('due'))} ${money(o.due)}</b></div>`));
    if (o.total != null && o.due > 0 && !['cancelled', 'no_store'].includes(o.status)) {
      if (o.online) { const b = el(`<button class="btn" type="button">${ic('bolt', 18)}${esc(tt('payOnline'))}</button>`); b.onclick = () => payOnline('order', o.id, reload); c.appendChild(b); } else c.appendChild(el(`<p class="muted small">${esc(tt('onlineOff'))}</p>`));
      if (o.payUpi) c.appendChild(upiForm('order', o.id, o.payUpi, reload));
      if (creditOn(o.due)) { const e = el(`<button class="btn ghost" type="button">${ic('clock', 18)}${esc(tt('emiBtn'))}</button>`); e.onclick = () => creditSheet('order', o.id, reload); c.appendChild(e); }
    }
    if (o.status === 'delivered') {
      const row = el('<div class="btn-row"></div>');
      if (o.shop && o.shop.warehouse) row.appendChild(el(`<a class="btn ghost small" target="_blank" rel="noopener" href="/api/orders/${esc(o.id)}/invoice">${ic('check', 16)}${esc(tt('invoice'))}</a>`));
      if (o.returnOpen) { const rb = el(`<button class="btn ghost small" type="button">${esc(tt('returnBtn'))}</button>`); rb.onclick = () => returnSheet(o, reload); row.appendChild(rb); }
      c.appendChild(row);
      if (o.ret) c.appendChild(el(`<p class="${o.ret.status === 'refunded' ? 'ok-line' : 'muted small'}">${esc(tt('retStatus')[o.ret.status] || o.ret.status)}${o.ret.status === 'refunded' ? ' · ' + money(o.ret.refunded) : o.ret.refundDue ? ' · ' + money(o.ret.refundDue) : ''}</p>`));
    }
    if (o.status === 'delivered') [o.rider, o.shop].filter(Boolean).forEach((p) => { if (!o.rated.includes(p.id)) c.appendChild(ratingForm('order', o.id, p)); });
    return c;
  }

  // ---------------------------------------------------------------- store ----
  async function renderShop() {
    const u = await guard(['shop'], '#/shop');
    if (!u) return;
    const root = page(`<div class="greet">${avatar(u, 'lg')}<div><h1>${esc(u.name)}</h1><p class="muted">${u.warehouse ? `<span class="badge wh">${esc(tt('warehouse'))}</span> ` : ''}${esc(tt('pShop'))}${u.rating ? ' · ' + stars(u.rating, u.ratingCount) : ''}</p></div></div>
      ${u.approved ? '' : `<p class="banner">${esc(tt('notApproved'))}</p>`}
      <section id="storeBar"></section>
      <div class="kpis" id="sk">${kpi(tt('newOffers'), '—')}${kpi(tt('salesToday'), '—')}${kpi(tt('pendingOffers'), '—')}</div>
      <div id="sq" class="stack">${skeleton(3)}</div>
      <section id="cashBox"></section>
      <section id="retBox"></section>
      <details class="card more" ${u.loc ? '' : 'open'}><summary>${esc(tt('storeSetup'))}</summary>
        <div class="form"><button class="btn ghost" id="setLoc" type="button">${ic('pin', 18)}${esc(u.loc ? tt('locSet') + ' · ' + tt('setLoc') : tt('setLoc'))}</button>
        <form class="row2 form" id="rf"><label class="field"><span>${esc(tt('deliveryRadius'))}</span><input name="r" type="number" min="1" max="300" value="${u.radiusKm || 15}"></label><button class="btn small" type="submit">${esc(tt('save'))}</button></form>
        <div class="btn-row"><button class="btn ghost small" id="logout" type="button">${esc(tt('logout'))}</button><button class="link-btn danger" id="delAcct" type="button">${esc(tt('deleteAccount'))}</button></div></div></details>`);
    bindProfileForms(u);
    // several stores: pick the one you are standing in; orders from every store still show here
    const loadStores = async () => {
      const r = await api('/api/shop/stores'); const bar = $('#storeBar'); if (!r.ok || !bar) return;
      const list = r.data; let cur = localStorage.getItem('gm_store');
      if (!list.some((s) => s.id === cur)) { localStorage.removeItem('gm_store'); cur = u.id; }
      const active = list.find((s) => s.id === cur) || list[0];
      bar.innerHTML = `<div class="card store-bar">${list.length > 1 ? `<label class="field"><span>${esc(tt('workingIn'))}</span><select id="stSel">${list.map((s) => `<option value="${esc(s.id)}" ${s.id === active.id ? 'selected' : ''}>${esc(s.name)}${s.city ? ' · ' + esc(s.city) : ''}${s.main ? ' · ' + esc(tt('mainStore')) : ''}</option>`).join('')}</select></label>` : ''}
        <details class="more"><summary>${ic('plus', 16)}${esc(tt('addStore'))}</summary><form class="form" id="addSt"><p class="muted small">${esc(tt('storeAddedLoc'))}</p>
        <label class="field"><span>${esc(tt('storeName'))}</span><input name="n" required minlength="2" maxlength="60"></label>
        <div class="row2"><label class="field"><span>${esc(tt('storeCity'))}</span><input name="c" required minlength="2" maxlength="40"></label><label class="field"><span>${esc(tt('deliveryRadius'))}</span><input name="r" type="number" min="1" max="300" value="15"></label></div>
        <p class="muted small">${esc(tt('otherState'))}</p><button class="btn" type="submit">${ic('pin', 18)}${esc(tt('addStore'))}</button></form></details></div>`;
      if ($('#stSel')) $('#stSel').onchange = (e) => { if (e.target.value === u.id) localStorage.removeItem('gm_store'); else localStorage.setItem('gm_store', e.target.value); loadStores(); load(); };
      $('#addSt').onsubmit = async (e) => {
        e.preventDefault(); const loc = await getLoc(); if (!loc) return;
        const x = await api('/api/shop/stores', { name: e.target.n.value, city: e.target.c.value, radiusKm: parseInt(e.target.r.value, 10), loc });
        toast(x.ok ? tt('storeAdded') : errText(x)); if (x.ok) { localStorage.setItem('gm_store', x.data.id); loadStores(); load(); }
      };
    };
    const loadReturns = async () => {
      const r = await api('/api/returns'); const box = $('#retBox'); if (!box) return;
      const open = (r.ok ? r.data : []).filter((x) => ['requested', 'approved'].includes(x.status));
      box.innerHTML = open.length ? `<div class="sec-head"><h2>${esc(tt('returnsTitle'))}</h2><span class="count">${open.length}</span></div><div class="stack">${open.map((x) => `<div class="card"><div class="oc-head"><span class="ri">${ic('box', 20)}</span><div><b>${esc(A.titleCase(x.part))} × ${x.qty}</b><small>${esc(tt('reasons')[x.reason])}${x.note ? ' · ' + esc(x.note) : ''}</small></div><b>${money(x.refundDue)}</b></div>
        <div class="btn-row">${x.status === 'requested' ? `<button class="btn small" data-ra="${esc(x.id)}" type="button">${esc(tt('approve'))}</button><button class="btn small ghost" data-rr="${esc(x.id)}" type="button">${esc(tt('rejectBtn'))}</button>` : `<button class="btn small" data-rg="${esc(x.id)}" type="button">${esc(tt('gotBack'))}</button>`}</div></div>`).join('')}</div>` : '';
      $$('[data-ra]', box).forEach((b) => { b.onclick = async () => { const x = await api(`/api/returns/${b.dataset.ra}/decide`, { action: 'approve' }); if (!x.ok) toast(errText(x)); loadReturns(); }; });
      $$('[data-rr]', box).forEach((b) => { b.onclick = async () => { const note = window.prompt(tt('rejNote')); if (!note) return; const x = await api(`/api/returns/${b.dataset.rr}/decide`, { action: 'reject', note }); if (!x.ok) toast(errText(x)); loadReturns(); }; });
      $$('[data-rg]', box).forEach((b) => { b.onclick = async () => { const ok = window.confirm(tt('resell')); const x = await api(`/api/returns/${b.dataset.rg}/received`, { resellable: ok }); if (!x.ok) toast(errText(x)); loadReturns(); }; });
    };
    const loadCash = async () => {
      const r = await api('/api/shop/rider-cash'); const box = $('#cashBox'); if (!box) return;
      const rows = r.ok ? r.data : [];
      const key = JSON.stringify(rows.map((g) => [g.riderId, g.amount]));
      if (box.dataset.key === key) return;
      box.dataset.key = key;
      box.innerHTML = rows.length ? `<div class="sec-head"><h2>${esc(tt('cashRiders'))}</h2><span class="count">${rows.length}</span></div><div class="stack">${rows.map((g) => `<div class="card"><div class="person-row small">${avatar({ name: g.name, role: 'rider' })}<div class="pr-main"><b>${esc(g.name)}</b><div class="muted small">${esc(tt('cashFrom', g.name, g.count))} · ${esc(ago(g.since))}</div></div><b class="due">${money(g.amount)}</b>${g.phone ? `<a class="round-btn" href="tel:+91${esc(g.phone)}">${ic('phone', 18)}</a>` : ''}</div>
        <button class="btn small" data-cash="${esc(g.riderId)}" data-amt="${g.amount}" data-name="${esc(g.name)}" type="button">${ic('check', 16)}${esc(tt('cashGot', g.amount.toLocaleString('en-IN')))}</button></div>`).join('')}</div>` : '';
      $$('[data-cash]', box).forEach((b) => { b.onclick = async () => {
        if (!window.confirm(tt('cashGotAsk', Number(b.dataset.amt).toLocaleString('en-IN'), b.dataset.name))) return;
        const x = await api('/api/shop/rider-cash/' + b.dataset.cash, { amount: Number(b.dataset.amt) }); toast(x.ok ? tt('saved') : errText(x)); box.dataset.key = ''; loadCash();
      }; });
    };
    loadStores(); loadReturns(); loadCash();
    every(15000, loadCash);
    $('#setLoc').onclick = async () => { const l = await getLoc(); if (!l) return; const r = await api('/api/me', { loc: l }); toast(r.ok ? tt('locSet') : errText(r)); if (r.ok) P.user = r.data; };
    $('#rf').onsubmit = async (e) => { e.preventDefault(); const r = await api('/api/me', { radiusKm: parseInt(e.target.r.value, 10) }); toast(r.ok ? tt('saved') : errText(r)); };
    // incoming-order alert: chime + toast + system notification when the queue gains a new offer/quote request
    const seen = new Set(); let primed = false;
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    const chime = () => { try { const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC(); [880, 1320].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.connect(g); g.connect(ac.destination); o.frequency.value = f; const t = ac.currentTime + i * 0.18; g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.start(t); o.stop(t + 0.4); }); } catch {} };
    const notifyNew = (list) => {
      const msg = list.map((o) => tt('alertNewOrder').replace('{part}', A.titleCase(o.part)).replace('{qty}', o.qty)).join('  ·  ');
      toast(msg); chime();
      if ('Notification' in window && Notification.permission === 'granted') list.forEach((o) => { try { new Notification('GaadiMitra — ' + tt('newOffers'), { body: msg, tag: 'gm-shop' }); } catch {} });
    };
    const load = async () => {
      if (typingIn('#sq form')) return;
      const [q, rd] = await Promise.all([api('/api/orders/queue'), api('/api/riders')]);
      const box = $('#sq'); if (!box) return;
      const rows = q.ok ? q.data : []; const riders = rd.ok ? rd.data : [];
      const key = JSON.stringify(rows.map((o) => [o.id, o.status, o.due, o.transferPending, o.offer && o.offer.shopId, (o.quotes || []).map((x) => x.status), o.riderId, o.riderStage, o.riderSearch && o.riderSearch.open, o.riderStage === 'at_store' && Date.parse(o.riderAtStoreAt || 0) < Date.now() - 15 * 60000]));
      if (key === box.dataset.key) return;
      box.dataset.key = key;
      const ownedBy = (o) => (o.ownerId || o.shopId) === u.id;
      const offers = rows.filter((o) => o.status === 'awaiting_store' && o.offer && o.offer.mine);
      const quotes = rows.filter((o) => o.status === 'quoting' && o.quotes.some((x) => (x.ownerId || x.shopId) === u.id && x.status === 'pending'));
      const pend = offers.map((o) => ['o', o.id]).concat(quotes.map((o) => ['q', o.id]));
      const cur = new Set(pend.map((x) => x.join(':')));
      if (!primed) { pend.forEach((x) => seen.add(x.join(':'))); primed = true; }
      else {
        const fresh = pend.filter((x) => !seen.has(x.join(':')));
        pend.forEach((x) => seen.add(x.join(':')));
        seen.forEach((k) => { if (!cur.has(k)) seen.delete(k); });
        if (fresh.length) notifyNew(fresh.map((x) => offers.find((o) => o.id === x[1]) || quotes.find((o) => o.id === x[1])).filter(Boolean));
      }
      const today = new Date().toISOString().slice(0, 10);
      const sales = rows.filter((o) => ownedBy(o) && o.total && String(o.acceptedAt || o.createdAt).startsWith(today)).reduce((a, o) => a + o.total, 0);
      $('#sk').innerHTML = kpi(tt('newOffers'), String(offers.length + quotes.length), '', offers.length + quotes.length ? 'hot' : '') + kpi(tt('salesToday'), money(sales)) + kpi(tt('pendingOffers'), String(rows.filter((o) => ownedBy(o) && ['placed', 'packed'].includes(o.status)).length));
      box.innerHTML = '';
      const section = (title, list, render) => { if (!list.length) return; box.appendChild(el(`<div class="sec-head"><h2>${esc(title)}</h2><span class="count">${list.length}</span></div>`)); list.forEach((o) => box.appendChild(render(o))); };
      const where = (o) => { const s = o.offer && o.offer.shop ? o.offer.shop : o.shop; return s && !s.main && s.name ? ` <span class="badge">${esc(s.name)}</span>` : ''; };
      const transfers = (o) => { const t = (o.offer && o.offer.transfers) || o.transfers || []; return t.length ? `<ul class="plain xfer">${t.map((x) => `<li>${ic('pickup', 14)}<span>${esc(A.titleCase(x.name || x.code))} × ${x.qty}</span><small>${esc(tt('fromStore', x.fromName || x.from))}</small></li>`).join('')}</ul>` : ''; };
      const head = (o) => `<div class="oc-head"><span class="ri">${ic('box', 20)}</span><div><b>${esc(A.titleCase(o.part))} × ${o.qty}</b>${where(o)}<small>${esc(o.id)}${o.catalogueCode ? ' · ' + esc(o.catalogueCode) : ''}${o.vehicle ? ' · ' + esc(o.vehicle) : ''} · ${esc(ago(o.createdAt))}</small></div>${o.total != null ? `<b>${money(o.total)}</b>` : ''}</div>${linesHtml(o)}${transfers(o)}`;
      section(tt('newOffers'), offers, (o) => {
        const c = el(`<div class="card offer-card hot">${head(o)}${cd(o.offer.expiresAt, 10)}<div class="btn-row"><button class="btn" data-a="accept" type="button">${ic('check', 18)}${esc(tt('acceptOrder'))}</button><button class="btn ghost" data-a="decline" type="button">${esc(tt('pass'))}</button></div></div>`);
        $$('[data-a]', c).forEach((b) => { b.onclick = async () => { const r = await api(`/api/orders/${o.id}/offer`, { action: b.dataset.a }); if (!r.ok) toast(errText(r)); load(); }; });
        return c;
      });
      section(tt('quoteReqs'), quotes, (o) => {
        const c = el(`<div class="card offer-card">${head(o)}${cd(o.quoteDeadline, 15)}
          <form class="quote-form"><label class="field"><span>${esc(tt('unitPrice'))}</span><input name="p" type="number" inputmode="numeric" min="1" required></label><label class="field"><span>${esc(tt('etaHours'))}</span><input name="h" type="number" inputmode="numeric" min="1" max="96" value="4" required></label>
          <button class="btn" type="submit">${esc(tt('quoteSend'))}</button><button class="btn ghost" data-pass type="button">${esc(tt('pass'))}</button></form></div>`);
        $('form', c).onsubmit = async (e) => { e.preventDefault(); const r = await api(`/api/orders/${o.id}/quote`, { unitPrice: parseInt(e.target.p.value, 10), etaHours: parseInt(e.target.h.value, 10) }); toast(r.ok ? tt('saved') : errText(r)); load(); };
        $('[data-pass]', c).onclick = async () => { await api(`/api/orders/${o.id}/quote`, { decline: true }); load(); };
        return c;
      });
      section(tt('toPack'), rows.filter((o) => ownedBy(o) && o.status === 'placed'), (o) => {
        const c = el(`<div class="card">${head(o)}</div>`);
        if (o.transferPending) {
          c.appendChild(el(`<p class="warn-line">${esc(tt('waitTransfer'))}</p>`));
          const here = localStorage.getItem('gm_store') || u.id;
          if (here === o.shopId) { const t = el(`<button class="btn small" type="button">${ic('check', 16)}${esc(tt('partsArrived'))}</button>`); t.onclick = async () => { const r = await api(`/api/orders/${o.id}/transfers-arrived`, { storeId: here }); if (!r.ok) toast(errText(r)); load(); }; c.appendChild(t); }
          else c.appendChild(el(`<small class="muted">${esc(tt('arriveAt').replace('{s}', (o.shop && o.shop.name) || ''))}</small>`));
        } else { const b = el(`<button class="btn small" type="button">${ic('box', 16)}${esc(tt('packed'))}</button>`); b.onclick = async () => { const r = await api(`/api/orders/${o.id}/status`, { status: 'packed' }); if (!r.ok) toast(errText(r)); load(); }; c.appendChild(b); }
        if (o.due > 0) c.appendChild(offlineForm('order', o.id, o.due, load));
        return c;
      });
      section(tt('toDispatch'), rows.filter((o) => ownedBy(o) && o.status === 'packed'), (o) => {
        const c = el(`<div class="card">${head(o)}</div>`);
        if (o.rider) {
          // a rider accepted: the store hands the parts over at the counter, or drops a rider who is not coming
          c.appendChild(el(`<div class="person-row small">${avatar(o.rider)}<div class="pr-main"><b>${esc(o.riderStage === 'at_store' ? tt('rHere', o.rider.name) : tt('rComing', o.rider.name))}</b><div>${stars(o.rider.rating, o.rider.ratingCount)}${o.rider.vehicleNo ? ' · ' + esc(o.rider.vehicleNo) : ''}</div></div>${o.rider.phone ? `<a class="round-btn" href="tel:+91${esc(o.rider.phone)}">${ic('phone', 18)}</a>` : ''}</div>`));
          const stale = o.riderStage === 'at_store' && Date.parse(o.riderAtStoreAt || 0) < Date.now() - 15 * 60000;
          if (o.riderStage === 'at_store') {
            const give = el(`<button class="btn small" type="button">${ic('check', 16)}${esc(tt('rHanded', o.rider.name))}</button>`);
            give.onclick = async () => { if (!window.confirm(tt('rHandAsk', o.rider.name))) return; give.disabled = true; const r = await api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery' }); give.disabled = false; if (!r.ok) toast(errText(r)); load(); };
            c.appendChild(give);
          }
          if (o.riderStage !== 'at_store' || stale) {
            const drop = el(`<button class="link-btn danger" type="button">${esc(tt('rDropRider'))}</button>`);
            drop.onclick = async () => { if (!window.confirm(tt('rDropAsk', o.rider.name))) return; const r = await api(`/api/orders/${o.id}/status`, { status: 'released' }); if (!r.ok) toast(errText(r)); load(); };
            c.appendChild(drop);
          }
          return c;
        }
        const rs = o.riderSearch;
        if (rs && rs.open) c.appendChild(el(`<div class="wait-box"><span class="radar small"></span><div><b>${esc(tt('rFinding'))}</b>${cd(rs.expiresAt, 5)}</div></div>`));
        else {
          if (rs) c.appendChild(el(`<p class="muted small">${esc(tt('rNone'))}</p>`));
          const find = el(`<button class="btn small" type="button">${ic('pickup', 16)}${esc(tt('rFind'))}</button>`);
          find.onclick = async () => { const r = await api(`/api/orders/${o.id}/find-rider`, {}); if (!r.ok) toast(errText(r)); else if (!r.data.ridersNearby) toast(tt('rNoneNear')); load(); };
          c.appendChild(find);
        }
        const self = el(`<button class="btn small ghost" type="button">${ic('pickup', 16)}${esc(tt('selfDeliver'))}</button>`);
        self.onclick = async () => { if (!window.confirm(tt('selfAsk'))) return; self.disabled = true; const r = await api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', self: true }); self.disabled = false; if (!r.ok) toast(errText(r)); load(); };
        c.appendChild(self);
        if (riders.length) {
          const f = el(`<form class="row2 form"><label class="field"><span>${esc(tt('orRider'))}</span><select name="r">${riders.map((r) => `<option value="${esc(r.id)}">${esc(r.name)}${r.rating ? ' ★' + r.rating : ''}</option>`).join('')}</select></label><button class="btn small ghost" type="submit">${esc(tt('dispatch'))}</button></form>`);
          f.onsubmit = async (e) => { e.preventDefault(); const r = await api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', riderId: f.r.value }); if (!r.ok) toast(errText(r)); load(); };
          c.appendChild(f);
        }
        return c;
      });
      section(tt('onTheWay'), rows.filter((o) => ownedBy(o) && o.status === 'out_for_delivery'), (o) => {
        const c = el(`<div class="card">${head(o)}<p class="muted small">${esc(o.selfDelivery ? tt('selfOut') : o.rider ? o.rider.name : '')}${o.eta ? ' · ' + esc(tt('away', o.km, o.eta)) : ''}</p></div>`);
        if (o.selfDelivery) deliverControls(o, c, load);
        return c;
      });
      section(tt('done'), rows.filter((o) => ownedBy(o) && o.status === 'delivered').slice(0, 5), (o) => el(`<div class="card dim">${head(o)}</div>`));
      if (!box.children.length) box.innerHTML = `<p class="empty">${ic('box', 28)}<span>${esc(tt('noOrders'))}</span></p>`;
      countdowns(box);
    };
    await load();
    every(5000, load);
  }

  // ---------------------------------------------------------------- stock ----
  // One place for the shop's inventory: speak or type a change, confirm, and see the report.
  async function renderStock() {
    const u = await guard(['shop'], '#/stock');
    if (!u) return;
    page(`<div class="page-head">${backBtn()}<h1>${esc(tt('stockTitle'))}</h1></div>
      <div id="storeBar"></div>
      <div class="card" id="speakBox"></div>
      <div id="sk" class="kpis"></div>
      <label class="field"><input id="stQ" type="search" placeholder="${esc(tt('searchParts'))}" autocomplete="off"></label>
      <ul class="plain stock-list" id="stList">${skeleton(4)}</ul>
      <details class="card more"><summary>${esc(tt('stockLedger'))}</summary><ul class="plain ledger" id="ledList"></ul></details>
      <details class="card more"><summary>${esc(tt('stockManual'))}</summary><form class="form" id="stf"><p class="muted small">${esc(tt('stockHelp'))}</p>
        <textarea name="rows" rows="4" placeholder="CI-40-9751, 12"></textarea><button class="btn" type="submit">${esc(tt('stockSave'))}</button></form></details>`);

    // store selector (same localStorage key as the shop page, so both follow the same store)
    const storeSel = async () => {
      const r = await api('/api/shop/stores'); const bar = $('#storeBar'); if (!r.ok || !bar) return;
      const list = r.data; let cur = localStorage.getItem('gm_store');
      if (!list.some((s) => s.id === cur)) { localStorage.removeItem('gm_store'); cur = u.id; }
      bar.innerHTML = list.length > 1 ? `<div class="card store-bar"><label class="field"><span>${esc(tt('workingIn'))}</span><select id="stSel">${list.map((s) => `<option value="${esc(s.id)}" ${s.id === cur ? 'selected' : ''}>${esc(s.name)}${s.city ? ' · ' + esc(s.city) : ''}${s.main ? ' · ' + esc(tt('mainStore')) : ''}</option>`).join('')}</select></label></div>` : '';
      if ($('#stSel')) $('#stSel').onchange = (e) => { if (e.target.value === u.id) localStorage.removeItem('gm_store'); else localStorage.setItem('gm_store', e.target.value); render(); };
    };

    let q = '';
    const render = async () => {
      const [r, l] = await Promise.all([api('/api/shop/stock'), api('/api/shop/ledger')]);
      const items = r.ok ? r.data : [];
      const shown = q ? items.filter((x) => (x.code + ' ' + x.name).toLowerCase().includes(q.toLowerCase())) : items;
      const low = items.filter((x) => x.qty <= 2).length;
      const k = $('#sk');
      if (k) k.innerHTML = kpi(tt('stockParts'), items.length) + kpi(tt('lowStock'), low) + kpi(tt('stockUnits'), items.reduce((s, x) => s + (x.qty || 0), 0));
      const list = $('#stList');
      if (list) list.innerHTML = shown.length ? shown.slice(0, 100).map((x) => `<li><span>${esc(x.name.slice(0, 44))} <small class="muted">${esc(x.code)}</small></span><b class="${x.qty <= 2 ? 'due' : ''}">${x.qty}${x.qty <= 2 ? ` <small class="warn-t">${esc(tt('lowStock'))}</small>` : ''}</b></li>`).join('') : `<li class="muted small">${esc(tt('stockEmpty'))}</li>`;
      const why = tt('ledgerWhy');
      const led = $('#ledList');
      if (led) led.innerHTML = (l.ok && l.data.length ? l.data.slice(0, 40).map((e) => `<li><span>${esc((e.name || e.code).slice(0, 34))} <small class="muted">${esc(why[e.reason] || e.reason)}${e.orderId ? ' · ' + esc(e.orderId) : ''} · ${esc(ago(e.at))}</small></span><b class="${e.delta < 0 ? 'due' : 'ok'}">${e.delta > 0 ? '+' : ''}${e.delta == null ? '—' : e.delta}${e.after != null ? ` <small class="muted">→ ${e.after}</small>` : ''}</b></li>`).join('') : `<li class="muted small">${esc(tt('ledgerEmpty'))}</li>`);
    };

    await storeSel();
    await render();
    every(15000, render);

    $('#stQ').oninput = (e) => { q = e.target.value.trim(); render(); };
    $('#stf').onsubmit = async (e) => {
      e.preventDefault();
      const rows = e.target.rows.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const [code, qty] = l.split(/[,\t;]/).map((x) => x.trim()); return { code, qty: qty === undefined || qty === '' ? null : Number(qty) }; });
      const r = await api('/api/shop/stock', { rows }); toast(r.ok ? tt('stockSaved', r.data.saved) + (r.data.rejected.length ? ' · ? ' + r.data.rejected.join(', ') : '') : errText(r)); if (r.ok) { e.target.rows.value = ''; render(); }
    };
    speakStock($('#speakBox'), render);
  }

  // ---------------------------------------------------------------- voice stock ----
  // Speak one or more changes ("बैटरी 12 जोड़ो, 2 फ़िल्टर कम करो") → LLM parses every part in the
  // utterance (regex fallback) → confirm each change with recent activity shown (double-count
  // guard) → save all in one shot. Unknown parts can be confirmed as new (custom) parts.
  function speakStock(box, refresh) {
    if (!box) return;
    let m = null;    // last /api/shop/stock/match result
    let ops = [];    // one entry per change: { action, qty, candidates, pick, name, last, lastLoading }
    let busy = false;

    const newQty = (o) => {
      const cur = o.last && o.last.current != null ? o.last.current : 0;
      return o.action === 'set' ? o.qty : o.action === 'remove' ? Math.max(0, cur - o.qty) : cur + o.qty;
    };

    const lastHtml = (o) => {
      const cur = o.last && o.last.current != null ? o.last.current : null;
      const why = tt('ledgerWhy');
      const os = tt('orderStatus') || {};
      const rows = [`<div class="ss-now"><span>${esc(tt('nowHas'))}</span><b>${cur == null ? esc(tt('untracked')) : cur}</b></div>
        <div class="ss-now"><span>${esc(tt('willBe'))}</span><b class="ss-new ${o.action === 'remove' ? 'due' : 'ok'}">${newQty(o)}</b></div>`];
      const acts = [];
      if (o.last.orders.length) acts.push(`<p class="muted small" style="margin:6px 0 2px">${esc(tt('recentAct'))}</p><ul class="plain ledger">${o.last.orders.map((x) => `<li><span>${esc(x.id)} · ${esc(os[x.status] || x.status)} · qty ${x.qty} · ${esc(ago(x.at))}</span></li>`).join('')}</ul>`);
      if (o.last.ledger.length) acts.push(`<ul class="plain ledger">${o.last.ledger.map((e) => `<li><span>${esc((why[e.reason] || e.reason))}${e.orderId ? ' · ' + esc(e.orderId) : ''} · ${esc(ago(e.at))}</span><b class="${e.delta < 0 ? 'due' : 'ok'}">${e.delta > 0 ? '+' : ''}${e.delta}${e.after != null ? ` <small class="muted">→ ${e.after}</small>` : ''}</b></li>`).join('')}</ul>`);
      rows.push(acts.length ? acts.join('') : `<p class="muted small" style="margin:6px 0 0">${esc(tt('noRecent'))}</p>`);
      return rows.join('');
    };

    const opHtml = (o, i) => {
      const acts = [['add', tt('actAdd')], ['remove', tt('actRemove')], ['set', tt('actSet')]];
      const head = ops.length > 1 ? `<p class="muted small ss-op-head">${esc(tt('changeN', i + 1))}</p>` : '';
      const chips = o.candidates.map((x) => `<button type="button" class="chip ${o.pick && o.pick.code === x.code ? 'on' : ''} ${x.source === 'custom' ? 'chip-new' : ''}" data-ss="${i}" data-code="${esc(x.code)}">${esc(String(x.name).slice(0, 48))}${x.source === 'custom' ? ` <small class="muted">· ${esc(tt('customPart'))}</small>` : ''} <small class="muted">${esc(x.code)}</small></button>`).join('');
      const nameIn = o.pick && o.pick.source === 'custom' ? `<label class="field ss-name"><span>${esc(tt('newPartName'))}</span><input id="ssn${i}" type="text" maxlength="40" value="${esc(o.name || '')}" autocomplete="off"></label>` : '';
      return `<div class="ss-op">${head}${chips ? `<div class="chips">${chips}</div>` : ''}${nameIn}
        <div class="ss-row">
          <div class="seg">${acts.map(([k, l]) => `<button type="button" data-ssact="${i}" data-act="${k}" aria-pressed="${o.action === k}">${esc(l)}</button>`).join('')}</div>
          <label class="field ss-qty"><span>${esc(tt('stockQty'))}</span><input id="ssq${i}" type="number" min="0" max="100000" value="${o.qty}" inputmode="numeric"></label>
        </div>
        <div id="ssl${i}" class="ss-last">${o.lastLoading ? '<div class="skel"></div>' : o.last ? lastHtml(o) : ''}</div>
      </div>`;
    };

    const paint = () => {
      const out = $('#ssOut', box); if (!out) return;
      if (!m) { out.innerHTML = ''; return; }
      if (!ops.length) { out.innerHTML = `<p class="muted small" style="margin:8px 0 0">${esc(tt('noMatch'))}</p>`; return; }
      const ai = m.source === 'llm' ? `<span class="ai-tag">AI</span> ` : '';
      out.innerHTML = `<p class="muted small" style="margin:10px 0 4px">${ai}${esc(tt('speakMatchQ'))}</p>`
        + ops.map(opHtml).join('')
        + `<div class="btn-row"><button class="btn" type="button" id="ssOk">${ic('check', 18)}${esc(ops.length > 1 ? tt('confirmAll', ops.length) : tt('confirmChange'))}</button></div>`;
      $$('.chip', out).forEach((b) => { b.onclick = () => {
        const o = ops[+b.dataset.ss]; if (!o) return;
        o.pick = o.candidates.find((x) => x.code === b.dataset.code) || o.candidates[0] || null;
        o.name = o.pick && o.pick.source === 'custom' ? (o.pick.name || '') : '';
        o.last = null; o.lastLoading = false;
        paint(); if (o.pick) loadLast(o);
      }; });
      $$('[data-ssact]', out).forEach((b) => { b.onclick = () => { const o = ops[+b.dataset.ssact]; if (o) { o.action = b.dataset.act; paint(); } }; });
      ops.forEach((o, i) => {
        const qi = $(`#ssq${i}`, out);
        if (qi) qi.oninput = () => {
          o.qty = Math.max(0, Math.min(100000, parseInt(qi.value, 10) || 0));
          const nb = $(`#ssl${i} .ss-new`, out); if (nb && o.last) nb.textContent = newQty(o);
        };
        const ni = $(`#ssn${i}`, out); if (ni) ni.oninput = () => { o.name = ni.value; };
      });
      const ok = $('#ssOk', out); if (ok) ok.onclick = save;
    };

    const loadLast = async (o) => {
      if (!o.pick) return;
      const i = ops.indexOf(o);
      o.lastLoading = true;
      const el = $(`#ssl${i}`, box); if (el) el.innerHTML = '<div class="skel"></div>';
      const r = await api('/api/shop/stock/last?code=' + encodeURIComponent(o.pick.code));
      if (!$(`#ssl${i}`, box)) return;
      o.lastLoading = false; o.last = r.ok ? r.data : null;
      $(`#ssl${i}`, box).innerHTML = o.last ? lastHtml(o) : '';
    };

    const match = async () => {
      const inp = $('#ssText', box); const text = inp ? inp.value.trim() : '';
      if (!text || busy) return;
      busy = true;
      const r = await api('/api/shop/stock/match', { text });
      busy = false;
      if (!r.ok) return toast(errText(r));
      m = r.data;
      const list = m.ops && m.ops.length ? m.ops : [{ action: m.action || 'add', qty: m.qty || 1, candidates: m.candidates || [] }];
      ops = list.map((o) => {
        const candidates = o.candidates || [];
        const pick = candidates[0] || null;
        return { action: o.action || 'add', qty: o.qty || 1, candidates, pick,
          name: pick && pick.source === 'custom' ? (pick.name || '') : '', last: null, lastLoading: false };
      });
      paint();
      ops.forEach((o) => { if (o.pick) loadLast(o); });
    };

    const save = async () => {
      if (busy) return;
      const rows = [];
      for (const o of ops) {
        if (!o.pick) return toast(tt('noMatch'));
        const row = { code: o.pick.code, qty: newQty(o) };
        if (o.pick.source === 'custom') {
          const nm = String(o.name || '').trim();
          if (!nm) return toast(tt('newPartName'));
          row.name = nm.slice(0, 40);
        }
        rows.push(row);
      }
      busy = true;
      const r = await api('/api/shop/stock', { rows });
      busy = false;
      toast(r.ok ? tt('stockSaved', r.data.saved) : errText(r));
      if (r.ok) { m = null; ops = []; paint(); if (refresh) refresh(); }
    };

    box.innerHTML = `<div class="ss-row">
        <button class="btn" type="button" id="ssMic">${ic('speaker', 20)}<span>${esc(tt('speak'))}</span></button>
        <label class="field ss-txt"><input id="ssText" type="text" placeholder="${esc(tt('speakPart'))}" autocomplete="off"></label>
      </div><div id="ssOut"></div>`;
    const mic = $('#ssMic', box);
    if (!A.Voice || !A.Voice.supported) mic.disabled = true;
    mic.onclick = async () => {
      const b = $('#ssMic', box); if (!b) return;
      b.disabled = true; const lab = $('span', b); const was = lab.textContent; lab.textContent = tt('listening');
      let r = null;
      try { r = await A.Voice.listen(A.S.lang); } catch (e) { r = { error: 'fail' }; }
      if (!$('#ssMic', box)) return;
      b.disabled = false; lab.textContent = was;
      if (r && r.text) { $('#ssText', box).value = r.text; match(); }
      else toast(tt('speakBad'));
    };
    $('#ssText', box).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); match(); } };
  }

  // whoever carries the parts (a rider, or the store itself): map, call, directions, cash at the door, the customer's code
  function deliverControls(o, c, load) {
    const m = el('<div class="map-wrap"><div class="map-box small"></div></div>'); c.appendChild(m);
    drawMap($('.map-box', m), { me: o.riderLoc || P.lastLoc, other: o.deliveryLoc, otherLabel: o.customer && o.customer.name, km: o.km, eta: o.eta, meEmoji: '🛵', otherEmoji: '🏠' });
    const row = el('<div class="btn-row"></div>');
    if (o.customer && o.customer.phone) row.appendChild(el(`<a class="btn ghost small" href="tel:+91${esc(o.customer.phone)}">${ic('phone', 16)}${esc(tt('call'))}</a>`));
    if (o.directions) row.appendChild(el(`<a class="btn ghost small" target="_blank" rel="noopener" href="${esc(o.directions)}">${ic('pin', 16)}${esc(tt('navigate'))}</a>`));
    const share = el(`<button class="btn small" type="button">${ic('pin', 16)}${esc(tt('shareLoc'))}</button>`); share.onclick = () => Track.start(`/api/orders/${o.id}/location`, () => {}); row.appendChild(share);
    c.appendChild(row);
    if (o.due > 0) c.appendChild(offlineForm('order', o.id, o.due, load));
    const done = el(`<form class="dcode-form"><label>${esc(tt('dCodeAsk'))}<input name="code" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="one-time-code" required></label><button class="btn big" type="submit">${ic('check', 20)}${esc(tt('delivered'))}</button></form>`);
    done.onsubmit = async (e) => { e.preventDefault(); const x = await api(`/api/orders/${o.id}/status`, { status: 'delivered', code: done.code.value }); if (x.ok) { Track.stop(); done.code.blur(); load(); } else toast(errText(x)); };
    c.appendChild(done);
  }

  // ---------------------------------------------------------------- rider ----
  // Ride-hailing style: go online, take a nearby delivery, head to the store, pick up, deliver with the customer's code.
  async function renderDeliveries() {
    const u = await guard(['rider'], '#/deliveries');
    if (!u) return;
    const root = page(`<div class="greet">${avatar(u, 'lg')}<div><h1>${esc(tt('hello', u.name.split(' ')[0]))}</h1><p class="muted">${esc(tt('pRider'))}${u.rating ? ' · ' + stars(u.rating, u.ratingCount) : ''}<span id="rVeh"></span></p></div></div>
      ${u.approved ? '' : `<p class="banner">${esc(tt('notApproved'))}</p>`}
      <div class="hero-card" id="onCard"><div><small id="onSub"></small><b id="onTxt"></b></div><button class="switch" id="onBtn" type="button" role="switch" aria-label="${esc(tt('goOnline'))}"><span></span></button></div>
      <div class="kpis" id="rk">${kpi(tt('todayEarn'), '—')}${kpi(tt('rTrips'), '—')}${kpi(tt('rCash'), '—')}</div>
      <div id="rMoney"></div>
      <div id="trip"></div>
      <section id="offersSec"><div class="sec-head"><h2>${esc(tt('rOffers'))}</h2><span class="live-dot" id="offLive"></span></div><div class="stack" id="offers">${skeleton(1)}</div></section>
      <div id="rateLast"></div>
      <details class="card more"><summary>${esc(tt('rWeek'))}</summary><div id="rWeekBody"></div></details>
      <details class="card more"><summary>${esc(tt('profile'))}</summary><div class="btn-row"><button class="btn ghost small" id="logout" type="button">${esc(tt('logout'))}</button><button class="link-btn danger" id="delAcct" type="button">${esc(tt('deleteAccount'))}</button></div></details>`);
    bindProfileForms(u);
    $$('[data-go]', root).forEach((b) => { b.onclick = () => { location.hash = b.dataset.go; }; });
    let me = u; let lastTrip = null;
    const paintOnline = () => {
      $('#onTxt').textContent = me.online ? tt('rOn') : tt('rOff');
      $('#onSub').textContent = me.online ? tt('rOnSub') : tt('rOffSub');
      $('#onBtn').setAttribute('aria-checked', String(!!me.online));
      $('#onBtn').classList.toggle('on', !!me.online);
      $('#onCard').classList.toggle('on', !!me.online);
    };
    paintOnline();
    $('#onBtn').onclick = async () => {
      const want = !me.online;
      const l = want ? await getLoc() : null;
      if (want && !l) return;
      const r = await api('/api/rider/status', { online: want, ...(l || {}) });
      if (r.ok) { me = r.data; P.user = r.data; paintOnline(); load(); if (me.online) Presence.start(); else Presence.end(); } else toast(errText(r));
    };
    // in a browser tab there is no background presence: refresh the position quietly while online
    const heartbeat = () => {
      if (!me.online || !('geolocation' in navigator) || (window.GMNative && window.GMNative.isNative)) return;
      navigator.geolocation.getCurrentPosition(async (p) => {
        P.lastLoc = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
        if (!me.online) return; // went offline while the phone was finding its position
        const r = await api('/api/rider/status', { online: true, ...P.lastLoc }); if (r.ok) me = r.data;
      }, () => {}, { maximumAge: 60000, timeout: 15000 });
    };

    const paintSummary = (d) => {
      $('#rk').innerHTML = kpi(tt('todayEarn'), money(d.today.earned), d.today.km ? d.today.km + ' km' : '', 'brand') + kpi(tt('rTrips'), String(d.today.trips)) + kpi(tt('rCash'), money(d.cashHeld), d.cashHeld ? esc(tt('rCashSub')) : '', d.cashHeld ? 'hot' : '');
      const mBox = $('#rMoney');
      const mHtml = `${d.cashByStore.map((x) => `<p class="warn-line">${esc(tt('rHandTo', x.amount.toLocaleString('en-IN'), x.name))}</p>`).join('')}<button class="wallet-row" data-go="#/rewards" type="button"><span>${esc(tt('rWallet'))}</span><b>${money(d.balance)}</b><span class="link">${esc(tt('rWithdraw'))} ${ic('chev', 16)}</span></button>`;
      if (mBox.dataset.html !== mHtml) { // redrawn only on change, so a tap is never lost to the 4-second refresh
        mBox.dataset.html = mHtml; mBox.innerHTML = mHtml;
        $$('[data-go]', mBox).forEach((b) => { b.onclick = () => { location.hash = b.dataset.go; }; });
      }
      if (d.vehicleNo && $('#rVeh')) $('#rVeh').textContent = ' · ' + d.vehicleNo;
      $('#rWeekBody').innerHTML = `<div class="kpis">${kpi(tt('rTripsWeek'), String(d.week.trips))}${kpi(tt('rEarnWeek'), money(d.week.earned))}${kpi(tt('rKm'), d.week.km + ' km')}</div>
        <h3 class="ledger-h">${esc(tt('rRecent'))}</h3><ul class="plain">${d.recent.length ? d.recent.map((x) => `<li><span>${esc(A.titleCase(x.part).slice(0, 34))} <small class="muted">${esc(x.id)}${x.km != null ? ' · ' + x.km + ' km' : ''} · ${esc(ago(x.at))}</small></span><b class="ok">${money(x.pay)}</b></li>`).join('') : `<li class="muted small">${esc(tt('rNoTrips'))}</li>`}</ul>`;
    };

    const tripMap = (c, o, to, label, km) => {
      const m = el('<div class="map-wrap"><div class="map-box small"></div><div class="map-cap"></div></div>'); c.appendChild(m);
      drawMap($('.map-box', m), { me: o.riderLoc || P.lastLoc, other: to, otherLabel: label, km, meEmoji: '🛵' });
    };
    const paintTrip = (o) => {
      const box = $('#trip');
      const key = o ? JSON.stringify([o.id, o.status, o.riderStage, o.due]) : '';
      if (box.dataset.key === key) return;
      box.dataset.key = key;
      if (!o) { box.innerHTML = ''; return; }
      const stage = o.status === 'out_for_delivery' ? 3 : o.riderStage === 'at_store' ? 2 : 1;
      const steps = [tt('rStep1'), tt('rStep2'), tt('rStep3')];
      const pk = o.pickup || {};
      const c = el(`<section class="card trip-card"><ol class="stepper trip-steps">${steps.map((l, i) => `<li class="${i + 1 < stage ? 'is-done' : i + 1 === stage ? 'is-active' : ''}"><span class="dot">${i + 1 < stage ? '✓' : i + 1}</span><span class="lab">${esc(l)}</span></li>`).join('')}</ol>
        <div class="trip-head"><div><small class="muted">${esc(stage === 3 ? tt('rDeliverTo') : tt('rPickupAt'))}</small><b>${esc(stage === 3 ? (o.customer ? o.customer.name : '') : (pk.name || ''))}</b>
        <small class="muted">${esc(A.titleCase(o.part))} × ${o.qty} · ${esc(o.id)}${stage < 3 && pk.address ? ' · ' + esc(pk.address) : ''}</small></div><div class="trip-pay"><b>${money(o.riderPay || 0)}</b><small>${esc(tt('rYouEarn'))}</small></div></div></section>`);
      if (o.due > 0) c.appendChild(el(`<p class="warn-line">${esc(tt('rCollect', o.due.toLocaleString('en-IN')))}</p>`));
      if (stage < 3) {
        tripMap(c, o, pk.loc, pk.name, pk.km);
        const row = el('<div class="btn-row"></div>');
        if (pk.phone) row.appendChild(el(`<a class="btn ghost small" href="tel:+91${esc(pk.phone)}">${ic('phone', 16)}${esc(tt('callStore'))}</a>`));
        if (o.directions) row.appendChild(el(`<a class="btn ghost small" target="_blank" rel="noopener" href="${esc(o.directions)}">${ic('pin', 16)}${esc(tt('navigate'))}</a>`));
        c.appendChild(row);
        if (stage === 2) c.appendChild(el(`<p class="dcode"><span>${esc(tt('rShowId'))}</span><b>${esc(o.id.replace(/^GM-/, ''))}</b><small>${esc(tt('rShowIdSub'))}</small></p>`));
        if (stage === 1) {
          const next = el(`<button class="btn big" type="button">${ic('pin', 20)}${esc(tt('rAtStore'))}</button>`);
          next.onclick = async () => { next.disabled = true; const x = await api(`/api/orders/${o.id}/status`, { status: 'at_store' }); next.disabled = false; if (!x.ok) toast(errText(x)); load(); };
          c.appendChild(next);
        } else c.appendChild(el(`<div class="wait-box"><span class="radar small"></span><div><b>${esc(tt('rWaitStore'))}</b><small class="muted">${esc(tt('rWaitStoreSub'))}</small></div></div>`));
        const back = el(`<button class="link-btn danger" type="button">${esc(tt('rRelease'))}</button>`);
        back.onclick = async () => { if (!window.confirm(tt('rReleaseAsk'))) return; const x = await api(`/api/orders/${o.id}/status`, { status: 'released' }); if (!x.ok) toast(errText(x)); else lastTrip = null; Track.stop(); load(); };
        c.appendChild(back);
      } else deliverControls(o, c, load);
      box.innerHTML = ''; box.appendChild(c);
      Track.start(`/api/orders/${o.id}/location`, () => {}); // the store and the customer follow the rider on the map
    };

    const offerCard = (x) => {
      const c = el(`<div class="card offer-card hot ride-offer" data-offer="${esc(x.id)}"><div class="ro-top"><div><b class="ro-pay">${money(x.pay)}</b><small class="muted">${esc(tt('rYouEarn'))}</small></div><span class="badge">${esc(tt('rItems', x.items))}</span></div>
        <ol class="plain ro-route"><li><span class="ro-dot"></span><span><b>${esc(x.pickup.name)}</b><small>${esc(tt('away', x.pickup.km, x.pickup.eta))}</small></span></li><li><span class="ro-dot end"></span><span><b>${esc(tt('rDrop'))}</b><small>${esc(tt('rTrip', x.drop.km))}</small></span></li></ol>
        ${x.cash > 0 ? `<p class="warn-line">${esc(tt('rCollect', x.cash.toLocaleString('en-IN')))}</p>` : ''}${cd(x.expiresAt, 5)}
        <div class="btn-row"><button class="btn" data-take type="button">${ic('check', 18)}${esc(tt('rAccept'))}</button><button class="btn ghost" data-skip type="button">${esc(tt('rSkip'))}</button></div></div>`);
      const take = $('[data-take]', c); const skip = $('[data-skip]', c);
      take.onclick = async () => { take.disabled = skip.disabled = true; const r = await api(`/api/orders/${x.id}/rider-accept`, {}); if (r.ok) toast(tt('rTook')); else { toast(errText(r)); take.disabled = skip.disabled = false; } load(); };
      skip.onclick = async () => { take.disabled = skip.disabled = true; await api(`/api/orders/${x.id}/rider-skip`, {}); c.remove(); load(); };
      return c;
    };
    const paintOffers = (list) => {
      const sec = $('#offersSec'); const box = $('#offers');
      sec.hidden = list === null;
      if (list === null) return;
      $('#offLive').hidden = !me.online;
      const mode = !me.approved ? 'unapproved' : !me.online ? 'offline' : list.length ? 'list' : 'empty';
      if (mode !== 'list') {
        if (box.dataset.mode === mode) return;
        box.dataset.mode = mode;
        box.innerHTML = mode === 'unapproved' ? `<p class="empty">${ic('clock', 26)}<span>${esc(tt('notApproved'))}</span></p>`
          : mode === 'offline' ? `<p class="empty">${ic('bolt', 26)}<span>${esc(tt('rGoOnline'))}</span></p>`
            : `<div class="wait-box"><span class="radar"></span><div><b>${esc(tt('rLooking'))}</b><small class="muted">${esc(tt('rLookingSub'))}</small></div></div>`;
        return;
      }
      if (box.dataset.mode !== 'list') { box.dataset.mode = 'list'; box.innerHTML = ''; }
      // cards are added and removed by id, never reordered, so nothing moves under the rider's finger
      const ids = new Set(list.map((x) => x.id));
      $$('[data-offer]', box).forEach((c) => { if (!ids.has(c.dataset.offer)) c.remove(); });
      for (const x of list) if (!$(`[data-offer="${CSS.escape(x.id)}"]`, box)) box.appendChild(offerCard(x));
      countdowns(box);
    };
    const paintRate = (o) => {
      const box = $('#rateLast');
      const key = o && o.customer && !o.rated.includes(o.customer.id) ? o.id : '';
      if (box.dataset.key === key) return;
      box.dataset.key = key;
      box.innerHTML = '';
      if (key) { const c = el(`<section class="card"><small class="muted">${esc(A.titleCase(o.part))} · ${esc(o.id)}</small></section>`); c.appendChild(ratingForm('order', o.id, o.customer)); box.appendChild(c); }
    };

    const load = async () => {
      if (typingIn('#trip form, #rateLast form')) return;
      const [s, mine, offers] = await Promise.all([api('/api/rider/summary'), api('/api/orders/mine'),
        me.online ? api('/api/rider/offers') : Promise.resolve({ ok: true, data: [] })]);
      if (!$('#trip')) return;
      if (s.ok) { paintSummary(s.data); if (s.data.online !== me.online) { me = { ...me, online: s.data.online }; paintOnline(); } }
      if (!mine.ok) return; // a network blip must not look like the trip was taken away
      const rows = mine.data.filter((o) => o.riderId === u.id);
      const trip = rows.find((o) => ['packed', 'out_for_delivery'].includes(o.status)) || null;
      if (lastTrip && !trip) { const d = rows.find((o) => o.id === lastTrip); toast(d && d.status === 'delivered' ? tt('rDone', d.riderPay || 0) : tt('rTripGone')); }
      lastTrip = trip ? trip.id : null;
      paintTrip(trip);
      paintOffers(trip ? null : (offers.ok ? offers.data : []));
      paintRate(rows.find((o) => o.status === 'delivered'));
    };
    await load();
    every(4000, load);
    every(60000, heartbeat);
  }

  // ---------------------------------------------------------------- admin ----
  async function renderAdmin(tab) {
    const u = await guard(['admin'], '#/admin');
    if (!u) return;
    tab = tab || 'dashboard';
    const tabs = ['dashboard', 'kyc', 'money', 'returns', 'users', 'jobs', 'ratings', 'overview'];
    const root = page(`<div class="page-head"><h1>${esc(tt('adminTitle'))}</h1><button class="btn small ghost" id="toLedger" type="button">${esc(tt('ledgerTitle'))}</button></div>
      <div class="tabs" role="tablist">${tabs.map((t) => `<button role="tab" aria-selected="${t === tab}" data-tab="${t}" type="button">${esc(t === 'kyc' ? tt('kycTab') : t === 'money' ? tt('moneyTab') : t === 'returns' ? tt('returnsTab') : tt(t))}</button>`).join('')}</div><div id="ab">${skeleton(4)}</div>`);
    $$('[data-tab]', root).forEach((b) => { b.onclick = () => renderAdmin(b.dataset.tab); });
    $('#toLedger').onclick = () => { location.hash = '#/ledger'; };
    const box = $('#ab');
    if (tab === 'dashboard') {
      const r = await api('/api/admin/kpis');
      if (!r.ok) { box.innerHTML = `<p class="card">${esc(errText(r))}</p>`; return; }
      const k = r.data;
      const maxSales = Math.max(1, ...k.shops.map((s) => s.sales));
      box.innerHTML = `<div class="kpis big">${kpi(tt('gmv'), compact(k.gmv), `${esc(tt('repairs'))} ${compact(k.repairGmv)} · ${esc(tt('partsSales'))} ${compact(k.partsGmv)}`, 'brand')}
          ${kpi(tt('jobs'), String(k.jobs), `${k.activeJobs} ${esc(tt('liveNow'))}`)}${kpi(tt('medianAccept'), k.medianAcceptMin != null ? k.medianAcceptMin + ' ' + esc(tt('min')) : '—')}
          ${kpi(tt('avgRating'), k.avgRating != null ? '★ ' + k.avgRating : '—')}${kpi(tt('feeRev'), compact(k.feeRevenue || 0))}${kpi(tt('creditVol'), compact(k.creditVolume || 0), `${esc(tt('creditCost'))} ${compact(k.creditCost || 0)}`)}${kpi(tt('planRev'), compact(k.planRevenue || 0))}${kpi(tt('onlineMech'), `${k.onlineMechanics}<small>/${k.mechanics}</small>`)}${kpi(tt('onlinePay'), k.onlineShare + '%')}</div>
        <div class="chart-pair"><section class="card"><div class="sec-head"><h3>${esc(tt('jobsPerDay'))}</h3><small class="muted">14 ${esc(tt('days'))}</small></div>${bars(k.series, 'jobs')}</section>
        <section class="card"><div class="sec-head"><h3>${esc(tt('gmvPerDay'))}</h3><small class="muted">${compact(k.series.reduce((a, d) => a + d.gmv, 0))}</small></div>${bars(k.series, 'gmv', money)}</section></div>
        <div class="two-col"><section class="card"><h3>${esc(tt('storeSales'))}</h3><ul class="hbars">${k.shops.map((s) => `<li><span>${esc(s.name)}${s.warehouse ? ` <span class="badge wh">${esc(tt('warehouse'))}</span>` : ''}</span><div class="hb"><i class="${s.warehouse ? 'wh' : ''}" data-w="${Math.round((s.sales / maxSales) * 100)}"></i></div><b>${compact(s.sales)}</b></li>`).join('')}</ul></section>
        <section class="card"><h3>${esc(tt('topMech'))}</h3><ul class="plain lead">${k.top.map((m, i) => `<li><span><b class="rank">${i + 1}</b>${esc(m.name)}</span><span>${m.jobs} ${esc(tt('jobs'))}${m.rating ? ' · ★ ' + m.rating : ''}</span></li>`).join('')}</ul></section></div>`;
      $$('.hb i', box).forEach((i) => { i.style.width = i.dataset.w + '%'; });
    }
    if (tab === 'kyc') {
      const r = await api('/api/admin/kyc');
      const rows = r.ok ? r.data : [];
      const docs = (x) => (x.docs || []).map((dc) => (dc.mime === 'application/pdf'
        ? `<a class="kyc-doc pdf" href="${esc(dc.url)}" target="_blank" rel="noopener">${esc(tt(dc.side === 'back' ? 'kycBack' : 'kycFront'))} · ${esc(tt('docPdf'))}</a>`
        : `<a class="kyc-doc" href="${esc(dc.url)}" target="_blank" rel="noopener" title="${esc(tt('openDoc'))}"><img src="${esc(dc.url)}" alt="${esc(tt(dc.side === 'back' ? 'kycBack' : 'kycFront'))}" loading="lazy"></a>`)).join('');
      box.innerHTML = rows.length ? `<div class="list">${rows.map((x) => `<div class="row-card static kyc-review">${avatar(x)}<div><b>${esc(x.name)}</b> <small class="muted">${esc(roleName(x.role))} · ${esc(x.phone)}</small><small>${esc(x.kyc.legalName)}${x.kyc.businessName ? ' · ' + esc(x.kyc.businessName) : ''} · ${esc(x.kyc.idType)} ••${esc(x.kyc.idLast4)}</small><small>${esc(x.kyc.address)}${x.kyc.city ? ', ' + esc(x.kyc.city) : ''}</small>
        ${(x.docs || []).length ? `<div class="kyc-docs">${docs(x)}</div>` : ''}<label class="field kyc-note"><span>${esc(tt('kycRejectWhy'))}</span><input data-kn="${esc(x.id)}" maxlength="120"></label></div>
        <div class="btn-row"><button class="btn small" data-kv="${esc(x.id)}" type="button">${esc(tt('verify'))}</button><button class="btn small ghost" data-kr="${esc(x.id)}" type="button">${esc(tt('reject'))}</button></div></div>`).join('')}</div><p class="muted small">${esc(tt('kycDocsGone'))}</p>` : `<p class="empty">${ic('check', 28)}<span>${esc(tt('noKyc'))}</span></p>`;
      const note = (id) => { const i = $$('[data-kn]', box).find((n) => n.dataset.kn === id); return i ? i.value.trim() : ''; };
      $$('[data-kv]', box).forEach((b) => { b.onclick = async () => { const x = await api('/api/admin/kyc/' + b.dataset.kv, { action: 'verify', note: note(b.dataset.kv) }); if (!x.ok) toast(errText(x)); renderAdmin('kyc'); }; });
      $$('[data-kr]', box).forEach((b) => { b.onclick = async () => { const why = note(b.dataset.kr); if (!why) { toast(errText({ data: { error: 'note_required' } })); return; } const x = await api('/api/admin/kyc/' + b.dataset.kr, { action: 'reject', note: why }); if (!x.ok) toast(errText(x)); renderAdmin('kyc'); }; });
    }
    if (tab === 'returns') {
      const [rp, rl] = await Promise.all([api('/api/admin/returns/report'), api('/api/returns')]);
      const rep = rp.ok ? rp.data : { returns: 0, returnRate: 0, wrongFit: [] }; const rows = rl.ok ? rl.data : [];
      box.innerHTML = `<div class="kpis">${kpi(tt('returnsTab'), String(rep.returns))}${kpi(tt('retRate'), rep.returnRate + '%')}${kpi(tt('refundBtn'), compact(rep.refunded || 0))}</div>
        ${rep.wrongFit.length ? `<section class="card"><h3>${esc(tt('wrongFitTitle'))}</h3><ul class="plain lead">${rep.wrongFit.map((x) => `<li><span>${esc(x.code)} <small class="muted">${esc(A.titleCase(x.part).slice(0, 34))}</small></span><b>${x.count}</b></li>`).join('')}</ul></section>` : ''}
        <div class="list">${rows.map((x) => `<div class="row-card static"><span class="ri">${ic('box', 18)}</span><div><b>${esc(A.titleCase(x.part))} × ${x.qty}</b><small>${esc(tt('reasons')[x.reason])} · ${money(x.refundDue)} · ${esc(tt('retStatus')[x.status] || x.status)}</small>${x.status === 'received' && x.refundError ? `<small class="warn-line">${esc(tt('refundRetry').replace('{n}', money((x.refundParts || []).reduce((a, d) => a + d.amount, 0))))}</small>` : ''}</div>
        ${x.status === 'received' ? `<button class="btn small" data-rf="${esc(x.id)}" type="button">${esc(tt(x.refundError ? 'retryRefund' : 'refundBtn'))}</button>` : ''}</div>`).join('')}</div>`;
      $$('[data-rf]', box).forEach((b) => { b.onclick = async () => { let x = await api(`/api/returns/${b.dataset.rf}/refund`, {}); if (!x.ok && x.data && x.data.error === 'reference_required_for_manual_refund') { const ref = window.prompt(tt('refRef')); if (!ref) return; x = await api(`/api/returns/${b.dataset.rf}/refund`, { reference: ref }); } toast(x.ok ? tt('saved') : errText(x)); renderAdmin('returns'); }; });
    }
    if (tab === 'money') {
      const r = await api('/api/admin/settlements');
      const rows = r.ok ? r.data : [];
      box.innerHTML = `<div class="list">${rows.map((x) => `<div class="row-card static">${avatar({ name: x.name, role: x.role })}<div><b>${esc(x.name)}</b> <small class="muted">${esc(roleName(x.role))}</small><small>${x.role === 'rider' ? `${esc(tt('rEarned'))} ${money(x.earned)} · ${esc(tt('cashHeldBy'))} ${money(x.cashHeld)} · ${esc(tt('bonus'))} ${money(x.bonus)}` : `${esc(tt('online'))} ${money(x.online)} · ${esc(tt('cash'))} ${money(x.cash)} · ${esc(tt('feesPaid'))} ${money(x.feeTotal)} · ${esc(tt('bonus'))} ${money(x.bonus)}${x.refunds ? ' · ' + esc(tt('refunds')) + ' ' + money(x.refunds) : ''}`}</small>
        ${x.request ? `<small class="warn-line">${esc(tt('poAsked', x.request.amount.toLocaleString('en-IN'), x.request.upi))} · ${esc(ago(x.request.createdAt))}</small>` : ''}</div>
        <div class="btn-row"><b class="${x.balance < 0 ? 'due' : ''}">${money(x.balance)}</b>${x.request ? `<button class="btn small" data-settle="${esc(x.id)}" type="button" ${x.cashHeld > 0 ? 'disabled' : ''}>${esc(tt('payRequest', x.request.amount.toLocaleString('en-IN')))}</button><button class="btn small ghost" data-po-no="${esc(x.id)}" type="button">${esc(tt('rejectBtn'))}</button>${x.cashHeld > 0 ? `<button class="btn small ghost" data-cashclear="${esc(x.id)}" data-amt="${x.cashHeld}" type="button">${esc(tt('cashClear', x.cashHeld.toLocaleString('en-IN')))}</button>` : ''}`
          : x.cashHeld > 0 ? `<button class="btn small ghost" data-cashclear="${esc(x.id)}" data-amt="${x.cashHeld}" type="button">${esc(tt('cashClear', x.cashHeld.toLocaleString('en-IN')))}</button>`
          : x.balance > 0 ? `<button class="btn small" data-settle="${esc(x.id)}" data-amt="${x.balance}" type="button">${esc(tt('settle'))}</button>` : ''}</div></div>`).join('')}</div>`;
      // an open request is paid for exactly what was asked; the server takes the amount from the request
      $$('[data-settle]', box).forEach((b) => { b.onclick = async () => { const ref = window.prompt(tt('utrAsk')); if (!ref) return; const x = await api('/api/admin/settlements/' + b.dataset.settle, { ...(b.dataset.amt ? { amount: Number(b.dataset.amt) } : {}), reference: ref }); toast(x.ok ? tt('saved') : errText(x)); renderAdmin('money'); }; });
      // a store never confirmed the rider's cash: staff check with the store, then settle it with a note
      $$('[data-cashclear]', box).forEach((b) => { b.onclick = async () => { const note = window.prompt(tt('cashClearAsk')); if (!note) return; const x = await api('/api/admin/rider-cash/' + b.dataset.cashclear, { amount: Number(b.dataset.amt), note }); toast(x.ok ? tt('saved') : errText(x)); renderAdmin('money'); }; });
      $$('[data-po-no]', box).forEach((b) => { b.onclick = async () => { const note = window.prompt(tt('rejNote')); if (!note) return; const x = await api('/api/admin/settlements/' + b.dataset.poNo, { reject: true, note }); toast(x.ok ? tt('saved') : errText(x)); renderAdmin('money'); }; });
    }
    if (tab === 'users') {
      const r = await api('/api/admin/users');
      const rows = (r.ok ? r.data : []).filter((x) => x.phone);
      box.innerHTML = `<div class="list">${rows.map((x) => `<div class="row-card static">${avatar(x)}<div><b>${esc(x.name)}</b>${x.warehouse ? ` <span class="badge wh">${esc(tt('warehouse'))}</span>` : ''}<small>${esc(x.phone)} · ${x.rating ? '★ ' + x.rating + ' (' + x.ratingCount + ') · ' : ''}${esc(x.kind || '')}</small></div>
          <div class="btn-row"><select data-role="${esc(x.id)}" aria-label="role">${['customer', 'mechanic', 'shop', 'rider', 'admin', 'accountant'].map((ro) => `<option value="${ro}" ${ro === x.role ? 'selected' : ''}>${esc(roleName(ro))}</option>`).join('')}</select>
          ${x.approved ? '' : `<button class="btn small" data-approve="${esc(x.id)}" type="button">${esc(tt('approve'))}</button>`}
          ${x.role === 'shop' ? `<button class="btn small ghost" data-wh="${esc(x.id)}" data-v="${x.warehouse ? '0' : '1'}" type="button">${esc(x.warehouse ? '− ' + tt('warehouse') : '+ ' + tt('warehouse'))}</button>` : ''}
          <button class="btn small ghost" data-block="${esc(x.id)}" data-v="${x.blocked ? '0' : '1'}" type="button">${esc(x.blocked ? tt('unblock') : tt('block'))}</button>
          ${['admin', 'accountant'].includes(x.role) ? '' : `<button class="link-btn danger" data-erase="${esc(x.id)}" data-name="${esc(x.name)}" type="button">${esc(tt('eraseBtn'))}</button>`}</div></div>`).join('')}</div>`;
      // an erasure request made by phone or email: personal data goes, legally required records stay anonymised
      $$('[data-erase]', box).forEach((b) => { b.onclick = async () => {
        const reason = window.prompt(tt('eraseAsk', b.dataset.name)); if (!reason) return;
        const x = await api(`/api/admin/users/${b.dataset.erase}/erase`, { reason }); toast(x.ok ? tt('erased') : errText(x)); renderAdmin('users');
      }; });
      $$('[data-approve]', box).forEach((b) => { b.onclick = async () => { await api('/api/admin/users/' + b.dataset.approve, { approved: true }); renderAdmin('users'); }; });
      $$('[data-wh]', box).forEach((b) => { b.onclick = async () => { await api('/api/admin/users/' + b.dataset.wh, { isWarehouse: b.dataset.v === '1' }); renderAdmin('users'); }; });
      $$('[data-block]', box).forEach((b) => { b.onclick = async () => { const r2 = await api('/api/admin/users/' + b.dataset.block, { blocked: b.dataset.v === '1' }); if (!r2.ok) toast(errText(r2)); renderAdmin('users'); }; });
      $$('[data-role]', box).forEach((s) => { s.onchange = async () => { const r2 = await api('/api/admin/users/' + s.dataset.role, { role: s.value }); toast(r2.ok ? tt('saved') : errText(r2)); }; });
    }
    if (tab === 'jobs') {
      const r = await api('/api/admin/jobs');
      box.innerHTML = `<div class="list">${(r.ok ? r.data : []).slice(0, 60).map((j) => `<button class="row-card" data-job="${esc(j.id)}" type="button"><span class="ri">${ic('wrench', 18)}</span><div><b>${esc(j.problem)}</b><small>${esc(j.customer ? j.customer.name : '')} → ${esc(j.mechanic ? j.mechanic.name : '—')}${j.bill ? ' · ' + money(j.bill.total) : ''} · ${esc(ago(j.createdAt))}</small></div>${statusChip('jobStatus', j.status)}</button>`).join('') || `<p class="muted">${esc(tt('noJobs'))}</p>`}</div>`;
      $$('[data-job]', box).forEach((b) => { b.onclick = () => { location.hash = '#/job/' + b.dataset.job; }; });
    }
    if (tab === 'ratings') {
      const r = await api('/api/admin/ratings');
      box.innerHTML = `<div class="list">${(r.ok ? r.data : []).map((x) => `<div class="row-card static"><span class="ri">${A.STAR}</span><div><b>★ ${x.stars}</b> ${esc(roleName(x.fromRole))} → ${esc(roleName(x.toRole))}<small>${esc(x.comment || '')}</small></div>${x.comment ? `<button class="btn small ghost" data-hide="${esc(x.id)}" data-v="${x.hidden ? '0' : '1'}" type="button">${esc(x.hidden ? tt('hidden') : tt('hide'))}</button>` : ''}</div>`).join('') || '<p class="muted">—</p>'}</div>`;
      $$('[data-hide]', box).forEach((b) => { b.onclick = async () => { await api(`/api/admin/ratings/${b.dataset.hide}/hide`, { hidden: b.dataset.v === '1' }); renderAdmin('ratings'); }; });
    }
    if (tab === 'overview') {
      const r = await api('/api/admin');
      const d = r.ok ? r.data : { totals: {} };
      box.innerHTML = `<p class="muted">Storage: ${esc(d.storage || '')}</p><div class="kpis">${Object.entries(d.totals || {}).map(([k, v]) => kpi(k, String(v))).join('')}</div>
        <section class="card"><h3>Waitlist</h3><div class="table-wrap"><table><tr><th>state</th><th>phone</th><th>part</th></tr>${(d.waitlist || []).map((w) => `<tr><td>${esc(w.state)}</td><td>${esc(w.phone)}</td><td>${esc(w.partId)}</td></tr>`).join('')}</table></div></section>
        <section class="card"><h3>Diagnosis feedback</h3><div class="table-wrap"><table><tr><th>symptom</th><th>helpful</th><th>not helpful</th></tr>${(d.feedback || []).map((f) => `<tr><td>${esc(f.symptom)}</td><td>${f.helpful}</td><td>${f.notHelpful}</td></tr>`).join('')}</table></div></section>`;
    }
  }

  // ---------------------------------------------------------------- ledger ----
  async function renderLedger() {
    const u = await guard(['accountant'], '#/ledger');
    if (!u) return;
    page(skeleton(4));
    const r = await api('/api/payments');
    const rows = r.ok ? r.data : [];
    const sum = (f) => rows.filter(f).reduce((a, p) => a + p.amount, 0);
    const byMethod = {};
    rows.filter((p) => ['captured', 'recorded', 'confirmed'].includes(p.status)).forEach((p) => { byMethod[p.method] = (byMethod[p.method] || 0) + p.amount; });
    const total = Object.values(byMethod).reduce((a, v) => a + v, 0) || 1;
    const root = page(`<div class="page-head"><h1>${esc(tt('ledgerTitle'))}</h1><a class="btn small" href="/api/payments.csv" download="payments.csv">${esc(tt('csv'))}</a></div>
      <div class="kpis">${kpi(tt('methods').razorpay, compact(sum((p) => p.status === 'captured')), '', 'brand')}${kpi(tt('methods').cash + ' / UPI', compact(sum((p) => ['recorded', 'confirmed'].includes(p.status))))}${kpi(tt('payStatus').disputed, compact(sum((p) => p.status === 'disputed')))}${kpi(tt('reconcile'), String(rows.filter((p) => !p.reconciled && ['captured', 'confirmed', 'recorded'].includes(p.status)).length), '', 'hot')}</div>
      <section class="card"><h3>${esc(tt('method'))}</h3><div class="stackbar">${Object.entries(byMethod).map(([m, v]) => `<i class="m-${esc(m)}" data-w="${Math.round((v / total) * 100)}" title="${esc(tt('methods')[m] || m)}"></i>`).join('')}</div>
        <ul class="legend">${Object.entries(byMethod).map(([m, v]) => `<li><span class="sw m-${esc(m)}"></span>${esc(tt('methods')[m] || m)} · ${compact(v)}</li>`).join('')}</ul></section>
      <div class="list">${rows.slice(0, 150).map((p) => `<div class="row-card static"><span class="ri">${ic(p.method === 'razorpay' ? 'bolt' : 'check', 18)}</span><div><b>${money(p.amount)}</b> · ${esc(tt('methods')[p.method] || p.method)}${p.payMethod ? ' · ' + esc(p.payMethod) : ''}<small>${esc(p.id)} · ${esc(p.contextType)} ${esc(p.contextId)} · ${esc(ago(p.createdAt))}</small></div>
        ${statusChip('payStatus', p.status)}${p.reconciled ? `<span class="badge ok">${esc(tt('reconciled'))}</span>` : (['captured', 'confirmed', 'recorded'].includes(p.status) ? `<button class="btn small" data-rec="${esc(p.id)}" type="button">${esc(tt('reconcile'))}</button>` : '')}
        ${p.status === 'disputed' ? `<div class="btn-row">${p.disputeNote ? `<small class="muted">${esc(p.disputeNote)}</small>` : ''}<button class="btn small" data-res="${esc(p.id)}" data-v="1" type="button">${esc(tt('resolvePaid'))}</button><button class="btn small ghost" data-res="${esc(p.id)}" data-v="0" type="button">${esc(tt('resolveVoid'))}</button></div>` : ''}</div>`).join('')}</div>`);
    $$('.stackbar i', root).forEach((i) => { i.style.width = i.dataset.w + '%'; });
    $$('[data-res]', root).forEach((b) => { b.onclick = async () => { const x = await api(`/api/payments/${b.dataset.res}/resolve`, { valid: b.dataset.v === '1' }); if (x.ok) renderLedger(); else toast(errText(x)); }; });
    $$('[data-rec]', root).forEach((b) => { b.onclick = async () => { const x = await api(`/api/payments/${b.dataset.rec}/reconcile`, {}); if (x.ok) renderLedger(); else toast(errText(x)); }; });
  }


  // ------------------------------------------------------------- rewards / KYC ----
  // An ID photo as a data URL. Photos are downscaled on the phone (long side 1600 px, JPEG) so they upload fast.
  async function idFile(file, max) {
    if (!file) throw new Error('document_required');
    const read = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('bad_file')); r.readAsDataURL(blob); });
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type)) throw new Error('bad_file_type');
    if (file.type === 'application/pdf') { if (file.size > max) throw new Error('file_too_large'); return read(file); }
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * scale); cv.height = Math.round(img.naturalHeight * scale);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
      for (const q of [0.85, 0.7, 0.55]) { const out = cv.toDataURL('image/jpeg', q); if (out.length * 0.75 <= max) return out; }
    } catch (e) { if (file.size <= max) return read(file); }
    throw new Error('file_too_large');
  }

  // ------------------------------------------------------------------- KYC ----
  const kycChip = (st) => `<span class="chip-status ${{ verified: 's-completed', submitted: 's-billed', rejected: 's-cancelled' }[st] || ''}">${esc(st === 'verified' ? tt('kycVerified') : st === 'submitted' ? tt('kycSubmitted') : st === 'rejected' ? tt('kycRejected') : tt('kycNone'))}</span>`;
  const kycRow = (k) => { const st = (k && k.status) || 'none'; return `<section class="card kyc-row"><div><h3>${esc(tt('kycTitle'))}</h3>${kycChip(st)}</div><button class="btn ${st === 'verified' || st === 'submitted' ? 'ghost ' : ''}small" data-go="#/kyc" type="button">${esc(tt(st === 'verified' || st === 'submitted' ? 'kycView' : 'kycStart'))}</button></section>`; };

  async function renderKyc() {
    const u = await guard(['mechanic', 'shop', 'rider'], '#/kyc');
    if (!u) return;
    page(skeleton(2));
    const r = await api('/api/rewards');
    if (!r.ok) { page(`<p class="card">${esc(errText(r))}</p>`); return; }
    const d = r.data; const k = d.kyc || {};
    try { // back from DigiLocker: /?kyc=ok#/kyc
      const back = new URLSearchParams(location.search).get('kyc');
      if (back) { history.replaceState(null, '', location.pathname + location.hash); toast(back === 'ok' ? tt('kycVerified') : errText({ data: { error: back } })); }
    } catch (e) { /* old browser */ }
    const root = page(`<div class="sub-head"><button class="link-btn" data-go="#/rewards" type="button">‹ ${esc(tt('rewards'))}</button><h1>${esc(tt('kycTitle'))}</h1><p class="muted small">${esc(tt('kycWhy'))}</p></div>
      <section class="card" id="kycBox"></section>`);
    root.classList.add('compact');
    $$('[data-go]', root).forEach((b) => { b.onclick = () => { location.hash = b.dataset.go; }; });
    {
      const box = $('#kycBox', root); const st = k.status || 'none'; const opt = d.kycOptions || {};
      const chipCls = { verified: 's-completed', submitted: 's-billed', rejected: 's-cancelled' }[st] || '';
      let head = `<p class="kyc-status"><span class="chip-status ${chipCls}">${esc(st === 'verified' ? tt('kycVerified') : st === 'submitted' ? tt('kycSubmitted') : st === 'rejected' ? tt('kycRejected') : tt('kycNone'))}</span>${k.method && st !== 'none' ? ` <small class="muted">${esc(tt('kycVia', k.method))}${k.idLast4 ? ' · ••' + esc(k.idLast4) : ''}</small>` : ''}</p>`;
      if (st === 'rejected' && k.note) head += `<p class="muted small">${esc(tt('kycReason'))}: ${esc(k.note)}</p>`;
      if ((k.docs || []).some((x) => x.deletedAt)) head += `<p class="muted small">${esc(tt('kycDocsGone'))}</p>`;
      if (st === 'verified') box.innerHTML = head;
      else if (st === 'submitted') box.innerHTML = head + `<p class="muted small">${esc(tt('kycUploadNote'))}</p>`;
      else {
        const accept = (opt.types || ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']).join(',');
        const way = (w, title, sub, icon, extra = '') => `<label class="kyc-way"><input type="radio" name="kway" value="${w}"${opt.digilocker ? (w === 'digi' ? ' checked' : '') : (w === 'up' ? ' checked' : '')}${w === 'digi' && !opt.digilocker ? ' disabled' : ''}><span class="kw-ic">${ic(icon, 22)}</span><span class="kw-t"><b>${esc(tt(title))}${extra}</b><small>${esc(tt(sub))}</small></span></label>`;
        box.innerHTML = head + (opt.digilocker ? `<fieldset class="kyc-pick"><legend>${esc(tt('kycChoose'))}</legend>
          ${way('digi', 'kycWayDigi', 'kycWayDigiSub', 'check', opt.digilocker ? ` <span class="badge">${esc(tt('kycBest'))}</span>` : '')}
          ${way('up', 'kycWayUp', 'kycWayUpSub', 'user')}</fieldset>` : '') + `
          <div class="kyc-panel" id="kpDigi"${opt.digilocker ? '' : ' hidden'}><p class="muted small">${esc(tt('kycDigiHint'))}</p><button class="btn" id="kycDigi" type="button">${esc(tt('kycDigiGo'))}</button></div>
          <form class="form kyc-panel" id="kf"${opt.digilocker ? ' hidden' : ''}><h4 class="kyc-group">${esc(tt('kycIdGroup'))}</h4><label class="field"><span>${esc(tt('idType'))}</span><select name="idType"><option value="aadhaar">Aadhaar</option><option value="pan">PAN</option><option value="driving_licence">Driving licence</option><option value="voter">Voter ID</option></select></label>
          <label class="field"><span>${esc(tt('idLast4'))}</span><input name="idLast4" maxlength="4" required></label>
          <label class="field"><span>${esc(tt('kycFront'))}</span><input type="file" name="front" accept="${accept}" required></label>
          <label class="field"><span>${esc(tt('kycBack'))}</span><input type="file" name="back" accept="${accept}"></label>
          <p class="muted small">${esc(tt('kycUploadNote'))}</p>
          <h4 class="kyc-group">${esc(tt('kycYouGroup'))}</h4>
          <label class="field"><span>${esc(tt('legalName'))}</span><input name="legalName" maxlength="80" required></label>
          <label class="field"><span>${esc(tt('bizName'))}</span><input name="businessName" maxlength="80"></label>
          <label class="field"><span>${esc(tt('address'))}</span><input name="address" maxlength="160" required></label>
          <label class="field"><span>${esc(tt('city'))}</span><input name="city" maxlength="40"></label>
          <p class="muted small">${esc(tt('kycNote'))}</p><button class="btn" type="submit">${esc(tt('submit'))}</button></form>`;
        $('#kycDigi').onclick = async () => { const x = await api('/api/kyc/digilocker/start'); if (x.ok) location.href = x.data.url; else toast(errText(x)); };
        $$('input[name=kway]', box).forEach((r) => { r.onchange = () => { const up = r.value === 'up'; $('#kf').hidden = !up; $('#kpDigi').hidden = up; }; });
        $('#kf').onsubmit = async (e) => {
          e.preventDefault(); const f = e.target; const btn = f.querySelector('[type=submit]');
          const max = (opt.maxFileMb || 2) * 1048576;
          let front; let back;
          try { front = await idFile(f.front.files[0], max); back = f.back.files[0] ? await idFile(f.back.files[0], max) : undefined; } catch (err) { toast(errText({ data: { error: err.message } })); return; }
          btn.disabled = true; btn.textContent = tt('kycSending');
          const x = await api('/api/kyc', { idType: f.idType.value, idLast4: f.idLast4.value, legalName: f.legalName.value, businessName: f.businessName.value, address: f.address.value, city: f.city.value, front, back });
          toast(x.ok ? tt('saved') : errText(x)); if (x.ok) renderKyc(); else { btn.disabled = false; btn.textContent = tt('submit'); }
        };
      }
        }
  }

  // mechanics and partner stores: money we collected for them, and a request to send it to their UPI
  function payoutCard(d) {
    const p = d.payout; const se = d.shopEarnings; const re = d.riderEarnings;
    const stats = re ? kpi(tt('available'), money(p.available), '', 'brand') + kpi(tt('rEarned'), money(re.earned)) + kpi(tt('rCashHold'), money(re.cashHeld), '', re.cashHeld ? 'hot' : '') + kpi(tt('paidOut'), money(re.paidOut))
      : se ? kpi(tt('balance'), money(p.balance), '', 'brand') + kpi(tt('held'), money(se.held)) + kpi(tt('refunds'), money(se.refunds)) + (se.riderCost ? kpi(tt('riderCost'), money(se.riderCost)) : '') + kpi(tt('paidOut'), money(se.paidOut))
      : kpi(tt('available'), money(p.available), '', 'brand');
    let action;
    if (p.open) action = `<p class="banner">${esc(tt('payoutOpen', p.open.amount.toLocaleString('en-IN'), p.open.upi))}</p>`;
    else if (!p.kycOk) action = `<p class="warn-line">${esc(tt('payoutKyc'))}</p>`;
    else if (p.cashHeld > 0) action = `<p class="warn-line">${esc(tt('payoutCash', p.cashHeld.toLocaleString('en-IN')))}</p>`;
    else if (p.available < p.min) action = `<p class="muted small">${esc(tt('payoutMin', p.min))}</p>`;
    else action = `<form class="form" id="poForm"><div class="row2"><label class="field"><span>${esc(tt('upiId'))}</span><input name="upi" required maxlength="60" autocomplete="off" spellcheck="false" placeholder="name@okaxis" value="${esc(p.upi)}"></label>
      <label class="field"><span>${esc(tt('amount'))}</span><input name="amt" type="number" inputmode="numeric" required min="${p.min}" max="${p.available}" value="${p.available}"></label></div>
      <button class="btn" type="submit">${ic('bolt', 18)}${esc(tt('withdraw'))}</button></form>`;
    const hist = p.history.length ? `<details class="fold"><summary>${esc(tt('payoutHist'))}</summary><ul class="plain">${p.history.map((h) => `<li><span>${money(h.amount)} <small class="muted">${esc(h.upi || '')} · ${esc(ago(h.paidAt || h.decidedAt || h.createdAt))}${h.reference ? ' · ' + esc(h.reference) : ''}${h.note ? ' · ' + esc(h.note) : ''}</small></span><b class="${h.status === 'rejected' ? 'due' : h.status === 'paid' ? 'ok' : ''}">${esc(tt('poStatus')[h.status] || h.status)}</b></li>`).join('')}</ul></details>` : '';
    return `<section class="card"><h3>${esc(tt('payoutTitle'))}</h3><div class="kpis">${stats}</div><p class="muted small">${esc(tt(re ? 'payoutHowRider' : 'payoutHow'))}</p>${action}${hist}</section>`;
  }

  async function renderRewards() {
    const u = await guard(null, '#/rewards');
    if (!u) return;
    page(skeleton(4));
    const r = await api('/api/rewards');
    if (!r.ok) { page(`<p class="card">${esc(errText(r))}</p>`); return; }
    const d = r.data; const k = d.kyc; const inc = d.incentives; const rp = d.reputation || {};
    const needsKyc = ['mechanic', 'shop', 'rider'].includes(d.role);
    const link = `${location.origin}/?ref=${d.refCode}`;
    const rr = d.refReward || { as: 'cash', next: 1, amount: inc.refBonus, tiers: [] };
    const reason = (key) => ({ kyc: tt('feeKyc'), profile: tt('feeProfile'), referrals: tt('feeReferrals'), onboarded: tt('feeOnboarded'), rating: tt('feeRating') }[key] || key);
    const root = page(`<div class="page-head"><h1>${esc(tt('rewards'))}</h1></div>
      <section class="card rep-card"><div class="rep-top">${avatar(u, 'lg')}<div><b>${esc(tt('repOverall'))}: ★ ${rp.overall != null ? rp.overall : '—'}</b> ${tierBadge(rp)}<small class="muted">${esc(tt('repScore'))}: ${rp.points || 0}/100 · ${esc(tt('refStats', d.referrals.total, d.referrals.verified))}</small></div></div>
        <p class="muted small">${esc(tt('repHow'))}</p></section>
      ${needsKyc ? kycRow(k) : ''}
      ${d.earnings ? `<section class="card"><h3>${esc(tt('walletTitle'))}</h3><div class="kpis">${kpi(tt('balance'), money(d.earnings.balance), '', 'brand')}${kpi(tt('bonus'), money(d.wallet.bonus))}${kpi(tt('feesPaid'), money(d.earnings.feeTotal))}${kpi(tt('paidOut'), money(d.earnings.paidOut))}</div>
        <p class="muted small">${esc(tt('online'))} ${money(d.earnings.online)} · ${esc(tt('cash'))} ${money(d.earnings.cash)}</p></section>
      <section class="card fee-card"><div class="fee-heading"><h3>${esc(tt('feeNow'))}</h3><strong class="fee-big">${d.feePct}%</strong></div>
        <dl class="fee-own"><dt>${esc(tt('feeOwn'))}</dt><dd><strong>${inc.own}%</strong></dd></dl>
        ${d.feeReasons.length ? `<div class="fee-section"><h3>${esc(tt('feeApplied'))}</h3>
          <ul class="plain fee-reductions">${d.feeReasons.map((x) => `<li><span>${esc(reason(x.key))}</span><b>${esc(tt('feeReduction', x.off))}</b></li>`).join('')}</ul></div>` : ''}
        <details class="fold fee-section"><summary>${esc(tt('feeHow'))}</summary>
          <dl class="fee-rules">
            <div><dt>${esc(tt('feeKyc'))}</dt><dd>${esc(tt('feeReduction', 2))}</dd></div>
            <div><dt>${esc(tt('feeProfile'))}</dt><dd>${esc(tt('feeReduction', 1))}</dd></div>
            <div><dt>${esc(tt('feeReferrals'))}</dt><dd>${[[ '1–2', 1 ], [ '3–5', 2 ], [ '6+', 3 ]].map(([n, off]) => `<span>${esc(tt('feeReferralReduction', n, off))}</span>`).join('')}</dd></div>
            <div><dt>${esc(tt('feeOnboarded'))}</dt><dd>${[[ '5–14', 1 ], [ '15+', 2 ]].map(([n, off]) => `<span>${esc(tt('feeOnboardedReduction', n, off))}</span>`).join('')}</dd></div>
            <div><dt>${esc(tt('feeRating'))}</dt><dd>${esc(tt('feeReduction', 1))}</dd></div>
          </dl></details></section>
` : ''}
      ${d.payout ? payoutCard(d) : ''}
      <section class="card ref-card"><div class="ref-head"><h3>${esc(tt('refTitle'))}</h3><span class="muted small">${esc(tt('refCode'))}: <b class="ref-code">${esc(d.refCode)}</b></span></div>
        <div class="ref-as"><small class="muted">${esc(tt('refAs'))}</small><div class="seg" role="group" aria-label="${esc(tt('refAs'))}">${[['cash', tt('asCash')], ['credits', tt('asCredits')], ['checks', tt('asChecks', rr.checkupCredit || 10)]].map(([v, label]) => `<button type="button" data-as="${v}" aria-pressed="${rr.as === v}">${esc(label)}</button>`).join('')}</div></div>
        ${d.credits || d.bonusChecks ? `<p class="muted small">${esc(tt('creditsLbl'))}: <b>₹${d.credits || 0}</b> · ${esc(tt('freeChecks'))}: <b>${d.bonusChecks || 0}</b></p>` : ''}
        <p class="muted small" id="creditsNote"${rr.as === 'credits' || d.credits ? '' : ' hidden'}>${esc(tt('creditsNote'))}</p>
        <a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(tt('refText', d.refCode, rr.amount) + ' ' + link)}">${ic('share', 18)}${esc(tt('refShare'))}</a>
        <details class="fold"><summary>${esc(tt('refMore'))}</summary>
          <p class="ref-now"><b>${esc(tt('refNow', rr.next, rr.amount))}</b><small class="muted">${esc(rr.nextAt ? tt('refNext', rr.nextAt, rr.nextAmount) : tt('refTop'))}</small></p>
          ${rr.tiers.length ? `<div class="tier-grid" role="list" aria-label="${esc(tt('refTiers'))}">${rr.tiers.map((t) => `<div role="listitem" class="${t.from <= rr.next && (t.to == null || rr.next <= t.to) ? 'on' : ''}"><small>${esc(tt('refRange', t.from, t.to))}</small><b>₹${t.amount}</b></div>`).join('')}</div>` : ''}</details></section>
      <section class="card"><button class="btn ghost" data-go="#/plans" type="button">${ic('bolt', 18)}${esc(tt('plansTitle'))}</button></section>`);
    root.classList.add('compact');
    $$('[data-go]', root).forEach((b) => { b.onclick = () => { location.hash = b.dataset.go; }; });
    const pf = $('#poForm', root);
    if (pf) pf.onsubmit = async (e) => {
      e.preventDefault(); const btn = $('button', pf); btn.disabled = true;
      const x = await api('/api/payouts/request', { upi: pf.upi.value.trim(), amount: parseInt(pf.amt.value, 10) });
      btn.disabled = false;
      if (x.ok) { toast(tt('payoutSent')); renderRewards(); } else toast(errText(x));
    };
    const asBtns = $$('[data-as]', root);
    const showAs = (v) => { asBtns.forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.as === v))); const n = $('#creditsNote', root); if (n) n.hidden = !(v === 'credits' || d.credits); };
    asBtns.forEach((b) => { b.onclick = async () => {
      const prev = rr.as; if (b.dataset.as === prev) return;
      showAs(b.dataset.as); asBtns.forEach((x) => { x.disabled = true; });
      const x = await api('/api/rewards/ref-reward-as', { as: b.dataset.as });
      asBtns.forEach((y) => { y.disabled = false; });
      if (x.ok) { rr.as = b.dataset.as; toast(tt('saved')); } else { showAs(prev); toast(errText(x)); }
    }; });
  }

  // ------------------------------------------------------------------- plans ----
  async function renderPlans() {
    const u = await guard(null, '#/plans');
    if (!u) return;
    page(skeleton(3));
    const r = await api('/api/plans');
    if (!r.ok) { page(`<p class="card">${esc(errText(r))}</p>`); return; }
    const { plans, ai, online } = r.data;
    const root = page(`<div class="page-head">${backBtn()}<h1>${esc(tt('plansTitle'))}</h1></div>
      <section class="card hero-ai"><small>${esc(tt('myPlan'))}</small><b>${ai.remaining} <span>${esc(tt('left'))}</span></b>
        <p class="muted small">${ai.freeLeft}/${ai.freeLimit} ${esc(tt('free'))} ${esc(tt('perMonth'))}${ai.plan ? ` · ${ai.plan.left}/${ai.plan.quota} ${esc(plans.find((p) => p.id === ai.plan.id).hi && A.S.lang === 'hi' ? plans.find((p) => p.id === ai.plan.id).hi : plans.find((p) => p.id === ai.plan.id).en)} ${esc(tt('planUntil'))} ${esc(new Date(ai.plan.expiresAt).toLocaleDateString(A.S.lang === 'hi' ? 'hi-IN' : 'en-IN'))}` : ''}</p></section>
      <div class="plans">${plans.map((p) => `<div class="plan ${p.id === 'quarterly' ? 'best' : ''}"><div><b>${esc(A.S.lang === 'hi' ? p.hi : p.en)}</b><small>${p.quota} ${esc(tt('checks'))} · ${p.days} ${esc(tt('days'))}</small><small class="muted">₹${p.perCheck}/${esc(tt('checks'))}</small></div>
        <div class="plan-buy"><b>₹${p.price}</b>${online ? `<button class="btn small" data-plan="${esc(p.id)}" type="button">${esc(tt('buyPlan'))}</button>` : ''}${(ai.credits || 0) >= p.price ? `<button class="btn small ghost" data-plancr="${esc(p.id)}" type="button">${esc(tt('payCredits', p.price))}</button>` : ''}</div></div>`).join('')}</div>
      ${ai.credits || ai.bonusChecks ? `<p class="muted small">${esc(tt('creditsLbl'))}: ₹${ai.credits || 0} · ${esc(tt('freeChecks'))}: ${ai.bonusChecks || 0}</p>` : ''}
      <p class="muted small">${esc(tt('planNote'))}</p>`);
    $$('[data-plancr]', root).forEach((b) => { b.onclick = async () => { const x = await api('/api/plans/buy-with-credits', { planId: b.dataset.plancr }); toast(x.ok ? tt('paidOk') : errText(x)); if (x.ok) renderPlans(); }; });
    $$('[data-plan]', root).forEach((b) => {
      b.onclick = async () => {
        const o = await api('/api/plans/buy', { planId: b.dataset.plan });
        if (!o.ok) return toast(errText(o));
        if (!(await loadRazorpay())) return toast(tt('payLoadFail'));
        const d = o.data;
        const rz = new window.Razorpay({ key: d.keyId, amount: d.amount, currency: d.currency, order_id: d.orderId, name: d.name, description: d.description, prefill: d.prefill, theme: { color: '#0f5a3e' },
          handler: async (resp) => { const v = await api('/api/payments/razorpay/verify', resp); toast(v.ok ? tt('paidOk') : errText(v)); renderPlans(); } });
        rz.on('payment.failed', () => toast(tt('payFailed')));
        rz.open();
      };
    });
  }

  // ---------------------------------------------------------------- router ----
  // an invite link looks like https://your-domain/?ref=GMXXXXXX
  try { const r = new URLSearchParams(location.search).get('ref'); if (r && /^GM[0-9A-Fa-f]{6}$/.test(r)) localStorage.setItem('gm_ref', r.toUpperCase()); } catch (e) { /* storage blocked */ }
  const myRef = () => { try { return localStorage.getItem('gm_ref') || undefined; } catch (e) { return undefined; } };
  const tierBadge = (p) => (p && p.tier ? `<span class="tier t-${esc(p.tier)}">${esc(tt('tier')[p.tier])}</span>` : '');

  async function handle(hash) {
    clearTimers();
    const [path, arg] = hash.slice(2).split('/');
    const keepTrack = path === 'job' || path === 'deliveries';
    if (!keepTrack) Track.stop();
    P.page = '#/' + path + (arg ? '/' + arg : '');
    window.scrollTo(0, 0);
    if (path === 'login') return renderLogin(null, arg);
    if (path === 'partner') { if (!P.loaded) await loadMe(); if (!P.loaded) { await guard(null, '#/partner'); return; } if (P.user) { location.hash = homeOf(P.user); return; } return renderLogin(null, null, true); }
    if (path === 'me') return renderMe();
    if (path === 'help') return renderHelp();
    if (path === 'job' && arg) return renderJob(arg);
    if (path === 'work') return renderWork();
    if (path === 'orders') return renderOrders();
    if (path === 'garage') return renderGarage();
    if (path === 'garages') return renderGarages();
    if (path === 'shop') return renderShop();
    if (path === 'stock') return renderStock();
    if (path === 'deliveries') return renderDeliveries();
    if (path === 'admin') return renderAdmin();
    if (path === 'ledger') return renderLedger();
    if (path === 'rewards') return renderRewards();
    if (path === 'kyc') return renderKyc();
    if (path === 'plans') return renderPlans();
    location.hash = '';
  }

  window.GMPortal = {
    handle,
    homeExtras,
    homeFor: homeOf,
    voicePending: () => { const v = P.voiceOrder; P.voiceOrder = false; return v; },
    leave() { clearTimers(); Track.stop(); P.page = ''; },
    ensureLogin,
    user: () => P.user,
    lastLoc: () => P.lastLoc,
    getLoc,
    setPendingHelp: (h) => { P.pendingHelp = h; },
  };
  loadMe();
})();
