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
      code: '6 अंकों का कोड', verify: 'आगे बढ़ें', yourName: 'आपका नाम', whoAreYou: 'आप कौन हैं?', whatBusiness: 'आपका काम क्या है?', partnerTitle: 'पार्टनर लॉग इन', partnerSub: 'मैकेनिक, गैराज, पार्ट्स दुकानों और डिलीवरी राइडरों के लिए। मोबाइल नंबर डालिए, हम कोड भेजेंगे।', partnerLink: 'मैकेनिक, गैराज या पार्ट्स दुकान चलाते हैं? पार्टनर लॉग इन →', driverLink: 'गाड़ी चलाते हैं? यहाँ लॉग इन करें →', sentWa: 'कोड आपके WhatsApp पर भेजा है।', sentSms: 'कोड SMS से भेजा है।', smsInstead: 'WhatsApp नहीं है? SMS से भेजें',
      pDriver: 'ड्राइवर / गाड़ी मालिक', pDriverS: 'मैकेनिक बुलाएँ, पार्ट मँगाएँ', pFleet: 'फ़्लीट मैनेजर', pFleetS: 'कई गाड़ियाँ, एक जगह',
      pMech: 'मैकेनिक', pMechS: 'पास के काम लें, कमाएँ', pGarage: 'गैराज मालिक', pGarageS: 'टीम और ग्राहक संभालें',
      pShop: 'पार्ट दुकान / गोदाम', pShopS: 'ऑर्डर की कीमत, पैकिंग', pRider: 'डिलीवरी राइडर', pRiderS: 'डिलीवरी और कैश',
      roles: { customer: 'ड्राइवर', mechanic: 'मैकेनिक', shop: 'पार्ट दुकान', rider: 'राइडर', admin: 'एडमिन', accountant: 'अकाउंटेंट' },
      appNav: 'मुख्य मेन्यू', tabs: { me: 'होम', orders: 'ऑर्डर', help: 'मैकेनिक बुलाएँ', rewards: 'इनाम', work: 'काम', shop: 'दुकान', stock: 'स्टॉक', deliveries: 'डिलीवरी', admin: 'एडमिन', ledger: 'खाते', garage: 'सर्विस बुक' },
      logout: 'लॉग आउट', deleteAccount: 'मेरा खाता हटाएँ', deleteConfirm: 'आपका नाम, नंबर और गाड़ियाँ हटा दी जाएँगी। बिल और पेमेंट का रिकॉर्ड बिना नाम के रखा जाएगा। हटाएँ?', deleted: 'खाता हट गया।', save: 'सेव करें', saved: 'सेव हो गया', back: 'वापस', cancel: 'रद्द करें', close: 'बंद करें',
      helpTitle: 'मैकेनिक बुलाएँ', problem: 'दिक्कत', vehicle: 'गाड़ी', request: 'मैकेनिक बुलाएँ', findingLoc: 'आपकी लोकेशन ढूंढ रहे हैं…',
      polishing: 'साफ़ कर रहे हैं…',
      locFound: (m) => `लोकेशन मिल गई (लगभग ${m} मीटर)`, nearby: (n) => `${n} मैकेनिक पास में ऑनलाइन`, noneNearby: 'अभी पास में कोई मैकेनिक ऑनलाइन नहीं है। फिर भी अनुरोध भेजिए, जैसे ही कोई ऑनलाइन होगा उसे दिखेगा।',
      nearGarages: 'पास के गैराज', nearGaragesS: 'गैराज और पार्ट दुकानें, लोकेशन के साथ', garagesTitle: 'पास के गैराज और दुकानें',
      gGarage: 'गैराज', gShop: 'पार्ट दुकान', garagesFound: (n) => `${n} गैराज/दुकानें मिलीं`, noneGarages: (km) => `${km} किमी के अंदर कोई गैराज या पार्ट दुकान नहीं मिली।`, searchFarther: (km) => `और दूर खोजें (${km} किमी)`, onlineNow: 'अभी ऑनलाइन',
      shareConsent: 'मैकेनिक तक पहुँचने के लिए आपकी लाइव लोकेशन इस काम के दौरान ही शेयर होगी।',
      live: 'लाइव लोकेशन शेयर हो रही है', stop: 'बंद करें', geoDenied: 'लोकेशन की अनुमति नहीं मिली। फ़ोन की सेटिंग में अनुमति दीजिए।', geoFail: 'लोकेशन नहीं मिली। खुले में आकर फिर कोशिश कीजिए।', noGeo: 'इस फ़ोन में लोकेशन नहीं है।',
      jobStatus: { requested: 'मैकेनिक खोज रहे हैं', accepted: 'मैकेनिक ने काम लिया', en_route: 'मैकेनिक रास्ते में है', arrived: 'मैकेनिक पहुँच गया', working: 'काम चल रहा है', billed: 'बिल तैयार है', completed: 'काम पूरा', cancelled: 'रद्द' },
      orderStatus: { awaiting_store: 'दुकान का जवाब बाकी', quoting: 'कीमतें आ रही हैं', no_store: 'दुकान नहीं मिली', price_pending: 'कीमत आनी बाकी', placed: 'ऑर्डर हुआ', packed: 'पैक हो गया', out_for_delivery: 'डिलीवरी पर', delivered: 'पहुँच गया', cancelled: 'रद्द' },
      payStatus: { created: 'शुरू', captured: 'मिल गया', failed: 'फ़ेल', recorded: 'दर्ज (पुष्टि बाकी)', confirmed: 'पुष्टि हुई', disputed: 'विवाद', void: 'नहीं माना गया' },
      methods: { cash: 'नकद', upi_direct: 'सीधा UPI', bank_transfer: 'बैंक ट्रांसफ़र', cheque: 'चेक', razorpay: 'ऑनलाइन (Razorpay)' },
      away: (km, eta) => `${km < 0.1 ? '0.1 किमी से कम' : km + ' किमी'} दूर · लगभग ${Math.max(1, eta)} मिनट`, kmOnly: (km) => `${km < 0.1 ? '0.1 किमी से कम' : km + ' किमी'} दूर`, openMaps: 'Google Maps में खोलें', navigate: 'रास्ता देखें', call: 'कॉल करें',
      waiting: 'पास के मैकेनिक को अनुरोध भेजा गया है। कोई काम लेते ही यहाँ दिखेगा।', verified: 'जाँचा हुआ', newUser: 'नया',
      accept: 'काम लें', startDrive: 'निकल पड़ा', arrivedBtn: 'पहुँच गया', startWork: 'काम शुरू', release: 'काम छोड़ें', cancelJob: 'अनुरोध रद्द करें',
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
      approve: 'मंज़ूर करें', approved: 'मंज़ूर', block: 'ब्लॉक', unblock: 'अनब्लॉक', hide: 'छिपाएँ', hidden: 'छिपा', resolvePaid: 'पैसा मिला था', resolveVoid: 'पैसा नहीं मिला', reconcile: 'मिलान करें', reconciled: 'मिलान हुआ', csv: 'CSV डाउनलोड',
      vehicles: 'मेरी गाड़ियाँ', addVehicle: 'गाड़ी जोड़ें', model: 'मॉडल', reg: 'नंबर', needRole: (r) => `यह पेज ${r} के लिए है।`, loginFirst: 'पहले लॉग इन कीजिए।',
      photoAdd: 'फोटो से जोड़ें', photoHint: 'गाड़ी की फोटो भेजिए — AI मॉडल और साल खुद भर देगा। सेव करने से पहले सुधार सकते हैं।', identifying: 'गाड़ी पहचानी जा रही है…', cantIdentify: 'फोटो से पहचान नहीं हो पाई। विवरण खुद भर दीजिए।',
      year: 'साल', fuel: 'ईंधन', pickVehicle: 'कौन सी गाड़ी?', otherVehicle: 'दूसरी गाड़ी…',
      garage: 'सर्विस बुक', garageS: 'सेवा इतिहास, खर्च और रिमाइंडर',
      payUpiTitle: 'सीधा UPI से भुगतान करें', payUpiNote: 'यूपीआई ऐप में भुगतान करने के बाद UTR नंबर भरें।', utr: 'UTR / ट्रांज़ैक्शन नंबर', upiPaid: 'भुगतान दर्ज हुआ — पुष्टि बाकी',
      onDuty: 'काम पर (ऑन-ड्यूटी)', onDutySub: 'लाइव लोकेशन भेजते हैं; पास के काम पहले दिखेंगे', openNear: (n) => `${n} काम पास में`,
      spendAll: 'कुल खर्च', thisMonth: 'इस महीने', lastService: 'पिछली सर्विस', upNext: 'अगली सर्विस', noService: 'अभी कोई सर्विस रिकॉर्ड नहीं।', noVehRec: 'अभी कोई वाहन नहीं — सर्विस रिकॉर्ड नहीं बनते।', repairs: 'मरम्मत', partsCount: 'पार्ट्स',
      hello: (n) => `नमस्ते, ${n}`, liveNow: 'अभी चल रहे', voiceDiag: 'गाड़ी जाँच', voiceDiagS: 'दिक्कत बोलिए, कारण और खर्च जानिए', callMechS: 'पास का मैकेनिक, लाइव ट्रैकिंग', ordersS: 'वेयरहाउस और पास की दुकानों से',
      recent: 'हाल की गतिविधि', profile: 'प्रोफ़ाइल और सेटिंग', min: 'मिनट', arriving: 'पहुँचने में', timeline: 'काम का ब्योरा', billTitle2: 'बिल',
      step: { requested: 'अनुरोध', accepted: 'तय', en_route: 'रास्ते में', arrived: 'पहुँचा', working: 'काम', billed: 'बिल', completed: 'पूरा', cancelled: 'रद्द', released: 'छोड़ा', paid: 'पेमेंट' },
      todayEarn: 'आज की कमाई', todayJobs: 'आज के काम', continueJob: 'काम जारी रखें', view: 'देखें', onlineSub: 'पास के काम आपको मिल रहे हैं', offlineSub: 'काम लेने के लिए ऑनलाइन हों',
      newOffers: 'नए ऑर्डर', quoteReqs: 'कीमत के अनुरोध', quoteSend: 'कीमत भेजें', pass: 'मना करें', acceptOrder: 'ऑर्डर लें', etaHours: 'कितने घंटे में', timeLeft: 'बचा समय', alertNewOrder: '🔔 नया ऑर्डर: {part} × {qty}',
      storeSetup: 'दुकान की सेटिंग', setLoc: 'दुकान की लोकेशन सेट करें', locSet: 'लोकेशन सेट', deliveryRadius: 'डिलीवरी दूरी (किमी)', warehouse: 'वेयरहाउस', salesToday: 'आज की बिक्री', pendingOffers: 'पैक / भेजना बाकी',
      waitingStore: (n) => `ऑर्डर ${n} को भेजा गया`, waitingQuotes: 'पास की दुकानें कीमत भेज रही हैं', cheapest: 'सबसे सस्ता', fastest: 'सबसे जल्दी', choose: 'चुनें', hoursEta: (h) => `${h} घंटे में`,
      pastOrders: 'पुराने ऑर्डर', off: (p) => `${p}% छूट`, inclGst: (r) => `${r}% GST सहित`, noStore: 'अभी कोई दुकान यह ऑर्डर नहीं ले सकी। थोड़ी देर बाद फिर कोशिश कीजिए।', orderNew: 'नया ऑर्डर',
      feeRev: 'प्लेटफ़ॉर्म फीस', planRev: 'AI प्लान से कमाई', dashboard: 'डैशबोर्ड', gmv: 'कुल कारोबार (14 दिन)', partsSales: 'पार्ट', medianAccept: 'मैकेनिक मिलने में', avgRating: 'औसत रेटिंग', onlineMech: 'ऑनलाइन मैकेनिक', onlinePay: 'ऑनलाइन पेमेंट',
      jobsPerDay: 'रोज़ के काम', gmvPerDay: 'रोज़ का कारोबार', storeSales: 'दुकानों की बिक्री', topMech: 'टॉप मैकेनिक', days: 'दिन',
     
      rewards: 'इनाम', plansTitle: 'AI जाँच प्लान', kycTitle: 'KYC (पहचान)', kycNone: 'KYC पूरा करें: फीस कम होगी और बैज मिलेगा', kycSubmitted: 'जाँच चल रही है', kycVerified: 'KYC पूरा', kycRejected: 'KYC रद्द: दोबारा भेजें',
      idType: 'पहचान पत्र', idLast4: 'नंबर के आख़िरी 4 अंक', legalName: 'पूरा नाम (पहचान पत्र जैसा)', bizName: 'गैराज / दुकान का नाम', address: 'पता', city: 'शहर', submit: 'भेजें', kycNote: 'हम पूरा नंबर नहीं रखते, सिर्फ़ आख़िरी 4 अंक।',
      feeNow: 'आपकी प्लेटफ़ॉर्म फीस', feeOwn: 'आपके जोड़े ग्राहकों के काम पर फीस', feeHow: 'फीस कैसे घटाएँ', feeKyc: 'KYC सत्यापित', feeProfile: 'प्रोफ़ाइल पूरी', feeReferrals: 'KYC-सत्यापित रेफरल', feeOnboarded: 'आपके जोड़े ग्राहक', feeRating: 'कम से कम 10 रिव्यू में 4.5 या अधिक रेटिंग', feeOwnCustomer: 'अपना जोड़ा ग्राहक',
      feeApplied: 'लागू फीस कटौती', feeReduction: (n) => `${n} प्रतिशत अंक कम`,
      feeReferralReduction: (n, off) => `${n} रेफरल: ${off} प्रतिशत अंक कम`,
      feeOnboardedReduction: (n, off) => `${n} ग्राहक: ${off} प्रतिशत अंक कम`,
      refTitle: 'दोस्त जोड़ें, इनाम पाएँ', refShare: 'WhatsApp पर भेजें', refText: (code, bonus) => `Gaadi Mitra पर जुड़िए, मेरा कोड ${code}। जब आपका KYC पूरा होगा, मुझे ₹${bonus} का बोनस मिलेगा।`, refCode: 'आपका कोड',
      refStats: (a, b) => `${a} जुड़े · ${b} KYC पूरे`, walletTitle: 'आपका खाता', balance: 'बाकी रकम', bonus: 'बोनस', feesPaid: 'कटी फीस', paidOut: 'मिल चुका', cash: 'नकद/सीधा',
      addCustomer: 'अपना ग्राहक जोड़ें', custName: 'ग्राहक का नाम', custPhone: 'मोबाइल नंबर', custVeh: 'गाड़ी', addBtn: 'जोड़ें और बिल बनाएँ', custHint: (r, b) => `इनके अगले काम पर सिर्फ़ ${r}% फीस। ग्राहक पहली बार चलने पर आपको ₹${b} बोनस।`,
      jobProblem: 'क्या काम किया / करना है', walkInDone: 'ग्राहक जुड़ गया। अब बिल बनाइए।', existingCust: 'यह नंबर पहले से जुड़ा है।', tier: { bronze: 'ब्रॉन्ज़', silver: 'सिल्वर', gold: 'गोल्ड', platinum: 'प्लैटिनम' }, repScore: 'ऐप स्कोर', repOverall: 'कुल रेटिंग',
      repHow: 'कुल रेटिंग = ऐप स्कोर (KYC, काम, भरोसा, रेफरल) + ग्राहकों की रेटिंग', myPlan: 'आपकी AI जाँच', left: 'बाकी', free: 'मुफ़्त', perMonth: 'प्रति माह', buyPlan: 'लें', checks: 'जाँच', planNote: 'जब ऐप दिक्कत नहीं पहचान पाता, तब AI जाँचता है। यह अनुमान है, पक्का निदान नहीं।', planUntil: 'तक',
      warranty: 'वारंटी', warrantyUntil: (d) => `ऐप से बिल पर ${d} तक वारंटी`, feeLine: (p, a) => `प्लेटफ़ॉर्म फीस ${p}% = ₹${a}`, kycTab: 'KYC', moneyTab: 'हिसाब', settle: 'भुगतान किया', kycVerify: 'मंज़ूर करें', reject: 'रद्द', noKyc: 'कोई KYC इंतज़ार में नहीं।',
      kycDigi: 'DigiLocker से KYC करें', kycDigiHint: 'Aadhaar से तुरंत, कोई इंतज़ार नहीं। हम सिर्फ़ नाम, जन्मतिथि और आख़िरी 4 अंक रखते हैं।', kycOr: 'या', kycStart: 'पूरा करें', kycView: 'देखें', kycWhy: 'पैसे निकालने के लिए KYC ज़रूरी है। इससे फीस 2% कम होती है और आपको भरोसे का बैज मिलता है।', refMore: 'अगला इनाम और इनाम की सीढ़ी', sessionGone: 'आप साइन आउट हो गए। फिर से लॉग इन कीजिए, हम आपको वहीं वापस ले आएँगे।', kycChoose: 'पहचान कैसे जाँचें?', kycWayDigi: 'DigiLocker से', kycWayDigiSub: 'Aadhaar से तुरंत', kycWayUp: 'पहचान पत्र की फ़ोटो', kycWayUpSub: 'हमारी टीम जाँचेगी', kycBest: 'सुझाया गया', kycDigiGo: 'DigiLocker पर जाएँ', kycIdGroup: 'आपका पहचान पत्र', kycYouGroup: 'आपकी जानकारी', kycUpload: 'पहचान पत्र की फ़ोटो भेजें (टीम जाँचेगी)',
      kycFront: 'आगे की फ़ोटो', kycBack: 'पीछे की फ़ोटो (अगर हो)', kycUploadNote: 'फ़ोटो सिर्फ़ हमारी जाँच टीम देखती है और फ़ैसले के बाद मिटा दी जाती है। JPG, PNG, WebP या PDF, 2 MB तक।', kycVia: (m) => (m === 'digilocker' ? 'DigiLocker से सत्यापित' : 'ID फ़ोटो से'), kycDocsGone: 'फ़ोटो मिटा दी गई, सिर्फ़ आख़िरी 4 अंक रखे गए।', kycReason: 'वजह', kycSending: 'भेज रहे हैं…', kycRejectWhy: 'रद्द करने की वजह', openDoc: 'खोलें', docPdf: 'PDF',
      refTiers: 'रेफरल इनाम की सीढ़ी', refNow: (n, a) => `आपका अगला (${n}वां) सत्यापित रेफरल: ₹${a}`, refNext: (at, a) => `${at}वें रेफरल से ₹${a}`, refTop: 'आप सबसे ऊंची सीढ़ी पर हैं', refRange: (f, t) => (t ? `${f}–${t}` : `${f}+`),
      refAs: 'इनाम कैसे लें', asCash: 'नकद', asCredits: 'ऐप क्रेडिट', asChecks: (rs) => `AI जाँच (₹${rs} = 1)`, creditsLbl: 'क्रेडिट', freeChecks: 'मुफ़्त जाँच', creditsNote: 'क्रेडिट निकाले नहीं जा सकते; इनसे AI जाँच प्लान लें।', payCredits: (n) => `₹${n} क्रेडिट से लें`,
      emiBtn: 'EMI / बाद में चुकाएँ', emiTitle: 'EMI या बाद में भुगतान', noCost: 'नो-कॉस्ट EMI', months: 'महीने', perMonth2: '/माह', aprIs: 'ब्याज दर (APR)', kfs: 'Key Fact Statement देखें', lenderIs: 'ऋण देने वाला', applyBtn: 'आवेदन करें', emiTotal: 'कुल चुकाना', emiNoExtra: 'कोई अतिरिक्त ब्याज नहीं', emiDone: 'मंज़ूर हो गया। भुगतान दर्ज।', emiRejected: 'इस बार मंज़ूर नहीं हुआ। आप ऑनलाइन या नकद दे सकते हैं।', emiPending: 'आवेदन भेजा गया। लेंडर के जवाब का इंतज़ार।', emiNote: 'पैसा आप लेंडर को सीधे चुकाते हैं, Gaadi Mitra को नहीं।', creditCost: 'EMI सब्सिडी खर्च', creditVol: 'EMI से भुगतान',
      itemsLine: (i, d) => `सामान ${money(i)} · डिलीवरी ${d ? money(d) : 'मुफ़्त'}`, invoice: 'GST इनवॉइस', returnBtn: 'वापसी / गलत पार्ट', returnTitle: 'पार्ट वापस करें', reasons: { wrong_fit: 'गाड़ी में फिट नहीं हुआ', damaged: 'टूटा / खराब आया', not_as_described: 'जैसा बताया वैसा नहीं', not_needed: 'ज़रूरत नहीं रही (10% कटौती)' },
      retQty: 'कितने नग', retNote: 'बताइए क्या हुआ', retSend: 'अनुरोध भेजें', retSent: 'अनुरोध भेज दिया।', retStatus: { requested: 'वापसी: जवाब बाकी', approved: 'वापसी मंज़ूर: पार्ट लौटाइए', rejected: 'वापसी नामंज़ूर', received: 'पार्ट मिला: रिफ़ंड बाकी', refunded: 'रिफ़ंड हो गया' }, retWindow: (d) => `डिलीवरी के ${d} दिन के अंदर`,
      stockTitle: 'स्टॉक', storesTitle: 'मेरी दुकानें', workingIn: 'अभी इस दुकान में', mainStore: 'मुख्य दुकान', addStore: 'नई दुकान जोड़ें', storeName: 'दुकान का नाम', storeCity: 'शहर', storeAddedLoc: 'नई दुकान की लोकेशन आपकी अभी की लोकेशन होगी — दुकान पर खड़े होकर जोड़ें।', storeAdded: 'दुकान जुड़ गई', stockFor: (n) => `${n} का स्टॉक`, stockLedger: 'स्टॉक का हिसाब', ledgerEmpty: 'अभी कोई बदलाव नहीं।', ledgerWhy: { count: 'गिनती', untrack: 'ट्रैक बंद', sale: 'बिक्री', transfer: 'दूसरी दुकान को भेजा', cancel: 'रद्द, वापस', return: 'वापसी', rollback: 'वापस रखा' }, fromStore: (n) => `${n} से मँगाना है`, arriveAt: 'पुष्टि के लिए ऊपर “{s}” दुकान चुनिए।', partsArrived: 'पार्ट आ गए', waitTransfer: 'दूसरी दुकान से पार्ट आने के बाद पैक करें', moreItems: (n) => `+ ${n} और`, cartProblem: 'ये पार्ट किसी एक दुकान के पास पूरे नहीं हैं। इन्हें हटाएँ या अलग से ऑर्डर करें:', pickLine: 'कौन-सा पार्ट वापस करना है?', otherState: 'दूसरे राज्य की दुकान के लिए अलग GST रजिस्ट्रेशन चाहिए — अपने CA से पूछें।', stockHelp: 'हर लाइन: कोड, संख्या (जैसे CI-40-9751, 12)। संख्या खाली छोड़ें तो ट्रैक नहीं होगा।', searchParts: 'खोजें — कोड या नाम', lowStock: 'कम है', stockUnits: 'यूनिट स्टॉक में', stockParts: 'पार्ट ट्रैक में', stockEmpty: 'कोई पार्ट ट्रैक नहीं है — ऊपर बोलकर या लिखकर जोड़ें, या नीचे “एक साथ कई पार्ट लिखें” में पूरी सूची डालें।', stockManual: 'एक साथ कई पार्ट लिखें (पूरी सूची)', speakPart: 'बोलें: \"बैटरी 12 जोड़ो\" या \"फिल्टर 2 कम\"', speak: 'बोलें', listening: 'सुन रहे हैं…', speakBad: 'आवाज़ नहीं आई — नीचे टाइप कीजिए।', speakMatchQ: 'यह सही पार्ट है? पुष्टि कीजिए', actAdd: 'जोड़ें (+)', actRemove: 'घटाएँ (−)', actSet: 'नई संख्या', stockQty: 'संख्या', confirmChange: 'पुष्टि करें और सेव करें', changeN: (n) => `बदलाव ${n}`, confirmAll: (n) => `${n} बदलाव पुष्टि करें और सेव करें`, customPart: 'नया पार्ट', newPartName: 'नए पार्ट का नाम', noMatch: 'कोई पार्ट नहीं मिला — नीचे \"एक साथ कई पार्ट लिखें\" में कोड के साथ जोड़ें।', nowHas: 'अभी स्टॉक में', willBe: 'सेव होने पर', recentAct: 'हाल में इस पार्ट पर', noRecent: 'कोई हाल की हलचल नहीं', untracked: 'अभी ट्रैक नहीं है', stockSave: 'स्टॉक सेव करें', stockSaved: (n) => `${n} पार्ट सेव`, returnsTitle: 'वापसी के अनुरोध', rejectBtn: 'नामंज़ूर', gotBack: 'पार्ट वापस मिला', resell: 'दोबारा बिक सकता है?', refundRetry: 'पिछला रिफ़ंड अधूरा रहा ({n} लौट चुके)।', retryRefund: 'फिर से रिफ़ंड करें', refundBtn: 'रिफ़ंड करें', returnsTab: 'वापसी', retRate: 'वापसी दर', wrongFitTitle: 'सबसे ज़्यादा गलत-फिट', gstin: 'GSTIN (अगर है)', refRef: 'रिफ़ंड का रेफरेंस (नकद / UPI)', rejNote: 'नामंज़ूर करने की वजह',
      callMech: 'मैकेनिक बुलाएँ', partsOrders: 'पार्ट ऑर्डर', staffOnly: 'यह हिस्सा स्टाफ़ के लिए है।', estimate: 'अंदाज़न खर्च',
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
      code: '6-digit code', verify: 'Continue', yourName: 'Your name', whoAreYou: 'Who are you?', whatBusiness: 'What is your business?', partnerTitle: 'Partner sign in', partnerSub: 'For mechanics, garages, parts shops and delivery riders. Enter your mobile number and we will send a code.', partnerLink: 'Run a garage or parts shop? Partner sign in →', driverLink: 'Drive a vehicle? Sign in here →', sentWa: 'We sent the code to your WhatsApp.', sentSms: 'We sent the code by SMS.', smsInstead: 'No WhatsApp? Send by SMS',
      pDriver: 'Driver / vehicle owner', pDriverS: 'Call a mechanic, order parts', pFleet: 'Fleet manager', pFleetS: 'Many vehicles, one place',
      pMech: 'Mechanic', pMechS: 'Take nearby jobs, earn', pGarage: 'Garage owner', pGarageS: 'Your team and customers',
      pShop: 'Parts shop / godown', pShopS: 'Price, pack and dispatch orders', pRider: 'Delivery rider', pRiderS: 'Deliveries and cash',
      roles: { customer: 'Driver', mechanic: 'Mechanic', shop: 'Parts shop', rider: 'Rider', admin: 'Admin', accountant: 'Accountant' },
      appNav: 'Main menu', tabs: { me: 'Home', orders: 'Orders', help: 'Call mechanic', rewards: 'Rewards', work: 'Work', shop: 'Shop', stock: 'Stock', deliveries: 'Deliveries', admin: 'Admin', ledger: 'Ledger', garage: 'Service book' },
      logout: 'Sign out', deleteAccount: 'Delete my account', deleteConfirm: 'Your name, number and vehicles will be removed. Bills and payment records are kept without your name. Delete?', deleted: 'Account deleted.', save: 'Save', saved: 'Saved', back: 'Back', cancel: 'Cancel', close: 'Close',
      helpTitle: 'Call a mechanic', problem: 'Problem', vehicle: 'Vehicle', request: 'Call a mechanic', findingLoc: 'Finding your location…',
      polishing: 'Cleaning up…',
      locFound: (m) => `Location found (about ${m} m)`, nearby: (n) => `${n} mechanics online nearby`, noneNearby: 'No mechanic is online nearby right now. Send the request anyway: the next one to come online will see it.',
      nearGarages: 'Nearby garages', nearGaragesS: 'Garages and parts shops with locations', garagesTitle: 'Nearby garages & shops',
      gGarage: 'Garage', gShop: 'Parts shop', garagesFound: (n) => `${n} garages/shops found`, noneGarages: (km) => `No garage or parts shop found within ${km} km.`, searchFarther: (km) => `Search farther (${km} km)`, onlineNow: 'Online now',
      shareConsent: 'Your live location is shared with the mechanic only while this job is open.',
      live: 'Sharing live location', stop: 'Stop', geoDenied: 'Location permission was denied. Allow it in your phone settings.', geoFail: 'Could not get your location. Try again in the open.', noGeo: 'This device has no location.',
      jobStatus: { requested: 'Finding a mechanic', accepted: 'Mechanic assigned', en_route: 'Mechanic on the way', arrived: 'Mechanic has arrived', working: 'Work in progress', billed: 'Bill ready', completed: 'Job done', cancelled: 'Cancelled' },
      orderStatus: { awaiting_store: 'Waiting for store', quoting: 'Collecting quotes', no_store: 'No store', price_pending: 'Waiting for price', placed: 'Ordered', packed: 'Packed', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' },
      payStatus: { created: 'Started', captured: 'Received', failed: 'Failed', recorded: 'Recorded (to confirm)', confirmed: 'Confirmed', disputed: 'Disputed', void: 'Not accepted' },
      methods: { cash: 'Cash', upi_direct: 'UPI (direct)', bank_transfer: 'Bank transfer', cheque: 'Cheque', razorpay: 'Online (Razorpay)' },
      away: (km, eta) => `${km < 0.1 ? '<0.1 km' : km + ' km'} away · about ${Math.max(1, eta)} min`, kmOnly: (km) => `${km < 0.1 ? '<0.1 km' : km + ' km'} away`, openMaps: 'Open in Google Maps', navigate: 'Directions', call: 'Call',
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
      vehicles: 'My vehicles', addVehicle: 'Add vehicle', model: 'Model', reg: 'Number', needRole: (r) => `This page is for: ${r}.`, loginFirst: 'Please sign in first.',
      photoAdd: 'Add from photo', photoHint: 'Send a photo of your vehicle — AI fills model and year. You can correct it before saving.', identifying: 'Identifying your vehicle…', cantIdentify: 'Could not identify from the photo. Please fill in the details.',
      year: 'Year', fuel: 'Fuel', pickVehicle: 'Which vehicle?', otherVehicle: 'Other vehicle…',
      garage: 'Service book', garageS: 'Service history, spend and reminders',
      payUpiTitle: 'Pay by direct UPI', payUpiNote: 'After paying in your UPI app, enter the UTR number.', utr: 'UTR / transaction number', upiPaid: 'Payment recorded — awaiting confirmation',
      onDuty: 'On duty', onDutySub: 'Sends live location; nearby jobs come to you first', openNear: (n) => `${n} open jobs nearby`,
      spendAll: 'Total spend', thisMonth: 'This month', lastService: 'Last service', upNext: 'Up next', noService: 'No service records yet.', noVehRec: 'No vehicles yet — nothing to service.', repairs: 'Repairs', partsCount: 'Parts',
      hello: (n) => `Hello, ${n}`, liveNow: 'live now', voiceDiag: 'Vehicle check', voiceDiagS: 'Say the problem, get the cause and cost', callMechS: 'Nearby mechanic, live tracking', ordersS: 'From the warehouse and nearby stores',
      recent: 'Recent activity', profile: 'Profile and settings', min: 'min', arriving: 'Arriving in', timeline: 'Job timeline', billTitle2: 'Bill',
      step: { requested: 'Requested', accepted: 'Assigned', en_route: 'On the way', arrived: 'Arrived', working: 'Working', billed: 'Bill', completed: 'Done', cancelled: 'Cancelled', released: 'Released', paid: 'Paid' },
      todayEarn: "Today's earnings", todayJobs: 'Jobs today', continueJob: 'Continue job', view: 'View', onlineSub: 'Nearby jobs are coming to you', offlineSub: 'Go online to get jobs',
      newOffers: 'New orders', quoteReqs: 'Quote requests', quoteSend: 'Send quote', pass: 'Pass', acceptOrder: 'Accept order', etaHours: 'Delivery in (hours)', timeLeft: 'Time left', alertNewOrder: '🔔 New order: {part} × {qty}',
      storeSetup: 'Store settings', setLoc: 'Set store location', locSet: 'Location set', deliveryRadius: 'Delivery radius (km)', warehouse: 'Warehouse', salesToday: "Today's sales", pendingOffers: 'To pack or dispatch',
      waitingStore: (n) => `Order sent to ${n}`, waitingQuotes: 'Nearby stores are sending prices', cheapest: 'Cheapest', fastest: 'Fastest', choose: 'Choose', hoursEta: (h) => `in ${h} h`,
      pastOrders: 'Past orders', off: (p) => `${p}% off`, inclGst: (r) => `incl. ${r}% GST`, noStore: 'No store could take this order right now. Please try again shortly.', orderNew: 'New order',
      feeRev: 'Platform fees', planRev: 'AI plan revenue', dashboard: 'Dashboard', gmv: 'GMV (14 days)', partsSales: 'Parts', medianAccept: 'Time to assign', avgRating: 'Avg rating', onlineMech: 'Mechanics online', onlinePay: 'Paid online',
      jobsPerDay: 'Jobs per day', gmvPerDay: 'Revenue per day', storeSales: 'Store sales', topMech: 'Top mechanics', days: 'days',
     
      rewards: 'Rewards', plansTitle: 'AI check-up plans', kycTitle: 'KYC (identity)', kycNone: 'Complete KYC: lower fee and a verified badge', kycSubmitted: 'Under review', kycVerified: 'KYC verified', kycRejected: 'KYC rejected: send again',
      idType: 'ID document', idLast4: 'Last 4 characters of the number', legalName: 'Full name (as on the ID)', bizName: 'Garage / shop name', address: 'Address', city: 'City', submit: 'Submit', kycNote: 'We keep only the last 4 characters, not the full number.',
      feeNow: 'Your platform fee', feeOwn: 'Fee for jobs with customers you added', feeHow: 'How to lower your fee', feeKyc: 'Verified KYC', feeProfile: 'Complete profile', feeReferrals: 'KYC-verified referrals', feeOnboarded: 'Customers you added', feeRating: 'Rating of 4.5 or higher with at least 10 reviews', feeOwnCustomer: 'Your own customer',
      feeApplied: 'Applied fee reductions', feeReduction: (n) => `${n} percentage ${n === 1 ? 'point' : 'points'} lower`,
      feeReferralReduction: (n, off) => `${n} referrals: ${off} percentage ${off === 1 ? 'point' : 'points'} lower`,
      feeOnboardedReduction: (n, off) => `${n} customers: ${off} percentage ${off === 1 ? 'point' : 'points'} lower`,
      refTitle: 'Invite people, earn rewards', refShare: 'Share on WhatsApp', refText: (code, bonus) => `Join Gaadi Mitra with my code ${code}. When your KYC is verified I get a ₹${bonus} bonus.`, refCode: 'Your code',
      refStats: (a, b) => `${a} joined · ${b} KYC verified`, walletTitle: 'Your account', balance: 'Balance', bonus: 'Bonus', feesPaid: 'Fees', paidOut: 'Paid out', cash: 'Cash / direct',
      addCustomer: 'Add your own customer', custName: 'Customer name', custPhone: 'Mobile number', custVeh: 'Vehicle', addBtn: 'Add and make a bill', custHint: (r, b) => `Only ${r}% fee on their jobs with you. ₹${b} bonus once they sign in and pay.`,
      jobProblem: 'Work done / to do', walkInDone: 'Customer added. Now make the bill.', existingCust: 'This number is already on the app.', tier: { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', platinum: 'Platinum' }, repScore: 'App score', repOverall: 'Overall rating',
      repHow: 'Overall rating = app score (KYC, work, reliability, referrals) + customer ratings', myPlan: 'Your AI check-ups', left: 'left', free: 'free', perMonth: 'per month', buyPlan: 'Get', checks: 'check-ups', planNote: 'When the app can’t recognise the problem, AI checks it. It is an estimate, not a certain diagnosis.', planUntil: 'until',
      warranty: 'Warranty', warrantyUntil: (d) => `Warranty on this in-app bill until ${d}`, feeLine: (p, a) => `Platform fee ${p}% = ₹${a}`, kycTab: 'KYC', moneyTab: 'Money', settle: 'Mark paid', kycVerify: 'Approve', reject: 'Reject', noKyc: 'No KYC waiting.',
      kycDigi: 'Verify with DigiLocker', kycDigiHint: 'Instant with your Aadhaar, no waiting. We keep only your name, date of birth and the last 4 digits.', kycOr: 'or', kycStart: 'Verify now', kycView: 'View', kycWhy: 'KYC is needed to withdraw money. It also lowers your fee by 2% and gives you a verified badge.', refMore: 'Next reward and reward tiers', sessionGone: 'You were signed out. Sign in again and we will bring you back here.', kycChoose: 'How would you like to verify?', kycWayDigi: 'DigiLocker', kycWayDigiSub: 'Instant, with your Aadhaar', kycWayUp: 'Photo of your ID', kycWayUpSub: 'Checked by our team', kycBest: 'Recommended', kycDigiGo: 'Continue to DigiLocker', kycIdGroup: 'Your ID', kycYouGroup: 'Your details', kycUpload: 'Upload ID for manual check',
      kycFront: 'Front photo', kycBack: 'Back photo (optional)', kycUploadNote: 'Only our review team sees the photo, and it is deleted as soon as a decision is made. JPG, PNG, WebP or PDF, up to 2 MB.', kycVia: (m) => (m === 'digilocker' ? 'Verified with DigiLocker' : 'By ID photo'), kycDocsGone: 'Photos deleted; only the last 4 characters are kept.', kycReason: 'Reason', kycSending: 'Sending…', kycRejectWhy: 'Reason for rejecting', openDoc: 'Open', docPdf: 'PDF',
      refTiers: 'Referral reward tiers', refNow: (n, a) => `Your next verified referral (#${n}): ₹${a}`, refNext: (at, a) => `From referral #${at}: ₹${a}`, refTop: 'You are on the top tier', refRange: (f, t) => (t ? `${f}–${t}` : `${f}+`),
      refAs: 'Take rewards as', asCash: 'Cash', asCredits: 'Credits', asChecks: (rs) => `AI checks (₹${rs} each)`, creditsLbl: 'Credits', freeChecks: 'Free check-ups', creditsNote: 'Credits cannot be withdrawn; use them for AI check-up plans.', payCredits: (n) => `Use ₹${n} credits`,
      emiBtn: 'EMI / Pay later', emiTitle: 'EMI or pay later', noCost: 'No-cost EMI', months: 'months', perMonth2: '/month', aprIs: 'Interest rate (APR)', kfs: 'Read the Key Fact Statement', lenderIs: 'Lender', applyBtn: 'Apply', emiTotal: 'You repay in total', emiNoExtra: 'No extra interest', emiDone: 'Approved. Payment recorded.', emiRejected: 'Not approved this time. You can still pay online or in cash.', emiPending: 'Application sent. Waiting for the lender.', emiNote: 'You repay the lender directly, not Gaadi Mitra.', creditCost: 'No-cost EMI subsidy', creditVol: 'Paid by EMI',
      itemsLine: (i, d) => `Items ${money(i)} · Delivery ${d ? money(d) : 'free'}`, invoice: 'GST invoice', returnBtn: 'Return / wrong part', returnTitle: 'Return a part', reasons: { wrong_fit: 'Does not fit my vehicle', damaged: 'Arrived damaged', not_as_described: 'Not as described', not_needed: 'No longer needed (10% fee)' },
      retQty: 'How many', retNote: 'Tell us what happened', retSend: 'Send request', retSent: 'Request sent.', retStatus: { requested: 'Return: waiting for reply', approved: 'Return approved: send the part back', rejected: 'Return declined', received: 'Part received: refund pending', refunded: 'Refunded' }, retWindow: (d) => `within ${d} days of delivery`,
      stockTitle: 'Stock', storesTitle: 'My stores', workingIn: 'Working in', mainStore: 'Main store', addStore: 'Add a store', storeName: 'Store name', storeCity: 'City', storeAddedLoc: 'The new store uses your current location, so add it while you are at that store.', storeAdded: 'Store added', stockFor: (n) => `Stock at ${n}`, stockLedger: 'Stock history', ledgerEmpty: 'No changes yet.', ledgerWhy: { count: 'Count', untrack: 'Stopped tracking', sale: 'Sale', transfer: 'Sent to another store', cancel: 'Cancelled, back', return: 'Returned', rollback: 'Put back' }, fromStore: (n) => `bring from ${n}`, arriveAt: 'To confirm, switch to “{s}” above.', partsArrived: 'Parts have arrived', waitTransfer: 'Pack after the parts from your other store arrive', moreItems: (n) => `+ ${n} more`, cartProblem: 'No single store has all of these. Remove them or order them separately:', pickLine: 'Which part are you returning?', otherState: 'A store in another state needs its own GST registration. Check with your CA first.', stockHelp: 'One line per part: code, quantity (e.g. CI-40-9751, 12). Leave the quantity empty to stop tracking.', searchParts: 'Search — code or name', lowStock: 'Low', stockUnits: 'Units in stock', stockParts: 'Parts tracked', stockEmpty: 'Nothing tracked yet. Speak or type above to add parts, or paste a whole list under “Many parts at once” below.', stockManual: 'Many parts at once (a whole list)', speakPart: 'Speak: “add 12 batteries” or “2 filters less”', speak: 'Speak', listening: 'Listening…', speakBad: 'Did not catch that — type it below instead.', speakMatchQ: 'The right part? Please confirm', actAdd: 'Add (+)', actRemove: 'Remove (−)', actSet: 'Set to', stockQty: 'Qty', confirmChange: 'Confirm & save', changeN: (n) => `Change ${n}`, confirmAll: (n) => `Confirm & save ${n} changes`, customPart: 'new part', newPartName: 'Name of the new part', noMatch: 'No part matched — add it with its code under “Many parts at once” below.', nowHas: 'In stock now', willBe: 'After saving', recentAct: 'Recent activity on this part', noRecent: 'Nothing recent', untracked: 'Not tracked yet', stockSave: 'Save stock', stockSaved: (n) => `${n} parts saved`, returnsTitle: 'Return requests', rejectBtn: 'Decline', gotBack: 'Part received', resell: 'Can it be resold?', refundRetry: 'Last refund did not finish ({n} already returned).', retryRefund: 'Retry refund', refundBtn: 'Refund', returnsTab: 'Returns', retRate: 'Return rate', wrongFitTitle: 'Most wrong-fit returns', gstin: 'GSTIN (if you have one)', refRef: 'Refund reference (cash / UPI)', rejNote: 'Why are you declining?',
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
  // ---- strings added in the 2026-12 UX pass: one block per area, so parallel edits never touch the same lines ----
  // [area: call a mechanic, job tracking, bill, payment, rating]
  Object.assign(TT.hi, {
    helpProblem: 'हम आपकी कैसे मदद करें?', speakProblem: 'दबाइए और दिक्कत बोलिए', listeningTap: 'सुन रहे हैं… बोलकर फिर दबाइए', problemPh: 'या यहाँ लिखिए, जैसे: क्लच फिसल रहा है', commonProblems: 'आम दिक्कतें',
    micNoSpeech: 'आवाज़ साफ़ नहीं आई। माइक दबाकर फिर बोलिए, या नीचे से चुनिए।', micDenied: 'माइक की अनुमति नहीं है। फ़ोन की सेटिंग में अनुमति दीजिए, या नीचे लिखिए।',
    defaultProblem: 'गाड़ी रुकी है', signWhy: 'मैकेनिक आपको फ़ोन कर सके, इसलिए नंबर चाहिए।', anonNear: 'आपका अनुरोध पास के ऑनलाइन मैकेनिक को जाएगा।', calling: 'भेज रहे हैं…',
    callGarages: 'पास के गैराज देखें', ctaWhere: 'पहले बताइए आप कहाँ हैं', locRetrying: 'लोकेशन ढूँढ रहे हैं…', locStillOff: 'अभी भी बंद है।', sayWhere: 'बोलकर बताइए आप कहाँ हैं', closeStop: 'बंद करें',
    sentTo: (n, km) => `${km} किमी के अंदर ${n} मैकेनिक को भेजा`, sentNone: 'अभी पास में कोई मैकेनिक ऑनलाइन नहीं है। जो पहले ऑनलाइन होगा, उसे दिखेगा।', waitedFor: (t) => `इंतज़ार: ${t}`,
    slowNote: 'अभी तक किसी ने काम नहीं लिया।', callNearest: (n, km) => `${n} को फ़ोन करें · ${km} किमी`, sendMore: 'और दूर के मैकेनिक को भेजें', sentMore: 'और दूर के मैकेनिक को भी भेज दिया।',
    cjStatus: { requested: () => 'मैकेनिक खोज रहे हैं', accepted: (n) => `${n} ने आपका काम लिया`, en_route: (n) => `${n} आपके पास आ रहे हैं`, arrived: (n) => `${n} पहुँच गए`, working: (n) => `${n} काम कर रहे हैं`, billed: () => 'बिल तैयार है', completed: () => 'काम पूरा', cancelled: () => 'अनुरोध रद्द' },
    mjStatus: { requested: () => 'पास में नया काम', accepted: (n) => `आपने काम लिया · ${n} के पास जाइए`, en_route: (n) => `${n} के पास जाइए`, arrived: () => 'आप पहुँच गए', working: () => 'काम पूरा करके बिल बनाइए', billed: () => 'पेमेंट का इंतज़ार', completed: () => 'काम पूरा', cancelled: () => 'ग्राहक ने रद्द किया' },
    waitYourConfirm: (a) => `${a} की पुष्टि आपको करनी है`, waitCustConfirm: 'ग्राहक की पुष्टि का इंतज़ार',
    cancelQ: 'अनुरोध रद्द करें?', cancelBodyMech: (n, eta) => (eta ? `${n} ${eta} मिनट दूर हैं। रद्द करने पर वे वापस लौट जाएँगे।` : `${n} ने आपका काम ले लिया है। रद्द करने पर वे वापस लौट जाएँगे।`), cancelBodyWait: 'पास के मैकेनिक को आपका अनुरोध दिखना बंद हो जाएगा।', jcCancelYes: 'हाँ, रद्द करें', cancelNoMech: (n) => `${n} को आने दें`, cancelNoWait: 'इंतज़ार करें',
    releaseQ: 'यह काम छोड़ें?', releaseBody: (n) => `${n} आपका इंतज़ार कर रहे हैं। अनुरोध दूसरे मैकेनिक के पास चला जाएगा।`, jcReleaseYes: 'हाँ, छोड़ें', releaseNo: 'काम जारी रखें',
    stopQ: 'लोकेशन भेजना बंद करें?', stopBodyCust: 'मैकेनिक इसी से आप तक पहुँचते हैं। बंद करने पर वे आपको ढूँढ नहीं पाएँगे।', stopBodyPartner: 'ग्राहक इसी से देखते हैं कि आप कहाँ तक पहुँचे।', stopYes: 'हाँ, बंद करें', stopNo: 'चालू रखें',
    callName: (n) => `${n} को फ़ोन करें`, directionsTo: (n) => `${n} तक का रास्ता`,
    billFromCause: (c) => `संभावित कारण से शुरू किया: ${c}। जो बदलना हो, बदलिए।`, removeLine: 'यह लाइन हटाएँ', sayLine: 'पार्ट और कीमत बोलिए', sayLineHint: 'जैसे: "क्लच प्लेट 1850"', lineAdded: (l, p) => `जोड़ा: ${l}${p ? ' · ' + p : ''}`,
    findPart: 'कैटलॉग में पार्ट खोजें', noPartFound: 'कोई पार्ट नहीं मिला। नाम खुद लिखिए।', billSendQ: (n) => `${n} को यह बिल भेजें?`, billSum: (n, l, t) => `${n} लाइन · मज़दूरी ${l} · कुल ${t}`, billEdit: 'बदलें', needPrice: (l) => `"${l}" की कीमत लिखिए।`,
    estRange: (a, b) => `अंदाज़न खर्च ${a}–${b}`, billIs: (t) => `बिल ${t}`, withinEst: 'अंदाज़े के अंदर', aboveEst: (x) => `अंदाज़े से ${x} ज़्यादा`, belowEst: (x) => `अंदाज़े से ${x} कम`,
    payHow: (a) => `${a} कैसे देंगे?`, payCash: 'नकद', payUpi: 'UPI', payCashHow: (a, n) => `${n} को ${a} नकद दीजिए। वे यहाँ दर्ज करेंगे, फिर आप पुष्टि कीजिए।`,
    upiOpen: (a) => `UPI ऐप खोलें · ${a}`, upiTo: (n, id) => `${n} · ${id}`, upiPaidBtn: 'मैंने UPI से दे दिया', upiNoId: (n) => `${n} के UPI नंबर या QR पर पैसे भेजिए। वे यहाँ दर्ज करेंगे, फिर आप पुष्टि कीजिए।`,
    emiLink: 'या EMI में चुकाएँ', emiNoCostM: (m) => `या EMI में चुकाएँ: ${m} महीने बिना ब्याज`, emiFromApr: (p) => `या EMI में चुकाएँ (ब्याज ${p}% सालाना से)`,
    gotCash: (a) => `${a} नकद मिल गए`, gotCashQ: (a, n) => `${n} से ${a} नकद मिल गए?`, gotCashBody: (n) => `${n} से पुष्टि माँगी जाएगी।`, otherPay: 'दूसरा तरीका या आधी रकम',
    confirmTitle: 'क्या आपने यह पैसा दिया?', recordedBy: (n, w) => `${n} ने दर्ज किया · ${w}`, confirmYes: (a) => `हाँ, ${a} दिए`,
    disputeQ: 'यह पेमेंट गलत है?', disputeBody: (a) => `हमारी टीम आप दोनों से बात करेगी। तब तक ${a} भुगतान में नहीं गिना जाएगा।`, disputeYes: 'हाँ, गलत है', confirmedOk: 'धन्यवाद, पेमेंट पक्का हो गया।',
    recordedYou: (a, m) => `${a} ${m} दर्ज किया · ग्राहक की पुष्टि बाकी`, recordedForYou: (a, n) => `${n} ने ${a} दर्ज किया · नीचे पुष्टि कीजिए`, selfUpiWait: 'आपका UPI भुगतान दर्ज है। मैकेनिक जाँच लेंगे।',
    billPaid: 'भुगतान हो गया', chipToConfirm: 'पुष्टि बाकी', chipDue: (a) => `बाकी ${a}`, paidFull: (a) => `${a} का भुगतान हो गया`,
    starN: (n) => `${n} स्टार`, rateDelivery: 'इस डिलीवरी को रेटिंग दें', rateSent: 'रेटिंग भेज दी। धन्यवाद!',
    reasonLabel: 'वजह', disputeWhy: 'क्या गलत है?', reasonsDispute: ['मैंने यह पैसा नहीं दिया', 'मैंने अलग रकम दी', 'मैंने दूसरे तरीके से दिया'],
    emiState: { pending: 'EMI का आवेदन भेजा · लेंडर के जवाब का इंतज़ार', approved: 'EMI मंज़ूर · पैसा आने का इंतज़ार', disbursed: 'EMI से भुगतान हो गया', rejected: 'EMI मंज़ूर नहीं हुई। नीचे दूसरे तरीके से दीजिए।' },
    tlIssue: 'शिकायत दर्ज', tlDisputed: 'पेमेंट पर विवाद', disputedTitle: 'पेमेंट पर विवाद',
    disputedCust: 'आपने बताया कि एक पेमेंट गलत दर्ज है। हमारी टीम आप दोनों को फ़ोन करेगी। सही रकम नीचे से दे सकते हैं।', disputedMech: (n) => `${n} कहते हैं कि एक पेमेंट गलत दर्ज है। हमारी टीम आपको फ़ोन करेगी।`,
    expiredTitle: 'किसी मैकेनिक ने काम नहीं लिया', expiredBody: '3 घंटे तक किसी ने काम नहीं लिया, इसलिए अनुरोध बंद हो गया।', requestAgain: 'फिर से मैकेनिक बुलाएँ', goHome: 'मेरे होम पर जाएँ', cancelledNote: (r) => `वजह: ${r}`,
    reportProblem: 'शिकायत करें', cancelAfterArrive: 'काम रद्द करें', cancelArrivedBody: (n) => `${n} आपके पास आ चुके हैं। बताइए क्यों रद्द कर रहे हैं।`,
    reasonsCust: ['कीमत बहुत ज़्यादा', 'मैकेनिक ठीक नहीं कर पाएँगे', 'दूसरी मदद मिल गई', 'मैकेनिक का बर्ताव ठीक नहीं'],
    issueTitle: 'क्या दिक्कत है?', issueBody: 'हमारी टीम आपको और मैकेनिक को फ़ोन करेगी।', issueSent: 'भेज दिया। हमारी टीम जल्दी फ़ोन करेगी।', issueOpen: (r) => `शिकायत दर्ज: ${r}। हमारी टीम फ़ोन करेगी।`,
    reasonsIssue: ['काम में बहुत देर हो रही है', 'तय से ज़्यादा पैसे माँग रहे हैं', 'दिक्कत ठीक नहीं हुई', 'मैकेनिक का बर्ताव ठीक नहीं'],
    visitCharge: 'ठीक नहीं हुआ: विज़िट चार्ज लेकर बंद करें', visitAmount: 'विज़िट चार्ज (₹)', visitLine: 'विज़िट चार्ज (ठीक नहीं हुआ)', visitQ: (n) => `${n} को सिर्फ़ विज़िट का बिल भेजें?`, visitBody: 'ग्राहक को बताइए कि क्यों ठीक नहीं हुआ। फिर विज़िट की रकम लिखिए।',
    staffCancel: 'काम रद्द करें (स्टाफ़)', staffCancelQ: 'दोनों के लिए यह काम रद्द करें?', staffReason: 'रिकॉर्ड के लिए वजह', editBill: 'बिल बदलें',
    lineName: 'पार्ट या काम लिखिए', linePrice: 'कीमत लिखिए', qtyMax: 'संख्या 1 से 50 तक', priceMax: 'कीमत ₹2,00,000 तक',
    cancelOrder: 'ऑर्डर रद्द करें', cancelOrderQ: 'यह ऑर्डर रद्द करें?', cancelOrderBody: 'दुकान इसे नहीं भेजेगी। आपने इसका कोई पैसा नहीं दिया है।', keepOrder: 'ऑर्डर रखें', orderCancelled: 'ऑर्डर रद्द हो गया।',
    refundOnWay: (a) => `${a} का रिफ़ंड आ रहा है। हमारी टीम लौटाएगी।`, payAfterStore: 'दुकान के ऑर्डर लेने के बाद पैसा दीजिए।', needDeliveryLoc: 'पार्ट पहुँचाने के लिए आपकी लोकेशन चाहिए।',
    deliveryDay: { today: 'आज', tomorrow: 'कल', dayafter: 'परसों' }, deliverBy: (d) => `डिलीवरी: ${d}`, etaIn: (h) => `लगभग ${h} घंटे में`,
    quoteStatus: { pending: 'कीमत का इंतज़ार', quoted: 'कीमत आई', declined: 'मना किया', expired: 'जवाब नहीं आया', won: 'चुना गया', lost: 'नहीं चुना' },
    newOrderTitle: 'पार्ट मँगाएँ', searchPartPh: 'पार्ट का नाम, जैसे क्लच प्लेट', deliverWhen: 'कब चाहिए?', placeOrder: 'ऑर्डर करें', orderQ: (p, q) => `${p} × ${q} मँगाएँ?`,
    orderBody: (t, d) => (t ? `कुल ${t} · डिलीवरी ${d}।` : `दुकान कीमत बताएगी · डिलीवरी ${d}।`), priceOnQuote: 'कीमत: पास की दुकानें बताएँगी', inclGstShort: 'GST सहित',
    fits: { exact: 'आपकी गाड़ी में फिट', related: 'शायद फिट, मॉडल मिला लें', universal: 'ज़्यादातर गाड़ियों में फिट' }, orderByVoice: 'बोलकर ऑर्डर करें', ordered: (id) => `ऑर्डर हो गया: ${id}`, orderTitle: (id) => `ऑर्डर ${id}`, noPartOrder: 'कोई पार्ट नहीं मिला। दूसरा नाम लिखिए या बोलकर ऑर्डर कीजिए।',
    notServed: 'आपके राज्य में अभी पार्ट डिलीवरी शुरू नहीं हुई है।', waitlistBtn: 'शुरू होने पर मुझे बताएँ', waitlisted: 'हो गया। डिलीवरी शुरू होते ही हम आपको बताएँगे।', storeQuotes: 'दुकान कीमत बताएगी', deliveryLbl: 'डिलीवरी', feeFree: 'मुफ़्त',
    freeOver: (a) => `${a} से ज़्यादा के ऑर्डर पर डिलीवरी मुफ़्त।`, minOrderMsg: (m) => `ऑर्डर कम से कम ${m} का होना चाहिए। 1 और जोड़िए या दूसरा पार्ट चुनिए।`, minOrderMsg2: (m) => `ऑर्डर कम से कम ${m} का होना चाहिए। संख्या बढ़ाइए या दूसरा पार्ट चुनिए।`, addOne: '1 और जोड़ें',
    feeIncl: (a) => `इसमें ${a} डिलीवरी शुल्क शामिल है।`, orderForMech: 'बिल आपके नाम, डिलीवरी आपकी अभी की लोकेशन पर।', orderedQuote: (id) => `ऑर्डर ${id} भेजा। पास की दुकानें कीमत भेज रही हैं।`, orderedNoStore: (id) => `ऑर्डर ${id}: अभी कोई दुकान नहीं ले पाई। ऑर्डर में "फिर कोशिश करें" दबाइए।`,
    billFromAi: 'AI जाँच से भरा — हर लाइन जाँचें', pickPartFirst: 'पहले ऊपर से पार्ट चुनिए।', changePart: 'दूसरा पार्ट चुनें',
    upiWaitConfirm: (n) => `${n} आपके UPI पेमेंट की पुष्टि करेंगे। पैसा मिलते ही यहाँ दिखेगा।`, upiClaimTitle: (n, a) => `${n} कहते हैं कि उन्होंने ${a} UPI से भेजे`, upiReceivedYes: (a) => `हाँ, ${a} मिल गए`, upiNotReceived: 'नहीं मिले',
    upiNotReceivedQ: 'पैसे नहीं मिले?', upiNotReceivedBody: 'पहले अपना बैंक या UPI ऐप देख लीजिए। हमारी टीम दोनों से बात करेगी।', reasonsNotReceived: ['मेरे खाते में कुछ नहीं आया', 'अलग रकम आई', 'UTR मेल नहीं खाता'],
    mjUpiTitle: (n) => `${n} के UPI पेमेंट की पुष्टि कीजिए`, cjUpiTitle: (n) => `${n} की पुष्टि का इंतज़ार`, reviewTitle: 'Gaadi Mitra की जाँच का इंतज़ार', reviewBody: 'इस बिल के एक पेमेंट पर सवाल है। हमारी टीम दोनों को फ़ोन करेगी; तब तक कुछ नहीं देना है।',
    badUtr: 'UPI ऐप से 12 अंकों का UTR नंबर लिखिए।', tlReopened: 'पेमेंट फिर खुला', jobRefundOwed: (a) => `दिए गए ${a} Gaadi Mitra लौटाएगा।`, writeOffNote: (a) => `${a} नहीं लिए गए (काम रद्द हुआ)।`, issueClosed: (n) => `Gaadi Mitra ने शिकायत बंद की: ${n}`,
    requestCancel: 'रद्द करने का अनुरोध करें', requestCancelQ: 'दुकान से ऑर्डर रद्द करने को कहें?', requestCancelBody: 'पार्ट पैक हो चुका है या पैसा दिया जा चुका है, इसलिए दुकान तय करेगी। रद्द होने पर दिया पैसा वापस मिलेगा।', reasonsOrderCancel: ['अब ज़रूरत नहीं', 'गलत पार्ट मँगा लिया', 'बहुत देर हो रही है'],
    cancelPending: 'रद्द करने का अनुरोध भेजा · दुकान के जवाब का इंतज़ार', cancelDeclinedNote: (n) => `दुकान ने रद्द नहीं किया: ${n}`, cantFulfil: 'नहीं दे पाएँगे: रद्द करें', cantFulfilQ: 'यह ऑर्डर रद्द करें?', cantFulfilBody: 'ग्राहक को वजह बताई जाएगी। स्टॉक वापस जुड़ेगा और दिया पैसा Gaadi Mitra लौटाएगा।', reasonsStore: ['स्टॉक खत्म', 'दुकान में खराब हो गया', 'वहाँ डिलीवरी नहीं हो सकती'],
    approveCancel: 'रद्द करना मंज़ूर करें', declineCancel: 'मना करें', declineWhy: 'क्यों रद्द नहीं हो सकता?', custAsksCancel: (r) => `ग्राहक रद्द करना चाहते हैं: ${r}`,
    refundOwedLine: (a) => `${a} का रिफ़ंड बाकी — Gaadi Mitra लौटाएगा।`, refundedLine: (a, d, r) => `${a} रिफ़ंड हुए, ${d}${r ? ' · रेफ़ ' + r : ''}`, refundPartial: (a, b) => `${b} में से ${a} रिफ़ंड हुए`,
    retHowTitle: 'पार्ट कैसे लौटाएँ', retTakeTo: (n, ad) => `इसे ${n}${ad ? ', ' + ad : ''} ले जाइए।`, retBring: 'पार्ट उसके डिब्बे में, GST इनवॉइस या ऑर्डर नंबर के साथ लाइए।', retNext: (a) => `दुकान जाँच करेगी, फिर ${a} का रिफ़ंड मिलेगा।`, retReceivedNext: (a) => `पार्ट दुकान को मिल गया। अब ${a} का रिफ़ंड होगा।`,
    approxPos: 'अनुमानित जगह', deliverTo: (m) => `डिलीवरी: आपकी अभी की जगह (लगभग ${m} मीटर)`, deliverSaved: 'डिलीवरी: आपकी सेव की हुई जगह', deliverNone: 'लोकेशन नहीं मिली — दुकान पता पूछने के लिए फ़ोन करेगी।', updateLoc: 'फिर से लें', findingLocShort: 'लोकेशन ले रहे हैं…',
    secActive: 'अभी चल रहे', secDelivered: 'पहुँच गए', showMore: (n) => `${n} और देखें`, hintRate: 'रेटिंग दें', hintReturn: (d) => `${d} तक वापसी`, hintRefunded: (a) => `${a} रिफ़ंड`,
    locDenied: 'ब्राउज़र में पते के बाईं ओर के निशान → लोकेशन → अनुमति दें, या फ़ोन की सेटिंग → ऐप्स → Gaadi Mitra → लोकेशन चालू करें।', locOff: 'लोकेशन बंद है — नीचे बोलिए या लिखिए कि आप कहाँ हैं।', locHow: 'लोकेशन कैसे चालू करें', locNoFix: 'आपकी लोकेशन नहीं मिली। खुले में आकर फिर कोशिश कीजिए, या नीचे बताइए कि आप कहाँ हैं।',
    whereLabel: 'आप कहाँ हैं? (पहचान की जगह, हाईवे का किमी, शहर)', wherePh: 'जैसे: NH53 किमी 214, आरंग टोल के पास', whereNote: 'मैकेनिक सही जगह जानने के लिए आपको फ़ोन करेंगे।', whereNeeded: 'बताइए कि आप कहाँ हैं, या लोकेशन चालू कीजिए।',
    noGpsLine: (l) => `जगह: ${l} (GPS नहीं)`, callFor: (v) => `गाड़ी: ${v}`, ctaEst: (a, b) => `अंदाज़न ${a} – ${b}`, vehBusy: 'मैकेनिक आ रहे हैं — खोलें', vehBusyNote: (v) => `${v} के लिए मैकेनिक पहले से आ रहे हैं।`,
    sosStrip: 'आग, धुआँ या चोट? → 112', sosAria: '112 पर कॉल करें: आग, धुआँ या चोट', chipFire: 'धुआँ / आग', fireProblem: 'गाड़ी से धुआँ या आग निकल रही है', chipsMore: 'और',
    vehOther: 'दूसरी',
    dueRow: (a) => `${a} बाकी`, dueRowPay: 'चुकाएँ',
    blQty: 'गिनती', blEach: 'एक का दाम ₹', methodOnline: 'ऑनलाइन (UPI/कार्ड)',
    sayPart: 'पार्ट बोलिए', youSaid: (t) => `आपने कहा: “${t}”`,
    sentToArea: (n) => `आपके इलाके के ${n} मैकेनिक को भेजा (दूरी पता नहीं)`,
    dueToday: 'आज आना है', dueTomorrow: 'कल आना है', dueOn: (d) => `${d} तक आना है`, overdueSince: (d) => `देर: ${d} को आना था`, wholeRupees: 'सिर्फ़ पूरे रुपये लिखिए', maxLines: 'बिल में ज़्यादा से ज़्यादा 20 लाइन हो सकती हैं',
  });
  Object.assign(TT.en, {
    helpProblem: 'How can we help?', speakProblem: 'Tap and say the problem', listeningTap: 'Listening… tap again when done', problemPh: 'Or type it here, for example: clutch slipping', commonProblems: 'Common problems',
    micNoSpeech: "Didn't catch that. Tap the mic and speak again, or pick one below.", micDenied: 'The microphone is blocked. Allow it in the phone settings, or type below.',
    defaultProblem: 'Vehicle stopped', signWhy: 'We need your number so the mechanic can call you.', anonNear: 'Your request goes to mechanics online near you.', calling: 'Sending…',
    callGarages: 'See nearby garages', ctaWhere: 'First tell us where you are', locRetrying: 'Finding your location…', locStillOff: 'Still off.', sayWhere: 'Say where you are', closeStop: 'Close',
    sentTo: (n, km) => `Sent to ${n} mechanic${n === 1 ? '' : 's'} within ${km} km`, sentNone: 'No mechanic is online nearby right now. The first one to come online will see it.', waitedFor: (t) => `Waiting ${t}`,
    slowNote: 'Nobody has accepted yet.', callNearest: (n, km) => `Call ${n} · ${km} km`, sendMore: 'Send to mechanics further away', sentMore: 'Sent to mechanics further away too.',
    cjStatus: { requested: () => 'Finding a mechanic', accepted: (n) => `${n} took your job`, en_route: (n) => `${n} is on the way`, arrived: (n) => `${n} has arrived`, working: (n) => `${n} is working on it`, billed: () => 'Bill ready', completed: () => 'Job done', cancelled: () => 'Request cancelled' },
    mjStatus: { requested: () => 'New job nearby', accepted: (n) => `You accepted · go to ${n}`, en_route: (n) => `Go to ${n}`, arrived: () => "You've arrived", working: () => 'Finish the work and make the bill', billed: () => 'Waiting for payment', completed: () => 'Job done', cancelled: () => 'The customer cancelled' },
    waitYourConfirm: (a) => `Waiting for you to confirm ${a}`, waitCustConfirm: 'Waiting for the customer to confirm',
    cancelQ: 'Cancel the request?', cancelBodyMech: (n, eta) => (eta ? `${n} is ${eta} min away. If you cancel, he turns back.` : `${n} has taken your job. If you cancel, he turns back.`), cancelBodyWait: 'Nearby mechanics will stop seeing your request.', jcCancelYes: 'Yes, cancel', cancelNoMech: (n) => `Keep ${n} coming`, cancelNoWait: 'Keep waiting',
    releaseQ: 'Give up this job?', releaseBody: (n) => `${n} is waiting for you. The request goes back to other mechanics.`, jcReleaseYes: 'Yes, give up', releaseNo: 'Keep the job',
    stopQ: 'Stop sharing your location?', stopBodyCust: 'The mechanic uses it to reach you. If you stop, he may not find you.', stopBodyPartner: 'The customer uses it to see how close you are.', stopYes: 'Yes, stop', stopNo: 'Keep sharing',
    callName: (n) => `Call ${n}`, directionsTo: (n) => `Directions to ${n}`,
    billFromCause: (c) => `Started from the likely cause: ${c}. Change anything that is different.`, removeLine: 'Remove this line', sayLine: 'Say a part and price', sayLineHint: 'For example: "clutch plate 1850"', lineAdded: (l, p) => `Added: ${l}${p ? ' · ' + p : ''}`,
    findPart: 'Find a part in the catalogue', noPartFound: 'No part found. Type the name yourself.', billSendQ: (n) => `Send this bill to ${n}?`, billSum: (n, l, t) => `${n} line${n === 1 ? '' : 's'} · Labour ${l} · Total ${t}`, billEdit: 'Edit', needPrice: (l) => `Add a price for "${l}".`,
    estRange: (a, b) => `Estimate ${a}–${b}`, billIs: (t) => `Bill ${t}`, withinEst: 'within the estimate', aboveEst: (x) => `${x} above the estimate`, belowEst: (x) => `${x} below the estimate`,
    payHow: (a) => `How will you pay ${a}?`, payCash: 'Cash', payUpi: 'UPI', payCashHow: (a, n) => `Give ${a} in cash to ${n}. He records it here, then you confirm.`,
    upiOpen: (a) => `Open UPI app · ${a}`, upiTo: (n, id) => `${n} · ${id}`, upiPaidBtn: 'I paid by UPI', upiNoId: (n) => `Pay ${n} on his UPI number or QR. He records it here, then you confirm.`,
    emiLink: 'Or pay in EMI', emiNoCostM: (m) => `Or pay in EMI: ${m} months with no interest`, emiFromApr: (p) => `Or pay in EMI (interest from ${p}% a year)`,
    gotCash: (a) => `Got ${a} in cash`, gotCashQ: (a, n) => `Got ${a} in cash from ${n}?`, gotCashBody: (n) => `${n} will be asked to confirm it.`, otherPay: 'Another method or part payment',
    confirmTitle: 'Did you pay this?', recordedBy: (n, w) => `Recorded by ${n} · ${w}`, confirmYes: (a) => `Yes, I paid ${a}`,
    disputeQ: 'Is this payment wrong?', disputeBody: (a) => `Our team will talk to both of you. Until then ${a} does not count as paid.`, disputeYes: 'Yes, it is wrong', confirmedOk: 'Thank you, the payment is confirmed.',
    recordedYou: (a, m) => `${a} ${m} recorded · the customer has to confirm`, recordedForYou: (a, n) => `${n} recorded ${a} · confirm it below`, selfUpiWait: 'Your UPI payment is recorded. The mechanic will check it.',
    billPaid: 'Paid', chipToConfirm: 'To confirm', chipDue: (a) => `Due ${a}`, paidFull: (a) => `${a} paid`,
    starN: (n) => `${n} star${n === 1 ? '' : 's'}`, rateDelivery: 'Rate this delivery', rateSent: 'Rating sent. Thank you!',
    reasonLabel: 'Reason', disputeWhy: "What's wrong?", reasonsDispute: ['I did not pay this', 'I paid a different amount', 'I paid another way'],
    emiState: { pending: 'EMI applied · waiting for the lender', approved: 'EMI approved · waiting for the money', disbursed: 'Paid by EMI', rejected: 'EMI was not approved. Pay another way below.' },
    tlIssue: 'Problem reported', tlDisputed: 'Payment disputed', disputedTitle: 'Payment disputed',
    disputedCust: 'You said a payment entry is wrong. Our team will call you both. You can pay the right amount below.', disputedMech: (n) => `${n} says a payment entry is wrong. Our team will call you.`,
    expiredTitle: 'No mechanic took it', expiredBody: 'Nobody accepted within 3 hours, so the request closed.', requestAgain: 'Call a mechanic again', goHome: 'Go to my home', cancelledNote: (r) => `Reason: ${r}`,
    reportProblem: 'Report a problem', cancelAfterArrive: 'Cancel the job', cancelArrivedBody: (n) => `${n} has already come to you. Tell us why you are cancelling.`,
    reasonsCust: ['Price is too high', 'He cannot fix it', 'I found other help', 'He behaved badly'],
    issueTitle: "What's the problem?", issueBody: 'Our team will call you and the mechanic.', issueSent: 'Sent. Our team will call you soon.', issueOpen: (r) => `Problem reported: ${r}. Our team will call.`,
    reasonsIssue: ['The work is taking too long', 'He wants more than agreed', 'The problem is not fixed', 'He behaved badly'],
    visitCharge: "Couldn't fix it: close with a visit charge", visitAmount: 'Visit charge (₹)', visitLine: 'Visit charge (could not fix)', visitQ: (n) => `Bill ${n} only for the visit?`, visitBody: 'Tell the customer why it could not be fixed. Then enter the visit charge.',
    staffCancel: 'Cancel job (staff)', staffCancelQ: 'Cancel this job for both people?', staffReason: 'Reason for the record', editBill: 'Edit bill',
    lineName: 'Add the part or work', linePrice: 'Add the price', qtyMax: 'Qty from 1 to 50', priceMax: 'Price up to ₹2,00,000',
    cancelOrder: 'Cancel order', cancelOrderQ: 'Cancel this order?', cancelOrderBody: 'The store will not send it. You have not paid anything for it.', keepOrder: 'Keep the order', orderCancelled: 'Order cancelled.',
    refundOnWay: (a) => `A refund of ${a} is on the way. Our team will return it.`, payAfterStore: 'You pay once a store accepts the order.', needDeliveryLoc: 'We need your location to deliver the parts.',
    deliveryDay: { today: 'Today', tomorrow: 'Tomorrow', dayafter: 'Day after tomorrow' }, deliverBy: (d) => `Delivery: ${d}`, etaIn: (h) => `in about ${h} h`,
    quoteStatus: { pending: 'Waiting for price', quoted: 'Price sent', declined: 'Declined', expired: 'No reply', won: 'Chosen', lost: 'Not chosen' },
    newOrderTitle: 'Order a part', searchPartPh: 'Part name, for example clutch plate', deliverWhen: 'When do you need it?', placeOrder: 'Place order', orderQ: (p, q) => `Order ${p} × ${q}?`,
    orderBody: (t, d) => (t ? `Total ${t} · delivery ${d}.` : `The store will quote · delivery ${d}.`), priceOnQuote: 'Price: nearby stores will quote', inclGstShort: 'with GST',
    fits: { exact: 'Fits your vehicle', related: 'May fit, check the model', universal: 'Fits most vehicles' }, orderByVoice: 'Order by voice', ordered: (id) => `Order placed: ${id}`, orderTitle: (id) => `Order ${id}`, noPartOrder: 'No part found. Try another name, or order by voice.',
    notServed: 'Parts delivery has not started in your state yet.', waitlistBtn: 'Tell me when it starts', waitlisted: 'Done. We will tell you as soon as delivery starts.', storeQuotes: 'The store will quote', deliveryLbl: 'Delivery', feeFree: 'Free',
    freeOver: (a) => `Free delivery on orders over ${a}.`, minOrderMsg: (m) => `Orders start at ${m}. Add 1 more or pick another part.`, minOrderMsg2: (m) => `Orders start at ${m}. Order more pieces or pick another part.`, addOne: 'Add 1 more',
    feeIncl: (a) => `Includes a ${a} delivery fee.`, orderForMech: 'Billed to you, delivered to your current location.', orderedQuote: (id) => `Order ${id} sent. Nearby stores are sending prices.`, orderedNoStore: (id) => `Order ${id}: no store could take it right now. Tap "Try again" on the order.`,
    billFromAi: 'Filled from the AI check — check every line', pickPartFirst: 'Pick a part above first.', changePart: 'Pick another part',
    upiWaitConfirm: (n) => `Waiting for ${n} to confirm your UPI payment. It shows here as soon as the money arrives.`, upiClaimTitle: (n, a) => `${n} says they paid ${a} by UPI`, upiReceivedYes: (a) => `Yes, I received ${a}`, upiNotReceived: 'Not received',
    upiNotReceivedQ: 'Money not received?', upiNotReceivedBody: 'Check your bank or UPI app first. Our team will talk to both of you.', reasonsNotReceived: ['Nothing came into my account', 'A different amount came', 'The UTR does not match'],
    mjUpiTitle: (n) => `Confirm ${n}'s UPI payment`, cjUpiTitle: (n) => `Waiting for ${n} to confirm`, reviewTitle: 'Waiting for Gaadi Mitra to review', reviewBody: 'A payment on this bill is in question. Our team will call you both; there is nothing to pay until then.',
    badUtr: 'Enter the 12-digit UPI reference (UTR) from your UPI app.', tlReopened: 'Payment reopened', jobRefundOwed: (a) => `The ${a} paid will be refunded by Gaadi Mitra.`, writeOffNote: (a) => `${a} not collected (the job was cancelled).`, issueClosed: (n) => `Gaadi Mitra closed your report: ${n}`,
    requestCancel: 'Request cancellation', requestCancelQ: 'Ask the store to cancel?', requestCancelBody: 'The parts are packed or paid for, so the store decides. If it is cancelled, the money you paid comes back.', reasonsOrderCancel: ['I do not need it any more', 'I ordered the wrong part', 'It is taking too long'],
    cancelPending: 'Cancellation requested · waiting for the store', cancelDeclinedNote: (n) => `The store did not cancel: ${n}`, cantFulfil: "Can't fulfil: cancel", cantFulfilQ: 'Cancel this order?', cantFulfilBody: 'The customer is told why. Stock goes back, and any money paid is refunded by Gaadi Mitra.', reasonsStore: ['Out of stock', 'Damaged in the store', 'Cannot deliver there'],
    approveCancel: 'Approve cancellation', declineCancel: 'Decline', declineWhy: 'Why can it not be cancelled?', custAsksCancel: (r) => `The customer wants to cancel: ${r}`,
    refundOwedLine: (a) => `${a} refund owed — Gaadi Mitra will pay it back.`, refundedLine: (a, d, r) => `${a} refunded on ${d}${r ? ' · ref ' + r : ''}`, refundPartial: (a, b) => `${a} of ${b} refunded`,
    retHowTitle: 'How to return the part', retTakeTo: (n, ad) => `Take it to ${n}${ad ? ', ' + ad : ''}.`, retBring: 'Bring the part in its box, with the GST invoice or the order number.', retNext: (a) => `The store checks it, then your refund of ${a} is paid.`, retReceivedNext: (a) => `The store has the part. Your refund of ${a} is next.`,
    approxPos: 'Approximate positions', deliverTo: (m) => `Deliver to: your current location (about ${m} m)`, deliverSaved: 'Deliver to: your saved location', deliverNone: 'Location not found — the store will call you for the address.', updateLoc: 'Update', findingLocShort: 'Getting your location…',
    secActive: 'Active', secDelivered: 'Delivered', showMore: (n) => `Show ${n} more`, hintRate: 'Rate', hintReturn: (d) => `Return till ${d}`, hintRefunded: (a) => `Refunded ${a}`,
    locDenied: 'In your browser: the icon left of the address → Location → Allow. Or in phone Settings → Apps → Gaadi Mitra → Location.', locOff: 'Location is off. Say or type where you are below.', locHow: 'How to turn location on', locNoFix: 'We could not find your location. Step into the open and try again, or tell us where you are below.',
    whereLabel: 'Where are you? (landmark, highway km, town)', wherePh: 'For example: NH53 km 214, near Arang toll', whereNote: 'The mechanic will call you to find the exact spot.', whereNeeded: 'Tell us where you are, or switch on location.',
    noGpsLine: (l) => `Location: ${l} (no GPS)`, callFor: (v) => `For: ${v}`, ctaEst: (a, b) => `about ${a} – ${b}`, vehBusy: 'Mechanic on the way — open', vehBusyNote: (v) => `${v} already has a mechanic coming.`,
    sosStrip: 'Fire, smoke or injury? → 112', sosAria: 'Call 112: fire, smoke or injury', chipFire: 'Smoke / fire', fireProblem: 'Smoke or fire from the vehicle', chipsMore: 'More',
    vehOther: 'Other',
    dueRow: (a) => `${a} due`, dueRowPay: 'Pay',
    blQty: 'Qty', blEach: 'Price each ₹', methodOnline: 'Online (UPI/card)',
    sayPart: 'Say the part', youSaid: (t) => `You said: “${t}”`,
    sentToArea: (n) => `Sent to ${n} mechanic${n === 1 ? '' : 's'} in your area (distance unknown)`,
    dueToday: 'Due today', dueTomorrow: 'Due tomorrow', dueOn: (d) => `Due ${d}`, overdueSince: (d) => `Late: was due ${d}`, wholeRupees: 'Whole rupees only', maxLines: 'A bill can have up to 20 lines',
  });
  // [area: partner screens: mechanic work, shop, stock, rider, admin, ledger, money/rewards, kyc]
  Object.assign(TT.hi, {
    takeJobs: 'काम लें', takeJobsSub: 'पास के काम आपको मिलेंगे; चालू रहने तक लोकेशन शेयर होगी', takeJobsOff: 'बंद है: अभी नए काम नहीं मिलेंगे',
    openWithin: (n, km) => (n ? `${km} किमी के अंदर ${n} खुले काम` : `${km} किमी के अंदर अभी कोई खुला काम नहीं`),
    reqEmptyHelp: '“काम लें” चालू रखें; नया अनुरोध यहीं दिखेगा और फ़ोन बजेगा।', reqOffTitle: 'आप अभी काम नहीं ले रहे', reqOffHelp: 'पास के अनुरोध देखने के लिए ऊपर “काम लें” चालू करें।',
    urg: { red: 'गाड़ी रुकी', amber: 'आज', green: 'रुक सकता है' }, acceptJob: 'यह काम लें', viewJob: 'पूरी जानकारी देखें', kmN: (n) => `${n} किमी`, aboutMin: (n) => `लगभग ${n} मिनट`, newReq: (p) => `पास में नया काम: ${p}`,
    mGoTo: (n) => `${n} के पास जाएँ`, mAtCust: 'ग्राहक के पास पहुँच गए', mMakeBill: 'बिल बनाइए', mWaitPay: 'पेमेंट का इंतज़ार', minN: (n) => `${n} मिनट`, vCheck: 'गाड़ी जाँच',
    markPacked: 'पैक हो गया दर्ज करें', markArrived: 'पार्ट आ गए, दर्ज करें', markHanded: (n) => `${n} को सौंपना दर्ज करें`, markCashGot: (a) => `₹${a} मिले, दर्ज करें`, markDelivered: 'डिलीवरी पूरी करें', callName: (n) => `${n} को कॉल करें`,
    handAskT: (n) => `पार्ट ${n} को दे दिए?`, handAskB: 'हाँ दबाते ही ग्राहक को डिलीवरी कोड भेजा जाएगा।', handYes: 'हाँ, सौंप दिए',
    dropAskT: (n) => `${n} को इस डिलीवरी से हटाएँ?`, dropAskB: 'फिर दूसरे राइडर से पूछा जाएगा।', dropYes: 'राइडर हटाएँ',
    selfAskT: 'आप खुद पहुँचाएँगे?', selfAskB: 'फिर यह ऑर्डर किसी राइडर को नहीं मिलेगा।', selfYes: 'हाँ, हम पहुँचाएँगे',
    cashAskT: (a, n) => `${n} से ₹${a} नकद मिल गए?`, cashAskB: 'हाँ दबाते ही यह नकद राइडर के हिसाब से हट जाएगा।', cashYes: 'हाँ, मिल गए',
    resellQ: 'पार्ट वापस मिला? क्या यह दोबारा बिक सकता है?', resellYes: 'हाँ, बिक सकता है', resellNo: 'नहीं, खराब है',
    retRejT: 'वापसी नामंज़ूर करें?', retRejYes: 'नामंज़ूर करें',
    shopEmptyT: 'अभी कोई नया ऑर्डर नहीं', shopEmptyHelp: 'नया ऑर्डर आते ही यहाँ दिखेगा और घंटी बजेगी। समय खत्म होने से पहले ऑर्डर लें या कीमत भेजें।', ratingN: (r) => `रेटिंग ${r}`,
    kmToday: (n) => `आज ${n} किमी`, releaseAskT: 'यह ट्रिप वापस करें?', releaseAskB: 'यह दूसरे राइडर को मिल जाएगी।', releaseYes: 'ट्रिप वापस करें',
    inDays: (v, d) => `${d} दिन में ${v}`, mechOf: (n) => `मैकेनिक: ${n}`, ratedBy: (a, b) => `${a} ने ${b} को दी`, showAgain: 'फिर दिखाएँ', whMake: 'वेयरहाउस बनाएँ', whRemove: 'वेयरहाउस से हटाएँ', roleLbl: 'भूमिका',
    storage: 'स्टोरेज', waitlist: 'इंतज़ार सूची', wlState: 'राज्य', wlPhone: 'फ़ोन', wlPart: 'पार्ट', diagFb: 'गाड़ी जाँच पर राय', fbSymptom: 'दिक्कत', fbYes: 'मददगार', fbNo: 'मददगार नहीं',
    totalsN: { users: 'लोग', jobs: 'काम', orders: 'ऑर्डर', payments: 'पेमेंट', ratings: 'रेटिंग', services: 'सर्विस रिकॉर्ड', waitlist: 'इंतज़ार सूची', feedback: 'राय', returns: 'वापसी', payouts: 'भुगतान', reminders: 'रिमाइंडर', wallet: 'वॉलेट एंट्री', fees: 'फीस', credit: 'EMI', stores: 'शाखाएँ', wa_outbox: 'WhatsApp भेजे', wa_status: 'WhatsApp स्थिति' },
    settleT: 'भुगतान भेजा, दर्ज करें', settleB: (n) => `${n} को भेजे पैसे का UTR या बैंक रेफरेंस लिखिए।`, settleYes: 'भेजा, दर्ज करें',
    poRejT: 'यह अनुरोध नामंज़ूर करें?', cashClrLbl: 'कैसे और कब लौटा', eraseT: (n) => `${n} की निजी जानकारी मिटाएँ?`, eraseB: 'यह वापस नहीं होगा। बिल और पेमेंट का रिकॉर्ड बिना नाम के रहेगा।', eraseLbl: 'वजह (जैसे: ईमेल पर अनुरोध, तारीख)', eraseYes: 'जानकारी मिटाएँ', refundT: 'नकद / UPI से रिफ़ंड',
    toReconcile: 'मिलान बाकी', recAll: (n) => `इस छँटाई के सब मिलाएँ (${n})`, recAllT: (n) => `${n} पेमेंट का मिलान पूरा दर्ज करें?`, recAllB: 'हर पेमेंट बैंक या Razorpay रिपोर्ट से मिला लिया हो, तभी हाँ दबाएँ। विवाद वाले पेमेंट छोड़ दिए जाएँगे।', recAllYes: (n) => `${n} मिलाएँ`,
    recDone: (n) => `${n} पेमेंट मिलाए गए`, recSome: (a, b) => `${a} मिलाए, ${b} नहीं हो पाए। फिर कोशिश कीजिए।`, ctx: { job: 'काम', order: 'ऑर्डर', plan: 'प्लान' }, pm: { upi: 'UPI', card: 'कार्ड', netbanking: 'नेटबैंकिंग', wallet: 'वॉलेट', emi: 'EMI' },
    countPaid: 'पैसा मिला मानें', countVoid: 'पैसा नहीं मिला मानें', onlineM: 'ऑनलाइन',
    inviteEarn: 'बुलाएँ और कमाएँ', inviteHow: (a) => `अपने कोड से मैकेनिक, दुकान या राइडर को जोड़िए। उनके जुड़कर पहचान सत्यापित करने पर आपको ₹${a} मिलेंगे।`,
    refStatsD: (a, b) => `${a} जुड़े · ${b} सत्यापित`, yourRating: 'आपकी रेटिंग', aiLeft: (n) => `${n} जाँच बाकी`, seePlans: 'AI जाँच प्लान देखें', moneyNone: 'अभी निकालने लायक कोई रकम नहीं।',
    mkOrders: 'मार्केट के ऑर्डर', mkOrdersS: 'एक्सेसरीज़ और पार्ट्स, पूरे भारत में डिलीवरी',
    tabs: { ...TT.hi.tabs, money: 'पैसा', revenue: 'कमाई', earnings: 'कमाई', returns: 'वापसी', sales: 'बिक्री', market: 'मार्केट', sell: 'बेचें', madmin: 'मार्केट' },
    payStatus: { ...TT.hi.payStatus, captured: 'भुगतान मिला', reversed: 'वापस लिया गया' }, methods: { ...TT.hi.methods, credit_partner: 'EMI (लेंडर)' },
    rateTrips: 'अपने ग्राहकों को रेटिंग दें', rateBtn: 'रेटिंग दें', vehNo: 'गाड़ी का नंबर', vehNoPh: 'जैसे CG04 AB 1234',
    recentJobs: 'हाल के काम', noRecentJobs: 'अभी कोई काम नहीं। काम लेते ही यहाँ दिखेगा।', skillsLbl: 'आप कौन-से काम करते हैं?', skillsHint: 'चुनने से प्रोफ़ाइल पूरी होती है और फीस 1% कम होती है।',
    skillNames: { Engine: 'इंजन', Brakes: 'ब्रेक', Clutch: 'क्लच', Gearbox: 'गियरबॉक्स', Electrical: 'बिजली का काम', Battery: 'बैटरी', AC: 'AC', Tyres: 'टायर', 'Body / denting': 'बॉडी / डेंटिंग', Suspension: 'सस्पेंशन', Welding: 'वेल्डिंग', 'Diesel pump': 'डीज़ल पंप' },
    myCustomers: 'मेरे ग्राहक', custNew: 'नया काम / बिल', custOnApp: 'ऐप पर', custNotYet: 'अभी लॉग इन नहीं किया', inviteCust: 'ग्राहक को यह संदेश भेजिए', approveFirst: 'खाता मंज़ूर होने के बाद ही आप ग्राहक जोड़ सकते हैं।',
    cantFulfil: 'नहीं दे पाएँगे: रद्द करें', cancelT: 'यह ऑर्डर रद्द करें?', cancelB: 'ग्राहक को वजह बताई जाएगी और पार्ट स्टॉक में वापस जुड़ेंगे।', cancelLbl: 'वजह (ग्राहक को दिखेगी)', cancelYes: 'ऑर्डर रद्द करें',
    quoteNote: 'ग्राहक के लिए नोट (वैकल्पिक)', passT: 'यह ऑर्डर छोड़ें?', passB: 'यह अगली दुकान को चला जाएगा और वापस नहीं आएगा।', passYes: 'हाँ, छोड़ें', qPassT: 'कीमत नहीं भेजेंगे?', qPassB: 'यह अनुरोध आपकी सूची से हट जाएगा।',
    stateLbl: 'राज्य', upiShop: 'पेमेंट के लिए UPI ID', upiShopHint: 'भरने पर ग्राहक डिलीवरी के बाद सीधे UPI से आपको पे कर सकेंगे।', useMyLoc: 'मेरी अभी की लोकेशन लें', closeStore: 'यह दुकान बंद करें',
    closeT: (n) => `${n} बंद करें?`, closeB: 'नए ऑर्डर इस दुकान को नहीं जाएँगे। इसका स्टॉक हिसाब बना रहेगा।', closeYes: 'दुकान बंद करें', storeDetails: (n) => `${n} की जानकारी`, pickState: 'राज्य चुनिए',
    fToday: 'आज', f7: '7 दिन', fAll: 'सभी', showMore: 'और दिखाएँ', quotesTitle: 'आपकी भेजी कीमतें', qSt: { won: 'चुनी गई', lost: 'नहीं चुनी गई', declined: 'छोड़ी', quoted: 'ग्राहक का जवाब बाकी', pending: 'कीमत भेजनी है' }, cancelledBy: 'आपने रद्द किया',
    admTabs: { dashboard: 'डैशबोर्ड', users: 'लोग', jobs: 'काम', orders: 'ऑर्डर', money: 'पैसा', kyc: 'KYC', returns: 'वापसी', more: 'और' },
    searchPeople: 'नाम या नंबर से खोजें', waitingApproval: (n) => `${n} पार्टनर मंज़ूरी के इंतज़ार में`, review: 'देखें', awaitingChip: 'मंज़ूरी बाकी', blockedChip: 'ब्लॉक',
    roleAskT: (n, r) => `${n} को ${r} बनाएँ?`, roleAskB: 'भूमिका बदलते ही इनके पेज और अधिकार बदल जाएँगे।', roleYes: 'भूमिका बदलें',
    blockAskT: (n) => `${n} को ब्लॉक करें?`, blockAskB: 'ये ऑफ़लाइन हो जाएँगे और अनब्लॉक होने तक काम नहीं ले पाएँगे।', unapprove: 'मंज़ूरी हटाएँ', unapproveT: (n) => `${n} की मंज़ूरी हटाएँ?`, unapproveB: 'दोबारा मंज़ूरी मिलने तक ये काम या ऑर्डर नहीं ले पाएँगे।',
    grantPlan: 'AI प्लान दें', grantWho: 'किसे (नाम या मोबाइल नंबर)', grantDone: 'प्लान दे दिया', grantNone: 'इस नाम या नंबर का कोई नहीं मिला।', planPick: 'प्लान',
    erasures: 'मिटाई गई जानकारी का रिकॉर्ड', noneYet: 'अभी कुछ नहीं।', outbox: 'WhatsApp संदेश (आख़िरी 100)', creditApps: 'आवेदन', creditOk: 'मंज़ूर', creditNo: 'नामंज़ूर',
    wlDelT: 'इंतज़ार सूची से हटाएँ?', wlDelB: 'इनका नंबर सूची से हट जाएगा।', wlDel: 'हटाएँ',
    openOrders: 'खुले ऑर्डर', recentOrders: 'हाल में पूरे या रद्द', noOpenOrders: 'कोई खुला ऑर्डर नहीं।', aoReleaseB: 'पार्ट राइडर के पास हैं। हटाने पर डिलीवरी कोड रद्द होगा और दुकान दूसरा राइडर खोजेगी।', reasonLbl: 'वजह',
    refundUpi: (x) => `रिफ़ंड इस UPI पर: ${x}`, fStatus: 'स्थिति', csvFrom: 'तारीख से', csvTo: 'तारीख तक', noteOpt: 'नोट (वैकल्पिक)',
    resPaidT: 'इसे मिला हुआ पेमेंट मानें?', resPaidB: 'रकम फिर से बिल में चुकाई हुई मानी जाएगी।', resVoidT: 'इसे नहीं मिला मानें?', resVoidB: 'रकम बिल पर फिर से बाकी दिखेगी।', noPayments: 'इस छँटाई में कोई पेमेंट नहीं।',
    plansOff: 'ऑनलाइन पेमेंट अभी चालू नहीं है। नीचे प्लान चुनकर “यह प्लान चाहिए” दबाइए: Gaadi Mitra टीम आपको फ़ोन करके प्लान चालू कर देगी।',
    plansOffCredit: 'ऑनलाइन पेमेंट अभी चालू नहीं है। अपने क्रेडिट से प्लान लीजिए, या “यह प्लान चाहिए” दबाइए: टीम आपको फ़ोन करेगी।',
    planAsk: 'यह प्लान चाहिए', planAskedBtn: 'माँग लिया', planAskYes: 'हाँ, माँगें', planAskT: (p, price) => `${p} प्लान (₹${price}) माँगें?`,
    planAskB: (ph) => `Gaadi Mitra टीम आपको ${ph} पर फ़ोन करेगी, पेमेंट लेगी और प्लान चालू कर देगी।`, planAsked: (ph) => `अनुरोध भेज दिया। टीम आपको ${ph} पर फ़ोन करेगी।`,
    planAskedLine: (p, w) => `आपने ${p} प्लान माँगा है (${w})। टीम आपको जल्दी फ़ोन करेगी।`, callTeam: 'टीम को कॉल करें', waTeam: 'टीम को WhatsApp करें',
    planWaText: (n, ph) => `नमस्ते, मुझे AI जाँच प्लान चाहिए।${n ? ` नाम: ${n}।` : ''}${ph ? ` नंबर: ${ph}` : ''}`,
    attnPlan: (n, p, price) => `${n} को ${p} प्लान चाहिए (${price})`, attnGivePlan: 'प्लान दें', attnGiveT: (p, n) => `${n} को ${p} प्लान दें?`,
    attnGiveB: 'पेमेंट मिलने के बाद ही दीजिए। प्लान तुरंत चालू हो जाएगा और उन्हें सूचना मिलेगी।',
    idTypes: { aadhaar: 'आधार', pan: 'PAN', driving_licence: 'ड्राइविंग लाइसेंस', voter: 'वोटर आईडी' }, acceptForStore: 'दुकान की ओर से लें', fWaiting: 'मंज़ूरी बाकी', staffMore: 'और', creditSum: 'EMI का सार', gmv: 'कुल कारोबार (अब तक)', alertNewOrder: 'नया ऑर्डर: {part} × {qty}', aiAnswers: 'AI जवाब',
    markPartGot: 'पार्ट मिल गया, दर्ज करें', partGotHint: 'पार्ट हाथ में आने पर दबाइए। फिर बताइए कि यह दोबारा बिक सकता है या नहीं।', resellQ2: 'क्या यह दोबारा बिक सकता है?', stepOf: (n) => `कदम ${n} / 2`,
    cancelPaidB: (a) => `ग्राहक ने ₹${a} दे दिए हैं; यह रकम उन्हें लौटाई जाएगी।`, cancelRiderB: (n) => `${n} को बताया जाएगा कि पार्ट लेने न आएँ।`,
    cancelReqTitle: 'ग्राहक यह ऑर्डर रद्द करना चाहते हैं', cancelReqWhy: (r) => `वजह: ${r}`, approveCancel: 'रद्द करना मंज़ूर करें', approveCancelT: 'रद्द करना मंज़ूर करें?',
    approveCancelB: 'ऑर्डर रद्द होगा और पार्ट स्टॉक में लौटेंगे। दिया हुआ पैसा ग्राहक को लौटाया जाएगा।', declineCancelT: 'रद्द करने से मना करें?', declineCancelLbl: 'ग्राहक को वजह बताइए',
    upiConfirmSec: 'UPI पेमेंट की पुष्टि करें', openOrder: 'ऑर्डर खोलें', partGotDone: 'पार्ट मिल गया दर्ज हुआ',
    stockStoreChanged: 'आपने दुकान बदल दी, इसलिए पिछला बदलाव हटा दिया। इस दुकान के लिए फिर बोलिए।', previewFor: (n) => `${n} के लिए`,
    reconciled: 'मिलान पूरा', lgReceived: 'भुगतान मिला', lgFees: 'प्लेटफ़ॉर्म फीस', lgPaidOut: 'पार्टनर को भेजा', fRec: 'मिलान', recStates: { open: 'मिलान बाकी', done: 'मिलान पूरा' }, lgCount: (n) => `${n} पेमेंट`,
    speakPh: 'पार्ट और गिनती', ssHelp: 'जैसे: “बैटरी 12 जोड़ो” या “फ़िल्टर 2 कम”', ssGo: 'आगे', stockInc: (n) => `${n}: एक बढ़ाएँ`, stockDec: (n) => `${n}: एक घटाएँ`,
    feeNow: 'प्लेटफ़ॉर्म फ़ीस', feePer: (p) => `हर ₹100 पर ₹${p}`, feeReduction: (n) => `हर ₹100 पर ₹${n} कम`, feeReferralReduction: (n, off) => `${n} रेफरल: हर ₹100 पर ₹${off} कम`, feeOnboardedReduction: (n, off) => `${n} ग्राहक: हर ₹100 पर ₹${off} कम`,
    kycTitle: 'पहचान जाँच (KYC)', kycNone: 'पहचान जाँच (KYC) अभी नहीं हुई', kycVerified: 'पहचान जाँच (KYC) पूरी', kycRejected: 'पहचान जाँच (KYC) रद्द: दोबारा भेजें', payoutKyc: 'पैसा निकालने के लिए पहले पहचान जाँच (KYC) पूरी कीजिए।', invTax: 'आपके ग्राहकों को आपकी दुकान का GST कर बीजक मिलता है।', invBill: 'GSTIN के बिना आपके ग्राहकों को सादा बिल मिलता है (GST के बिना)। GSTIN जोड़ें तो कर बीजक मिलेगा।', invWh: 'ग्राहकों को Gaadi Mitra का GST कर बीजक मिलता है।', billDoc: 'बिल',
    salesTitle: 'बिक्री', slToday: 'आज', slMonth: 'इस महीने', salesOrders: (n) => `${n} ऑर्डर`, salesDelivered: 'इस महीने पहुँचाए', salesOpen: 'अभी चल रहे', salesDue: 'ग्राहकों से बाकी', salesCash: 'राइडरों के पास नकद', salesWhere: 'इस बिक्री का पैसा Gaadi Mitra के खाते में आता है; हिसाब स्टाफ़ लेजर में देखता है। राइडरों का नकद दुकान पेज पर “मिले, दर्ज करें” से लें।',
    yourLevel: 'आपका स्तर', publicRating: 'ग्राहक यह रेटिंग देखते हैं', levelLine: (t, p) => `${t} स्तर · ${p}/100`, levelNext: (t, n) => `${t} स्तर के लिए ${n} अंक और`, levelTop: 'आप सबसे ऊँचे स्तर पर हैं', levelHow: 'स्तर बढ़ाने के लिए:',
    levelSteps: { kyc: 'पहचान जाँच (KYC) पूरी कीजिए', profile: 'प्रोफ़ाइल पूरी कीजिए', work: 'और काम पूरे कीजिए', reliability: 'जो काम लें, उसे पूरा कीजिए', referrals: 'पार्टनर को अपने कोड से जोड़िए', onboarded: 'अपने ग्राहक ऐप पर जोड़िए' },
    moreOpts: 'और तरीके', alertReq: (n) => (n > 1 ? `${n} नए काम पास में` : 'नया काम पास में'), alertReqGo: 'अनुरोध देखें', alertCash: (a, n) => `₹${a} ${n} को सौंपें`, alertCashSub: 'दुकान अपने ऐप में पुष्टि करेगी, तब आप पैसा निकाल सकेंगे।', alertCashMore: (n) => `+ ${n} और दुकान`,
    alertDispatch: (n) => `${n} ऑर्डर अभी भेजने हैं`, alertRiderHere: (n) => `${n} दुकान पर इंतज़ार कर रहे हैं`, alertGo: 'ऑर्डर दिखाएँ', toRate: (n) => `${n} ${n === 1 ? 'ग्राहक' : 'ग्राहकों'} को रेटिंग दें`,
    lgLegend: 'चिप = पैसे की स्थिति · “मिलान पूरा” = बैंक / Razorpay रिपोर्ट से मिलाया गया', lgHidden: (n) => `${n} और छँटाई की वजह से नहीं दिख रहे`,
    // round 3: delivery problems after pickup, manual rider handoff, ledger export and bulk reconcile, stock search, rider cash
    dpReport: 'डिलीवरी में दिक्कत', dpReportT: 'डिलीवरी में क्या दिक्कत है?', dpReportB: 'दुकान और हमारी टीम को तुरंत खबर जाएगी। पार्ट अपने पास सुरक्षित रखिए।', dpReasonLbl: 'वजह चुनिए', dpNoteLbl: 'कुछ और बताना हो (ज़रूरी नहीं)', dpReportYes: 'दिक्कत भेजें', dpSent: 'दुकान को बता दिया गया',
    dpWhy: { not_reachable: 'ग्राहक से संपर्क नहीं हो रहा', refused: 'ग्राहक ने पार्ट नहीं लिए', wrong_address: 'पता गलत है या नहीं मिला', no_code: 'ग्राहक के पास डिलीवरी कोड नहीं', vehicle: 'गाड़ी खराब या दुर्घटना' },
    dpWhyCust: { not_reachable: 'राइडर आपसे संपर्क नहीं कर पाया', refused: 'पार्ट लौटा दिए गए', wrong_address: 'राइडर को पता नहीं मिला', no_code: 'डिलीवरी कोड नहीं मिला', vehicle: 'राइडर की गाड़ी में दिक्कत आई' },
    dp112: 'किसी को चोट लगी हो तो पहले 112 पर कॉल कीजिए।', dpReported: 'डिलीवरी रुकी है', dpDoTitle: 'अब यह कीजिए:',
    dpDoBack: (s) => `पार्ट सुरक्षित रखिए और ${s} वापस ले जाइए, जब तक दुकान दोबारा कोशिश करने को न कहे।`, dpDoCash: (a, s) => `ग्राहक से लिए ${a} नकद भी ${s} पर लौटाइए। दुकान ऐप में मिलने की पुष्टि करेगी।`,
    dpDoVehicle: 'गाड़ी नहीं चल रही तो दुकान को कॉल कीजिए; वे पार्ट लेने किसी को भेजेंगे।', dpWaiting: 'दुकान तय कर रही है: फिर से कोशिश या पार्ट वापस। जवाब यहीं दिखेगा।', dpToStore: 'दुकान का रास्ता',
    dpAfterAll: 'ग्राहक मिल गए? कोड से डिलीवरी करें', rRetryNote: 'दुकान ने फिर से कोशिश करने को कहा। ग्राहक के पास नया कोड है।', rTripReturned: 'ट्रिप बंद: दुकान को पार्ट वापस मिल गए',
    dpTitle: 'डिलीवरी में दिक्कत', dpRiderHas: (n) => `पार्ट ${n} के पास हैं।`, dpRiderCash: (n, a) => `पार्ट और ${a} नकद ${n} के पास हैं।`, dpCallRider: 'राइडर को कॉल', dpCallCust: 'ग्राहक को कॉल',
    dpRetry: 'फिर से भेजें (नया कोड)', dpRetryT: 'फिर से डिलीवरी करवाएँ?', dpRetryB: 'ग्राहक को नया डिलीवरी कोड जाएगा और राइडर को दोबारा जाने को कहा जाएगा। पहले ग्राहक से बात कर लीजिए।', dpRetryYes: 'फिर से भेजें', dpRetryDone: 'ग्राहक को नया कोड भेजा गया',
    dpBack: 'पार्ट वापस आ गए', dpBackT: 'पार्ट दुकान पर वापस आ गए?', dpBackB: 'तभी हाँ दबाएँ जब पार्ट आपके काउंटर पर हों। ऑर्डर रद्द होगा और स्टॉक वापस जुड़ेगा।', dpBackPaid: (a) => `ग्राहक के ${a} हमारी टीम लौटाएगी।`,
    dpBackCash: (n, a) => `${n} से ${a} नकद लेकर “राइडर से नकद” में दर्ज कीजिए।`, dpBackLbl: 'ग्राहक को दिखने वाली वजह', dpBackYes: 'ऑर्डर बंद करें', dpBackReason: (w) => `डिलीवरी नहीं हो पाई: ${w}`,
    dpCust: (w) => `${w}। दुकान आपसे संपर्क करेगी।`, alertDp: (n) => (n > 1 ? `${n} डिलीवरी में दिक्कत` : 'एक डिलीवरी में दिक्कत'),
    assignRider: 'यह ट्रिप इस राइडर को दें', assignHelp: 'राइडर दुकान आएगा; पार्ट काउंटर पर सौंपिए, तभी ग्राहक को कोड जाएगा।', handNow: 'राइडर यहीं है: अभी सौंपें', handNowT: (n) => `पार्ट अभी ${n} को सौंपें?`,
    handNowB: 'तभी हाँ दबाएँ जब राइडर काउंटर पर है और पार्ट उनके हाथ में दे रहे हैं। ग्राहक को अभी डिलीवरी कोड जाएगा।', assignedToast: (n) => `${n} को दुकान आने को कहा गया`,
    csvN: (n) => `ये ${n} पेमेंट डाउनलोड करें (CSV)`, recAllGw: (n) => `सब ऑनलाइन पेमेंट मिलाएँ (${n})`, recAllM: (n, m) => `सब ${m} पेमेंट मिलाएँ (${n})`,
    recGwT: (n, a) => `${n} ऑनलाइन पेमेंट, कुल ${a}, का मिलान पूरा दर्ज करें?`, recMT: (n, m, a) => `${n} ${m} पेमेंट, कुल ${a}, का मिलान पूरा दर्ज करें?`,
    recGwB: 'पहले Razorpay की सेटलमेंट रिपोर्ट से मिला लीजिए। विवाद वाले पेमेंट छोड़ दिए जाएँगे।', recMB: 'पहले अपनी नकद बही या बैंक स्टेटमेंट से एक-एक करके मिला लीजिए। विवाद वाले पेमेंट छोड़ दिए जाएँगे।',
    recLeft: (list) => `${list}: इनका मिलान अलग से होगा। ऊपर वह तरीका चुनिए और नकद बही या बैंक स्टेटमेंट से जाँचिए।`,
    stockNoMatch: (q) => `“${q}” से कोई पार्ट नहीं मिला`,
    mechWait: (s) => `आपका खाता एडमिन की मंज़ूरी का इंतज़ार कर रहा है। मंज़ूरी मिलते ही “${s}” चालू कर सकेंगे और पास के अनुरोध यहीं दिखेंगे। तब तक आप बोलकर काम दर्ज कर सकते हैं।`,
    riderWait: 'आपका खाता एडमिन की मंज़ूरी का इंतज़ार कर रहा है। मंज़ूरी मिलते ही आप ऑनलाइन होकर पास की डिलीवरी ले सकेंगे।',
    shopWait: 'आपकी दुकान एडमिन की मंज़ूरी का इंतज़ार कर रही है। मंज़ूरी मिलते ही पास के ग्राहकों के ऑर्डर यहाँ आएँगे। तब तक नीचे दुकान की तैयारी पूरी कर लीजिए।',
    setupTitle: 'दुकान तैयार करें', setupSub: (n, t) => `${t} में से ${n} काम पूरे`, setupUpi: 'पेमेंट के लिए UPI ID डालें', setupStock: 'पहला स्टॉक जोड़ें', setupDone: 'हो गया',
    mSetupTitle: 'काम के लिए तैयार हों', mSetupLoc: 'अपनी वर्कशॉप की जगह सेव करें', mSetupSkills: 'आप कौन-से काम करते हैं, चुनें', mSetupKyc: 'पहचान जाँच (KYC) पूरी करें',
    mSetupKycWhy: 'पैसे निकालने के लिए ज़रूरी', locAskT: 'यही जगह वर्कशॉप के रूप में सेव करें?', locAskYes: 'हाँ, सेव करें', locMap: 'Google Maps पर देखें',
    locAskB: (ll, acc) => `${ll}${acc ? ` · लगभग ${acc} मीटर तक सही` : ''}। वर्कशॉप पर हों तभी सेव करें, ग्राहक यहीं से दूरी देखते हैं।`,
    radiusAny: 'कहीं भी', takePhoto: 'फ़ोटो लें', noFile: 'अभी कोई फ़ोटो नहीं चुनी', revKycWarn: 'पहचान जाँच (KYC) नहीं हुई है। मंज़ूरी से पहले पक्का कर लें।', revApproveAnyway: 'फिर भी मंज़ूर करें', skillsMax: '12 से ज़्यादा काम नहीं चुन सकते।',
    delZoneT: 'खाता हटाना', delZoneB: 'आपका नाम, नंबर और प्रोफ़ाइल हट जाएगी। बिल और पेमेंट का रिकॉर्ड बिना नाम के रखा जाएगा।',
    msGot: 'मिला', msCut: 'कटा', msLeft: 'बाकी रकम', held: 'डिलीवरी के बाद मिलेगा', msOnline: 'ऑनलाइन पेमेंट', msOrdersOnline: 'डिलीवर हुए ऑर्डर का ऑनलाइन पेमेंट',
    rewardsLevel: 'इनाम और स्तर', moreNumbers: 'और आँकड़े', searchJobs: 'खोजें: नाम, नंबर, गाड़ी या दिक्कत', searchOrders: 'खोजें: ऑर्डर नंबर, ग्राहक, दुकान या पार्ट', jobF: { all: 'सभी', open: 'चल रहे', completed: 'पूरे', cancelled: 'रद्द' }, noneMatch: 'इस खोज से कुछ नहीं मिला।',
    loggedTitle: 'मेरे दर्ज किए काम', remTitleM: 'याद दिलाना', remDueM: (d) => `${d} को याद दिलाना`, remOverdueM: (d) => `${d} से बाकी`, remDoneM: 'हो गया', remDoneT: (n) => `${n}: याद दिलाना पूरा`,
    ssListening: 'सुन रहे हैं · रोकने के लिए दबाएँ', qtyNotHeard: 'गिनती सुनाई नहीं दी: 1 मानकर दिखा रहे हैं, सही गिनती लिखिए।', theStore: 'दुकान', alertCashAll: (a) => `₹${a} नकद दुकानों को सौंपें`, cashTo: (a, n) => `₹${a} ${n} को`, rCashStores: (n) => `${n} दुकानों का`,
    admTabs: { dashboard: 'सार', users: 'लोग', jobs: 'काम', orders: 'ऑर्डर', money: 'पैसा', kyc: 'KYC', returns: 'वापसी', more: 'और', people: 'लोग', work: 'काम' }, sysTitle: 'सिस्टम', manage: 'और विकल्प', manageT: (n) => `${n}: और विकल्प`, approvedChip: 'मंज़ूर',
    revT: (n) => `${n}: मंज़ूरी से पहले देखें`, revRole: 'भूमिका', revLoc: 'जगह', revArea: 'सेवा-क्षेत्र', revSkills: 'कौन-से काम', revVeh: 'गाड़ी नंबर', revUpi: 'UPI', revSet: 'डाला है', revNone: 'नहीं डाला', revKycNone: 'नहीं भेजी', revKm: (n) => `${n} किमी तक`, revOpenKyc: 'KYC खोलें', notNow: 'अभी नहीं',
  });
  Object.assign(TT.en, {
    takeJobs: 'Take jobs', takeJobsSub: 'Nearby jobs come to you; your location is shared while on', takeJobsOff: 'Off: new jobs will not come to you',
    openWithin: (n, km) => (n ? `${n} open job${n === 1 ? '' : 's'} within ${km} km` : `No open jobs within ${km} km right now`),
    reqEmptyHelp: 'Keep “Take jobs” on; new requests appear here and ring the phone.', reqOffTitle: 'You are not taking jobs right now', reqOffHelp: 'Turn on “Take jobs” above to see requests near you.',
    urg: { red: 'Vehicle stopped', amber: 'Today', green: 'Can wait' }, acceptJob: 'Accept job', viewJob: 'View details', kmN: (n) => `${n} km`, aboutMin: (n) => `about ${n} min`, newReq: (p) => `New job nearby: ${p}`,
    mGoTo: (n) => `Go to ${n}`, mAtCust: 'At the customer', mMakeBill: 'Make the bill', mWaitPay: 'Waiting for payment', minN: (n) => `${n} min`, vCheck: 'Vehicle check',
    markPacked: 'Mark packed', markArrived: 'Mark parts arrived', markHanded: (n) => `Mark handed to ${n}`, markCashGot: (a) => `Mark ₹${a} received`, markDelivered: 'Complete delivery', callName: (n) => `Call ${n}`,
    handAskT: (n) => `Handed the parts to ${n}?`, handAskB: 'The customer gets the delivery code as soon as you confirm.', handYes: 'Yes, handed over',
    dropAskT: (n) => `Remove ${n} from this delivery?`, dropAskB: 'Other riders will be asked instead.', dropYes: 'Remove rider',
    selfAskT: 'Deliver this yourselves?', selfAskB: 'It will no longer go to a rider.', selfYes: 'Yes, we deliver',
    cashAskT: (a, n) => `Received ₹${a} cash from ${n}?`, cashAskB: 'Once you confirm, this cash is cleared from the rider’s account.', cashYes: 'Yes, received',
    resellQ: 'Part back? Can it be resold?', resellYes: 'Yes, can resell', resellNo: 'No, damaged',
    retRejT: 'Decline this return?', retRejYes: 'Decline',
    shopEmptyT: 'No new orders right now', shopEmptyHelp: 'New orders appear here with a chime. Accept them or send a price before the timer runs out.', ratingN: (r) => `rating ${r}`,
    kmToday: (n) => `${n} km today`, releaseAskT: 'Give this trip back?', releaseAskB: 'Another rider will get it.', releaseYes: 'Give it back',
    inDays: (v, d) => `${v} in ${d} days`, mechOf: (n) => `Mechanic: ${n}`, ratedBy: (a, b) => `${a} rated ${b}`, showAgain: 'Show again', whMake: 'Make warehouse', whRemove: 'Remove warehouse', roleLbl: 'Role',
    storage: 'Storage', waitlist: 'Waitlist', wlState: 'State', wlPhone: 'Phone', wlPart: 'Part', diagFb: 'Vehicle check feedback', fbSymptom: 'Problem', fbYes: 'Helpful', fbNo: 'Not helpful',
    totalsN: { users: 'People', jobs: 'Jobs', orders: 'Orders', payments: 'Payments', ratings: 'Ratings', services: 'Service logs', waitlist: 'Waitlist', feedback: 'Feedback', returns: 'Returns', payouts: 'Payouts', reminders: 'Reminders', wallet: 'Wallet entries', fees: 'Fees', credit: 'EMI', stores: 'Branches', wa_outbox: 'WhatsApp sent', wa_status: 'WhatsApp status' },
    settleT: 'Mark payout sent', settleB: (n) => `Enter the UTR or bank reference of the money sent to ${n}.`, settleYes: 'Mark sent',
    poRejT: 'Decline this request?', cashClrLbl: 'How and when it was returned', eraseT: (n) => `Erase ${n}’s personal data?`, eraseB: 'This cannot be undone. Bills and payment records stay, without the name.', eraseLbl: 'Reason (for example: request by email, date)', eraseYes: 'Erase data', refundT: 'Refund in cash / UPI',
    toReconcile: 'Not reconciled', recAll: (n) => `Reconcile all matching (${n})`, recAllT: (n) => `Mark ${n} payment${n === 1 ? '' : 's'} as reconciled?`, recAllB: 'Confirm only after you have matched each one with the bank or Razorpay report. Disputed payments are skipped.', recAllYes: (n) => `Reconcile ${n}`,
    recDone: (n) => `${n} payment${n === 1 ? '' : 's'} reconciled`, recSome: (a, b) => `${a} reconciled, ${b} failed. Try again.`, ctx: { job: 'Job', order: 'Order', plan: 'Plan' }, pm: { upi: 'UPI', card: 'Card', netbanking: 'Netbanking', wallet: 'Wallet', emi: 'EMI' },
    countPaid: 'Count as paid', countVoid: 'Mark not paid', onlineM: 'Online',
    inviteEarn: 'Invite & earn', inviteHow: (a) => `Invite mechanics, shops and riders with your code. When one joins and verifies their ID, you get ₹${a}.`,
    refStatsD: (a, b) => `${a} joined · ${b} verified`, yourRating: 'Your rating', aiLeft: (n) => `${n} check-up${n === 1 ? '' : 's'} left`, seePlans: 'See AI check-up plans', moneyNone: 'Nothing to withdraw yet.',
    mkOrders: 'Market orders', mkOrdersS: 'Accessories and parts, delivered across India',
    tabs: { ...TT.en.tabs, money: 'Money', revenue: 'Earnings', earnings: 'Earnings', returns: 'Returns', sales: 'Sales', market: 'Market', sell: 'Sell', madmin: 'Market' },
    payStatus: { ...TT.en.payStatus, reversed: 'Reversed' }, methods: { ...TT.en.methods, credit_partner: 'EMI (lender)' },
    rateTrips: 'Rate your customers', rateBtn: 'Rate', vehNo: 'Vehicle number', vehNoPh: 'e.g. CG04 AB 1234',
    recentJobs: 'Recent jobs', noRecentJobs: 'No jobs yet. Jobs you take show up here.', skillsLbl: 'What work do you do?', skillsHint: 'Choosing these completes your profile and lowers your fee by 1%.',
    skillNames: { Engine: 'Engine', Brakes: 'Brakes', Clutch: 'Clutch', Gearbox: 'Gearbox', Electrical: 'Electrical', Battery: 'Battery', AC: 'AC', Tyres: 'Tyres', 'Body / denting': 'Body / denting', Suspension: 'Suspension', Welding: 'Welding', 'Diesel pump': 'Diesel pump' },
    myCustomers: 'My customers', custNew: 'New job / bill', custOnApp: 'On the app', custNotYet: 'Not signed in yet', inviteCust: 'Send this message to the customer', approveFirst: 'You can add customers once your account is approved.',
    cantFulfil: 'Can’t fulfil: cancel', cancelT: 'Cancel this order?', cancelB: 'The customer is told why, and the parts go back into stock.', cancelLbl: 'Reason (the customer sees it)', cancelYes: 'Cancel order',
    quoteNote: 'Note for the customer (optional)', passT: 'Pass on this order?', passB: 'It goes to the next store and will not come back.', passYes: 'Yes, pass', qPassT: 'Not sending a price?', qPassB: 'The request leaves your list.',
    stateLbl: 'State', upiShop: 'UPI ID for payments', upiShopHint: 'With this, customers can pay you directly by UPI after delivery.', useMyLoc: 'Use my current location', closeStore: 'Close this store',
    closeT: (n) => `Close ${n}?`, closeB: 'New orders will not go to this store. Its stock history stays.', closeYes: 'Close store', storeDetails: (n) => `Details of ${n}`, pickState: 'Choose the state',
    fToday: 'Today', f7: '7 days', fAll: 'All', showMore: 'Show more', quotesTitle: 'Your quotes', qSt: { won: 'Won', lost: 'Not chosen', declined: 'Passed', quoted: 'Waiting for the customer', pending: 'Send a price' }, cancelledBy: 'Cancelled by you',
    admTabs: { dashboard: 'Dashboard', users: 'People', jobs: 'Jobs', orders: 'Orders', money: 'Money', kyc: 'KYC', returns: 'Returns', more: 'More' },
    searchPeople: 'Search by name or number', waitingApproval: (n) => `${n} partner${n === 1 ? '' : 's'} waiting for approval`, review: 'Review', awaitingChip: 'Awaiting approval', blockedChip: 'Blocked',
    roleAskT: (n, r) => `Make ${n} ${r}?`, roleAskB: 'Their screens and permissions change right away.', roleYes: 'Change role',
    blockAskT: (n) => `Block ${n}?`, blockAskB: 'They go offline and cannot take work until unblocked.', unapprove: 'Remove approval', unapproveT: (n) => `Remove ${n}’s approval?`, unapproveB: 'They cannot take jobs or orders until approved again.',
    grantPlan: 'Give an AI plan', grantWho: 'To whom (name or mobile number)', grantDone: 'Plan given', grantNone: 'Nobody found with that name or number.', planPick: 'Plan',
    erasures: 'Erasure log', noneYet: 'Nothing yet.', outbox: 'WhatsApp messages (last 100)', creditApps: 'Applications', creditOk: 'Approved', creditNo: 'Declined',
    wlDelT: 'Remove from the waitlist?', wlDelB: 'Their number is removed from the list.', wlDel: 'Remove',
    openOrders: 'Open orders', recentOrders: 'Recently finished or cancelled', noOpenOrders: 'No open orders.', aoReleaseB: 'The rider has the parts. Removing them cancels the delivery code and the store finds another rider.', reasonLbl: 'Reason',
    refundUpi: (x) => `Refund to UPI: ${x}`, fStatus: 'Status', csvFrom: 'From date', csvTo: 'To date', noteOpt: 'Note (optional)',
    resPaidT: 'Count this payment as paid?', resPaidB: 'The amount counts as paid on the bill again.', resVoidT: 'Mark this payment as not paid?', resVoidB: 'The amount shows as due on the bill again.', noPayments: 'No payments match these filters.',
    plansOff: 'Online payment isn’t on yet. Pick a plan below and tap “Ask for this plan”: the Gaadi Mitra team will call you and switch it on.',
    plansOffCredit: 'Online payment isn’t on yet. Pay with your credits, or tap “Ask for this plan” and the team will call you.',
    planAsk: 'Ask for this plan', planAskedBtn: 'Asked', planAskYes: 'Yes, ask', planAskT: (p, price) => `Ask for the ${p} plan (₹${price})?`,
    planAskB: (ph) => `The Gaadi Mitra team will call you on ${ph}, take the payment and switch the plan on.`, planAsked: (ph) => `Request sent. The team will call you on ${ph}.`,
    planAskedLine: (p, w) => `You asked for the ${p} plan (${w}). The team will call you soon.`, callTeam: 'Call the team', waTeam: 'WhatsApp the team',
    planWaText: (n, ph) => `Hello, I would like an AI check-up plan.${n ? ` Name: ${n}.` : ''}${ph ? ` Number: ${ph}` : ''}`,
    attnPlan: (n, p, price) => `${n} wants the ${p} plan (${price})`, attnGivePlan: 'Give plan', attnGiveT: (p, n) => `Give the ${p} plan to ${n}?`,
    attnGiveB: 'Only after they have paid. The plan starts right away and they get a notice.',
    idTypes: { aadhaar: 'Aadhaar', pan: 'PAN', driving_licence: 'Driving licence', voter: 'Voter ID' }, acceptForStore: 'Accept for the store', fWaiting: 'Awaiting approval', staffMore: 'More', creditSum: 'EMI summary', gmv: 'GMV (all time)', alertNewOrder: 'New order: {part} × {qty}', aiAnswers: 'AI answers',
    markPartGot: 'Mark part received', partGotHint: 'Tap when the part is in your hands. Then say whether it can be sold again.', resellQ2: 'Can it be resold?', stepOf: (n) => `Step ${n} of 2`,
    cancelPaidB: (a) => `The customer paid ₹${a}; it will be refunded to them.`, cancelRiderB: (n) => `${n} is told not to come for the parts.`,
    cancelReqTitle: 'The customer asks to cancel this order', cancelReqWhy: (r) => `Reason: ${r}`, approveCancel: 'Approve cancellation', approveCancelT: 'Approve the cancellation?',
    approveCancelB: 'The order is cancelled and the parts go back into stock. Any money paid is refunded to the customer.', declineCancelT: 'Decline the cancellation?', declineCancelLbl: 'Tell the customer why',
    upiConfirmSec: 'Confirm UPI payments', openOrder: 'Open order', partGotDone: 'Part received recorded',
    stockStoreChanged: 'You switched stores, so the change was cleared. Say it again for this store.', previewFor: (n) => `For ${n}`,
    reconciled: 'Reconciled', lgReceived: 'Received', lgFees: 'Platform fees', lgPaidOut: 'Paid out to partners', fRec: 'Reconciliation', recStates: { open: 'Not reconciled', done: 'Reconciled' }, lgCount: (n) => `${n} payment${n === 1 ? '' : 's'}`,
    speakPh: 'Part and count', ssHelp: 'For example: “add 12 batteries” or “2 filters less”', ssGo: 'Next', stockInc: (n) => `Add one ${n}`, stockDec: (n) => `Remove one ${n}`,
    feeNow: 'Platform fee', feePer: (p) => `₹${p} on every ₹100`, feeReduction: (n) => `₹${n} less on every ₹100`, feeReferralReduction: (n, off) => `${n} referrals: ₹${off} less on every ₹100`, feeOnboardedReduction: (n, off) => `${n} customers: ₹${off} less on every ₹100`,
    kycTitle: 'Identity check (KYC)', kycNone: 'Identity check (KYC) not done yet', kycVerified: 'Identity check (KYC) done', kycRejected: 'Identity check (KYC) rejected: send again', payoutKyc: 'Finish the identity check (KYC) to withdraw money.', invTax: 'Your customers get a GST tax invoice from your store.', invBill: 'Without a GSTIN your customers get a plain bill (no GST). Add a GSTIN to give a tax invoice.', invWh: 'Customers get a Gaadi Mitra GST tax invoice.', billDoc: 'Bill',
    salesTitle: 'Sales', slToday: 'Today', slMonth: 'This month', salesOrders: (n) => `${n} order${n === 1 ? '' : 's'}`, salesDelivered: 'Delivered this month', salesOpen: 'In progress', salesDue: 'Due from customers', salesCash: 'Cash with riders', salesWhere: 'Money from these sales goes to Gaadi Mitra’s account; staff see it in the ledger. Take riders’ cash with “Mark received” on the Shop page.',
    yourLevel: 'Your level', publicRating: 'Customers see this rating', levelLine: (t, p) => `${t} level · ${p}/100`, levelNext: (t, n) => `${n} more points to ${t} level`, levelTop: 'You are at the top level', levelHow: 'To move up:',
    levelSteps: { kyc: 'Finish the identity check (KYC)', profile: 'Complete your profile', work: 'Finish more jobs', reliability: 'Finish the work you take on', referrals: 'Invite partners with your code', onboarded: 'Add your own customers to the app' },
    moreOpts: 'More options', alertReq: (n) => (n > 1 ? `${n} new jobs nearby` : 'New job nearby'), alertReqGo: 'See requests', alertCash: (a, n) => `Hand ₹${a} to ${n}`, alertCashSub: 'The store confirms it in their app; then you can withdraw.', alertCashMore: (n) => `+ ${n} more store${n === 1 ? '' : 's'}`,
    alertDispatch: (n) => `${n} order${n === 1 ? '' : 's'} to send now`, alertRiderHere: (n) => `${n} is waiting at your store`, alertGo: 'Show the order', toRate: (n) => `Rate ${n} customer${n === 1 ? '' : 's'}`,
    lgLegend: 'Chip = what happened to the money · “Reconciled” = matched with the bank / Razorpay report', lgHidden: (n) => `${n} more hidden by filters`,
    // round 3: delivery problems after pickup, manual rider handoff, ledger export and bulk reconcile, stock search, rider cash
    dpReport: 'Report a delivery problem', dpReportT: 'What is the problem?', dpReportB: 'The store and our team are told at once. Keep the parts safe with you.', dpReasonLbl: 'Choose the reason', dpNoteLbl: 'Anything else (optional)', dpReportYes: 'Send', dpSent: 'The store has been told',
    dpWhy: { not_reachable: 'Customer not reachable', refused: 'Customer refused the parts', wrong_address: 'Wrong address or not found', no_code: 'Customer has no delivery code', vehicle: 'Vehicle problem or accident' },
    dpWhyCust: { not_reachable: 'The rider could not reach you', refused: 'The parts were turned down', wrong_address: 'The rider could not find the address', no_code: 'The delivery code was not given', vehicle: 'The rider had a vehicle problem' },
    dp112: 'If anyone is hurt, call 112 first.', dpReported: 'Delivery on hold', dpDoTitle: 'What to do now:',
    dpDoBack: (s) => `Keep the parts safe and bring them back to ${s}, unless the store asks you to try again.`, dpDoCash: (a, s) => `Hand the ${a} cash you collected back at ${s}. The store confirms it in their app.`,
    dpDoVehicle: 'If the vehicle cannot move, call the store; they will send someone for the parts.', dpWaiting: 'The store is deciding: try again or take the parts back. Their answer shows here.', dpToStore: 'Way to the store',
    dpAfterAll: 'Customer turned up? Deliver with the code', rRetryNote: 'The store asked you to try again. The customer has a new code.', rTripReturned: 'Trip closed: the store has the parts back',
    dpTitle: 'Delivery problem', dpRiderHas: (n) => `${n} has the parts.`, dpRiderCash: (n, a) => `${n} has the parts and ${a} cash.`, dpCallRider: 'Call rider', dpCallCust: 'Call customer',
    dpRetry: 'Try again (new code)', dpRetryT: 'Try the delivery again?', dpRetryB: 'The customer gets a new delivery code and the rider is asked to go again. Talk to the customer first.', dpRetryYes: 'Try again', dpRetryDone: 'New code sent to the customer',
    dpBack: 'Parts are back', dpBackT: 'Are the parts back at the store?', dpBackB: 'Only when the parts are on your counter. The order is cancelled and the stock is added back.', dpBackPaid: (a) => `Our team refunds the customer's ${a}.`,
    dpBackCash: (n, a) => `Take the ${a} cash from ${n} and mark it under “Cash from riders”.`, dpBackLbl: 'Reason the customer sees', dpBackYes: 'Close the order', dpBackReason: (w) => `Delivery failed: ${w}`,
    dpCust: (w) => `${w}. The store will contact you.`, alertDp: (n) => (n > 1 ? `${n} deliveries have a problem` : 'A delivery has a problem'),
    assignRider: 'Give this trip to the rider', assignHelp: 'The rider comes to the store; hand over the parts at the counter, and only then does the customer get the code.', handNow: 'Rider is here: hand over now', handNowT: (n) => `Hand the parts to ${n} now?`,
    handNowB: 'Only when the rider is at your counter and you are giving them the parts. The customer gets the delivery code now.', assignedToast: (n) => `${n} is asked to come to the store`,
    csvN: (n) => `Export these ${n} payment${n === 1 ? '' : 's'} (CSV)`, recAllGw: (n) => `Reconcile all online payments (${n})`, recAllM: (n, m) => `Reconcile all ${m} payments (${n})`,
    recGwT: (n, a) => `Mark ${n} online payment${n === 1 ? '' : 's'}, ${a} total, as reconciled?`, recMT: (n, m, a) => `Mark ${n} ${m} payment${n === 1 ? '' : 's'}, ${a} total, as reconciled?`,
    recGwB: 'Check them against the Razorpay settlement report first. Disputed payments are skipped.', recMB: 'Check each one against your cash book or bank statement first. Disputed payments are skipped.',
    recLeft: (list) => `${list}: reconciled separately. Choose that method above and check it against your cash book or bank statement.`,
    stockNoMatch: (q) => `No part matches “${q}”`,
    mechWait: (s) => `Your account is waiting for admin approval. Once approved, you can turn on “${s}” and nearby requests will show here. Meanwhile you can log jobs by voice.`,
    riderWait: 'Your account is waiting for admin approval. Once approved, you can go online and take nearby deliveries.',
    shopWait: 'Your shop is waiting for admin approval. Once approved, orders from nearby customers will come here. Meanwhile, finish setting up your shop below.',
    setupTitle: 'Get your shop ready', setupSub: (n, t) => `${n} of ${t} done`, setupUpi: 'Add a UPI ID for payments', setupStock: 'Add your first stock', setupDone: 'Done',
    mSetupTitle: 'Get ready for jobs', mSetupLoc: 'Save your workshop location', mSetupSkills: 'Pick the work you do', mSetupKyc: 'Finish the identity check (KYC)',
    mSetupKycWhy: 'Needed to withdraw money', locAskT: 'Save this spot as your workshop?', locAskYes: 'Yes, save', locMap: 'Check on Google Maps',
    locAskB: (ll, acc) => `${ll}${acc ? ` · accurate to about ${acc} m` : ''}. Save only if you are at your workshop: customers see distance from here.`,
    radiusAny: 'Any distance', takePhoto: 'Take photo', noFile: 'No photo chosen yet', revKycWarn: 'Identity check (KYC) is not done. Make sure before approving.', revApproveAnyway: 'Approve anyway', skillsMax: 'You can pick up to 12.',
    delZoneT: 'Delete account', delZoneB: 'Your name, number and profile will be removed. Bills and payment records are kept without your name.',
    msGot: 'Received', msCut: 'Taken off', msLeft: 'Balance', msOnline: 'Online payments', msOrdersOnline: 'Online payments for delivered orders',
    rewardsLevel: 'Rewards and level', moreNumbers: 'More numbers', searchJobs: 'Search: name, number, vehicle or problem', searchOrders: 'Search: order number, customer, store or part', jobF: { all: 'All', open: 'Active', completed: 'Done', cancelled: 'Cancelled' }, noneMatch: 'Nothing matches this search.',
    loggedTitle: 'Work I logged', remTitleM: 'Reminders I set', remDueM: (d) => `Remind on ${d}`, remOverdueM: (d) => `Due since ${d}`, remDoneM: 'Done', remDoneT: (n) => `${n}: reminder done`,
    ssListening: 'Listening · tap to stop', qtyNotHeard: 'No count heard: showing 1, type the right count.', theStore: 'the store', alertCashAll: (a) => `Hand ₹${a} cash to the stores`, cashTo: (a, n) => `₹${a} to ${n}`, rCashStores: (n) => `for ${n} stores`,
    admTabs: { dashboard: 'Summary', users: 'People', jobs: 'Jobs', orders: 'Orders', money: 'Money', kyc: 'KYC', returns: 'Returns', more: 'More', people: 'People', work: 'Work' }, sysTitle: 'System', manage: 'More options', manageT: (n) => `${n}: more options`, approvedChip: 'Approved',
    revT: (n) => `Review ${n} before approving`, revRole: 'Role', revLoc: 'Location', revArea: 'Service area', revSkills: 'Work they do', revVeh: 'Vehicle number', revUpi: 'UPI', revSet: 'Added', revNone: 'Not added', revKycNone: 'Not sent', revKm: (n) => `Up to ${n} km`, revOpenKyc: 'Open KYC', notNow: 'Not now',
  });
  // [area: driver home, profile, garages, service book, orders, sign-in, guard, help]
  Object.assign(TT.hi, {
    meCallSub: 'पास का मैकेनिक आपके पास आएगा, लाइव लोकेशन के साथ', meCheckSub: 'दिक्कत बोलिए: संभावित कारण, खतरा और अंदाज़न खर्च',
    meMore: 'और', addVehicleChip: 'गाड़ी जोड़ें', plansShort: 'AI जाँच प्लान', plansShortS: 'गाड़ी जाँच मुफ़्त है; मुश्किल दिक्कत पर AI जाँच इनसे चलती है',
    refShort: 'बुलाएँ और कमाएँ', refShortS: 'दोस्त जुड़ें तो इनाम पाएँ', garagesShortS: 'गैराज और पार्ट दुकानें, नक्शे पर',
    noActivity: 'अभी कुछ नहीं। दिक्कत हो तो ऊपर "मैकेनिक बुलाएँ" या "गाड़ी जाँच" दबाइए।',
    helloAnon: 'नमस्ते', estSpan: (a, x, b, y) => `${a} ${x} से ${b} ${y} तक`, estSrcList: 'पार्ट: Gaadi Mitra की कीमत-सूची, मज़दूरी: अंदाज़ा', estSrcRules: 'Gaadi Mitra की दर-सूची (रायपुर, अंदाज़ा)',
    svcEmptyT: 'अभी कोई रिकॉर्ड नहीं', svcEmptyB: 'गाड़ी जोड़िए: हर मरम्मत, बिल और अगली सर्विस यहाँ दर्ज होगी।', svcAddVeh: (v) => (v ? `${v} जोड़ें` : 'गाड़ी जोड़ें'),
    vehRemove: (n) => `${n} हटाएँ`, delYes: 'हाँ, खाता हटाएँ', vehDelTitle: (n) => `${n} हटाएँ?`, vehDelBody: 'यह गाड़ी आपकी सूची से हट जाएगी। पुराने काम और बिल बने रहेंगे।', vehDelYes: 'हाँ, हटाएँ', keep: 'रहने दें',
    remAdd: 'रिमाइंडर जोड़ें', remNone: 'अभी कोई रिमाइंडर नहीं। अगली सर्विस, बीमा या फ़िटनेस की तारीख जोड़िए, समय पर याद दिलाएँगे।',
    remKinds: { service: 'सर्विस', oil: 'ऑयल बदलना', insurance: 'बीमा', fitness: 'फ़िटनेस सर्टिफ़िकेट', permit: 'परमिट', puc: 'प्रदूषण (PUC)', other: 'अन्य' },
    remWhat: 'किस चीज़ का', remVehicle: 'गाड़ी', remDue: 'तारीख', remNote: 'नोट (चाहें तो)', remSave: 'रिमाइंडर सेव करें', remSaved: 'रिमाइंडर सेव हो गया',
    remDone: 'पूरा दर्ज करें', remDoneAria: (k, v) => `${v} का ${k} हो गया`, remDoneOk: 'रिमाइंडर हटा दिया', remLate: (n) => `${n} दिन पहले होना था`, remIn: (n) => (n <= 0 ? 'आज' : n === 1 ? 'कल' : `${n} दिन में`),
    remFromMech: 'मैकेनिक ने रखा', remNoVeh: 'पहले होम पर "गाड़ी जोड़ें" से अपनी गाड़ी जोड़िए।', cancel: 'रद्द करें',
    notForYou: 'यह आपके खाते के लिए नहीं है', goMyHome: 'मेरे होम पर जाएँ', switchAcct: 'दूसरे नंबर से लॉग इन करें',
    callName: (n) => `${n} को कॉल करें`, mapName: (n) => `${n} Google Maps में खोलें`, perCheckOne: (n) => `₹${n} प्रति जाँच`, remRenewed: 'रिन्यू दर्ज करें', yourNameOpt: 'आपका नाम (चाहें तो, बाद में भी डाल सकते हैं)', remMarked: 'दर्ज हो रहा है…', undo: 'वापस लें', refreshFail: 'ताज़ा नहीं हो पाया।', plansAiOff: 'AI जाँच अभी बंद है, इसलिए अभी कोई प्लान नहीं ख़रीदा जा सकता। मैकेनिक बुलाना और पार्ट मँगाना चालू है।', afterApproval: 'मंज़ूरी मिलते ही आप काम ले सकेंगे', rateWait: (m) => `बहुत बार कोशिश हुई। ${m} मिनट बाद फिर कीजिए।`, liveFeed: 'लाइव: नए अनुरोध यहाँ आते हैं', billDoc: 'बिल देखें', staffNoDelete: 'स्टाफ़ खाता हटाने के लिए पहले मालिक आपकी भूमिका बदलें।', otherWork: 'पार्ट और बाकी काम', remServiced: 'सर्विस दर्ज करें', inviteFleet: 'कई गाड़ियों वाले फ़्लीट मालिक? फ़्लीट खाते अभी सिर्फ़ न्योते पर खुलते हैं।', inviteRider: 'डिलीवरी राइडर? राइडर अभी सिर्फ़ न्योते पर जुड़ते हैं।', inviteAsk: 'हमसे पूछिए', retCount: 'लौटाए गए पार्ट', refundedTotal: 'कुल रिफ़ंड', jobsN: (n) => `${n} काम`, planNames: { monthly: 'मासिक प्लान', quarterly: 'तिमाही प्लान', yearly: 'सालाना प्लान' }, callSupport: 'गाड़ी मित्र सहायता को कॉल करें', waSupport: 'WhatsApp पर सहायता',
    attnTitle: 'ध्यान दीजिए', attnIssue: (id) => `काम ${id}: ड्राइवर ने शिकायत की है`, attnRefund: (a, n) => `${a} वापस करना है · ${n}`, attnRecord: 'रिफ़ंड दर्ज करें', attnAmt: 'कितने रुपये लौटाए', attnNext: 'आगे', attnAmtBad: (a) => `1 से ${a} तक की रकम लिखिए।`,
    attnRefundT: (a) => `${a} का रिफ़ंड दर्ज करें`, attnRefundB: 'पैसा नकद, UPI या बैंक से हाथ से लौटाइए (ऑनलाइन पेमेंट Razorpay डैशबोर्ड से), फिर यहाँ रेफ़रेंस लिखिए।',
    issueClose: 'शिकायत बंद करें', issueCloseQ: 'शिकायत पर क्या किया गया?', issueCloseNote: 'दोनों को दिखेगा', issueClosedNote: (n) => `शिकायत सुलझा दी गई: ${n}`, tlIssueClosed: 'शिकायत बंद',
    demoTitle: 'डेमो: एक टैप में लॉग इन', demoSub: 'सिर्फ़ डेमो के लिए। कोई भी किरदार चुनिए, कोड की ज़रूरत नहीं।',
    demoNames: { customer: 'ड्राइवर (मोहन)', fleet: 'फ़्लीट मैनेजर', mechanic: 'मैकेनिक (इमरान)', warehouse: 'वेयरहाउस', shop: 'पार्ट दुकान', rider: 'राइडर', admin: 'मालिक (एडमिन)', accountant: 'अकाउंटेंट' },
  });
  Object.assign(TT.en, {
    meCallSub: 'A nearby mechanic comes to you, with live location', meCheckSub: 'Say the problem: likely cause, safety and estimated cost',
    meMore: 'More', addVehicleChip: 'Add vehicle', plansShort: 'AI check-up plans', plansShortS: 'The vehicle check is free; these cover AI check-ups for harder problems',
    refShort: 'Invite & earn', refShortS: 'Get a reward when friends join', garagesShortS: 'Garages and parts shops on a map',
    noActivity: 'Nothing yet. If something goes wrong, tap "Call a mechanic" or "Vehicle check" above.',
    helloAnon: 'Hello', estSpan: (a, x, b, y) => `${a} ${x} to ${b} ${y}`, estSrcList: 'Parts: Gaadi Mitra price list; labour: estimate', estSrcRules: 'Gaadi Mitra rate list (Raipur, estimate)',
    svcEmptyT: 'No records yet', svcEmptyB: 'Add your vehicle: every repair, bill and next service is kept here.', svcAddVeh: (v) => (v ? `Add ${v}` : 'Add vehicle'),
    vehRemove: (n) => `Remove ${n}`, delYes: 'Yes, delete my account', vehDelTitle: (n) => `Remove ${n}?`, vehDelBody: 'It leaves your list. Past jobs and bills stay.', vehDelYes: 'Yes, remove', keep: 'Keep it',
    remAdd: 'Add reminder', remNone: 'No reminder yet. Add the date of the next service, insurance or fitness and we will remind you.',
    remKinds: { service: 'Service', oil: 'Oil change', insurance: 'Insurance', fitness: 'Fitness certificate', permit: 'Permit', puc: 'Pollution (PUC)', other: 'Other' },
    remWhat: 'For', remVehicle: 'Vehicle', remDue: 'Date', remNote: 'Note (optional)', remSave: 'Save reminder', remSaved: 'Reminder saved',
    remDone: 'Mark done', remDoneAria: (k, v) => `Mark ${k} for ${v} done`, remDoneOk: 'Reminder removed', remLate: (n) => `${n} days overdue`, remIn: (n) => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`),
    remFromMech: 'Set by your mechanic', remNoVeh: 'Add your vehicle first: Home → Add vehicle.', cancel: 'Cancel',
    notForYou: 'Not available for your account', goMyHome: 'Go to my home', switchAcct: 'Sign in with another number',
    callName: (n) => `Call ${n}`, mapName: (n) => `Open ${n} in Google Maps`, perCheckOne: (n) => `₹${n} per check-up`, remRenewed: 'Mark renewed', yourNameOpt: 'Your name (optional, you can add it later)', remMarked: 'Marking it done…', undo: 'Undo', refreshFail: "Couldn't refresh.", plansAiOff: 'AI check-ups are switched off right now, so plans are not on sale. Calling a mechanic and ordering parts still work.', afterApproval: 'You can take jobs once you are approved', rateWait: (m) => `Too many tries in a short time. Try again in ${m} min.`, liveFeed: 'Live: new requests appear here', billDoc: 'View bill', staffNoDelete: 'To delete a staff account, the owner changes your role first.', otherWork: 'Parts and other work', remServiced: 'Mark serviced', inviteFleet: 'Own a fleet? Fleet accounts are by invitation for now.', inviteRider: 'Delivery rider? Riders join by invitation for now.', inviteAsk: 'Ask us', retCount: 'Parts returned', refundedTotal: 'Refunded', jobsN: (n) => `${n} ${n === 1 ? 'job' : 'jobs'}`, planNames: { monthly: 'monthly', quarterly: 'quarterly', yearly: 'yearly' }, callSupport: 'Call Gaadi Mitra support', waSupport: 'Support on WhatsApp',
    attnTitle: 'Needs attention', attnIssue: (id) => `Job ${id}: the driver reported a problem`, attnRefund: (a, n) => `${a} to refund · ${n}`, attnRecord: 'Record refund', attnAmt: 'Amount refunded (₹)', attnNext: 'Next', attnAmtBad: (a) => `Enter an amount from 1 to ${a}.`,
    attnRefundT: (a) => `Record a refund of ${a}`, attnRefundB: 'Pay it back by hand (cash, UPI or bank; online payments from the Razorpay dashboard), then enter the reference here.',
    issueClose: 'Close the report', issueCloseQ: 'What was done about the report?', issueCloseNote: 'Both people will see this', issueClosedNote: (n) => `Report resolved: ${n}`, tlIssueClosed: 'Report closed',
    demoTitle: 'Demo: sign in with one tap', demoSub: 'For demos only. Pick anyone; no code needed.',
    demoNames: { customer: 'Driver (Mohan)', fleet: 'Fleet manager', mechanic: 'Mechanic (Imran)', warehouse: 'Warehouse', shop: 'Parts shop', rider: 'Rider', admin: 'Owner (admin)', accountant: 'Accountant' },
  });
  const tt = (k, ...a) => { const L = A.S.lang; const v = (TT[L] && TT[L][k] != null) ? TT[L][k] : TT.en[k]; return typeof v === 'function' ? v(...a) : v; };
  // fuel whitelist shared with the server (lib/platform.js): value + en/hi label
  const FUELS = [['petrol', 'Petrol', 'पेट्रोल'], ['diesel', 'Diesel', 'डीज़ल'], ['cng', 'CNG', 'सीएनजी'], ['electric', 'Electric', 'इलेक्ट्रिक'], ['hybrid', 'Hybrid', 'हाइब्रिड'], ['lpg', 'LPG', 'एलपीजी']];
  // One display string for a registered vehicle, e.g. "Honda City 2019 · MP04AB1234".
  // Sent to mechanics/shops on jobs and orders; keeps model and reg findable by the server's history match.
  const regKeyC = (r) => String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15); // same key as the server's plate match
  const vehLabel = (v) => [v.model, v.year].filter(Boolean).join(' ') + (v.reg ? ` · ${v.reg}` : '');
  const ERR = {
    hi: { ai_off: 'AI जाँच अभी बंद है, इसलिए प्लान अभी नहीं मिल सकता।', active_order: 'पहले चल रहा ऑर्डर पूरा या रद्द करें।', change_role_first: 'पहले इनकी भूमिका बदलें।', reason_required: 'वजह लिखना ज़रूरी है।', hand_over_cash: 'पहले राइड का नकद दुकानों को सौंपिए।', amount_changed: 'रकम बदल गई है, दोबारा देखिए।', trip_taken: 'यह डिलीवरी किसी और राइडर ने ले ली।', too_far: 'आप इस दुकान से बहुत दूर हैं।', search_open: 'राइडर खोजे जा रहे हैं, थोड़ा रुकिए।', rider_busy: 'यह राइडर अभी दूसरी डिलीवरी पर है।', collect_at_door: 'पैसा पार्ट देते समय दरवाज़े पर लें।', payout_below_min: 'यह रकम न्यूनतम निकासी से कम है।', bad_transition: 'यह अभी नहीं हो सकता। स्क्रीन ताज़ा कीजिए।', tracking_stopped: 'यह ट्रिप खत्म हो चुकी है।', go_online: 'पहले ऑनलाइन हों।', finish_current_trip: 'पहले चल रही ट्रिप पूरी करें।', rider_assigned: 'राइडर आ रहा है, वही पार्ट ले जाएगा।', kyc_required: 'पहले KYC पूरा कीजिए।', bad_upi: 'UPI ID सही नहीं (जैसे name@okaxis)।', payout_pending: 'एक अनुरोध पहले से बाकी है।', reference_required: 'UTR / रेफरेंस डालिए।', refund_in_progress: 'रिफ़ंड चल रहा है, एक मिनट रुकिए।', wrong_store: 'यह ऑर्डर दूसरी दुकान से डिलीवर होगा। पहले वह दुकान चुनिए।', dispute_closed: 'शिकायत का समय (3 दिन) निकल गया। सहायता से संपर्क कीजिए।', resolve_dispute_first: 'पहले विवाद सुलझाइए।', bad_delivery_code: 'कोड गलत है। ग्राहक से दोबारा पूछिए।', collect_payment: 'पहले पेमेंट दर्ज कीजिए, फिर डिलीवर कीजिए।', login_required: 'पहले लॉग इन कीजिए।', forbidden: 'यह आपके खाते के लिए नहीं है। ऊपर होम से अपने काम पर लौटिए।', not_approved: 'खाता मंज़ूरी का इंतज़ार कर रहा है।', location_required: 'लोकेशन चाहिए।', already_taken: 'यह काम किसी और ने ले लिया।', online_payments_off: 'ऑनलाइन पेमेंट चालू नहीं है।', rate_limited: 'बहुत बार कोशिश हुई। एक मिनट रुककर फिर कीजिए।', bad_code: 'कोड गलत है। सबसे नया मैसेज देखिए या "कोड दोबारा भेजें" दबाइए।', sms_not_configured: 'SMS चालू नहीं है। एडमिन से बात कीजिए।', nothing_due: 'कुछ बाकी नहीं।', network: 'नेटवर्क में दिक्कत।', bad_phone: 'सही 10 अंकों का नंबर डालिए।', name_required: 'नाम लिखिए।', role_required: 'चुनिए कि आप कौन हैं।', bad_amount: 'रकम सही नहीं।', below_minimum: 'इतने छोटे ऑर्डर नहीं लेते। कम से कम रकम बढ़ाइए।', out_of_stock: 'स्टॉक में नहीं है। दूसरी दुकान से मँगाइए या बाद में देखिए।', return_closed: 'वापसी का समय निकल गया।', return_exists: 'इस ऑर्डर की वापसी पहले से दर्ज है।', bad_reason: 'वजह चुनिए।', bad_gstin: 'GSTIN सही नहीं।', issued_by_store: 'इनवॉइस दुकान खुद देगी।', not_delivered: 'पहले डिलीवरी होनी चाहिए।', note_required: 'वजह लिखिए।', refund_failed: 'रिफ़ंड नहीं हो पाया। फिर कोशिश कीजिए।', reference_required_for_manual_refund: 'नकद रिफ़ंड का रेफरेंस लिखिए।', credit_off: 'EMI अभी उपलब्ध नहीं।', consent_required: 'पहले सहमति दीजिए।', amount_out_of_range: 'इस रकम पर EMI नहीं मिलेगी।', credit_in_progress: 'इस बिल का आवेदन पहले से चल रहा है।', not_ready: 'दुकान के ऑर्डर लेने के बाद EMI मिलेगी।', bad_offer: 'ऑफ़र सही नहीं।', bad_id: 'पहचान पत्र का विवरण सही नहीं।', address_required: 'पता लिखिए।', already_verified: 'KYC पहले से पूरा है।', own_number: 'अपना नंबर नहीं जोड़ सकते।', bad_plan: 'प्लान सही नहीं।', exceeds_balance: 'रकम बाकी से ज़्यादा है।', offer_gone: 'यह ऑर्डर अब आपके पास नहीं है।', quote_closed: 'कीमत का समय खत्म।', bad_price: 'कीमत सही नहीं।', active_job: 'पहले चल रहा काम पूरा या रद्द कीजिए।', already_rated: 'रेटिंग पहले दे दी।', document_required: 'पहचान पत्र की फ़ोटो लगाइए।', bad_file_type: 'सिर्फ़ JPG, PNG, WebP या PDF।', file_too_large: 'फ़ाइल 2 MB से बड़ी है।', bad_file: 'फ़ाइल पढ़ी नहीं जा सकी।', digilocker_not_configured: 'DigiLocker अभी चालू नहीं।', digilocker_failed: 'DigiLocker से जवाब नहीं मिला। फिर कोशिश कीजिए।', digilocker_denied: 'DigiLocker में अनुमति नहीं दी गई।', digilocker_in_use: 'यह DigiLocker खाता दूसरे खाते से जुड़ा है।', bad_state: 'लिंक पुराना हो गया। फिर कोशिश कीजिए।', not_enough_credits: 'क्रेडिट कम हैं।', bad_reward_form: 'विकल्प सही नहीं।', active_job_exists: 'आपका एक काम पहले से चल रहा है।', already_paid: 'यह पहले ही चुकाया जा चुका है।', bad_location: 'लोकेशन सही नहीं मिली। फिर कोशिश कीजिए।', city_required: 'शहर लिखिए।', problem_required: 'दिक्कत लिखिए या बोलिए।', vehicle_required: 'गाड़ी चुनिए।', not_found: 'यह अब नहीं मिल रहा।', not_serviceable: 'इस जगह अभी सेवा नहीं है।', too_many_stores: 'बहुत सारी दुकानें चुनी हैं। कम कीजिए।', transfers_pending: 'कुछ ट्रांसफर बाकी हैं। थोड़ा रुकिए।', order_separately: 'ये पार्ट अलग-अलग ऑर्डर करने होंगे।', cart_not_coverable: 'ये सारे पार्ट एक दुकान में नहीं हैं।', empty_bill: 'बिल में कुछ जोड़िए।', not_billed: 'अभी बिल नहीं बना।', not_finished: 'काम अभी पूरा नहीं हुआ।', not_your_store: 'यह आपकी दुकान का नहीं है।', bad_quantity: 'मात्रा सही नहीं।', unknown_part: 'यह पार्ट नहीं मिला।', too_many_images: 'फ़ोटो कम कीजिए।', bad_image: 'फ़ोटो पढ़ी नहीं जा सकी।', bad_audio: 'आवाज़ साफ़ नहीं आई। फिर बोलिए।', not_a_customer: 'यह सिर्फ़ ड्राइवर खाते के लिए है।', pin_required: 'एडमिन PIN चाहिए।', admin_disabled: 'एडमिन अभी बंद है।', sms_failed: 'कोड भेज नहीं पाए। थोड़ी देर बाद फिर कोशिश कीजिए।', code_expired: 'कोड की समय सीमा खत्म हो गई या बहुत गलत कोशिशें हुईं। नया कोड मँगवाइए।', blocked: 'यह खाता बंद है। सहायता से बात कीजिए।', server_error: 'सर्वर में दिक्कत है। थोड़ी देर बाद फिर कोशिश कीजिए।', storage_unavailable: 'सर्वर में दिक्कत है। थोड़ी देर बाद फिर कोशिश कीजिए।', bad_json: 'कुछ गड़बड़ हुई। फिर कोशिश कीजिए।', too_large: 'फ़ाइल बहुत बड़ी है।' },
    en: { ai_off: 'AI check-ups are off right now, so plans are not on sale.', active_order: 'Finish or cancel the open order first.', change_role_first: 'Change this person\'s role first.', reason_required: 'A reason is required.', hand_over_cash: 'Hand over the cash you collected to the stores first.', amount_changed: 'The amount changed. Check it again.', trip_taken: 'Another rider took this delivery.', too_far: 'You are too far from this store.', search_open: 'Riders are being asked. Please wait.', rider_busy: 'This rider is on another delivery.', collect_at_door: 'Take the money at the door, when you hand over the parts.', payout_below_min: 'This is below the minimum withdrawal.', bad_transition: 'That can\'t be done right now. Refresh the screen.', tracking_stopped: 'This trip has ended.', go_online: 'Go online first.', finish_current_trip: 'Finish your current trip first.', rider_assigned: 'A rider is on the way and will pick it up.', kyc_required: 'Finish KYC first.', bad_upi: 'That UPI ID is not valid (like name@okaxis).', payout_pending: 'You already have a request waiting.', reference_required: 'Enter the UTR / reference.', refund_in_progress: 'A refund is already running. Wait a minute.', wrong_store: 'Another of your stores delivers this order. Switch to it first.', dispute_closed: 'The 3-day window to dispute has passed. Please contact support.', resolve_dispute_first: 'Settle the dispute first.', bad_delivery_code: 'Wrong code. Ask the customer again.', collect_payment: 'Record the payment first, then mark delivered.', login_required: 'Please sign in first.', forbidden: 'This is not for your account. Go back to your home screen.', not_approved: 'Your account is waiting for approval.', location_required: 'Location is needed.', already_taken: 'Another mechanic took this job.', online_payments_off: 'Online payment is not switched on.', rate_limited: 'Too many tries in a short time. Wait a minute and try again.', bad_code: 'Wrong code. Check the latest message, or tap "Send the code again".', sms_not_configured: 'SMS is not set up. Contact the admin.', nothing_due: 'Nothing is due.', network: 'Network problem.', bad_phone: 'Enter a valid 10-digit number.', name_required: 'Enter your name.', role_required: 'Choose who you are.', bad_amount: 'Amount is not valid.', below_minimum: 'This order is below the minimum order value.', out_of_stock: 'Out of stock. Try another store, or check again later.', return_closed: 'The return window has closed.', return_exists: 'A return is already open for this order.', bad_reason: 'Please choose a reason.', bad_gstin: 'That GSTIN is not valid.', issued_by_store: 'The store issues its own invoice.', not_delivered: 'The order must be delivered first.', note_required: 'Please write a reason.', refund_failed: 'The refund did not go through. Try again.', reference_required_for_manual_refund: 'Enter a reference for the cash refund.', credit_off: 'EMI is not available right now.', consent_required: 'Please give your consent first.', amount_out_of_range: 'EMI is not available for this amount.', credit_in_progress: 'An application for this bill is already in progress.', not_ready: 'EMI is available once a store has taken the order.', bad_offer: 'That offer is not valid.', bad_id: 'ID details are not valid.', address_required: 'Please enter the address.', already_verified: 'KYC is already verified.', own_number: 'You cannot add your own number.', bad_plan: 'That plan is not valid.', exceeds_balance: 'Amount is more than the balance.', offer_gone: 'This order is no longer with you.', quote_closed: 'The quote window has closed.', bad_price: 'Price is not valid.', active_job: 'Finish or cancel your active job first.', already_rated: 'Already rated.', document_required: 'Please add a photo of your ID.', bad_file_type: 'Only JPG, PNG, WebP or PDF files.', file_too_large: 'The file is larger than 2 MB.', bad_file: 'Could not read that file.', digilocker_not_configured: 'DigiLocker is not switched on yet.', digilocker_failed: 'DigiLocker did not respond. Please try again.', digilocker_denied: 'Permission was not given in DigiLocker.', digilocker_in_use: 'This DigiLocker account is linked to another account.', bad_state: 'That link has expired. Please try again.', not_enough_credits: 'Not enough credits.', bad_reward_form: 'That option is not valid.', active_job_exists: 'You already have a job open.', already_paid: 'This is already paid.', bad_location: 'Could not get a good location. Try again.', city_required: 'Enter the city.', problem_required: 'Describe or say the problem.', vehicle_required: 'Choose the vehicle.', not_found: 'This is no longer available.', not_serviceable: 'We do not serve this place yet.', too_many_stores: 'Too many stores chosen. Pick fewer.', transfers_pending: 'Some transfers are still pending. Wait a moment.', order_separately: 'These parts must be ordered separately.', cart_not_coverable: 'One store does not have all these parts.', empty_bill: 'Add something to the bill.', not_billed: 'The bill is not made yet.', not_finished: 'The work is not finished yet.', not_your_store: "This is not your store's.", bad_quantity: 'Quantity is not valid.', unknown_part: 'That part was not found.', too_many_images: 'Use fewer photos.', bad_image: 'Could not read the photo.', bad_audio: 'The voice was not clear. Please say it again.', not_a_customer: 'This is only for driver accounts.', pin_required: 'The admin PIN is needed.', admin_disabled: 'Admin is switched off.', sms_failed: 'We could not send the code. Try again in a little while.', code_expired: 'The code expired or had too many wrong tries. Ask for a new one.', blocked: 'This account is switched off. Please contact support.', server_error: 'Server problem. Try again in a little while.', storage_unavailable: 'Server problem. Try again in a little while.', bad_json: 'Something went wrong. Please try again.', too_large: 'The file is too large.' },
  };
  // ---- error messages added in the 2026-12 UX pass, one block per area (same areas as the strings above) ----
  // [errors: call a mechanic, job, payment]
  Object.assign(ERR.hi, {
    bad_item: 'हर लाइन में पार्ट का नाम, 1 से 50 तक संख्या और कीमत चाहिए।', bad_labour: 'मज़दूरी की रकम सही नहीं। ठीक करके फिर भेजिए।', bad_method: 'पेमेंट का तरीका चुनिए।', bad_stars: 'पहले 1 से 5 स्टार चुनिए।', query_required: 'पार्ट का नाम लिखिए।',
    active_job_exists: 'आपका एक अनुरोध पहले से चल रहा है। वही खोल रहे हैं।', bad_signature: 'पेमेंट की पुष्टि नहीं हो पाई। पैसा कटा हो तो वापस आ जाएगा; फिर कोशिश कीजिए।', issue_open: 'शिकायत पहले से दर्ज है। हमारी टीम फ़ोन करेगी।', not_ready: 'दुकान के ऑर्डर लेने के बाद पैसा दे सकते हैं।', bad_location: 'लोकेशन नहीं मिली। खुले में आकर फिर कोशिश कीजिए।', already_taken: 'यह काम किसी और मैकेनिक ने ले लिया। पास के दूसरे काम देखिए।',
    too_many_items: 'बिल में ज़्यादा से ज़्यादा 20 लाइन हो सकती हैं।', bad_utr: 'UPI ऐप से 12 अंकों का UTR नंबर लिखिए।', utr_used: 'यह UTR पहले ही किसी पेमेंट में दर्ज है। UPI ऐप में सही नंबर देखिए।', job_closed: 'यह काम बंद हो चुका है, इस पर पेमेंट नहीं होगा।', order_closed: 'यह ऑर्डर बंद हो चुका है, इस पर पेमेंट नहीं होगा।', job_expired: 'यह अनुरोध पुराना हो गया और बंद हो गया।', busy_try_again: 'अभी दूसरा बदलाव सेव हो रहा है। एक पल बाद फिर दबाइए।', bad_condition: 'चुनिए: दोबारा बिक सकता है या नहीं।',
    landmark_required: 'बताइए आप कहाँ हैं (पहचान की जगह, हाईवे का किमी या शहर)।',
    mine_unloaded: 'आपके पिछले अनुरोध नहीं दिख पाए।', near_unloaded: 'पास के मैकेनिक नहीं दिख पाए।',
    job_unloaded: 'यह काम खुल नहीं पाया। नेटवर्क देखकर फिर कोशिश कीजिए।', order_unloaded: 'यह ऑर्डर खुल नहीं पाया। नेटवर्क देखकर फिर कोशिश कीजिए।', orders_unloaded: 'आपके ऑर्डर नहीं दिख पाए।',
  });
  Object.assign(ERR.en, {
    bad_item: 'Each line needs a part name, a quantity from 1 to 50 and a price.', bad_labour: 'The labour amount is not valid. Fix it and send again.', bad_method: 'Choose how it was paid.', bad_stars: 'Choose 1 to 5 stars first.', query_required: 'Type the name of the part.',
    active_job_exists: 'You already have a request open. Opening it now.', bad_signature: 'The payment could not be verified. If money was taken it comes back; try again.', issue_open: 'A problem is already reported. Our team will call you.', not_ready: 'You can pay once a store accepts the order.', bad_location: 'Could not get your location. Step into the open and try again.', already_taken: 'Another mechanic took this job. Look at other jobs nearby.',
    too_many_items: 'A bill can have up to 20 lines.', bad_utr: 'Enter the 12-digit UPI reference (UTR) from your UPI app.', utr_used: 'This UTR is already on another payment. Check the number in your UPI app.', job_closed: 'This job is closed; no payment can be taken on it.', order_closed: 'This order is closed; no payment can be taken on it.', job_expired: 'This request ran out and was closed.', busy_try_again: 'Another change is being saved. Tap again in a moment.', bad_condition: 'Choose whether it can be sold again.',
    landmark_required: 'Tell us where you are (a landmark, highway km or town).',
    mine_unloaded: "Couldn't check your earlier requests.", near_unloaded: "Couldn't load mechanics nearby.",
    job_unloaded: "Couldn't open this job. Check the network and try again.", order_unloaded: "Couldn't open this order. Check the network and try again.", orders_unloaded: "Couldn't load your orders.",
  });
  // [errors: partner screens]
  Object.assign(ERR.hi, {
    bad_radius: 'दूरी 1 से 300 किमी के बीच लिखिए।', cannot_block_self: 'आप अपना ही खाता ब्लॉक नहीं कर सकते।', bad_quote: 'यह कीमत अब नहीं चुनी जा सकती। स्क्रीन ताज़ा कीजिए।',
    bad_rider: 'यह राइडर अभी डिलीवरी नहीं ले सकता। दूसरा राइडर चुनिए।', bad_eta: 'डिलीवरी का समय 1 से 96 घंटे के बीच लिखिए।', bad_vehicle_no: 'गाड़ी का नंबर सही लिखिए (जैसे CG04 AB 1234)।', bad_role: 'भूमिका सही नहीं। सूची से चुनिए।',
    bad_gst_state: 'सूची से अपना राज्य चुनिए।', adm_active_job: 'इनका एक काम अभी खुला है। पहले “काम” टैब से उसे रद्द कीजिए।', adm_active_order: 'इनका एक ऑर्डर अभी खुला है। पहले “ऑर्डर” टैब से उसे रद्द कीजिए।',
    problem_open: 'इस डिलीवरी की दिक्कत पहले ही दर्ज है। दुकान के जवाब का इंतज़ार कीजिए।', page_unloaded: 'यह पेज नहीं खुल पाया। नेटवर्क देखकर फिर कोशिश कीजिए।',
    jobs_unloaded: 'काम की सूची ताज़ा नहीं हो पाई।', queue_unloaded: 'ऑर्डर ताज़ा नहीं हो पाए।', trips_unloaded: 'डिलीवरी की जानकारी ताज़ा नहीं हो पाई।', stock_unloaded: 'स्टॉक नहीं खुल पाया।',
    stock_changed: 'आपके देखने के बाद स्टॉक बदल गया। नई संख्या देखकर फिर पुष्टि कीजिए।', ledger_changed: 'इस बीच गिनती बदल गई। नई गिनती देखकर फिर पुष्टि कीजिए।',
  });
  Object.assign(ERR.en, {
    bad_radius: 'Enter a distance between 1 and 300 km.', cannot_block_self: 'You cannot block your own account.', bad_quote: 'That price can no longer be chosen. Refresh the screen.',
    bad_rider: 'This rider cannot take deliveries right now. Choose another rider.', bad_eta: 'Enter a delivery time between 1 and 96 hours.', bad_vehicle_no: 'Enter a valid vehicle number (like CG04 AB 1234).', bad_role: 'That role is not valid. Choose one from the list.',
    bad_gst_state: 'Choose your state from the list.', adm_active_job: 'This person has an open job. Cancel it from the Jobs tab first.', adm_active_order: 'This person has an open order. Cancel it from the Orders tab first.',
    problem_open: 'A problem is already reported for this delivery. Wait for the store to answer.', page_unloaded: 'This page could not load. Check the network and try again.',
    jobs_unloaded: 'Could not refresh your jobs.', queue_unloaded: 'Could not refresh your orders.', trips_unloaded: 'Could not refresh your deliveries.', stock_unloaded: 'Could not load your stock.',
    stock_changed: 'The stock changed since you looked. Check the new numbers and confirm again.', ledger_changed: 'The count changed meanwhile. Check the new number and confirm again.',
  });
  // [errors: driver home, profile, orders, sign-in]
  Object.assign(ERR.hi, {
    bad_date: 'आज या आगे की कोई तारीख चुनिए।', too_many_reminders: 'बहुत सारे रिमाइंडर हैं। पुराने हटाइए।',
  });
  Object.assign(ERR.en, {
    bad_date: 'Pick a date from today onwards.', too_many_reminders: 'Too many reminders. Remove some old ones.',
  });
  const errText = (r) => { const code = r && r.data && r.data.error;
    const wait = code === 'rate_limited' && Number((r.data && r.data.retryAfter) || r.retryAfter); // seconds, from the server
    if (wait > 60) { const m = Math.ceil(wait / 60); return tt('rateWait', m); }
    return (ERR[A.S.lang] && ERR[A.S.lang][code]) || ERR.en[code] || (code === 'network' ? tt('netBody') : tt('somethingWrong')); };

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
    const was = P.user && P.user.role; // signing back in with another role goes to that role's home, not this page
    P.user = null; Track.stop(); const dot = $('#acctDot'); if (dot) dot.hidden = true; acctBtnSync();
    toast(tt('sessionGone'));
    renderLogin(hash, was || null, isPartnerRole(was), was ? [was] : null);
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
    customer: [['#/me', 'me'], ['#/help', 'help'], ['#/market', 'market'], ['#/orders', 'orders'], ['#/garage', 'garage']],
    mechanic: [['#/work', 'work'], ['#/orders', 'orders'], ['#/rewards', 'revenue']], // parts they ordered: delivery code, payment, returns
    // the warehouse is Gaadi Mitra's own store: its money is the platform's, so its third tab is its sales
    get shop() { return [['#/shop', 'shop'], ['#/stock', 'stock'], ['#/sell', 'sell'], ['#/rewards', P.user && P.user.warehouse ? 'sales' : 'revenue']]; },
    rider: [['#/deliveries', 'deliveries'], ['#/rewards', 'earnings']],
    admin: [['#/admin', 'admin'], ['#/madmin', 'madmin'], ['#/ledger', 'ledger']],
    accountant: [['#/ledger', 'ledger'], ['#/admin/returns', 'returns'], ['#/admin/money', 'money'], ['#/madmin/payouts', 'madmin']],
  };
  const tabActive = (h) => {
    const hash = location.hash || '';
    // exact match, except pages that live under a tab: a job under Call a mechanic (customer) or Work (mechanic), admin sub-tabs, KYC and plans under Revenue / Earnings
    return hash === h || ((h === '#/help' || h === '#/work') && hash.startsWith('#/job/')) || (h === '#/orders' && hash.startsWith('#/order/')) || (h === '#/admin' && hash.startsWith('#/admin/')) || ((h === '#/market' || h === '#/sell' || h === '#/madmin') && hash.startsWith(h + '/')) || (h === '#/madmin/payouts' && hash.startsWith('#/madmin/'))
      || (h === '#/rewards' && (hash === '#/kyc' || hash === '#/plans') && P.user && P.user.role !== 'customer');
  };
  const TAB_IC = { market: 'cart', sell: 'tag', madmin: 'cart', me: 'home', help: 'hazard', orders: 'box', garage: 'book', rewards: 'gift', money: 'rupee', revenue: 'rupee', earnings: 'rupee', work: 'wrench', shop: 'store', stock: 'box', deliveries: 'pin', admin: 'user', ledger: 'book', returns: 'refresh', sales: 'rupee' };
  const ptabs = () => {
    const u = P.user;
    if (!u || !TABS[u.role]) return '';
    const tabs = TABS[u.role];
    // on phones the tabs are a bar at the bottom (thumb reach); a screen with its own bottom action bar (#/help's send button) keeps the screen to itself
    const ownBar = /^#\/help/.test(location.hash || '');
    document.body.classList.toggle('has-tabbar', !ownBar);
    return `<nav class="ptabs n${tabs.length}${ownBar ? ' own-bar' : ''}" aria-label="${esc(tt('appNav'))}">${tabs.map(([h, k]) => `<a href="${h}" class="${tabActive(h) ? 'on' : ''}" ${tabActive(h) ? 'aria-current="page"' : ''}><span class="tab-ic">${ic(TAB_IC[k] || 'chev', 22)}</span><span>${esc(tt('tabs')[k] || k)}</span></a>`).join('')}</nav>`;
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

  /** One /api/me at a time: home and the portal ask together on first load. */
  let meInFlight = null;
  function loadMe() { if (!meInFlight) meInFlight = loadMeNow().finally(() => { meInFlight = null; }); return meInFlight; }
  /** Signed in (any role), the home tab is the account page and sign-out sits in Settings: no header "Account" button.
   *  Signed out, it stays: it is the way to sign in. */
  function acctBtnSync() { const b = $('#accountBtn'); if (b) b.hidden = !!P.user; }
  async function loadMeNow() {
    const r = await api('/api/me?soft=1');
    if (!r.ok && (r.status === 0 || r.status === 429 || r.status >= 500)) { P.netFail = true; return P.user; } // network trouble, a busy server or too many requests is not "signed out"
    P.netFail = false;
    P.user = r.ok && r.data && !r.data.signedOut ? r.data : null; P.loaded = true;
    if (P.user) P.gone = false;
    afterSignIn(P.user);
    const dot = $('#acctDot'); if (dot) dot.hidden = !P.user;
    acctBtnSync();
    const adminFoot = $('#adminFoot'); if (adminFoot) adminFoot.hidden = !(P.user && P.user.role === 'admin');
    const adminDot = $('#adminFootDot'); if (adminDot) adminDot.hidden = !(P.user && P.user.role === 'admin');
    return P.user;
  }

  // ------------------------------------------------------------ location ----
  /** quiet: the page says what went wrong itself (inline), so no toast on top of it. */
  function getLoc(quiet) {
    const NT = window.GMNative;
    const say = (k) => { if (!quiet) toast(tt(k)); };
    if (NT && NT.isNative) return NT.getLoc().then((l) => { P.locErr = l ? null : 'fail'; if (l) P.lastLoc = l; else say('geoFail'); return l; });
    return new Promise((resolve) => {
      if (!('geolocation' in navigator)) { P.locErr = 'none'; say('noGeo'); return resolve(null); }
      navigator.geolocation.getCurrentPosition(
        (p) => { P.locErr = null; P.lastLoc = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }; resolve(P.lastLoc); },
        (e) => { P.locErr = e.code === 1 ? 'denied' : 'fail'; say(e.code === 1 ? 'geoDenied' : 'geoFail'); resolve(null); },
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
      pill = el(`<div id="livePill" class="live-pill" role="status"><span class="pulse"></span><span>${esc(tt('live'))}</span><button type="button">${esc(tt('stop'))}</button></div>`);
      const slot = $('#livePillSlot'); // a page with room for it shows it in place, not over its buttons
      if (slot) { pill.classList.add('inline'); slot.appendChild(pill); } else document.body.appendChild(pill);
      // someone may be driving towards this location: stopping takes a second, deliberate tap
      $('button', pill).onclick = async () => {
        const cust = !P.user || P.user.role === 'customer';
        if (await A.ui.ask({ title: tt('stopQ'), body: tt(cust ? 'stopBodyCust' : 'stopBodyPartner'), yes: tt('stopYes'), no: tt('stopNo'), danger: true })) { Track.declined = Track.target; Track.stop(); }
      };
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

  /** Map markers are drawn line icons on a badge: truck = the driver, wrench = a mechanic, box = a rider with parts, store = a shop. */
  const MARK_OF = { '🏠': 'truck', '🛵': 'box', '🏪': 'store', '🔧': 'wrench' }; // older callers still pass emoji
  const PIN_KIND = { shop: 'store', garage: 'wrench' };
  const markKind = (icon, emoji) => icon || MARK_OF[emoji] || null;
  const markPaths = (kind) => ic(kind, 24).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const markSvg = (kind, fill) => 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="${fill}" stroke="#fff" stroke-width="3"/><g transform="translate(10 10) scale(.8333)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${markPaths(kind)}</g></svg>`);

  /** Draws you and the other person; falls back to a distance card with a Maps link. `pins` add extra directory markers ({ k, pos, label, color, kind }). */
  async function drawMap(box, { me, other, otherLabel, km, eta, trail, meIcon, otherIcon, meEmoji, otherEmoji, pins }) {
    if (!box) return;
    const meK = markKind(meIcon, meEmoji); const otherK = markKind(otherIcon, otherEmoji);
    const line = km != null ? (eta ? tt('away', km, eta) : tt('kmOnly', km)) : '';
    const ok = await Maps.load();
    if (!ok || !window.google) {
      vectorMap(box, { me, other, trail, otherLabel, meIcon: meK, otherIcon: otherK, pins, km, eta });
      let cap = box.nextElementSibling;
      if (cap && cap.classList.contains('map-cap')) cap.innerHTML = line ? `<span>${esc(line)}</span>` : ''; // the Google Maps link sits on the diagram itself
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
      if (!prev || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) { mk.setPosition(to); return; } // no glide for people who turned motion off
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
    const put = (k, pos, label, color, kind) => {
      if (!pos) return;
      const ll = { lat: pos.lat, lng: pos.lng };
      if (!box._mk[k]) {
        box._mk[k] = kind
          ? new g.Marker({ map: box._m, position: ll, title: label || '', icon: { url: markSvg(kind, color), scaledSize: new g.Size(36, 36), anchor: new g.Point(18, 18) } })
          : new g.Marker({ map: box._m, position: ll, label: { text: (label || '?').slice(0, 1), color: '#fff', fontWeight: '700' }, icon: { path: g.SymbolPath.CIRCLE, scale: 12, fillColor: color, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 } });
      } else glide(box._mk[k], ll);
    };
    put('me', me, A.S.lang === 'hi' ? 'आप' : 'You', '#1b5aa6', meK);
    put('other', other, otherLabel || 'M', '#0f5a3e', otherK);
    for (const p of pins || []) put(p.k, p.pos, p.label || '?', p.color, PIN_KIND[p.kind] || markKind(null, p.emoji) || 'pin');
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
    const m = el(`<div class="modal"><div class="modal-card" aria-labelledby="emiT">
      <div class="sheet-head"><h2 id="emiT">${esc(tt('emiTitle'))}</h2>${sheetX()}</div>
      <p class="muted small">${esc(tt('lenderIs'))}: <b>${esc(d.lender)}</b> · ${money(d.amount)}</p>
      <div class="offers">${d.offers.map((o) => `<label class="offer ${o.id === pick.id ? 'on' : ''}"><input type="radio" name="o" value="${esc(o.id)}" ${o.id === pick.id ? 'checked' : ''}>
        <div><b>${money(o.emi)}${esc(tt('perMonth2'))} × ${o.tenureMonths} ${esc(tt('months'))}</b>${o.noCost ? ` <span class="tag green">${esc(tt('noCost'))}</span>` : ''}
        <small>${o.noCost ? esc(tt('emiNoExtra')) : `${esc(tt('aprIs'))} ${o.aprPct}% · ${esc(tt('emiTotal'))} ${money(o.total)}`}</small>
        <small><a href="${esc(o.kfsUrl)}" target="_blank" rel="noopener">${esc(tt('kfs'))}</a></small></div></label>`).join('')}</div>
      <label class="consent"><input type="checkbox" id="cc"><span>${esc(d.consentText)}</span></label>
      <p class="muted small">${esc(tt('emiNote'))}</p>
      <button class="btn big" id="ca" type="button" disabled>${esc(tt('applyBtn'))}</button></div></div>`);
    document.body.appendChild(m);
    let release = () => {};
    const close = () => { if (!m.isConnected) return; m.remove(); release(); if (after) after(); };
    release = A.ui.modal($('.modal-card', m), close);
    $('[data-x]', m).onclick = close;
    m.onclick = (e) => { if (e.target === m) close(); };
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
  /** The person's EMI application for this bill or order, if any (pending / approved / disbursed / rejected). */
  async function creditFor(contextType, id) {
    if (!(A.S.cfg && A.S.cfg.credit && A.S.cfg.credit.min)) return null;
    const r = await api('/api/credit/mine');
    return r.ok ? (r.data.find((x) => x.contextType === contextType && x.contextId === id) || null) : null;
  }
  const EMI_HINT = new Map();
  /** EMI as a quiet second choice that says what it costs (no-cost months, or the lowest interest rate). */
  function emiLink(contextType, id, due, after) {
    const b = el(`<button class="link-btn emi-link" type="button">${ic('clock', 18)}<span>${esc(tt('emiLink'))}</span></button>`);
    b.onclick = () => creditSheet(contextType, id, after);
    const key = `${contextType}:${id}:${due}`;
    const show = (offers) => {
      if (!offers || !offers.length) return;
      const nc = offers.find((o) => o.noCost); const paid = offers.filter((o) => !o.noCost);
      $('span', b).textContent = nc ? tt('emiNoCostM', nc.tenureMonths) : paid.length ? tt('emiFromApr', Math.min(...paid.map((o) => o.aprPct))) : tt('emiLink');
    };
    if (EMI_HINT.has(key)) show(EMI_HINT.get(key));
    else api('/api/credit/offers', { contextType, contextId: id }).then((r) => { if (r.ok) { EMI_HINT.set(key, r.data.offers); show(r.data.offers); } });
    return b;
  }
  /** While an EMI application is open the pay buttons step aside; its state is shown instead. */
  const emiStateLine = (rec) => (rec && ['pending', 'approved', 'rejected'].includes(rec.status) ? `<p class="${rec.status === 'rejected' ? 'warn-line' : 'info-line'}">${ic('clock', 18)}<span>${esc(tt('emiState')[rec.status])}</span></p>` : '');
  const emiBlocks = (rec) => !!(rec && ['pending', 'approved'].includes(rec.status));

  function returnSheet(o, after) {
    const lines = (o.lines || []).length > 1 ? o.lines : null;
    const m = el(`<div class="modal"><div class="modal-card" aria-labelledby="retT"><div class="sheet-head"><h2 id="retT">${esc(tt('returnTitle'))}</h2>${sheetX()}</div>
      <p class="muted small">${esc(orderName(o))} · ${esc(tt('retWindow', 7))}</p>
      <form class="form" id="rf2">${lines ? `<label class="field"><span>${esc(tt('pickLine'))}</span><select name="code">${lines.map((l) => `<option value="${esc(l.code)}" data-q="${l.qty}">${esc(partLabel(l.name, l.partId))} × ${l.qty}</option>`).join('')}</select></label>` : ''}
      <label class="field"><span>${esc(tt('kycReason'))}</span><select name="reason">${Object.entries(tt('reasons')).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
      <label class="field"><span>${esc(tt('retQty'))}</span><input name="qty" type="number" inputmode="numeric" min="1" max="${lines ? lines[0].qty : o.qty}" value="${lines ? lines[0].qty : o.qty}"></label>
      <label class="field"><span>${esc(tt('retNote'))}</span><textarea name="note" rows="2" maxlength="300"></textarea></label>
      <button class="btn big" type="submit">${esc(tt('retSend'))}</button></form></div></div>`);
    document.body.appendChild(m);
    let release = () => {};
    const close = () => { if (!m.isConnected) return; m.remove(); release(); if (after) after(); };
    release = A.ui.modal($('.modal-card', m), close);
    $('[data-x]', m).onclick = close;
    m.onclick = (e) => { if (e.target === m) close(); };
    const f0 = $('#rf2', m);
    if (lines) f0.code.onchange = () => { const q = f0.code.selectedOptions[0].dataset.q; f0.qty.max = q; f0.qty.value = q; };
    f0.onsubmit = async (e) => { e.preventDefault(); const f = e.target; const r = await api(`/api/orders/${o.id}/return`, { reason: f.reason.value, qty: parseInt(f.qty.value, 10), note: f.note.value, code: lines ? f.code.value : undefined }); if (!r.ok) return toast(errText(r)); toast(tt('retSent')); close(); };
  }

  // the parts in a cart, one row each (a single-part order already says it in the title)
  function linesHtml(o) {
    const ls = o.lines || [];
    if (ls.length < 2) return '';
    return `<ul class="plain cart-lines">${ls.map((l) => `<li><span>${esc(partLabel(l.name, l.partId))}</span><small class="muted">× ${l.qty}</small>${l.total != null ? `<b>${money(l.total)}</b>` : ''}</li>`).join('')}</ul>`;
  }

  function offlineForm(contextType, contextId, due, after) {
    const f = el(`<form class="card form pay-form"><h3>${esc(tt('recordPay'))}</h3>
      <div class="row2"><label class="field"><span>${esc(tt('amount'))}</span><input name="amount" type="number" inputmode="numeric" min="1" max="${due}" value="${due}" required></label>
      <label class="field"><span>${esc(tt('method'))}</span><select name="method">${A.S.cfg.payments.offline.map((m) => `<option value="${m}">${esc(tt('methods')[m] || m)}</option>`).join('')}</select></label></div>
      <label class="field"><span>${esc(tt('reference'))}</span><input name="reference" maxlength="60"></label>
      <button class="btn" type="submit">${esc(tt('record'))}</button></form>`);
    let reqId = newRequestId(); let busy = false; // one tap, one entry: a repeat on a slow network returns the same payment
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return; busy = true; const b = $('button[type=submit]', f); b.disabled = true;
      const r = await api('/api/payments/offline', { contextType, contextId, amount: parseInt(f.amount.value, 10), method: f.method.value, reference: f.reference.value, requestId: reqId });
      busy = false; b.disabled = false;
      if (r.ok) { reqId = newRequestId(); if (document.activeElement && f.contains(document.activeElement)) document.activeElement.blur(); }
      toast(r.ok ? tt('saved') : errText(r)); if (r.ok && after) after();
    };
    return f;
  }
  /** A fresh id for one payment attempt, so the server can tell a repeated tap from a second payment. */
  const newRequestId = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  /** A UPI reference the server will take: the 12-digit UTR, or at least 6 characters from the app. */
  const utrOk = (v) => { const x = String(v || '').replace(/\s+/g, ''); return /^\d{12}$/.test(x) || x.length >= 6; };

  // Direct-UPI pay: the customer opens their UPI app with the amount pre-filled (UPI intent deep
  // link to the partner's saved UPI ID), then records the UTR here so the partner can confirm.
  function upiForm(contextType, contextId, pay, after, opts = {}) {
    const intent = `upi://pay?pa=${encodeURIComponent(pay.upi)}&pn=${encodeURIComponent(pay.name)}&am=${pay.amount}&cu=INR`;
    const f = el(`<form class="${opts.bare ? '' : 'card '}form pay-form upi-form">${opts.bare ? '' : `<h3>${esc(tt('payUpiTitle'))} · ${esc(money(pay.amount))}</h3>`}
      <a class="btn big upi-open" href="${esc(intent)}">${ic('qr', 20)}<span>${esc(tt('upiOpen', money(pay.amount)))}</span></a>
      <p class="muted small">${esc(tt('upiTo', pay.name, pay.upi))}. ${esc(tt('payUpiNote'))}</p>
      <label class="field"><span>${esc(tt('utr'))}</span><input name="utr" maxlength="35" inputmode="numeric" autocomplete="off" required aria-describedby="utrErr"></label>
      <p class="field-err" id="utrErr" role="alert" hidden></p>
      <button class="btn ghost" type="submit">${ic('check', 20)}<span>${esc(tt('upiPaidBtn'))}</span></button></form>`);
    const reqId = newRequestId(); let busy = false;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const err = $('#utrErr', f);
      if (!utrOk(f.utr.value)) { err.textContent = tt('badUtr'); err.hidden = false; f.utr.focus(); return; }
      err.hidden = true;
      if (busy) return; busy = true; const b = $('button[type=submit]', f); b.disabled = true;
      const r = await api('/api/payments/offline', { contextType, contextId, amount: pay.amount, method: 'upi_direct', reference: f.utr.value.trim(), requestId: reqId });
      busy = false; b.disabled = false;
      if (!r.ok) { err.textContent = errText(r); err.hidden = false; return; }
      if (document.activeElement && f.contains(document.activeElement)) document.activeElement.blur(); // let the page redraw the bill
      toast(tt('upiPaid')); if (after) after();
    };
    return f;
  }

  /** A question that needs a reason: tap one of the usual reasons or write one. Resolves to the text, or null. */
  function askReason({ title, body, choices, label, yes, no, danger, number, value }) {
    return new Promise((resolve) => {
      const wrap = el(`<div class="sheet ask-sheet reason-sheet"><div class="sheet-back"></div><div class="sheet-panel" role="dialog" aria-labelledby="rsT"><div class="sheet-grab"></div><h2 id="rsT">${esc(title)}</h2>${body ? `<p class="ask-body">${esc(body)}</p>` : ''}
        ${(choices || []).length ? `<div class="reason-chips" role="radiogroup" aria-label="${esc(label || tt('reasonLabel'))}">${choices.map((c) => `<button type="button" class="chip" role="radio" aria-checked="false">${esc(c)}</button>`).join('')}</div>` : ''}
        <label class="field"><span>${esc(label || tt('reasonLabel'))}</span>${number ? `<input type="number" inputmode="numeric" min="1" max="200000" value="${esc(value || '')}">` : '<textarea rows="2" maxlength="200"></textarea>'}</label>
        <div class="sheet-actions"><button class="btn ghost" type="button" data-a="no">${esc(no || tt('back'))}</button><button class="btn${danger ? ' red' : ''}" type="button" data-a="yes">${esc(yes)}</button></div></div></div>`);
      document.body.appendChild(wrap);
      const box = $(number ? 'input' : 'textarea', wrap); const ok = $('[data-a="yes"]', wrap);
      const sync = () => { ok.disabled = !box.value.trim(); };
      $$('.reason-chips .chip', wrap).forEach((b) => { b.onclick = () => { $$('.reason-chips .chip', wrap).forEach((x) => x.setAttribute('aria-checked', String(x === b))); box.value = b.textContent; sync(); }; });
      box.oninput = () => { $$('.reason-chips .chip', wrap).forEach((x) => x.setAttribute('aria-checked', String(x.textContent === box.value))); sync(); };
      sync();
      let release = () => {};
      const finish = (v) => { if (!wrap.isConnected) return; wrap.remove(); release(); resolve(v); };
      release = A.ui.modal($('.sheet-panel', wrap), () => finish(null));
      $('.sheet-back', wrap).onclick = () => finish(null);
      $('[data-a="no"]', wrap).onclick = () => finish(null);
      ok.onclick = () => finish(box.value.trim().slice(0, 200));
    });
  }

  /** A payment someone else recorded for the payer: one tap to confirm it, or say it is wrong and why. */
  /** For the person paid: the payer says they sent this by UPI. Yes it arrived, or it did not (with a reason). */
  function upiReceiveCard(p, payer, after) {
    const c = el(`<div class="card pay-confirm"><h3>${esc(tt('upiClaimTitle', payer || '—', money(p.amount)))}</h3>
      <p class="pc-amt"><b>${money(p.amount)}</b><span>UPI${p.reference ? ' · UTR ' + esc(p.reference) : ''}</span></p>
      <p class="muted small">${esc(ago(p.createdAt))}</p>
      <button class="btn big" type="button" data-yes>${ic('check', 20)}<span>${esc(tt('upiReceivedYes', money(p.amount)))}</span></button>
      <button class="btn ghost big" type="button" data-no>${esc(tt('upiNotReceived'))}</button></div>`);
    const yes = $('[data-yes]', c);
    yes.onclick = async () => { yes.disabled = true; const x = await api(`/api/payments/${p.id}/received`, {}); if (!x.ok) { yes.disabled = false; toast(errText(x)); return; } toast(tt('confirmedOk')); if (after) after(); };
    $('[data-no]', c).onclick = async () => {
      const why = await askReason({ title: tt('upiNotReceivedQ'), body: tt('upiNotReceivedBody'), choices: tt('reasonsNotReceived'), yes: tt('upiNotReceived'), no: tt('back'), danger: true });
      if (why == null) return;
      const x = await api(`/api/payments/${p.id}/not_received`, { note: why }); if (!x.ok) toast(errText(x)); if (after) after();
    };
    return c;
  }
  function payConfirmCard(p, recorder, after) {
    const c = el(`<div class="card pay-confirm"><h3>${esc(tt('confirmTitle'))}</h3>
      <p class="pc-amt"><b>${money(p.amount)}</b><span>${esc(methodName(p.method))}</span></p>
      <p class="muted small">${esc(tt('recordedBy', recorder || '—', ago(p.createdAt)))}${p.reference ? ' · ' + esc(p.reference) : ''}</p>
      <button class="btn big" type="button" data-yes>${ic('check', 20)}<span>${esc(tt('confirmYes', money(p.amount)))}</span></button>
      <button class="btn ghost big" type="button" data-no>${esc(tt('dispute'))}</button></div>`);
    const yes = $('[data-yes]', c);
    yes.onclick = async () => { yes.disabled = true; const x = await api(`/api/payments/${p.id}/confirm`, {}); if (!x.ok) { yes.disabled = false; toast(errText(x)); return; } toast(tt('confirmedOk')); if (after) after(); };
    $('[data-no]', c).onclick = async () => {
      const why = await askReason({ title: tt('disputeQ'), body: tt('disputeBody', money(p.amount)), choices: tt('reasonsDispute'), label: tt('disputeWhy'), yes: tt('disputeYes'), no: tt('back'), danger: true });
      if (why == null) return;
      const x = await api(`/api/payments/${p.id}/dispute`, { note: why }); if (!x.ok) toast(errText(x)); if (after) after();
    };
    return c;
  }
  /** Earlier payments on a bill or order: amount and method on one line, when and the reference under it. */
  const methodName = (m) => (m === 'razorpay' ? tt('methodOnline') : tt('methods')[m] || m);
  const payRow = (p) => `<div class="row-card static pay-row"><span class="ri">${ic(p.method === 'razorpay' ? 'card' : p.method === 'upi_direct' ? 'qr' : 'rupee', 18)}</span><div><b>${money(p.amount)}</b><small>${esc([methodName(p.method), ago(p.createdAt), p.reference].filter(Boolean).join(' · '))}</small></div>${statusChip('payStatus', p.status)}</div>`;

  // -------------------------------------------------------------- ratings ----
  /** Stars first; a comment box opens after the first star. `person` may be a list (a delivery: rider and shop in one place). */
  function ratingForm(contextType, contextId, person, after, opts = {}) {
    const people = (Array.isArray(person) ? person : [person]).filter(Boolean);
    const title = opts.title || tt('rateTitle', people[0].name);
    // real radio buttons drawn as stars: arrow keys move between them, the screen reader says "3 stars"
    const gid = 'rt' + Math.random().toString(36).slice(2, 8);
    const rows = people.map((p, i) => `<fieldset class="rate-person" data-p="${i}"><legend class="${people.length > 1 ? 'rp-name' : 'sr-only'}"><b>${esc(people.length > 1 ? p.name : tt('rateTitle', p.name))}</b>${people.length > 1 ? `<small>${esc(roleName(p.role))}</small>` : ''}</legend><div class="star-pick">${[1, 2, 3, 4, 5].map((n) => `<label data-s="${n}"><input type="radio" class="sr-only" name="${gid}-${i}" value="${n}"><span aria-hidden="true">${A.STAR}</span><span class="sr-only">${esc(tt('starN', n))}</span></label>`).join('')}</div></fieldset>`).join('');
    const inner = `${rows}<label class="field rate-note" hidden><span>${esc(tt('rateNote'))}</span><textarea name="comment" maxlength="300" rows="2"></textarea></label><button class="btn" type="submit" disabled>${esc(tt('send'))}</button>`;
    const f = el(opts.fold
      ? `<form class="card form rate-form fold"><details><summary><span class="rf-ic">${A.STAR}</span><span>${esc(title)}</span>${ic('chev', 18)}</summary><div class="rate-body">${inner}</div></details></form>`
      : `<form class="card form rate-form"><h3>${esc(title)}</h3>${inner}</form>`);
    const chosen = people.map(() => 0);
    $$('.rate-person', f).forEach((row) => {
      const i = Number(row.dataset.p);
      $$('input[type=radio]', row).forEach((r) => {
        r.onchange = () => {
          chosen[i] = Number(r.value);
          $$('label[data-s]', row).forEach((x) => x.classList.toggle('on', Number(x.dataset.s) <= chosen[i]));
          $('.rate-note', f).hidden = false; $('button[type=submit]', f).disabled = false;
        };
      });
    });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('button[type=submit]', f); btn.disabled = true;
      let bad = null;
      for (let i = 0; i < people.length; i++) {
        if (!chosen[i]) continue;
        const r = await api('/api/ratings', { contextType, contextId, toUserId: people[i].id, stars: chosen[i], comment: f.comment.value });
        if (!r.ok && !(r.data && r.data.error === 'already_rated')) bad = r;
      }
      if (bad) { btn.disabled = false; toast(errText(bad)); return; }
      f.replaceWith(el(`<p class="card ok-line rate-done">${ic('check', 18)}<span>${esc(tt('rateSent'))}</span></p>`)); if (after) after();
    };
    return f;
  }

  const personCard = (p, { phone } = {}) => `<div class="person">
      <span class="person-ic">${ic(p.role === 'mechanic' ? 'wrench' : p.role === 'rider' ? 'pickup' : 'user', 22)}</span>
      <div class="person-main"><b>${esc(p.name)}</b> ${p.verified && p.role !== 'customer' ? `<span class="badge ok">${esc(tt('verified'))}</span>` : ''}<div>${stars(p.rating, p.ratingCount)}</div></div>
      ${phone ? `<a class="btn-icon" href="tel:+91${esc(phone)}">${ic('phone', 18)}${esc(tt('call'))}</a>` : ''}</div>`;

  // --------------------------------------------------------------- sign in ----
  // Drivers sign up in the main app; businesses use the separate partner sign-in (#/partner).
  // Fleet and rider sign-ups are invitation-only until the owner opens them (OPEN_SIGNUPS); existing accounts keep working.
  const PERSONAS = [
    { role: 'customer', kind: 'driver', t: 'pDriver', s: 'pDriverS', i: 'truck', side: 'driver' },
    { role: 'customer', kind: 'fleet', t: 'pFleet', s: 'pFleetS', i: 'truck', side: 'driver', off: true },
    { role: 'mechanic', kind: 'independent', t: 'pMech', s: 'pMechS', i: 'wrench', side: 'partner' },
    { role: 'mechanic', kind: 'garage', t: 'pGarage', s: 'pGarageS', i: 'garage', side: 'partner' },
    { role: 'shop', kind: 'shop', t: 'pShop', s: 'pShopS', i: 'box', side: 'partner' },
    { role: 'rider', kind: 'rider', t: 'pRider', s: 'pRiderS', i: 'pickup', side: 'partner', off: true },
  ];
  const isPartnerRole = (r) => !!r && r !== 'customer';

  function loginForm(box, { wantRole, onDone, partner, say, sub, emergency }) {
    const side = partner || isPartnerRole(wantRole) ? 'partner' : 'driver';
    const open = (A.S.cfg && A.S.cfg.signups) || [];
    const choices = PERSONAS.filter((p) => p.side === side && (!p.off || open.includes(p.kind)));
    const invited = PERSONAS.filter((p) => p.side === side && p.off && !open.includes(p.kind)); // say so, with a way to ask
    const sup = A.S.cfg && A.S.cfg.support;
    // never in an emergency sign-in: a stranded driver calling for help is not shown a fleet sign-up note
    const inviteNote = () => (invited.length && !emergency ? `<p class="muted small invite-note">${esc(tt(side === 'partner' ? 'inviteRider' : 'inviteFleet'))}${sup && (sup.whatsapp || sup.phone) ? ` <a href="${sup.whatsapp ? `https://wa.me/${esc(sup.whatsapp)}" target="_blank" rel="noopener` : `tel:${esc(sup.phone)}`}">${esc(tt('inviteAsk'))}</a>` : ''}</p>` : '');
    let phone = ''; let existing = false; let timer = null;
    const stopTimer = () => { if (timer) { clearInterval(timer); timer = null; } };
    /** Locks a button while its request is running, so a second tap on a slow network cannot send a second code. */
    const busyBtn = (btn, text) => { const was = btn.textContent; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = text; return () => { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = was; }; };
    const showErr = (f, msg) => { const e = $('.field-err', f); if (e) { e.textContent = msg; e.hidden = !msg; } }; // shown next to the field only (a toast too said it twice)
    /** The name's own error: right under the name field, which gets the focus and is marked invalid (not under the role cards). */
    const nameErr = (f, msg) => {
      const inp = f.name; const lbl = inp.closest('label') || inp;
      let e = $('#nameErr', f);
      if (!e) { e = el('<p class="field-err" id="nameErr" role="alert"></p>'); lbl.insertAdjacentElement('afterend', e); }
      e.textContent = msg; inp.setAttribute('aria-invalid', 'true'); inp.setAttribute('aria-describedby', 'nameErr'); inp.focus();
      inp.addEventListener('input', () => { e.remove(); inp.removeAttribute('aria-invalid'); inp.removeAttribute('aria-describedby'); }, { once: true });
    };
    const step1 = (notice) => {
      stopTimer();
      if (sub) sub.hidden = false; // "enter your mobile number" is for this step only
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
      if (sub) sub.hidden = true; // the code is sent: the number line above says so
      // Only preselect what the person asked for. If that is not on offer (rider sign-up is off), make them choose, never guess.
      const pick = choices.find((p) => p.role === wantRole) || (choices.length === 1 ? choices[0] : null);
      box.innerHTML = `<form class="form" id="lf2" novalidate>
        <p class="muted small lf-sent">${esc(phone)}${sent.via ? ' · ' + esc(tt(sent.via === 'whatsapp' ? 'sentWa' : 'sentSms')) : ''} <button class="link-btn" id="chNum" type="button">${esc(tt('changeNumber'))}</button></p>
        <label class="field"><span>${esc(tt('code'))}</span><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label>
        ${existing ? '' : `<label class="field"><span>${esc(tt(side === 'driver' ? 'yourNameOpt' : 'yourName'))}</span><input name="name" maxlength="60" ${side === 'driver' ? '' : 'minlength="2" required'} autocomplete="name"></label>
        ${choices.length > 1 ? `<fieldset class="persona-pick"><legend>${esc(tt(side === 'partner' ? 'whatBusiness' : 'whoAreYou'))}</legend>
          ${choices.map((p, i) => `<label class="persona-opt"><input type="radio" name="persona" value="${i}" required ${p === pick ? 'checked' : ''}><span class="po-ic">${ic(p.i, 22)}</span><span><b>${esc(tt(p.t))}</b><small>${esc(tt(p.s))}</small></span><span class="po-tick" aria-hidden="true">${ic('check', 14)}</span></label>`).join('')}
        </fieldset>` : ''}`}
        <p class="field-err" role="alert" hidden></p>
        <button class="btn" type="submit">${esc(tt('verify'))}</button>${existing ? '' : inviteNote()}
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
        const nm = f.name ? f.name.value.trim() : '';
        // a driver may skip the name (help comes first); anything typed must be a name, not "000000"
        if (!existing && f.name && (side === 'driver' ? nm && (nm.length < 2 || !/\p{L}/u.test(nm)) : nm.length < 2 || !/\p{L}/u.test(nm))) { nameErr(f, errText({ data: { error: 'name_required' } })); return; }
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
        acctBtnSync();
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
    acctBtnSync();
    return true;
  }

  /** A sheet's close control: an icon with its name in the app language. */
  const sheetX = () => `<button class="sheet-x" type="button" data-x>${ic('close', 18)}<span>${esc(tt('close'))}</span></button>`;
  /** Sign in without leaving the page. `reason` says why the number is needed (shown above the form). */
  function ensureLogin(role, reason, opts) {
    return new Promise(async (resolve) => {
      const ok = (u) => u && (!role || u.role === role || u.role === 'admin' || (role === 'customer' && ['customer', 'mechanic', 'shop'].includes(u.role)));
      if (!P.loaded) await loadMe();
      if (!P.loaded) { toast(tt('netBody')); return resolve(null); } // a dropped network is not "signed out": do not offer a code that costs an SMS
      if (P.user) { if (ok(P.user)) return resolve(P.user); toast(tt('needRole', roleName(role))); return resolve(null); }
      const sheet = el(`<div class="sheet login-sheet"><div class="sheet-back"></div><div class="sheet-panel" aria-labelledby="lsTitle"><div class="sheet-grab"></div><div class="sheet-head"><h2 id="lsTitle">${esc(tt('loginTitle'))}</h2>${sheetX()}</div>${reason ? `<p class="ls-why">${ic('phone', 20)}<span>${esc(reason)}</span></p>` : ''}<p class="muted ls-sub">${esc(tt('loginSub'))}</p><div class="lbox"></div></div></div>`);
      document.body.appendChild(sheet);
      let release = () => {};
      const done = (u) => { if (!sheet.isConnected) return; sheet.remove(); release(); resolve(u && ok(u) ? u : null); };
      $('.sheet-back', sheet).onclick = () => done(null);
      $('[data-x]', sheet).onclick = () => done(null);
      loginForm($('.lbox', sheet), { wantRole: role, onDone: done, sub: $('.ls-sub', sheet), emergency: !!(opts && opts.emergency) });
      const first = $('input[name=phone]', sheet); if (first) first.setAttribute('autofocus', '');
      release = A.ui.modal($('.sheet-panel', sheet), () => done(null));
    });
  }

  /** Navigate, re-rendering even when the address is already the target. */
  const go = (h) => { if (location.hash === h) handle(h); else location.hash = h; };
  const homeOf = (u) => ({ customer: '#/me', mechanic: '#/work', shop: '#/shop', rider: '#/deliveries', admin: '#/admin', accountant: '#/ledger' }[u.role] || '#/me');

  /** Start a Vehicle check (the voice flow at #voice). Falls back to the older click-the-home-button path if the app is older. */
  function startVoiceOrder() {
    if (typeof A.startDriverFlow === 'function') { A.startDriverFlow(); return; }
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

  /** roles: the roles the page at next is for; someone who signs in with another role goes to their own home. */
  function renderLogin(next, wantRole, partner, roles) {
    const nextFor = (u) => (next && next !== '#/login' && next !== '#/partner' && (!roles || roles.includes(u.role) || u.role === 'admin') ? next : homeOf(u));
    const side = partner || isPartnerRole(wantRole);
    const demo = A.S.cfg && A.S.cfg.demo && Array.isArray(A.S.cfg.demo.personas) ? A.S.cfg.demo.personas : [];
    P.painting = true;
    let root; try { root = page(`<h1>${esc(tt(side ? 'partnerTitle' : 'loginTitle'))}</h1><p class="lede">${esc(tt(side ? 'partnerSub' : 'loginSub'))}</p>
      <div class="card" id="lbox"></div>
      <a class="side-link" href="${side ? '#/login' : '#/partner'}">${esc(tt(side ? 'driverLink' : 'partnerLink'))}</a>
      ${demo.length ? `<section class="card demo-box"><h2>${esc(tt('demoTitle'))}</h2><p class="muted small">${esc(tt('demoSub'))}</p><div class="demo-grid">${demo.map((k) => `<button class="btn ghost" type="button" data-persona="${esc(k)}">${ic(DEMO_IC[k] || 'user', 18)}<span>${esc((tt('demoNames') || {})[k] || k)}</span></button>`).join('')}</div></section>` : ''}`); } finally { P.painting = false; }
    loginForm($('#lbox', root), { wantRole, partner: side, say: true, onDone: (u) => { go(nextFor(u)); resumeSpot(); } });
    $$('[data-persona]', root).forEach((b) => { b.onclick = async () => {
      $$('[data-persona]', root).forEach((x) => { x.disabled = true; });
      const r = await api('/api/auth/demo', { persona: b.dataset.persona });
      if (!r.ok) { $$('[data-persona]', root).forEach((x) => { x.disabled = false; }); toast(errText(r)); return; }
      const u = await loadMe();
      if (!u) { $$('[data-persona]', root).forEach((x) => { x.disabled = false; }); toast(tt('somethingWrong')); return; }
      go(nextFor(u)); resumeSpot();
    }; });
  }
  const DEMO_IC = { customer: 'truck', fleet: 'truck', mechanic: 'wrench', warehouse: 'store', shop: 'store', rider: 'pin', admin: 'user', accountant: 'rupee' };

  /** Page guard: signed in with one of these roles (admin passes everything). */
  async function guard(roles, here) {
    if (!P.loaded) await loadMe();
    if (!P.loaded) {
      page(`<h1>${esc(tt('netTitle'))}</h1><p class="card">${esc(tt('netBody'))}</p><div class="btn-row"><button class="btn" id="netRetry" type="button">${esc(tt('retry'))}</button></div>`);
      $('#netRetry').onclick = (e) => { e.currentTarget.disabled = true; window.dispatchEvent(new Event('hashchange')); };
      return null;
    }
    if (!P.user) { renderLogin(here, roles && roles[0], false, roles); return null; }
    if (roles && !roles.includes(P.user.role) && P.user.role !== 'admin') {
      page(`<h1>${esc(tt('notForYou'))}</h1><p class="lede">${esc(tt('needRole', roles.map(roleName).join(', ')))}</p><div class="btn-row"><button class="btn big" id="toHome" type="button">${esc(tt('goMyHome'))}</button></div><p class="muted small">${esc(tt('oneRole'))} <button class="link-btn" id="toSwitch" type="button">${esc(tt('switchAcct'))}</button></p>`);
      $('#toHome').onclick = () => { location.hash = homeOf(P.user); };
      $('#toSwitch').onclick = async () => { if (!(await signOut())) return; location.hash = ''; renderLogin(here, roles && roles[0], false, roles); };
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
  /** AI checks run on this server (cfg.ai is null when no model is set up): only then are AI plans offered. */
  const aiOn = () => !!(A.S.cfg && A.S.cfg.ai);
  const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  /** A driver who never gave a name gets "Driver 0101" from the server (lib/platform.js): the UI treats that as no name. */
  const autoName = (n) => /^Driver \d{4}$/.test(String(n || '').trim());
  const avatar = (p, size) => `<span class="av av-${esc(p && p.role || 'customer')}${size ? ' av-' + size : ''}${p && autoName(p.name) ? ' av-anon' : ''}" aria-hidden="true">${p && autoName(p.name) ? ic('user', size === 'lg' ? 28 : 18) : esc(initials(p && p.name))}</span>`;
  const skeleton = (n) => `<div class="stack">${[...Array(n || 3)].map(() => '<div class="skel"></div>').join('')}</div>`;
  const kpi = (label, value, sub, cls) => `<div class="kpi ${cls || ''}"><small>${esc(label)}</small><b>${value}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
  // deleting the account sits in its own section, set apart from signing out
  const delZone = () => `<section class="danger-zone" aria-labelledby="delZoneH"><h3 id="delZoneH">${esc(tt('delZoneT'))}</h3><p class="muted small">${esc(tt('delZoneB'))}</p><button class="link-btn danger" id="delAcct" type="button">${esc(tt('deleteAccount'))}</button></section>`;
  /** Short money for tiles: ₹1.2L / ₹1.2 लाख from a lakh up; below that the full amount (₹41,300), so tiles never mix ₹2.04L with ₹8.8k. */
  const compact = (n) => { const hi = A.S.lang === 'hi'; return n >= 100000 ? '₹' + (n / 100000).toFixed(n >= 1000000 ? 1 : 2).replace(/\.0+$/, '') + (hi ? ' लाख' : 'L') : money(n); }; // below a lakh: the full amount, ₹41,300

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
  function vectorMap(box, { me, other, trail, otherLabel, meIcon, otherIcon, pins, km, eta }) {
    // No street data without a Maps key, so nothing pretends to be a street map: a plain panel with the two
    // positions to scale, a straight dashed line, the distance and time, and the real Google Maps link.
    const pinPts = (pins || []).filter((p) => p && p.pos);
    const pts = [me, other, ...(trail || []), ...pinPts.map((p) => p.pos)].filter(Boolean);
    box.classList.add('vector');
    if (!pts.length) { box.innerHTML = `<div class="map-empty">${ic('pin', 28)}</div>`; box._b = null; return; }
    const W = 400; const bw = box.clientWidth; const bh = box.clientHeight;
    const H = bw && bh ? Math.max(90, Math.min(320, Math.round((W * bh) / bw))) : 260;
    const markIc = (kind, r) => `<svg x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" viewBox="0 0 24 24" class="vm-ic" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${markPaths(kind)}</svg>`;
    let b = box._b;
    const inFrame = (p) => b && p.lat < b.maxLat - b.sLat * 0.1 && p.lat > b.minLat + b.sLat * 0.1 && p.lng < b.maxLng - b.sLng * 0.1 && p.lng > b.minLng + b.sLng * 0.1;
    const look = [meIcon, otherIcon, otherLabel, A.S.lang].join('|');
    if (!b || b.H !== H || b.look !== look || !pts.every(inFrame)) {
      const lat = pts.map((p) => p.lat); const lng = pts.map((p) => p.lng);
      const span = Math.max(Math.max(...lat) - Math.min(...lat), (Math.max(...lng) - Math.min(...lng)) * 0.93 * (H / W), 0.012 * (H / 260));
      const sLat = span * (H < 200 ? 2.2 : 1.7); const sLng = (sLat * (W / H)) / 0.93;
      const cLat = (Math.max(...lat) + Math.min(...lat)) / 2; const cLng = (Math.max(...lng) + Math.min(...lng)) / 2;
      b = box._b = { minLat: cLat - sLat / 2, maxLat: cLat + sLat / 2, minLng: cLng - sLng / 2, maxLng: cLng + sLng / 2, sLat, sLng, H, look };
      box.innerHTML = `<svg class="vm" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(tt('approxPos'))}">
        <defs><pattern id="vmDots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" class="vm-dotgrid"/></pattern></defs>
        <rect width="${W}" height="${H}" class="vm-land"/><rect width="${W}" height="${H}" fill="url(#vmDots)"/>
        <line class="vm-route" x1="0" y1="0" x2="0" y2="0"/><polyline class="vm-trail" points=""/><g class="vm-pins"></g>
        <g class="vm-me">${meIcon ? `<circle r="20" class="vm-halo"/><circle r="15" class="vm-badge vm-you"/>${markIc(meIcon, 9)}` : '<circle r="18" class="vm-halo"/><circle r="8" class="vm-dot"/>'}</g>
        <g class="vm-other"><circle r="15" class="vm-badge"/>${otherIcon ? markIc(otherIcon, 9) : `<text class="vm-letter" text-anchor="middle" dy="5">${esc(initials(otherLabel) || 'M')}</text>`}</g>
      </svg><span class="vm-note">${esc(tt('approxPos'))}</span><span class="vm-dist" hidden></span><a class="vm-open" target="${gmTarget()}" rel="noopener" hidden>${ic('pin', 14)}<span>${esc(tt('openMaps'))}</span></a>`;
    }
    const xy = (p) => [((p.lng - b.minLng) / b.sLng) * W, ((b.maxLat - p.lat) / b.sLat) * H];
    const svg = $('svg', box);
    const meG = $('.vm-me', svg); const otG = $('.vm-other', svg);
    if (me) { const [x, y] = xy(me); meG.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; meG.style.display = ''; } else meG.style.display = 'none';
    if (other) { const [x, y] = xy(other); otG.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; otG.style.display = ''; } else otG.style.display = 'none';
    $('.vm-pins', svg).innerHTML = pinPts.map((p) => { const [x, y] = xy(p.pos); return `<g class="vm-pin" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><title>${esc(p.label || '')}</title><circle r="12" class="vm-badge vm-pinbg"/>${markIc(PIN_KIND[p.kind] || markKind(null, p.emoji) || 'pin', 7)}</g>`; }).join('');
    const route = $('.vm-route', svg); const dist = $('.vm-dist', box); const open = $('.vm-open', box);
    if (me && other) {
      const [x1, y1] = xy(other); const [x2, y2] = xy(me);
      route.setAttribute('x1', x1.toFixed(1)); route.setAttribute('y1', y1.toFixed(1)); route.setAttribute('x2', x2.toFixed(1)); route.setAttribute('y2', y2.toFixed(1)); route.style.display = '';
      const text = km != null ? (eta ? `${km} ${A.S.lang === 'hi' ? 'किमी' : 'km'} · ${eta} ${tt('min')}` : `${km} ${A.S.lang === 'hi' ? 'किमी' : 'km'}`) : '';
      dist.hidden = !text; dist.textContent = text;
      dist.style.left = `${(((x1 + x2) / 2) / W) * 100}%`; dist.style.top = `${(((y1 + y2) / 2) / H) * 100}%`;
    } else { route.style.display = 'none'; dist.hidden = true; }
    const target = other || (pinPts[0] && pinPts[0].pos);
    if (target) { open.href = gmLink(target); open.hidden = false; } else open.hidden = true;
    $('.vm-trail', svg).setAttribute('points', (trail || []).map((t) => xy(t).map((v) => v.toFixed(1)).join(',')).join(' '));
  }

  // ---------------------------------------------------------- live cards on home ----
  /** The arrival time belongs to a mechanic who is still coming; after arrival it is noise. */
  const liveEta = (j) => (j.eta && ['accepted', 'en_route'].includes(j.status) ? ` · ${j.eta} ${tt('min')}` : '');
  async function homeExtras() {
    if (!P.loaded) await loadMe();
    const u = P.user;
    const stage = $('#stage');
    if (!u || !stage || location.hash.startsWith('#/')) return;
    const [jobs, orders] = await Promise.all([api('/api/jobs/mine'), api('/api/orders/mine')]);
    const liveJob = jobs.ok && jobs.data.find((j) => !['completed', 'cancelled'].includes(j.status));
    const liveOrder = orders.ok && orders.data.find((o) => o.customerId === u.id && ['awaiting_store', 'quoting', 'placed', 'packed', 'out_for_delivery'].includes(o.status));
    if (location.hash.startsWith('#/') || (!liveJob && !liveOrder)) return;
    const card = el(`<div class="live-cards">${liveJob ? `<button class="live-card${liveJob.status === 'billed' ? ' due' : ''}" data-go="#/job/${esc(liveJob.id)}" type="button">${pulse(liveJob)}<div><b>${esc(tt('jobStatus')[liveJob.status])}${esc(liveEta(liveJob))}</b><small>${esc(probText(liveJob))}</small></div>${ic('chev', 20)}</button>` : ''}
      ${liveOrder ? `<button class="live-card order" data-go="#/orders" type="button"><span class="pulse"></span><div><b>${esc(tt('orderStatus')[liveOrder.status])}</b><small>${esc(orderName(liveOrder))}</small></div>${ic('chev', 20)}</button>` : ''}</div>`);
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
    const firstName = autoName(u.name) ? '' : u.kind === 'fleet' ? u.name : u.name.split(' ')[0];
    const root = page(`<div class="greet">${avatar(u, 'lg')}<div><h1>${esc(firstName ? tt('hello', firstName) : tt('helloAnon'))}</h1><p class="muted">${esc(u.kind === 'fleet' ? tt('pFleet') : tt('pDriver'))}${u.rating ? ' · ' + stars(u.rating, u.ratingCount) : ''}</p></div></div>
      <div class="me-primary">
        <button class="me-cta hazard" data-go="#/help" type="button"><span class="me-cta-ic">${ic('hazard', 28)}</span><span><b>${esc(tt('callMech'))}</b><small>${esc(tt('meCallSub'))}</small></span>${ic('chev', 22)}</button>
        <button class="me-cta" data-go="#voice" type="button"><span class="me-cta-ic">${ic('mic', 28)}</span><span><b>${esc(tt('voiceDiag'))}</b><small>${esc(tt('meCheckSub'))}</small></span>${ic('chev', 22)}</button>
      </div>
      <section><h2>${esc(tt('vehicles'))}</h2><div class="veh-row${u.vehicles.length >= 3 ? ' veh-list' : ''}">${u.vehicles.map((v) => `<span class="veh" data-reg="${esc(regKeyC(v.reg))}">${ic('truck', 18)}<b>${esc(v.model)}</b><small>${esc([v.year, v.reg].filter(Boolean).join(' · '))}</small></span>`).join('')}<button class="veh veh-add" id="vehAdd" type="button">${ic('plus', 18)}<b>${esc(tt('addVehicleChip'))}</b></button></div></section>
      <section><h2>${esc(tt('meMore'))}</h2><div class="list me-more">
        <button class="row-card" data-go="#/garages" type="button"><span class="ri">${ic('pin', 18)}</span><div><b>${esc(tt('nearGarages'))}</b><small>${esc(tt('garagesShortS'))}</small></div>${ic('chev', 18)}</button>
        <button class="row-card" data-go="#/rewards" type="button"><span class="ri">${ic('gift', 18)}</span><div><b>${esc(tt('refShort'))}</b><small>${esc(tt('refShortS'))}</small></div>${ic('chev', 18)}</button>
        ${aiOn() ? `<button class="row-card" data-go="#/plans" type="button"><span class="ri">${ic('stetho', 18)}</span><div><b>${esc(tt('plansShort'))}</b><small>${esc(tt('plansShortS'))}</small></div>${ic('chev', 18)}</button>` : ''}
      </div></section>
      <section><h2>${esc(tt('recent'))}</h2><div id="hist">${skeleton(3)}</div></section>
      <details class="card more" id="profileBox"><summary>${esc(tt('profile'))}</summary>
        <form class="form" id="pf"><label class="field"><span>${esc(tt('yourName'))}</span><input name="name" value="${esc(autoName(u.name) ? '' : u.name)}" maxlength="60" autocomplete="name"></label>
        <label class="field"><span>${esc(tt('gstin'))}</span><input name="gstin" value="${esc(u.gstin || '')}" maxlength="15" autocapitalize="characters"></label>
        <label class="field"><span>${esc(tt('upiId'))}</span><input name="upi" value="${esc(u.upi || '')}" maxlength="60" placeholder="name@upi" autocapitalize="none"></label><button class="btn" type="submit">${esc(tt('save'))}</button></form>
        <h3>${esc(tt('vehicles'))}</h3><ul class="plain" id="vlist">${u.vehicles.map((v, i) => `<li><span>${esc(v.model)}${v.year ? ` · ${esc(v.year)}` : ''}${v.reg ? ` · ${esc(v.reg)}` : ''}${v.fuel ? ` · ${esc(((FUELS.find((f) => f[0] === v.fuel) || [])[A.S.lang === 'hi' ? 2 : 1]) || v.fuel)}` : ''}</span><button class="icon-del" data-del="${i}" type="button" aria-label="${esc(tt('vehRemove', v.model))}">${ic('close', 18)}</button></li>`).join('')}</ul>
        ${aiOn() ? `<p class="muted small" id="vHint">${esc(tt('photoHint'))}</p>
        <div class="btn-row"><button class="btn ghost small" id="vPhoto" type="button">${ic('camera', 16)}${esc(tt('photoAdd'))}</button></div>
        <input type="file" id="vFile" accept="image/jpeg,image/png,image/webp" capture="environment" multiple hidden>` : ''}
        <p class="ok-line" id="vMsg" hidden></p>
        <form class="form" id="vf"><div class="row2"><label class="field"><span>${esc(tt('model'))}</span><input name="model" placeholder="Tata Ace" maxlength="40" required></label><label class="field"><span>${esc(tt('reg'))}</span><input name="reg" placeholder="CG04 AB 1234" maxlength="15" autocapitalize="characters"></label></div>
          <div class="row2"><label class="field"><span>${esc(tt('year'))}</span><input name="year" type="number" inputmode="numeric" min="1980" max="2100" placeholder="2020"></label><label class="field"><span>${esc(tt('fuel'))}</span><select name="fuel"><option value="">—</option>${FUELS.map((f) => `<option value="${f[0]}">${esc(A.S.lang === 'hi' ? f[2] : f[1])}</option>`).join('')}</select></label></div>
          <button class="btn small" type="submit">${esc(tt('addVehicle'))}</button></form>
        <div class="btn-row"><button class="btn ghost small" id="logout" type="button">${esc(tt('logout'))}</button></div>${delZone()}
      </details>`);
    $$('[data-go]', root).forEach((b) => { b.onclick = () => { if (b.dataset.go === '#voice') { startVoiceOrder(); } else location.hash = b.dataset.go; }; });
    $('#vehAdd').onclick = () => { const box = $('#profileBox'); box.open = true; const m = $('#vf [name=model]'); m.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => m.focus({ preventScroll: true }), 300); };
    bindProfileForms(u);
    const [jobs, orders] = await Promise.all([api('/api/jobs/mine'), api('/api/orders/mine')]);
    const items = [
      ...(jobs.ok ? jobs.data : []).map((j) => ({ at: j.createdAt, html: `<button class="row-card" data-job="${esc(j.id)}" type="button"><span class="ri">${ic('wrench', 18)}</span><div><b>${esc(probText(j))}</b><small>${esc(j.mechanic ? j.mechanic.name + ' · ' : '')}${esc(ago(j.createdAt))}${j.bill ? ' · ' + money(j.bill.total) : ''}</small></div>${jobChip(j)}</button>` })),
      ...(orders.ok ? orders.data.filter((o) => o.customerId === u.id) : []).map((o) => ({ at: o.createdAt, html: `<button class="row-card" data-go2="#/orders" type="button"><span class="ri">${ic('box', 18)}</span><div><b>${esc(orderName(o))}</b><small>${esc(o.shop ? o.shop.name + ' · ' : '')}${esc(ago(o.createdAt))}${o.total ? ' · ' + money(o.total) : ''}</small></div>${statusChip('orderStatus', o.status)}</button>` })),
    ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 10);
    if (!$('#hist')) return; // the page changed while loading (signed out, moved on)
    // three at first, the rest one tap away
    $('#hist').innerHTML = items.length ? `<div class="list">${items.map((x, i) => (i < 3 ? x.html : x.html.replace('<button class="row-card"', '<button hidden class="row-card"'))).join('')}</div>${items.length > 3 ? `<button class="btn ghost small" type="button" id="histMore">${esc(tt('showMore', items.length - 3))}</button>` : ''}` : `<p class="empty">${ic('truck', 28)}<span>${esc(tt('noActivity'))}</span></p>`;
    const hm = $('#histMore'); if (hm) hm.onclick = () => { $$('#hist [hidden]').forEach((x) => { x.hidden = false; }); hm.remove(); };
    if (!jobs.ok || !orders.ok) loadFail($('#hist'), () => renderMe(), items.length > 0, jobs.ok ? orders : jobs); // a failed load is not "no activity"
    $$('[data-job]', root).forEach((b) => { b.onclick = () => { location.hash = '#/job/' + b.dataset.job; }; });
    $$('[data-go2]', root).forEach((b) => { b.onclick = () => { location.hash = b.dataset.go2; }; });
    const openJobs = (jobs.ok ? jobs.data : []).filter((j) => !['completed', 'cancelled'].includes(j.status));
    // a fleet sees which truck a mechanic is working on, right on the vehicle
    openJobs.filter((j) => j.vehicleReg).forEach((j) => {
      const card = $(`.veh[data-reg="${CSS.escape(regKeyC(j.vehicleReg))}"]`, root);
      if (!card) return;
      const b = el(`<button class="veh veh-busy" type="button">${card.innerHTML}<em class="veh-st">${esc(tt('jobStatus')[j.status] || '')}</em></button>`);
      b.onclick = () => { location.hash = '#/job/' + j.id; };
      card.replaceWith(b);
    });
    const live = openJobs.find((j) => j.status !== 'billed') || openJobs[0];
    if (live) {
      // the open request takes the yellow card's place: one way into the job, not two (a fleet keeps the yellow card for its other vehicles)
      const card = el(`<button class="live-card me-live${live.status === 'billed' ? ' due' : ''}" type="button">${pulse(live)}<div><b>${esc(tt('jobStatus')[live.status])}${esc(liveEta(live))}</b><small>${esc(probText(live))}</small></div>${ic('chev', 20)}</button>`);
      card.onclick = () => { location.hash = '#/job/' + live.id; };
      const hz = $('.me-cta.hazard', root);
      if (hz && u.kind !== 'fleet' && live.status !== 'billed') hz.replaceWith(card); else if (hz) hz.before(card); // a bill to pay does not block a new breakdown
    }
  }

  function bindProfileForms(u, onSaved) {
    const pf = $('#pf');
    if (pf) pf.onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target; const body = {};
      if (f.name.value.trim() || !autoName(u.name)) body.name = f.name.value; // an empty name stays "no name yet"
      if (f.radiusKm) body.radiusKm = parseInt(f.radiusKm.value, 10);
      if (f.gstin) body.gstin = f.gstin.value;
      if (f.upi) body.upi = f.upi.value;
      const r = await api('/api/me', body); toast(r.ok ? tt('saved') : errText(r)); if (r.ok) { P.user = r.data; if (onSaved) onSaved(r.data); }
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
      if (vFile) $('#vPhoto').onclick = () => vFile.click();
      if (vFile) vFile.onchange = async () => {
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
      $$('[data-del]').forEach((b) => { b.onclick = async () => {
        const v = u.vehicles[Number(b.dataset.del)]; if (!v) return;
        if (!(await A.ui.ask({ title: tt('vehDelTitle', v.model), body: tt('vehDelBody'), yes: tt('vehDelYes'), no: tt('keep'), danger: true }))) return;
        const r = await api('/api/me', { vehicles: u.vehicles.filter((x, i) => i !== Number(b.dataset.del)) }); if (r.ok) { P.user = r.data; renderMe(); } else toast(errText(r));
      }; });
    }
    const del = $('#delAcct');
    if (del) del.onclick = async () => {
      if (!(await A.ui.ask({ title: tt('deleteAccount'), body: tt('deleteConfirm'), yes: tt('delYes'), no: tt('keep'), danger: true }))) return;
      const r = await api('/api/me/delete', { confirm: 'DELETE' });
      if (!r.ok) return toast(errText(r));
      Presence.end(); Track.stop(); P.user = null; const dot = $('#acctDot'); if (dot) dot.hidden = true; acctBtnSync();
      toast(tt('deleted')); location.hash = '';
    };
    const lo = $('#logout');
    if (lo) lo.onclick = async () => { if (!(await signOut())) return; location.hash = ''; };
  }
  /** The support line for a driver who is stuck: call and/or WhatsApp when configured (SUPPORT_PHONE / SUPPORT_WHATSAPP);
   *  with neither, a way that still works: nearby garages and shops on a map. */
  const supportBtn = (ghost) => {
    const s = A.S.cfg && A.S.cfg.support; const cls = `btn${ghost ? ' ghost' : ''} big`;
    if (!s) return `<a class="${cls}" href="#/garages">${ic('pin', 20)}<span>${esc(tt('callGarages'))}</span></a>`; // no support line: the garages near you, on a map (the directory has no phone numbers)
    return [s.phone ? `<a class="${cls}" href="tel:${esc(s.phone)}">${ic('phone', 20)}<span>${esc(tt('callSupport'))}</span></a>` : '',
      s.whatsapp ? `<a class="btn ghost big" href="https://wa.me/${esc(s.whatsapp)}" target="_blank" rel="noopener">${ic('chat', 20)}<span>${esc(tt('waSupport'))}</span></a>` : ''].join('');
  };
  /** The live dot pulses only while something is moving (a request out, a mechanic on the way, work going on); a bill waiting for money stays still. */
  const pulse = (j) => `<span class="pulse${['requested', 'accepted', 'en_route', 'arrived', 'working'].includes(j.status) && !j.bill ? '' : ' still'}" aria-hidden="true"></span>`;
  /** A load that failed never looks like "nothing here": an inline retry row. With keep, the last good content stays under it. */
  const loadFail = (box, retry, keep, r) => {
    if (!box) return;
    const old = box.querySelector(':scope > .load-fail'); if (old) old.remove();
    const row = el(`<div class="load-fail" role="alert"><span>${ic('refresh', 18)}${esc(r ? errText(r) : tt('refreshFail'))}</span><button class="btn ghost small" type="button">${esc(tt('retry'))}</button></div>`);
    $('button', row).onclick = () => { row.remove(); retry(); };
    if (keep && box.children.length) box.prepend(row); else box.replaceChildren(row);
    if (r && r.status === 429) setTimeout(() => { if (row.isConnected) { row.remove(); retry(); } }, Math.min(120, r.retryAfter || 8) * 1000); // too many requests: try once more by itself, after Retry-After when the server sends one
  };
  const statusChip = (kind, s) => `<span class="chip-status s-${esc(s)}">${esc((tt(kind)[s]) || s)}</span>`;
  /** A job in a list: its money state wins over the work status when someone still has to confirm or a payment is disputed. */
  const jobChip = (j) => (j.status === 'cancelled' ? statusChip('jobStatus', 'cancelled')
    : j.disputed || j.payState === 'disputed' ? statusChip('payStatus', 'disputed')
      : ['confirming', 'claimed'].includes(j.payState) ? `<span class="chip-status s-recorded">${esc(tt('chipToConfirm'))}</span>`
        : statusChip('jobStatus', j.status));
  /** The job's problem in the reader's language when it is a known symptom's label (the server sends problemI18n). */
  const probText = (j) => (j && j.problemI18n && j.problemI18n[A.S.lang]) || (j && j.problem) || '';
  const jobRow = (j) => `<button class="row-card" data-job="${esc(j.id)}" type="button"><span class="ri">${ic('wrench', 18)}</span><div><b>${esc(j.problem)}</b><small>${esc(j.id)} · ${esc(ago(j.createdAt))}</small></div>${statusChip('jobStatus', j.status)}</button>`;

  // ------------------------------------------------------------ call a mechanic ----
  // The half-filled request survives a reload in this tab (a call to 112 can reload the page): problem, vehicle, estimate, place.
  const HELP_KEY = 'gm_help';
  const keepHelpDraft = (h) => { try { if (h) sessionStorage.setItem(HELP_KEY, JSON.stringify({ ...h, at: Date.now() })); else sessionStorage.removeItem(HELP_KEY); } catch (e) { /* storage full or blocked */ } };
  const loadHelpDraft = () => {
    try { const s = JSON.parse(sessionStorage.getItem(HELP_KEY) || 'null'); return s && Date.now() - s.at < 6 * 3600000 ? s : null; } catch (e) { return null; }
  };
  async function renderHelp() {
    // Anyone may open this: the map and the form come first; the number is asked for only on "Call a mechanic".
    if (!P.loaded) await loadMe();
    let u = null;
    if (!P.loaded || P.user) { u = await guard(['customer', 'mechanic', 'shop'], '#/help'); if (!u) return; }
    // A request being dispatched or worked on is the one to follow (a driver has one, a fleet one per vehicle). A finished visit
    // with its bill still unpaid does not block a new breakdown: it shows as a "due — pay" row above the form.
    let openJobs = []; let unpaid = []; let mineR = null;
    const sortMine = (r) => {
      const own = r.ok ? r.data.filter((j) => j.you === 'customer') : [];
      openJobs = own.filter((j) => ['requested', 'accepted', 'en_route', 'arrived', 'working'].includes(j.status));
      unpaid = own.filter((j) => j.status === 'billed' && j.due > 0 && !j.disputed);
    };
    if (u) {
      mineR = await api('/api/jobs/mine'); sortMine(mineR);
      if (openJobs.length && u.kind !== 'fleet') { location.hash = '#/job/' + openJobs[0].id; return; }
    }
    if (P.page !== '#/help') return;
    const h = { ...(loadHelpDraft() || P.pendingHelp || {}) };
    const myVeh = (u && u.vehicles) || [];
    const fleet = !!(u && u.kind === 'fleet');
    // a vehicle is known by its plate (letters and digits only); a fleet vehicle with an open request links to it instead
    const plate = (r) => String(r || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const busyJob = (v) => (fleet && v.reg ? openJobs.find((j) => plate(j.vehicleReg) === plate(v.reg)) : null);
    // Registered vehicles are a list to tap (model and plate); otherwise the six commonest on the road as chips, "Other" to type.
    const VEH_ICON = { t407: 'truck', eicher: 'truck' };
    const COMMON_VEH = ['ace', 'bolero', 'dost', 't407', 'eicher', 'jeeto'].map((id) => ((A.S.cfg && A.S.cfg.vehicles) || []).find((v) => v.id === id)).filter(Boolean).map((v) => ({ ...v, icon: VEH_ICON[v.id] || 'pickup' }));
    const vehField = myVeh.length
      ? `<fieldset class="veh-pick" id="vehPick"><legend>${esc(tt('vehicle'))}</legend>
          ${myVeh.map((v, i) => { const bj = busyJob(v); const name = [v.model, v.year].filter(Boolean).join(' ');
            return bj ? `<a class="veh-opt busy" href="#/job/${esc(bj.id)}"><span class="vo-ic">${ic('truck', 20)}</span><span class="vo-t"><b>${esc(name)}</b><small>${esc(v.reg || '')}</small></span><span class="vo-busy">${esc(tt('vehBusy'))}</span></a>`
              : `<label class="veh-opt"><input type="radio" name="vehIdx" value="${i}"><span class="vo-ic">${ic('truck', 20)}</span><span class="vo-t"><b>${esc(name)}</b><small>${esc(v.reg || '')}</small></span></label>`; }).join('')}
          <label class="veh-opt"><input type="radio" name="vehIdx" value="other"><span class="vo-ic">${ic('plus', 20)}</span><span class="vo-t"><b>${esc(tt('otherVehicle'))}</b></span></label>
          <input name="vehicle" maxlength="60" placeholder="${esc(tt('model'))}" aria-label="${esc(tt('otherVehicle'))}" hidden>
          <p class="field-err" id="vehErr" role="alert" hidden></p><p class="muted small" id="vehNote" hidden></p></fieldset>`
      : `<fieldset class="veh-chips" id="vehChips"><legend>${esc(tt('vehicle'))}</legend><div class="sym-chips" role="group" aria-label="${esc(tt('vehicle'))}">${COMMON_VEH.map((v) => `<button type="button" class="chip" data-veh="${esc(v.name)}" aria-pressed="false"><span class="chip-ic">${ic(v.icon, 20)}</span>${esc(A.S.lang === 'hi' && v.hi ? v.hi : v.name)}</button>`).join('')}<button type="button" class="chip" data-veh="" aria-pressed="false"><span class="chip-ic">${ic('plus', 20)}</span>${esc(tt('vehOther'))}</button></div>
          <input name="vehicle" maxlength="60" list="vlist2" placeholder="${esc(tt('model'))}" aria-label="${esc(tt('otherVehicle'))}" value="${esc(h.vehicle || '')}" hidden><datalist id="vlist2">${A.S.cfg.vehicles.map((v) => `<option value="${esc(v.name)}">`).join('')}</datalist></fieldset>`;
    const CHIP_ICON = { clutch: 'clutchPlate', gearbox: 'gearshift', puncture: 'flatTyre', brake: 'brakeDisc' }; // as ui.js: each problem its own picture
    const allChips = ((A.S.cfg && A.S.cfg.symptomChips) || []).map((c) => ({ ...c, icon: CHIP_ICON[c.id] || c.icon }));
    const TOP_CHIPS = ['start', 'puncture', 'brake', 'overheat', 'clutch', 'gearbox']; // the commonest roadside breakdowns; the rest fold behind "More"
    const chips = [...TOP_CHIPS.map((id) => allChips.find((c) => c.id === id)).filter(Boolean), ...allChips.filter((c) => !TOP_CHIPS.includes(c.id))];
    const nTop = 6;
    const canSpeak = !!(A.Voice && A.Voice.supported);
    // the range runs from the cheapest likely cause to the dearest, named, with where the prices come from
    const estHtml = (e) => `${esc(tt('estimate'))}: <b>${money(e.min)} – ${money(e.max)}</b>${e.lo ? `<small class="est-src">${esc(e.lo === e.hi ? e.lo : tt('estSpan', e.lo, money(e.min), e.hi, money(e.max)))} · ${esc(tt(e.list ? 'estSrcList' : 'estSrcRules'))}</small>` : ''}`;
    const rangeOf = (d) => {
      const priced = (d.causes || []).filter((c) => c && c.cost && c.cost.max > 0);
      if (!priced.length) return { min: d.cost.min, max: d.cost.max };
      const lo = priced.reduce((a, c) => (c.cost.min < a.cost.min ? c : a));
      const hi = priced.reduce((a, c) => (c.cost.max > a.cost.max ? c : a));
      return { min: lo.cost.min, max: hi.cost.max, lo: A.pick(lo), hi: A.pick(hi), list: priced.some((c) => ['list', 'mixed'].includes(c.cost.priceSource)) };
    };
    const dueRows = () => unpaid.map((j) => `<a class="due-row" href="#/job/${esc(j.id)}"><span class="ri">${ic('rupee', 18)}</span><span class="dr-t"><b>${esc(tt('dueRow', money(j.due)))}</b><small>${esc([j.id, probText(j)].filter(Boolean).join(' · '))}</small></span><span class="dr-pay">${esc(tt('dueRowPay'))}</span></a>`).join('');
    const root = page(`<div class="track help-track" data-map="${u ? 'compact' : 'none'}"><div class="map-box tall" id="hMap" aria-hidden="true"></div>
      <div class="sheet-card">
        <a class="sos-strip" href="tel:112" aria-label="${esc(tt('sosAria'))}">${ic('phone', 18)}<span>${esc(tt('sosStrip'))}</span></a>
        <h1>${esc(tt('helpTitle'))}</h1>
        <div class="loc-line" id="locLine" role="status"><span class="pulse"></span><span>${esc(tt('findingLoc'))}</span></div>
        <div id="nearList">${u ? skeleton(1) : `<p class="muted small">${esc(tt('anonNear'))}</p>`}</div>
        <div id="dueBox">${dueRows()}</div>
        <form class="form" id="hf" novalidate>
          <fieldset class="prob-set"><legend>${esc(tt('helpProblem'))}</legend>
            ${canSpeak ? `<button class="btn big say-btn" type="button" id="sayBtn" aria-pressed="false">${ic('mic', 26)}<span>${esc(tt('speakProblem'))}</span></button>` : ''}
            <div class="sym-chips" role="group" aria-label="${esc(tt('commonProblems'))}"><button type="button" class="chip chip-fire" data-fire aria-pressed="false"><span class="chip-ic">${ic('smoke', 20)}</span>${esc(tt('chipFire'))}</button>${chips.map((c, i) => `<button type="button" class="chip" data-chip="${i}" aria-pressed="false"${i >= nTop ? ' hidden' : ''}><span class="chip-ic">${ic(c.icon, 20)}</span>${esc(A.pick(c))}</button>`).join('')}${chips.length > nTop ? `<button type="button" class="chip chip-more" data-more aria-expanded="false"><span class="chip-ic">${ic('dots', 20)}</span>${esc(tt('chipsMore'))}</button>` : ''}</div>
            <label class="field"><span class="sr-only">${esc(tt('problem'))}</span><textarea name="problem" maxlength="300" rows="2" placeholder="${esc(tt('problemPh'))}">${esc(h.problem || '')}</textarea></label>
          </fieldset>
          ${vehField}
          <div class="where-box" id="whereBox" hidden>
            <label class="field"><span>${esc(tt('whereLabel'))}</span><input name="landmark" maxlength="120" autocomplete="off" placeholder="${esc(tt('wherePh'))}" value="${esc(h.landmark || '')}"></label>
            ${canSpeak ? `<button class="btn ghost where-mic" type="button" id="whereMic" aria-pressed="false">${ic('mic', 20)}<span>${esc(tt('sayWhere'))}</span></button>` : ''}
            <p class="muted small">${esc(tt('whereNote'))}</p>
          </div>
          <p class="est-line" id="estLine" ${h.estimate ? '' : 'hidden'}>${h.estimate ? estHtml(h.estimate) : ''}</p>
          <p class="muted small">${esc(tt('shareConsent'))}</p>
          <div class="cta-bar"><p class="cta-for" id="ctaFor" hidden></p><button class="btn big hazard" type="submit" id="reqBtn" disabled>${ic('hazard', 22)}<span>${esc(tt('request'))}</span></button></div>
        </form>
        <div class="stack where-help" id="whereHelp" hidden>${supportBtn(true)}</div>
      </div></div>`);
    const f = $('#hf', root);
    // a failed look at your requests is not "none": say so and try again (an open one then opens, an unpaid bill shows)
    if (mineR && !mineR.ok && mineR.status !== 401) {
      const retryMine = async () => {
        const r = await api('/api/jobs/mine');
        if (P.page !== '#/help') return;
        if (!r.ok) { loadFail($('#dueBox'), retryMine, false, r.status === 429 ? r : { data: { error: 'mine_unloaded' } }); return; }
        sortMine(r);
        if (openJobs.length && !fleet) { location.hash = '#/job/' + openJobs[0].id; return; }
        if (openJobs.length) { renderHelp(); return; } // a fleet: the vehicle list marks the ones with a mechanic coming
        $('#dueBox').innerHTML = dueRows();
      };
      loadFail($('#dueBox'), retryMine, false, mineR.status === 429 ? mineR : { data: { error: 'mine_unloaded' } });
    }
    // the chosen registered vehicle (index), "other" (typed), or nothing yet
    const vehChoice = () => { const r = $('input[name=vehIdx]:checked', f); return r ? r.value : null; };
    const vehSel = () => { const c = vehChoice(); return c != null && c !== 'other' ? myVeh[Number(c)] : null; };
    const vehNow = () => { if (!myVeh.length) return f.vehicle.value; const v = vehSel(); return v ? vehLabel(v) : vehChoice() === 'other' ? f.vehicle.value : ''; };
    let noLoc = false; // no GPS fix: the driver says where they are instead
    const lmk = () => $('#whereBox input[name=landmark]');
    const syncCall = () => {
      const label = vehNow().trim();
      const sel = vehSel();
      keepHelpDraft({ problem: f.problem.value, vehicle: label, vehicleReg: (sel && sel.reg) || h.vehicleReg || undefined, symptomId: h.symptomId || undefined, light: h.light || undefined,
        estimate: h.estimate || undefined, landmark: lmk().value, stopShownFor: h.stopShownFor || undefined, source: h.source || undefined });
      const where = lmk().value.trim().length >= 3;
      const rb = $('#reqBtn'); rb.disabled = noLoc ? !where : !P.lastLoc;
      if (rb.disabled) rb.setAttribute('aria-describedby', 'locLine'); else rb.removeAttribute('aria-describedby'); // why it is off: the location line
      // the sticky bar says what the call is for and its estimate ("For: Tata Ace · about ₹300 – ₹5,800"; "Tata Ace" reads "टाटा ऐस" in Hindi),
      // or, while the button is off for want of a place, what is missing (a tap takes you to the place field)
      const cf = $('#ctaFor');
      if (noLoc && rb.disabled) { cf.hidden = false; cf.innerHTML = `<button type="button" class="cta-where" data-where>${ic('pin', 18)}<span>${esc(tt('ctaWhere'))}</span></button>`; return; }
      const est = h.estimate && h.estKey === estKeyNow() ? tt('ctaEst', money(h.estimate.min), money(h.estimate.max)) : '';
      const text = [label ? tt('callFor', A.vName ? A.vName(label) : label) : '', est].filter(Boolean).join(' · ');
      cf.hidden = !text; cf.textContent = text;
    };
    // A chip, a spoken sentence or typed words give an estimate (and the symptom) to carry into the job and the bill.
    // An estimate belongs to the words and the vehicle it was made for: any change drops it, and a stale one is never sent.
    let estSeq = 0;
    const estKeyNow = () => `${f.problem.value.trim().toLowerCase()}|${String(vehNow() || '').trim().toLowerCase()}`;
    const dropEstimate = () => { h.estimate = null; h.estKey = null; const e = $('#estLine'); if (e) { e.hidden = true; e.innerHTML = ''; } syncCall(); };
    const estimateFor = async (text) => {
      const n = ++estSeq; const key = estKeyNow();
      if (!text || text.trim().length < 3) { dropEstimate(); return; }
      const r = await api('/api/diagnose', { text, vehicleText: vehNow(), state: A.S.state });
      if (n !== estSeq || P.page !== '#/help' || key !== estKeyNow()) return; // the words or the vehicle changed meanwhile
      if (!r.ok || !r.data) { dropEstimate(); return; }
      if (r.data.symptom) h.symptomId = r.data.symptom.id;
      if (r.data.light) h.light = r.data.light;
      // one rule for every way in (typed, chip, spoken, polished): a stop-class problem shows what to do now and 112, never a price;
      // once per symptom, so more typing after closing it does not bring it back
      if (r.data.status === 'danger') {
        dropEstimate();
        const sid = (r.data.symptom && r.data.symptom.id) || 'danger';
        if (h.stopShownFor !== sid) { h.stopShownFor = sid; P.pendingHelp = { ...(P.pendingHelp || {}), stopShownFor: sid }; stopBoard(r.data, text); } // kept in the draft: a redraw does not show it again
        return r.data;
      }
      if (!r.data.cost) { dropEstimate(); return r.data; } // nothing to show beats an old figure
      const rg = rangeOf(r.data);
      h.estimate = { min: rg.min, max: rg.max }; h.estKey = key; // the job carries the plain range: cheapest cause's low to dearest cause's high
      const e = $('#estLine'); if (e) { e.hidden = false; e.innerHTML = estHtml(rg); }
      syncCall(); // the figure also sits in the sticky bar, where it is never hidden under it
      return r.data;
    };
    // A stop-class problem (smoke, fire, brakes gone) gets the STOP board of the voice check first: what to do now, 112 / 101.
    // Its button closes it and the request carries on from the form.
    const stopBoard = (d, text) => {
      const EM = window.GMEmergency;
      if (!EM || $('.stop-sheet')) return;
      const e = d.emergency || EM.plan({ symptomId: d.symptom && d.symptom.id, text, vehicle: vehNow() });
      const wrap = el(`<div class="sheet stop-sheet"><div class="sheet-back"></div><div class="sheet-panel" role="dialog" aria-modal="true"><div class="stop-head"><button class="sheet-x" type="button" data-stop-close>${ic('close', 18)}<span>${esc(tt('closeStop'))}</span></button></div><section class="board board-red danger-screen">${EM.html(e, d, { lang: A.S.lang, esc, icon: ic, sign: A.signSvg, money, vName: A.vName, help: true })}</section></div></div>`);
      const head = $('.board-verdict', wrap); if (head) { head.id = 'stopT'; $('.sheet-panel', wrap).setAttribute('aria-labelledby', 'stopT'); }
      document.body.appendChild(wrap);
      let release = () => {};
      const close = () => { if (!wrap.isConnected) return; wrap.remove(); release(); if (A.Voice && A.Voice.stopSpeak) A.Voice.stopSpeak(); };
      release = A.ui.modal($('.sheet-panel', wrap), close);
      $('.sheet-back', wrap).onclick = close;
      $('[data-stop-close]', wrap).onclick = close; // back to the form
      $('[data-help]', wrap).onclick = () => {
        close();
        const go = $('#reqBtn'); if (!go || !go.isConnected) return;
        // the field that needs the driver next is brought into view itself (not the button): focus never lands off screen
        const next = !go.disabled ? go : !$('#whereBox').hidden ? lmk() : $('input[name=vehIdx]', f);
        if (!next) return;
        (next.closest('label, fieldset') || next).scrollIntoView({ block: 'center' });
        next.focus({ preventScroll: true });
      };
      const said = (e.steps[A.S.lang === 'en' ? 'en' : 'hi'] || []).join(' ');
      try { if (said && A.Voice && A.Voice.speak) A.Voice.speak(said, A.S.lang); } catch (x) { /* no voice on this phone */ }
    };
    if (h.estimate) h.estKey = estKeyNow(); // one carried in from the voice check belongs to what it filled in
    let typeT = 0;
    f.problem.addEventListener('input', () => {
      $$('[data-chip], [data-fire]', f).forEach((b) => b.setAttribute('aria-pressed', 'false'));
      h.symptomId = null; h.light = null; dropEstimate();
      clearTimeout(typeT); typeT = setTimeout(() => estimateFor(f.problem.value), 700);
    });
    // a different vehicle means a different price
    const onVeh = () => { syncCall(); dropEstimate(); clearTimeout(typeT); typeT = setTimeout(() => estimateFor(f.problem.value), 400); };
    f.addEventListener('change', (e) => {
      if (e.target.name === 'vehIdx') { f.vehicle.hidden = e.target.value !== 'other'; if (e.target.value === 'other') f.vehicle.focus(); const er = $('#vehErr'); if (er) er.hidden = true; }
      if (e.target.name === 'vehIdx' || e.target.name === 'vehicle') onVeh();
    });
    if (f.vehicle) f.vehicle.addEventListener('input', onVeh);
    const vChips = $$('[data-veh]', f);
    const pressVeh = (b) => vChips.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    vChips.forEach((b) => {
      b.onclick = () => {
        const other = !b.dataset.veh; pressVeh(b);
        f.vehicle.hidden = !other; f.vehicle.value = other ? '' : b.dataset.veh;
        if (other) f.vehicle.focus();
        onVeh();
      };
    });
    if (vChips.length && h.vehicle) { // a vehicle handed over (the voice check): its chip with the words kept, else "Other" with them
      const dv = window.GM && window.GM.detectVehicle ? window.GM.detectVehicle(h.vehicle) : null;
      const b = vChips.find((x) => x.dataset.veh && dv && x.dataset.veh === dv.name) || vChips.find((x) => !x.dataset.veh);
      pressVeh(b); f.vehicle.hidden = !!b.dataset.veh;
    }
    lmk().addEventListener('input', syncCall);
    // the sticky bar, while the button is off for want of a place: a tap goes to the place field
    const toWhere = () => { const i = lmk(); i.scrollIntoView({ block: 'center', behavior: 'smooth' }); i.focus({ preventScroll: true }); };
    $('.cta-bar', f).addEventListener('click', (e) => { if (noLoc && $('#reqBtn').disabled && (e.target.closest('[data-where]') || e.target === e.currentTarget)) toWhere(); });
    // say the place: the same recogniser as "say the problem", into the place field
    const whereMic = $('#whereMic', f);
    if (whereMic) {
      whereMic.onclick = async () => {
        if (whereMic.classList.contains('listening')) { if (A.Voice.finish) A.Voice.finish(); return; }
        if (A.Voice.stopSpeak) A.Voice.stopSpeak();
        whereMic.classList.add('listening'); whereMic.setAttribute('aria-pressed', 'true'); $('span', whereMic).textContent = tt('listeningTap');
        let r; try { r = await A.Voice.listen(A.S.lang); } catch (e) { r = { error: 'fail' }; }
        if (!whereMic.isConnected) return;
        whereMic.classList.remove('listening'); whereMic.setAttribute('aria-pressed', 'false'); $('span', whereMic).textContent = tt('sayWhere');
        if (r && r.text) { const i = lmk(); i.value = ((i.value.trim() ? i.value.trim() + ' ' : '') + r.text).slice(0, 120); syncCall(); }
        else toast(tt(r && (r.error === 'not-allowed' || r.error === 'service-not-allowed') ? 'micDenied' : 'micNoSpeech'));
      };
    }
    $$('[data-chip]', f).forEach((b) => {
      b.onclick = () => {
        const c = chips[Number(b.dataset.chip)];
        $$('[data-chip], [data-fire]', f).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        f.problem.value = A.pick(c);
        h.symptomId = c.id; dropEstimate();
        estimateFor(c.text);
      };
    });
    const fireB = $('[data-fire]', f);
    fireB.onclick = async () => {
      $$('[data-chip], [data-fire]', f).forEach((x) => x.setAttribute('aria-pressed', String(x === fireB)));
      f.problem.value = tt('fireProblem'); dropEstimate(); estSeq++;
      h.symptomId = 'fire'; h.light = 'red';
      const text = 'gaadi se dhuan aur aag nikal rahi hai';
      const r = await api('/api/diagnose', { text, vehicleText: vehNow(), state: A.S.state });
      if (!fireB.isConnected) return;
      const d = r.ok && r.data && r.data.status === 'danger' ? r.data : { status: 'danger', symptom: null, causes: [] };
      if (d.symptom) h.symptomId = d.symptom.id;
      stopBoard(d, text);
    };
    const moreB = $('[data-more]', f);
    if (moreB) moreB.onclick = () => { const rest = $$('[data-chip][hidden]', f); rest.forEach((x) => { x.hidden = false; }); moreB.remove(); if (rest[0]) rest[0].focus(); };
    const sayBtn = $('#sayBtn', f);
    if (sayBtn) {
      sayBtn.onclick = async () => {
        if (sayBtn.classList.contains('listening')) { if (A.Voice.finish) A.Voice.finish(); return; } // tap again: done speaking
        if (A.Voice.stopSpeak) A.Voice.stopSpeak();
        sayBtn.classList.add('listening'); sayBtn.setAttribute('aria-pressed', 'true'); $('span', sayBtn).textContent = tt('listeningTap');
        let r; try { r = await A.Voice.listen(A.S.lang); } catch (e) { r = { error: 'fail' }; }
        if (!sayBtn.isConnected) return;
        sayBtn.classList.remove('listening'); sayBtn.setAttribute('aria-pressed', 'false'); $('span', sayBtn).textContent = tt('speakProblem');
        if (r && r.text) {
          const ta = f.problem; ta.value = ((ta.value.trim() ? ta.value.trim() + ' ' : '') + r.text).slice(0, 300);
          $$('[data-chip], [data-fire]', f).forEach((x) => x.setAttribute('aria-pressed', 'false'));
          const d = await estimateFor(ta.value);
          if (d && d.status === 'danger' && sayBtn.isConnected) { stopBoard(d, ta.value); return; } // "brakes gone", "smoke": what to do now comes first
          // the spoken words are cleaned into one clear line for the mechanic (facts kept); any failure keeps them as said
          if (!P.user || !sayBtn.isConnected) return;
          const said = ta.value; const lbl = $('span', sayBtn); lbl.textContent = tt('polishing');
          const p = await api('/api/polish-problem', { text: r.text, lang: A.S.lang });
          if (sayBtn.isConnected) lbl.textContent = tt('speakProblem');
          if (p.ok && p.data && p.data.polished && typeof p.data.text === 'string' && ta.value === said && said.endsWith(r.text)) {
            ta.value = (said.slice(0, said.length - r.text.length) + p.data.text.trim()).slice(0, 300);
            estimateFor(ta.value);
          }
        } else toast(tt(r && (r.error === 'not-allowed' || r.error === 'service-not-allowed') ? 'micDenied' : 'micNoSpeech'));
      };
    }
    // Location gates the submit (the server requires it), so a failure must offer a retry
    // instead of leaving a permanently disabled button with no way out.
    async function initLoc(again) {
      const l = await getLoc(true); // the line under the heading says what went wrong
      if (P.page !== '#/help') return;
      if (!l) {
        // never a dead end: say why (blocked vs no fix), offer a retry, and let the driver say where they are
        noLoc = true;
        // one short line; the browser/phone settings steps only for someone who asks how (open after a retry that failed again)
        const denied = P.locErr === 'denied';
        $('#locLine').innerHTML = `${ic('pin', 18)}<span>${again && denied ? `<b>${esc(tt('locStillOff'))}</b> ` : ''}${esc(tt(denied ? 'locOff' : 'locNoFix'))}</span>${denied ? `<details class="loc-how"${again ? ' open' : ''}><summary>${esc(tt('locHow'))}</summary><p>${esc(tt('locDenied'))}</p></details>` : ''}`;
        const retry = el(`<button class="btn small" type="button">${ic('pin', 16)}${esc(tt('retry'))}</button>`);
        retry.onclick = () => { $('#locLine').innerHTML = `<span class="pulse"></span><span>${esc(tt('locRetrying'))}</span>`; initLoc(true); }; // something visibly happens
        $('#locLine').appendChild(retry);
        const wb = $('#whereBox'); wb.hidden = false; $('#whereHelp').hidden = false; $('#locLine').insertAdjacentElement('afterend', wb); // the way forward comes first
        if (u) $('#nearList').innerHTML = '';
        drawMap($('#hMap'), {});
        syncCall();
        return;
      }
      noLoc = false; $('#whereBox').hidden = true; $('#whereHelp').hidden = true;
      $('#locLine').innerHTML = `${ic('pin', 18)}<span>${esc(tt('locFound', Math.round(l.acc || 0)))}</span>`;
      syncCall();
      if (!u) { drawMap($('#hMap'), { me: l, meIcon: 'truck' }); return; } // signed out: nearby mechanics are not public
      await loadNear(l);
    }
    // who is near: a failed load says so with a retry, never an empty list
    async function loadNear(l) {
      const n = await api(`/api/mechanics/nearby?lat=${l.lat}&lng=${l.lng}`);
      if (P.page !== '#/help') return;
      const nearest = n.ok && n.data.mechanics[0];
      const km1 = (k) => Math.round(k * 10) / 10;
      drawMap($('#hMap'), { me: l, other: nearest ? nearest.approx : null, otherLabel: nearest ? nearest.name : '', km: nearest && km1(nearest.km), eta: nearest && nearest.eta, meIcon: 'truck', otherIcon: 'wrench' });
      if (n.ok) {
        $('#nearList').innerHTML = n.data.count
          ? `<p class="ok-line">${esc(tt('nearby', n.data.count))}</p><div class="mech-strip">${n.data.mechanics.slice(0, 4).map((m) => `<div class="mech-chip">${avatar(m)}<div><b>${esc(m.name.split(' ')[0])}</b><small>${esc(tt('away', km1(m.km), m.eta))}</small>${m.rating ? `<small class="r">${A.STAR}${m.rating}</small>` : ''}</div></div>`).join('')}</div>`
          : `<p class="warn-line">${esc(tt('noneNearby'))}</p><a class="btn ghost" href="#/garages">${ic('pin', 18)}<span>${esc(tt('callGarages'))}</span></a>`; // say so before sending, and offer the garages near here
      } else if (n.status !== 401) loadFail($('#nearList'), () => loadNear(l), false, n.status === 429 ? n : { data: { error: 'near_unloaded' } });
    }
    // The vehicle handed over by the diagnosis or the AI chat is matched to a registered one by its plate, else by its
    // model when only one fits; it is then selected outright. Unknown: "Other vehicle" with the words. Several fit: none, ask.
    if (myVeh.length) {
      const choose = (val) => { const r = $(`input[name=vehIdx][value="${val}"]`, f); if (r) { r.checked = true; f.vehicle.hidden = val !== 'other'; } };
      const said = String(h.vehicle || ''); const low = said.toLowerCase(); const saidPlate = plate(h.vehicleReg || said);
      const words = (m) => String(m || '').toLowerCase().split(/[^a-z0-9\u0900-\u097f]+/).filter((w) => w.length > 1);
      let idx = myVeh.findIndex((v) => v.reg && plate(v.reg) && saidPlate.includes(plate(v.reg)));
      if (idx < 0 && said) { const fit = myVeh.map((v, i) => i).filter((i) => words(myVeh[i].model).length && words(myVeh[i].model).every((w) => low.includes(w))); if (fit.length === 1) idx = fit[0]; else if (!fit.length) idx = -2; }
      if (idx >= 0 && busyJob(myVeh[idx])) {
        const note = $('#vehNote'); note.hidden = false; note.innerHTML = `${esc(tt('vehBusyNote', vehLabel(myVeh[idx])))} <a href="#/job/${esc(busyJob(myVeh[idx]).id)}">${esc(tt('vehBusy'))}</a>`;
      } else if (idx >= 0) choose(idx);
      else if (idx === -2) { choose('other'); f.vehicle.value = said.slice(0, 60); }
      else if (!said && !fleet) { const first = myVeh.findIndex((v) => !busyJob(v)); if (first >= 0) choose(first); } // a driver's own vehicle by default; a fleet picks
    }
    const send = async () => {
      const btn = $('#reqBtn'); const lab = $('span', btn);
      if (!P.user) {
        const who = await ensureLogin('customer', tt('signWhy'), { emergency: h.light === 'red' || !!h.stopShownFor });
        if (!who || P.page !== '#/help') return;
      }
      if (myVeh.length && vehChoice() == null) { const er = $('#vehErr'); er.textContent = errText({ data: { error: 'vehicle_required' } }); er.hidden = false; $('input[name=vehIdx]', f) && $('#vehPick').scrollIntoView({ block: 'center' }); return; }
      const landmark = lmk().value.trim();
      if (noLoc && landmark.length < 3) { toast(tt('whereNeeded')); lmk().focus(); return; }
      const loc = noLoc ? P.lastLoc : (P.lastLoc || (await getLoc()));
      if (!loc && !noLoc) return;
      btn.disabled = true; lab.textContent = tt('calling');
      const problem = f.problem.value.trim() || tt('defaultProblem'); // the problem is optional: location and vehicle are enough to send help
      const fresh = h.estimate && h.estKey === estKeyNow(); // never send an estimate made for other words or another vehicle
      const sel = vehSel();
      const r = await api('/api/jobs', { problem, vehicle: vehNow(), vehicleReg: sel && sel.reg ? sel.reg : undefined, symptomId: h.symptomId, light: h.light, estimate: fresh ? h.estimate : undefined,
        loc: loc || undefined, ...(noLoc ? { approx: true, landmark, state: A.S.state } : {}), source: h.source === 'agent' ? 'agent' : undefined });
      if (r.status === 409 && r.data.jobId) { P.pendingHelp = null; keepHelpDraft(null); location.hash = '#/job/' + r.data.jobId; return; }
      btn.disabled = false; lab.textContent = tt('request');
      if (!r.ok) return toast(errText(r));
      P.pendingHelp = null; keepHelpDraft(null);
      location.hash = '#/job/' + r.data.id;
    };
    f.onsubmit = (e) => { e.preventDefault(); send(); };
    syncCall();
    await initLoc();
    if (f.problem.value.trim() && !h.estimate) estimateFor(f.problem.value);
  }

  // ------------------------------------------------- nearby garages & shops ----
  // Directory browse for customers: approved garages (mechanics) and parts shops with a
  // location near you, on a map and as a list. Mechanic positions stay coarse by design.
  const G_RADII = [15, 30, 50]; // km; the server allows up to 50
  async function renderGarages(radius) {
    const km = G_RADII.includes(radius) ? radius : G_RADII[0];
    if (!P.loaded) await loadMe(); // open to everyone: a stranded driver should not need a code to find a garage
    const root = page(`<div class="page-head">${backBtn()}<h1>${esc(tt('garagesTitle'))}</h1></div>
      <div class="map-box g-map" id="gMap"></div>
      <p class="muted small" id="gNote">${esc(tt('findingLoc'))}</p>
      <div id="gList">${skeleton(2)}</div>
      <div class="g-sticky"><button class="btn big hazard" type="button" data-go="#/help">${ic('hazard', 20)}${esc(tt('callMech'))}</button></div>`);
    $('[data-go]', root).onclick = () => { location.hash = '#/help'; };
    const l = await getLoc();
    if (P.page !== '#/garages') return;
    if (!l) {
      $('#gNote').textContent = tt('geoFail');
      $('#gList').innerHTML = `<div class="btn-row"><button class="btn" id="gRetry" type="button">${ic('refresh', 18)}${esc(tt('retry'))}</button></div>`;
      $('#gRetry').onclick = () => renderGarages(km);
      drawMap($('#gMap'), {});
      return;
    }
    const r = await api(`/api/garages/nearby?lat=${l.lat}&lng=${l.lng}${km !== G_RADII[0] ? `&radius=${km}` : ''}`);
    if (P.page !== '#/garages') return;
    if (!r.ok) { $('#gNote').textContent = errText(r); $('#gList').innerHTML = ''; drawMap($('#gMap'), { me: l }); return; }
    const list = r.data.garages;
    const pins = list.map((g, i) => ({ k: 'pin' + i, pos: g.loc, label: g.name, color: g.type === 'shop' ? '#6d28d9' : '#a04b00', kind: g.type === 'shop' ? 'shop' : 'garage', emoji: g.type === 'shop' ? '🏪' : '🔧' }));
    drawMap($('#gMap'), { me: l, pins });
    $('#gNote').textContent = list.length ? tt('garagesFound', list.length) : tt('noneGarages', km);
    // nothing within reach: say how far was searched, offer a wider search and the support line (when there is one)
    const wider = G_RADII.find((x) => x > km);
    const sup = A.S.cfg && A.S.cfg.support ? supportBtn(true) : '';
    $('#gList').innerHTML = list.length
      ? `<div class="stack">${list.map((g, i) => `<div class="row-card g-row" data-g="${i}"><span class="ri">${ic(g.type === 'shop' ? 'store' : 'wrench', 18)}</span><div><b>${esc(g.name)}</b><small>${esc([tt(g.type === 'shop' ? 'gShop' : 'gGarage'), tt('kmOnly', g.km), g.online ? tt('onlineNow') : ''].filter(Boolean).join(' · '))}${g.rating ? ` · <span class="stars-line">${A.STAR}${g.rating}</span>` : ''}</small>${g.address ? `<small>${esc(g.address)}</small>` : ''}</div>
          <div class="g-acts">${g.phone ? `<a class="icon-act" href="tel:${esc(g.phone)}" aria-label="${esc(tt('callName', g.name))}">${ic('phone', 20)}</a>` : ''}<a class="icon-act garage-map-link" target="${gmTarget()}" rel="noopener" href="${gmLink(g.loc)}" aria-label="${esc(tt('mapName', g.name))}">${ic('pin', 20)}</a></div></div>`).join('')}</div>`
      : (wider || sup ? `<div class="stack g-empty">${wider ? `<button class="btn big" type="button" id="gWider">${ic('route', 20)}<span>${esc(tt('searchFarther', wider))}</span></button>` : ''}${sup}</div>` : '');
    const wb = $('#gWider'); if (wb) wb.onclick = () => renderGarages(wider);
    // Tapping a row centres the map on that garage or shop.
    $$('[data-g]', root).forEach((row) => {
      row.onclick = () => { const box = $('#gMap'); const g = list[Number(row.dataset.g)]; if (box && box._m && g) box._m.panTo(g.loc); };
    });
  }

  // ---------------------------------------------------------------- job page ----
  const JOB_STEPS = ['requested', 'accepted', 'en_route', 'arrived', 'working', 'billed', 'completed'];
  /** How a bill compares with the estimate the driver saw when calling. */
  const estCmp = (est, total) => {
    if (!est || !(est.max > 0) || !(total > 0)) return null;
    if (total > est.max) return { cls: 'over', text: tt('aboveEst', money(total - est.max)) };
    if (total < est.min) return { cls: 'under', text: tt('belowEst', money(est.min - total)) };
    return { cls: 'in', text: tt('withinEst') };
  };
  /** "clutch plate 1850" (or "2 brake pad 650 rupees") -> { label, qty, price }: the trailing amount is the price. */
  function parseBillLine(text) {
    const DEV = '०१२३४५६७८९';
    const s = String(text || '').replace(/[०-९]/g, (d) => String(DEV.indexOf(d))).replace(/(\d),(?=\d)/g, '$1').replace(/₹/g, ' ').trim();
    const toks = s.split(/\s+/).filter(Boolean);
    const G = window.GM;
    const isAmt = (w) => /^\d+(\.\d+)?$/.test(w) || /^(rs\.?|rupees?|rupaye|rupay|रुपये|रुपए|रुपया)$/i.test(w) || !!(G && G.parseAmount && G.parseAmount(w) != null);
    let k = toks.length; while (k > 0 && isAmt(toks[k - 1])) k--;
    const tail = toks.slice(k).join(' ');
    let price = null;
    if (tail) { const g = G && G.parseAmount ? G.parseAmount(tail) : null; const n = tail.match(/\d+/g); price = n ? parseInt(n[n.length - 1], 10) : g != null ? Math.round(g) : null; }
    let label = toks.slice(0, k).join(' '); let qty = 1;
    const q = label.match(/^(\d{1,2})\s*(x|×)?\s+(.+)$/i);
    if (q && +q[1] >= 1 && +q[1] <= 50) { qty = +q[1]; label = q[3]; }
    return { label: label.slice(0, 80), qty, price: price != null && price >= 0 && price <= 200000 ? price : null };
  }
  const firstName = (p) => (p && p.name ? String(p.name).split(' ')[0] : '');

  async function renderJob(id) {
    const u = await guard(null, '#/job/' + id);
    if (!u) return;
    page(skeleton(4));
    const first0 = await api('/api/jobs/' + encodeURIComponent(id));
    let j = first0.data;
    if (!first0.ok && first0.status !== 401 && (!first0.status || first0.status >= 500 || first0.status === 429)) {
      // no network or a server hiccup is not "gone": say so and try again
      const rootF = page(`<div class="page-head">${backBtn()}<h1>${esc(tt('jobs'))}</h1></div><div id="jFail"></div>`);
      loadFail($('#jFail', rootF), () => { if ((location.hash || '').startsWith('#/job/')) renderJob(id); }, false, first0.status === 429 ? first0 : { data: { error: 'job_unloaded' } });
      return rootF;
    }
    if (!first0.ok || !j || j.error) {
      // someone else's job, or gone: say so, and give a way out
      const root0 = page(`<div class="page-head">${backBtn()}<h1>${esc(tt('jobs'))}</h1></div>
        <div class="card stack"><p>${esc(errText(first0))}</p><a class="btn" href="${homeOf(u)}">${esc(tt('goHome'))}</a></div>`);
      return root0;
    }
    const root = page(`<div class="track" id="jTrack" data-map="tall"><div class="map-box tall" id="jMap"></div>
      <div class="sheet-card" id="jSheet">
        <div class="js-top"><div><small class="muted" id="jId"></small><h1 id="jStatus" aria-live="polite"></h1></div><div class="eta" id="jEta"></div></div><div id="jLoad"></div>
        <ol class="steps7" id="jSteps">${JOB_STEPS.map((s) => `<li data-s="${s}"><i></i><span>${esc(tt('step')[s])}</span></li>`).join('')}</ol>
        <div id="jNote"></div><div id="jWait"></div>
        <div id="jPeople"></div><div id="livePillSlot"></div><div id="jActions" class="stack"></div>
      </div></div>
      <div id="jRate"></div><div id="jPay" class="stack"></div>
      <section class="card"><h2 class="h3">${esc(tt('timeline'))}</h2><ol class="tl" id="jTl"></ol><p class="muted small" id="jProb"></p></section>`);
    let pays = []; let credit = null; let lastPayKey = ''; let paySig = ''; let payChoice = null;
    let billEl = null; let editing = false;
    const meIsMech = () => j.you === 'mechanic' || j.you === 'candidate';
    // a payment the mechanic (or staff) recorded that the customer has not confirmed yet
    const awaiting = () => pays.filter((p) => p.status === 'recorded' && p.recordedBy !== (j.customer && j.customer.id) && !(p.disputeUntil && Date.parse(p.disputeUntil) < Date.now()));
    // a direct UPI the customer reported, waiting for the mechanic to say it arrived
    const claims = () => pays.filter((p) => p.status === 'claimed' || (p.status === 'recorded' && p.recordedBy === (j.customer && j.customer.id)));
    const inFlight = () => awaiting().length + claims().length > 0;
    const loadPays = async () => {
      const r = await api('/api/payments');
      if (r.ok) pays = r.data.filter((p) => p.contextType === 'job' && p.contextId === j.id);
      credit = j.you === 'customer' && j.due > 0 ? await creditFor('job', j.id) : null;
    };
    const titleFor = () => {
      const wait = awaiting();
      if (j.disputed && j.status === 'billed') return tt('reviewTitle'); // nothing to pay while staff look at it
      if (['billed', 'completed'].includes(j.status) && wait.length) return meIsMech() ? tt('waitCustConfirm') : tt('waitYourConfirm', money(wait.reduce((a, p) => a + p.amount, 0)));
      if (j.status === 'billed' && (claims().length || j.payState === 'claimed')) return meIsMech() ? tt('mjUpiTitle', firstName(j.customer)) : tt('cjUpiTitle', firstName(j.mechanic));
      if (j.status === 'cancelled' && j.expired) return tt('expiredTitle');
      if (j.you === 'staff') return tt('jobStatus')[j.status] || j.status;
      const fn = (tt(meIsMech() ? 'mjStatus' : 'cjStatus') || {})[j.status];
      return fn ? fn(firstName(meIsMech() ? j.customer : j.mechanic)) : (tt('jobStatus')[j.status] || j.status);
    };
    const tlName = (s) => tt('step')[s] || tt('jobStatus')[s] || { issue: tt('tlIssue'), disputed: tt('tlDisputed'), issue_closed: tt('tlIssueClosed'), reopened: tt('tlReopened') }[s] || s;
    const again = () => { P.pendingHelp = { problem: j.problem, vehicle: j.vehicle, symptomId: j.symptomId, light: j.light, estimate: j.estimate }; keepHelpDraft(P.pendingHelp); location.hash = '#/help'; };

    // the customer while nobody has taken the request: how far it went, how long it has waited, and what else to do
    const waitPanel = () => {
      const box = $('#jWait'); if (!box) return;
      if (j.you === 'customer' && j.status === 'cancelled') {
        const key = 'x|' + j.expired + '|' + !!j.nearest;
        if (box._key === key) return; box._key = key;
        box.innerHTML = `<div class="stack">${j.expired ? `<p class="ask-body">${esc(tt('expiredBody'))}</p>` : ''}
          <button class="btn big" type="button" data-again>${ic('refresh', 20)}<span>${esc(tt('requestAgain'))}</span></button>
          ${j.nearest ? `<a class="btn ghost big" href="tel:+91${esc(j.nearest.phone)}" aria-label="${esc(tt('callName', j.nearest.name))}">${ic('phone', 20)}<span>${esc(j.nearest.km != null ? tt('callNearest', firstName(j.nearest), j.nearest.km) : tt('callName', firstName(j.nearest)))}</span></a>` : supportBtn(true)}</div>`;
        $('[data-again]', box).onclick = again;
        return;
      }
      if (!(j.you === 'customer' && j.status === 'requested')) { box.innerHTML = ''; box._key = ''; return; }
      const waited = Date.now() - Date.parse(j.createdAt);
      const slow = waited >= 180000; const none = !!(j.reach && j.reach.n === 0);
      const key = [slow, none, j.wide, j.reach && j.reach.n, j.nearest && j.nearest.phone].join('|');
      if (box._key !== key) {
        box._key = key;
        box.innerHTML = `<div class="waiting"><span class="radar"></span><div><b>${esc(!j.reach ? tt('waiting') : !j.reach.n ? tt('sentNone') : j.reach.km == null ? tt('sentToArea', j.reach.n) : tt('sentTo', j.reach.n, j.reach.km))}</b><small class="muted"><span data-elapsed></span></small></div></div>
          ${slow || none ? `<div class="slow-help stack">${slow ? `<p class="warn-line">${esc(tt('slowNote'))}</p>` : ''}
            ${j.nearest ? `<a class="btn big" href="tel:+91${esc(j.nearest.phone)}" aria-label="${esc(tt('callName', j.nearest.name))}">${ic('phone', 20)}<span>${esc(j.nearest.km != null ? tt('callNearest', firstName(j.nearest), j.nearest.km) : tt('callName', firstName(j.nearest)))}</span></a>` : supportBtn()}
            ${!j.wide && !j.sos ? `<button class="btn ghost big" type="button" data-widen>${ic('refresh', 20)}<span>${esc(tt('sendMore'))}</span></button>` : ''}</div>` : ''}`;
        const w = $('[data-widen]', box);
        if (w) w.onclick = async () => { w.disabled = true; const r = await api(`/api/jobs/${j.id}/widen`, {}); if (!r.ok) { w.disabled = false; toast(errText(r)); return; } toast(tt('sentMore')); paint(r.data); };
      }
      const t = Math.max(0, Math.floor(waited / 1000)); const e = $('[data-elapsed]', box);
      if (e) e.textContent = tt('waitedFor', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    };

    const paint = async (job) => {
      j = job;
      if (j.bill) {
        const key = [j.status, j.paidAmount, j.pendingAmount, j.claimedAmount, j.bill.total, j.disputed].join('|');
        if (key !== lastPayKey || inFlight()) { lastPayKey = key; await loadPays(); }
      }
      if (!root.isConnected) return; // left the page meanwhile
      $('#jStatus').textContent = titleFor();
      $('#jId').textContent = [j.id, j.vehicle && A.vName ? A.vName(j.vehicle) : j.vehicle].filter(Boolean).join(' · ');
      $('#jProb').textContent = [probText(j), j.estimate ? tt('estRange', money(j.estimate.min), money(j.estimate.max)) : ''].filter(Boolean).join(' · ');
      $('#jEta').innerHTML = j.eta && ['accepted', 'en_route'].includes(j.status) ? `<small>${esc(tt('arriving'))}</small><b>${j.eta}</b><small>${esc(tt('min'))}</small>` : '';
      $('#jSheet').dataset.status = j.disputed ? 'disputed' : inFlight() && j.status !== 'cancelled' ? 'awaiting' : j.status;
      const at = j.status === 'completed' && inFlight() ? 'billed' : j.status; // finished only when the money is confirmed
      const idx = JOB_STEPS.indexOf(at);
      $$('#jSteps li').forEach((li, i) => { li.className = j.status === 'cancelled' ? 'x' : i < idx ? 'done' : i === idx ? 'now' : ''; });
      $('#jTl').innerHTML = (j.timeline || []).map((x) => `<li><b>${esc(tlName(x.s))}</b><small>${esc(new Date(x.at).toLocaleTimeString(A.S.lang === 'hi' ? 'hi-IN' : 'en-IN', { hour: '2-digit', minute: '2-digit' }))}</small></li>`).join('');
      // the map is the content while someone is coming; before that it is a small locator, after arrival the bill comes first
      const mode = j.status === 'requested' ? 'compact' : ['accepted', 'en_route'].includes(j.status) ? 'tall' : 'none';
      $('#jTrack').dataset.map = mode;
      if (mode !== 'none') {
        const meLoc = meIsMech() ? (j.mechanicLoc || P.lastLoc) : j.customerLoc;
        const other = meIsMech() ? j.customerLoc : j.mechanicLoc;
        drawMap($('#jMap'), { me: meLoc, other, otherLabel: meIsMech() ? (j.customer && j.customer.name) : (j.mechanic && j.mechanic.name), km: j.km, eta: j.eta, trail: j.trail, meIcon: meIsMech() ? 'wrench' : 'truck', otherIcon: meIsMech() ? 'truck' : 'wrench' });
      }
      const peer = meIsMech() ? j.customer : j.mechanic;
      $('#jPeople').innerHTML = peer && j.status !== 'cancelled' ? `<div class="person-row">${avatar(peer, 'lg')}<div class="pr-main"><b>${esc(peer.name)}</b> ${tierBadge(peer)} ${peer.verified && peer.role !== 'customer' ? `<span class="badge ok">${ic('check', 12)}${esc(tt('verified'))}</span>` : ''}<div>${stars(peer.rating, peer.ratingCount)}</div></div>
          ${peer.phone ? `<a class="round-btn" href="tel:+91${esc(peer.phone)}" aria-label="${esc(tt('callName', peer.name))}">${ic('phone', 20)}</a>` : ''}${j.directions ? `<a class="round-btn blue" target="_blank" rel="noopener" href="${esc(j.directions)}" aria-label="${esc(tt('directionsTo', peer.name))}">${ic('pin', 20)}</a>` : ''}</div>` : '';
      const notes = [];
      if (j.issue && j.status !== 'cancelled') notes.push(j.issue.closed ? `<p class="ok-line">${esc(tt('issueClosedNote', j.issue.note || ''))}</p>` : `<p class="warn-line">${esc(tt('issueOpen', j.issue.reason))}</p>`);
      if (j.locApprox && j.landmark && j.status !== 'cancelled') notes.push(`<p class="info-line">${ic('pin', 18)}<span>${esc(tt('noGpsLine', j.landmark))}</span></p>`);
      if (j.status === 'cancelled' && j.you === 'customer' && j.refundOwed > 0) notes.push(`<p class="info-line">${ic('rupee', 18)}<span>${esc(tt('jobRefundOwed', money(j.refundOwed)))}</span></p>`);
      if (j.status === 'cancelled' && j.you === 'mechanic' && j.writeOff && j.writeOff.amount > 0) notes.push(`<p class="muted">${esc(tt('writeOffNote', money(j.writeOff.amount)))}</p>`);
      if (j.issue && j.status === 'cancelled') notes.push(`<p class="muted">${esc(tt('cancelledNote', j.issue.reason))}</p>`);
      $('#jNote').innerHTML = notes.join('');
      waitPanel();
      actions();
      renderPay();
      rate();
      const live = ['requested', 'accepted', 'en_route'].includes(j.status) && (j.you === 'mechanic' || (j.you === 'customer' && !j.locApprox)); // no GPS on the driver's phone: nothing to share // after arrival nobody needs the other's live location
      const target = `/api/jobs/${j.id}/location`;
      if (live) { if (Track.declined !== target) Track.start(target, paint); } else Track.stop();
    };
    const step = async (status, reason) => { const r = await api(`/api/jobs/${j.id}/status`, { status, reason }); if (r.ok) paint(r.data); else toast(errText(r)); return r.ok; };
    const actions = () => {
      const box = $('#jActions');
      const key = [j.status, j.you, editing, j.disputed, j.issue && j.issue.reason, j.issue && j.issue.closed, j.paidAmount, j.pendingAmount, j.claimedAmount, !!j.bill].join('|');
      if (box._key === key) return;
      box._key = key; box.innerHTML = '';
      const add = (label, fn, cls, icon) => { const b = el(`<button class="btn ${cls || ''}" type="button">${icon ? ic(icon, 20) : ''}<span>${esc(label)}</span></button>`); b.onclick = fn; box.appendChild(b); return b; };
      // one accept at a time: a second tap while the first is on its way does nothing (Praful)
      if (j.you === 'candidate' && j.status === 'requested') add(tt('accept'), async (e) => {
        const b = e.currentTarget; if (b.disabled) return; b.disabled = true;
        try { const r = await api(`/api/jobs/${j.id}/accept`, {}); if (r.ok) await paint(r.data); else toast(errText(r)); } finally { b.disabled = false; }
      }, 'big', 'check');
      if (j.you === 'mechanic') {
        if (j.status === 'accepted') add(tt('startDrive'), () => step('en_route'), 'big', 'truck');
        if (j.status === 'en_route') add(tt('arrivedBtn'), () => step('arrived'), 'big', 'pin');
        if (j.status === 'arrived') add(tt('startWork'), () => step('working'), 'big', 'wrench');
        if (['arrived', 'working'].includes(j.status) || (j.status === 'billed' && editing)) box.appendChild(billEl || (billEl = billForm(editing ? j.bill : null)));
        if (j.status === 'billed' && !editing && !(j.paidAmount > 0) && !(j.pendingAmount > 0) && !(j.claimedAmount > 0) && !j.disputed) add(tt('editBill'), () => { editing = true; billEl = null; actions(); }, 'ghost', 'wrench');
        if (['arrived', 'working'].includes(j.status)) add(tt('visitCharge'), visitCharge, 'ghost small');
        if (['accepted', 'en_route', 'arrived'].includes(j.status)) {
          add(tt('release'), async () => { if (await A.ui.ask({ title: tt('releaseQ'), body: tt('releaseBody', firstName(j.customer)), yes: tt('jcReleaseYes'), no: tt('releaseNo'), danger: true })) step('released'); }, 'ghost small');
        }
        if (['accepted', 'en_route', 'arrived', 'working', 'billed'].includes(j.status)) add(A.t('aiAsk'), () => { location.hash = '#/assistant/' + j.id; }, 'ghost', 'stetho');
      }
      if (j.you === 'customer') {
        if (['requested', 'accepted', 'en_route'].includes(j.status)) {
          add(tt('cancelJob'), async () => {
            const m = j.mechanic;
            const ok = await A.ui.ask({ title: tt('cancelQ'), body: m ? tt('cancelBodyMech', firstName(m), j.eta) : tt('cancelBodyWait'), yes: tt('jcCancelYes'), no: m ? tt('cancelNoMech', firstName(m)) : tt('cancelNoWait'), danger: true });
            if (ok) step('cancelled');
          }, 'ghost small');
        }
        if (j.status === 'arrived') {
          add(tt('cancelAfterArrive'), async () => {
            const why = await askReason({ title: tt('cancelQ'), body: tt('cancelArrivedBody', firstName(j.mechanic)), choices: tt('reasonsCust'), yes: tt('jcCancelYes'), no: tt('cancelNoMech', firstName(j.mechanic)), danger: true });
            if (why) step('cancelled', why);
          }, 'ghost small');
        }
        if (['working', 'billed'].includes(j.status) && !(j.issue && !j.issue.closed)) { // again after staff closed an earlier report
          add(tt('reportProblem'), async () => {
            const why = await askReason({ title: tt('issueTitle'), body: tt('issueBody'), choices: tt('reasonsIssue'), yes: tt('send'), no: tt('back') });
            if (why && (await step('issue', why))) toast(tt('issueSent'));
          }, 'ghost small');
        }
      }
      if (j.you === 'staff' && j.issue && !j.issue.closed && j.status !== 'cancelled') {
        add(tt('issueClose'), async () => {
          const note = await askReason({ title: tt('issueCloseQ'), label: tt('issueCloseNote'), yes: tt('issueClose'), no: tt('back') });
          if (note && (await step('issue_closed', note))) toast(tt('saved'));
        }, '', 'check');
      }
      if (j.you === 'staff' && P.user && P.user.role === 'admin' && ['requested', 'accepted', 'en_route', 'arrived', 'working', 'billed'].includes(j.status)) { // the server lets only admins cancel
        add(tt('staffCancel'), async () => {
          const why = await askReason({ title: tt('staffCancelQ'), label: tt('staffReason'), yes: tt('jcCancelYes'), no: tt('back'), danger: true });
          if (why) step('cancelled', why);
        }, 'ghost small');
      }
    };
    // the mechanic came but could not fix it: the visit is billed as one line
    const visitCharge = async () => {
      const amt = await askReason({ title: tt('visitQ', firstName(j.customer)), body: tt('visitBody'), label: tt('visitAmount'), number: true, value: 300, yes: tt('makeBill'), no: tt('back') });
      const n = parseInt(amt, 10);
      if (!n) return;
      if (n > 200000) { toast(tt('priceMax')); return; }
      const r = await api(`/api/jobs/${j.id}/bill`, { items: [{ label: tt('visitLine'), qty: 1, price: n }], labour: 0 });
      if (r.ok) { billEl = null; paint(r.data); } else toast(errText(r));
    };
    // a bill the AI check drafted for this job (kept on this phone for a day): { items, labour, source: 'ai', at }
    const draftKey = 'gm-bill-draft:' + j.id;
    const readDraft = () => {
      try {
        const d = JSON.parse(localStorage.getItem(draftKey) || 'null');
        const at = d && (typeof d.at === 'number' ? d.at : Date.parse(d.at));
        return d && Array.isArray(d.items) && d.items.length && at && Date.now() - at < 86400000 ? d : null;
      } catch (e) { return null; }
    };
    const billForm = (prefill) => {
      // the bill being edited, else the AI draft, else the likely cause's parts
      const draft = !prefill && readDraft();
      const hint = !prefill && !draft && j.billHint;
      const start = prefill ? { items: prefill.items.map((it) => ({ ...it, code: it.catalogueCode || null })), labour: prefill.labour }
        : draft ? { items: draft.items.slice(0, 20).map((it) => ({ label: String(it.label || '').slice(0, 80), qty: it.qty || 1, price: it.price != null ? it.price : null, code: it.catalogueCode || null, partId: it.partId || null })), labour: draft.labour != null ? draft.labour : (j.billHint ? j.billHint.labour : 0) }
          : hint ? { items: hint.items.map((it) => ({ label: A.S.lang === 'hi' && it.hi ? it.hi : it.label, qty: it.qty, price: it.price, partId: it.partId || null })), labour: hint.labour }
            : { items: [], labour: j.estimate ? Math.round((j.estimate.min * 0.4) / 50) * 50 : 0 };
      const canSay = !!(A.Voice && A.Voice.supported);
      const f = el(`<form class="card form bill-form" novalidate><h2 class="h3">${esc(tt(prefill ? 'editBill' : 'billTitle'))}</h2>
        ${draft ? `<p class="info-line">${ic('stetho', 18)}<span>${esc(tt('billFromAi'))}</span></p>` : hint && hint.cause ? `<p class="muted small">${esc(tt('billFromCause', A.pick(hint.cause)))}</p>` : ''}
        <div class="bill-lines"></div>
        <div class="bill-tools">${canSay ? `<button class="btn ghost say-line" type="button" data-say>${ic('mic', 20)}<span>${esc(tt('sayLine'))}</span></button>` : ''}<button class="btn ghost" type="button" data-add>${ic('plus', 20)}<span>${esc(tt('addItem'))}</span></button></div>
        ${canSay ? `<p class="muted small say-hint">${esc(tt('sayLineHint'))}</p>` : ''}
        <div class="part-find"><label class="field"><span>${esc(tt('findPart'))}</span><input type="search" data-find autocomplete="off" enterkeyhint="search" placeholder="${esc(tt('searchPartPh'))}"></label><div class="find-res" data-res></div></div>
        <label class="field"><span>${esc(tt('labour'))}</span><input name="labour" type="number" inputmode="numeric" min="0" max="200000" value="${start.labour || 0}"></label>
        <div class="bill-total"><span>${esc(tt('total'))}</span><b data-total>₹0</b></div>
        <p class="est-cmp" data-est hidden></p>
        <button class="btn big" type="submit">${ic('check', 20)}<span>${esc(tt('makeBill'))}</span></button>
        ${prefill ? `<button class="btn ghost" type="button" data-stop>${esc(tt('cancel'))}</button>` : ''}</form>`);
      const lines = $('.bill-lines', f);
      const check = (l) => {
        const label = $('[name=label]', l).value.trim(); const qs = $('[name=qty]', l).value; const ps = $('[name=price]', l).value.trim();
        const qty = parseInt(qs, 10); const price = parseInt(ps, 10);
        let msg = '';
        if (!label && !ps) msg = '';
        else if (!label) msg = tt('lineName');
        else if (ps === '' || Number.isNaN(price)) msg = tt('linePrice');
        else if (!/^\d+$/.test(ps) || !/^\d+$/.test(String(qs).trim())) msg = tt('wholeRupees'); // no paise, no part pieces: the server takes whole numbers only
        else if (!(qty >= 1 && qty <= 50)) msg = tt('qtyMax');
        else if (price < 0 || price > 200000) msg = tt('priceMax');
        return { label, qty, price, empty: !label && !ps, msg, code: l.dataset.code || null, partId: l.dataset.part || null };
      };
      const setPart = (l, p) => { if (p.partId) l.dataset.part = p.partId; else delete l.dataset.part; if (p.code) l.dataset.code = p.code; else delete l.dataset.code; };
      const mark = (l, msg) => { const e = $('.line-err', l); e.textContent = msg; e.hidden = !msg; l.classList.toggle('bad', !!msg); };
      const sum = () => {
        let tot = parseInt(f.labour.value, 10) || 0;
        $$('.bill-line', f).forEach((l) => {
          const x = check(l); const ok = !x.msg && !x.empty; if (ok) tot += x.qty * x.price; if (l.classList.contains('bad')) mark(l, x.msg);
          $('.bl-sum', l).textContent = ok ? '= ' + money(x.qty * x.price) : '';
        });
        $('[data-total]', f).textContent = money(tot);
        const cmp = estCmp(j.estimate, tot); const e = $('[data-est]', f);
        e.hidden = !cmp; if (cmp) { e.className = 'est-cmp ' + cmp.cls; e.textContent = `${tt('estRange', money(j.estimate.min), money(j.estimate.max))} · ${cmp.text}`; }
      };
      const addLine = (it = {}) => {
        if ($$('.bill-line', f).length >= 20) { toast(tt('maxLines')); return null; } // the server takes 20 lines, no more
        const l = el(`<div class="bill-line"${it.code ? ` data-code="${esc(it.code)}"` : ''}${it.partId ? ` data-part="${esc(it.partId)}"` : ''}><input name="label" placeholder="${esc(tt('item'))}" aria-label="${esc(tt('item'))}" maxlength="80" value="${esc(it.label || '')}"><button class="icon-btn" type="button" data-rm aria-label="${esc(tt('removeLine'))}">${ic('close', 18)}</button><label class="bl-f bl-q"><span>${esc(tt('blQty'))}</span><input name="qty" type="number" inputmode="numeric" min="1" max="50" value="${it.qty || 1}"></label><span class="bl-x" aria-hidden="true">×</span><label class="bl-f bl-p"><span>${esc(tt('blEach'))}</span><input name="price" type="number" inputmode="numeric" min="0" max="200000" value="${it.price != null ? esc(it.price) : ''}"></label><output class="bl-sum"></output><p class="line-err" role="alert" hidden></p></div>`);
        $('[data-rm]', l).onclick = () => { l.remove(); sum(); };
        $$('input', l).forEach((i) => { i.addEventListener('blur', () => mark(l, check(l).msg)); });
        lines.appendChild(l); return l;
      };
      (start.items.length ? start.items : [{}]).forEach((it) => addLine(it));
      $('[data-add]', f).onclick = () => { const l = addLine(); if (l) $('input', l).focus(); };
      f.oninput = sum; sum();
      const stop = $('[data-stop]', f); if (stop) stop.onclick = () => { editing = false; billEl = null; actions(); };
      // the catalogue: pick a part and its list price instead of typing both
      const find = $('[data-find]', f); const res = $('[data-res]', f); let ft = 0;
      find.onkeydown = (e) => { if (e.key === 'Enter') e.preventDefault(); };
      find.oninput = () => {
        clearTimeout(ft); const q = find.value.trim();
        if (q.length < 2) { res.innerHTML = ''; return; }
        ft = setTimeout(async () => {
          // the stock list first (a Hindi name and a fixed price), then the catalogue; a picked line remembers which part it is
          const words = q.toLowerCase().split(/\s+/).filter(Boolean);
          const stock = ((A.S.cfg && A.S.cfg.parts) || []).filter((p) => { const t = `${p.en} ${p.hi} ${p.id.replace(/_/g, ' ')}`.toLowerCase(); return words.every((w) => t.includes(w)); }).slice(0, 3)
            .map((p) => ({ partId: p.id, title: A.pick(p), label: A.pick(p), sub: A.S.lang === 'hi' ? p.en : p.hi, price: p.price }));
          const r = await api('/api/catalogue?q=' + encodeURIComponent(q));
          if (find.value.trim() !== q || !f.isConnected) return;
          const parts = [...stock, ...(r.ok ? (r.data.parts || []) : []).slice(0, 5 - stock.length).map((p) => ({ code: p.code, title: A.titleCase(p.name),
            label: [A.titleCase(p.name), p.spec && A.titleCase(p.spec)].filter(Boolean).join(' ').slice(0, 80), sub: [p.spec && A.titleCase(p.spec), p.code].filter(Boolean).join(' · '), price: p.price ? p.price.total : null }))];
          res.innerHTML = parts.length ? parts.map((p, i) => `<button type="button" class="find-row" data-i="${i}"><span><b>${esc(p.title)}</b><small>${esc(p.sub)}</small></span>${p.price != null ? `<b>${money(p.price)}</b>` : ''}</button>`).join('') : `<p class="muted small">${esc(tt('noPartFound'))}</p>`;
          $$('.find-row', res).forEach((b) => {
            b.onclick = () => {
              const p = parts[Number(b.dataset.i)];
              const l = $$('.bill-line', f).find((x) => check(x).empty) || addLine();
              if (!l) return;
              $('[name=label]', l).value = p.label; $('[name=price]', l).value = p.price != null ? p.price : '';
              setPart(l, p);
              find.value = ''; res.innerHTML = ''; sum();
              toast(tt('lineAdded', p.title, p.price != null ? money(p.price) : ''));
            };
          });
        }, 300);
      };
      // a line by voice: "clutch plate 1850"
      const sayB = $('[data-say]', f);
      if (sayB) {
        sayB.onclick = async () => {
          if (sayB.classList.contains('listening')) { if (A.Voice.finish) A.Voice.finish(); return; }
          sayB.classList.add('listening'); $('span', sayB).textContent = tt('listeningTap');
          let r; try { r = await A.Voice.listen(A.S.lang); } catch (e) { r = { error: 'fail' }; }
          if (!sayB.isConnected) return;
          sayB.classList.remove('listening'); $('span', sayB).textContent = tt('sayLine');
          if (!r || !r.text) { toast(tt(r && (r.error === 'not-allowed' || r.error === 'service-not-allowed') ? 'micDenied' : 'speakBad')); return; }
          const it = parseBillLine(r.text);
          const empty = $$('.bill-line', f).find((l) => check(l).empty);
          const l = empty || addLine();
          if (!l) return;
          setPart(l, {}); $('[name=label]', l).value = it.label || r.text.slice(0, 80); $('[name=qty]', l).value = it.qty; $('[name=price]', l).value = it.price != null ? it.price : '';
          sum(); toast(tt('lineAdded', it.label || r.text, it.price != null ? money(it.price) : ''));
          if (it.price == null) $('[name=price]', l).focus();
        };
      }
      f.onsubmit = async (e) => {
        e.preventDefault();
        const rows = $$('.bill-line', f).map((l) => { const x = check(l); mark(l, x.msg); return x; });
        const bad = rows.find((x) => x.msg);
        if (bad) { const l = $('.bill-line.bad', f); if (l) $('input', l).focus(); toast(bad.msg); return; }
        const items = rows.filter((x) => !x.empty).map(({ label, qty, price, code, partId }) => {
          const pid = partId || (!code && (stockByName(label) || {}).id); // a typed or spoken line that names a stocked part exactly
          return { label, qty, price, ...(code ? { catalogueCode: code } : {}), ...(pid ? { partId: pid } : {}) };
        });
        const labour = parseInt(f.labour.value, 10) || 0;
        if (labour < 0 || labour > 200000) { toast(errText({ data: { error: 'bad_labour' } })); f.labour.focus(); return; }
        const total = labour + items.reduce((a, x) => a + x.qty * x.price, 0);
        if (!total) { toast(errText({ data: { error: 'empty_bill' } })); return; }
        const cmp = estCmp(j.estimate, total);
        const ok = await A.ui.ask({ title: tt('billSendQ', firstName(j.customer)), body: [tt('billSum', items.length, money(labour), money(total)), cmp ? cmp.text : ''].filter(Boolean).join(' · '), yes: tt('makeBill'), no: tt('billEdit') });
        if (!ok) return;
        const btn = $('button[type=submit]', f); btn.disabled = true;
        const r = await api(`/api/jobs/${j.id}/bill`, { items, labour });
        btn.disabled = false;
        if (!r.ok) { toast(errText(r)); return; }
        try { localStorage.removeItem(draftKey); } catch (x) { /* private mode */ }
        editing = false; billEl = null; paint(r.data);
      };
      return f;
    };
    const afterPay = () => { lastPayKey = ''; paySig = ''; refresh(); };
    const renderPay = () => {
      const box = $('#jPay');
      if (!j.bill) { box.innerHTML = ''; paySig = ''; return; }
      const wait = awaiting(); const claimed = claims();
      const sig = [j.status, j.due, j.paidAmount, j.pendingAmount, j.claimedAmount, j.disputed, j.you, j.bill.total, j.refundOwed, pays.map((p) => p.id + p.status).join(','), credit && credit.status, !!j.payUpi].join('|');
      if (sig === paySig || typingIn('#jPay')) return;
      paySig = sig; box.innerHTML = '';
      const meCust = j.you === 'customer'; const meMech = j.you === 'mechanic';
      const open = j.status === 'billed' && !j.disputed; // money can be taken only on an open bill nobody is disputing
      const sumOf = (l) => l.reduce((a, p) => a + p.amount, 0);
      const chip = j.status === 'cancelled' ? statusChip('jobStatus', 'cancelled')
        : j.disputed ? statusChip('payStatus', 'disputed')
          : wait.length || claimed.length || ['confirming', 'claimed'].includes(j.payState) ? `<span class="chip-status s-recorded">${esc(tt('chipToConfirm'))}</span>`
            : j.due > 0 ? `<span class="chip-status s-billed">${esc(tt('chipDue', money(j.due)))}</span>`
              : `<span class="chip-status s-completed">${esc(tt('billPaid'))}</span>`;
      const cmp = estCmp(j.estimate, j.bill.total);
      const paidLine = j.status === 'cancelled' ? ''
        : j.disputed ? `<p class="warn-line">${esc(tt('reviewBody'))}</p>`
          : wait.length ? `<p class="info-line">${esc(meCust ? tt('recordedForYou', money(sumOf(wait)), firstName(j.mechanic)) : tt('recordedYou', money(sumOf(wait)), (tt('methods')[wait[0].method] || '').toLowerCase()))}</p>`
            : claimed.length && meCust ? `<p class="info-line">${esc(tt('upiWaitConfirm', firstName(j.mechanic)))}</p>`
              : j.status === 'completed' ? `<p class="ok-line">${ic('check', 18)}<span>${esc(tt('paidFull', money(j.bill.total)))}</span></p>`
                : j.paidAmount > 0 ? `<div class="bill-total"><span>${esc(tt('paid'))} ${money(j.paidAmount)}</span><b class="due">${esc(tt('due'))} ${money(j.due)}</b></div>` : '';
      box.appendChild(el(`<div class="card bill receiptish"><div class="bill-head"><h2 class="h3">${esc(tt('billTitle2'))}</h2>${chip}</div>
        <ul class="plain">${j.bill.items.map((it) => `<li><span>${esc(billItemName(it))} × ${it.qty}</span><b>${money(it.qty * it.price)}</b></li>`).join('')}${j.bill.labour ? `<li><span>${esc(tt('labour'))}</span><b>${money(j.bill.labour)}</b></li>` : ''}</ul>
        <div class="bill-total big"><span>${esc(tt('total'))}</span><b>${money(j.bill.total)}</b></div>
        ${cmp ? `<p class="est-cmp ${cmp.cls}">${esc(tt('estRange', money(j.estimate.min), money(j.estimate.max)))} · ${esc(tt('billIs', money(j.bill.total)))} · <b>${esc(cmp.text)}</b></p>` : ''}
        ${j.fee && meMech ? `<p class="muted small">${esc(tt('feeLine', j.fee.pct, j.fee.amount))}${j.fee.reasons.some((x) => x.key === 'own_customer') ? ' · ' + esc(tt('feeOwnCustomer')) : ''}</p>` : ''}
        ${j.warrantyUntil && j.status === 'completed' && !j.disputed ? `<p class="ok-line">${esc(tt('warrantyUntil', new Date(j.warrantyUntil).toLocaleDateString(A.S.lang === 'hi' ? 'hi-IN' : 'en-IN')))}</p>` : ''}
        ${paidLine}</div>`));
      // cash the mechanic recorded: the customer confirms it (or says it is wrong)
      if (meCust && !j.disputed) wait.forEach((p) => box.appendChild(payConfirmCard(p, firstName(j.mechanic), afterPay)));
      // UPI the customer says they sent: the mechanic confirms it arrived (or says it did not)
      if ((meMech || (j.you === 'staff' && P.user && ['admin', 'accountant'].includes(P.user.role))) && !j.disputed) claimed.forEach((p) => box.appendChild(upiReceiveCard(p, firstName(j.customer), afterPay)));
      if (meCust && open && j.due > 0 && !wait.length) {
        const emi = emiStateLine(credit);
        if (emi) box.appendChild(el(`<div>${emi}</div>`));
        if (!emiBlocks(credit)) {
          const pick = el(`<div class="card pay-pick"><h2 class="h3">${esc(tt('payHow', money(j.due)))}</h2>
            ${j.online ? `<button class="btn big" type="button" data-online>${ic('card', 20)}<span>${esc(tt('payOnline'))}</span></button>` : ''}
            <div class="pay-opts" role="group" aria-label="${esc(tt('method'))}"><button class="pay-opt" type="button" data-c="cash" aria-pressed="false">${ic('rupee', 26)}<span>${esc(tt('payCash'))}</span></button><button class="pay-opt" type="button" data-c="upi" aria-pressed="false">${ic('qr', 26)}<span>${esc(tt('payUpi'))}</span></button></div>
            <div class="pay-panel" data-panel aria-live="polite"></div></div>`);
          const fill = () => {
            const p = $('[data-panel]', pick); p.innerHTML = '';
            if (payChoice === 'cash') p.appendChild(el(`<p class="pay-how">${esc(tt('payCashHow', money(j.due), firstName(j.mechanic)))}</p>`));
            if (payChoice === 'upi') p.appendChild(j.payUpi ? upiForm('job', j.id, j.payUpi, afterPay, { bare: true }) : el(`<p class="pay-how">${esc(tt('upiNoId', firstName(j.mechanic)))}</p>`));
            $$('.pay-opt', pick).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.c === payChoice)));
          };
          $$('.pay-opt', pick).forEach((b) => { b.onclick = () => { payChoice = b.dataset.c; fill(); }; });
          const on = $('[data-online]', pick); if (on) on.onclick = () => payOnline('job', j.id, afterPay);
          fill();
          if (creditOn(j.due)) pick.appendChild(emiLink('job', j.id, j.due, afterPay));
          box.appendChild(pick);
        }
      }
      if (meMech && open && j.due > 0) {
        const g = el(`<button class="btn big" type="button">${ic('rupee', 22)}<span>${esc(tt('gotCash', money(j.due)))}</span></button>`);
        const reqId = newRequestId(); // one tap, one entry: a repeat (slow network) returns the same payment
        g.onclick = async () => {
          g.disabled = true;
          try {
            if (!(await A.ui.ask({ title: tt('gotCashQ', money(j.due), firstName(j.customer)), body: tt('gotCashBody', firstName(j.customer)), yes: tt('gotCash', money(j.due)), no: tt('cancel') }))) return;
            const r = await api('/api/payments/offline', { contextType: 'job', contextId: j.id, amount: j.due, method: 'cash', requestId: reqId });
            if (!r.ok) { toast(errText(r)); return; }
            toast(tt('saved')); afterPay();
          } finally { if (g.isConnected) g.disabled = false; }
        };
        box.appendChild(g);
        const more = el(`<details class="card more pay-more"><summary>${esc(tt('otherPay'))}</summary></details>`);
        const of = offlineForm('job', j.id, j.due, afterPay); of.classList.remove('card'); const h3 = $('h3', of); if (h3) h3.remove();
        more.appendChild(of); box.appendChild(more);
      }
      const done = pays.filter((p) => !wait.includes(p) && !claimed.includes(p) && p.status !== 'created');
      if (done.length) box.appendChild(el(`<div class="list">${done.map(payRow).join('')}</div>`));
    };
    const rate = () => {
      const box = $('#jRate');
      if (j.status !== 'completed' || box.dataset.done) return;
      if (inFlight()) return; // the money is settled first, then rating
      const peer = j.you === 'customer' ? j.mechanic : j.you === 'mechanic' ? j.customer : null;
      if (!peer) return;
      box.dataset.done = '1';
      box.appendChild(j.rated.includes(peer.id) ? el(`<p class="card muted">${esc(tt('rated'))}</p>`) : ratingForm('job', j.id, peer));
    };
    // two failed refreshes in a row (a dead spot on the highway): the last state stays, with a note and a retry above it
    let fails = 0;
    const refresh = async () => {
      const r = await api('/api/jobs/' + j.id);
      if (!root.isConnected) return;
      if (r.ok) { fails = 0; const b = $('#jLoad'); if (b && b.firstChild) b.replaceChildren(); paint(r.data); return; }
      if (r.status !== 401 && ++fails >= 2) loadFail($('#jLoad'), () => { fails = 1; refresh(); }, false, r.status === 429 ? r : null);
    };
    await paint(j);
    every(3000, () => { if (!['completed', 'cancelled'].includes(j.status) || awaiting().length) refresh(); });
    every(1000, waitPanel);
  }

  // ---------------------------------------------------------------- mechanic ----
  async function renderWork() {
    const u = await guard(['mechanic'], '#/work');
    if (!u) return;
    const root = page(`<div class="greet">${avatar(u, 'lg')}<div><h1>${esc(tt('hello', u.kind === 'fleet' ? u.name : u.name.split(' ')[0]))}</h1><p class="muted">${esc(tt('pMech'))}${u.rating ? ' · ' + stars(u.rating, u.ratingCount) : ''}</p></div></div>
      ${u.approved ? '' : `<p class="banner" id="mechWait">${esc(tt('mechWait', tt('takeJobs')))}</p>`}
      <section id="mSetup"></section>
      <div class="hero-card take-card" id="onCard"${u.approved ? '' : ' hidden'}><div class="tj-text"><b id="tjLabel">${esc(tt('takeJobs'))}</b><small id="tjSub">${esc(tt('takeJobsSub'))}</small><span class="tj-count" id="tjCount" aria-live="polite"></span></div><button class="switch" id="onBtn" type="button" role="switch" aria-labelledby="tjLabel" aria-describedby="tjSub tjCount"><span></span></button></div>
      <div id="wFail"></div>
      <div id="ptAlert"></div>
      <div id="active"></div>
      <section id="nearSec"${u.approved ? '' : ' hidden'}><div class="sec-head"><h2>${esc(tt('requests'))}</h2><span class="live-dot" id="nearLive" role="img" aria-label="${esc(tt('liveFeed'))}" title="${esc(tt('liveFeed'))}"></span></div><div class="list" id="near">${skeleton(2)}</div></section>
      <div class="kpis" id="mKpis"${u.approved ? '' : ' hidden'}>${kpi(tt('todayEarn'), '<span id="earnToday">—</span>')}${kpi(tt('earnings'), '<span id="earn">—</span>')}${kpi(tt('todayJobs'), '<span id="jobsToday">—</span>')}</div>
      <section id="recentSec" hidden><h2>${esc(tt('recentJobs'))}</h2><div class="list" id="recentList"></div></section>
      <section id="logSec" hidden><div class="sec-head"><h2>${esc(tt('loggedTitle'))}</h2><span class="count" id="logCount"></span></div><div class="list" id="logList"></div></section>
      <section id="remSec" hidden><div class="sec-head"><h2>${esc(tt('remTitleM'))}</h2><span class="count" id="remCount"></span></div><div class="list" id="remList"></div></section>
      <details class="card more" id="walkIn"${u.approved ? '' : ' hidden'}><summary>${esc(tt('addCustomer'))}</summary><div>${u.approved ? `<p class="muted small" id="custHint"></p>
        <form class="form" id="cf"><label class="field"><span>${esc(tt('custName'))}</span><input name="name" maxlength="60" required></label>
        <label class="field"><span>${esc(tt('custPhone'))}</span><input name="phone" inputmode="numeric" maxlength="10" pattern="[0-9]{10}" required></label>
        <label class="field"><span>${esc(tt('custVeh'))}</span><input name="vehicle" maxlength="60"></label>
        <label class="field"><span>${esc(tt('jobProblem'))}</span><input name="problem" maxlength="200" required></label>
        <button class="btn" type="submit">${esc(tt('addBtn'))}</button></form><div id="myCust"></div>` : `<p class="warn-line">${esc(tt('approveFirst'))}</p>`}</div></details>
      <button class="btn ghost" id="voiceLog" type="button">${ic('mic', 18)}${esc(tt('voiceLog'))}</button>
      <button class="btn ghost" id="aiAskWork" type="button">${ic('mic', 18)}${esc(tt('vCheck'))}</button>
      <details class="card more" id="mProf"><summary>${esc(tt('profile'))}</summary><form class="form" id="pf"><label class="field"><span>${esc(tt('yourName'))}</span><input name="name" value="${esc(u.name)}" maxlength="60"></label><div class="field"><span id="rdL">${esc(tt('radius'))}</span><input type="hidden" name="radiusKm" value="${u.radiusKm}"><div class="seg rad-seg" role="group" aria-labelledby="rdL">${[...[5, 10, 25, 50].concat([5, 10, 25, 50, 10000].includes(u.radiusKm) ? [] : [u.radiusKm]).sort((a, b) => a - b), 10000].map((n) => `<button type="button" data-rad="${n}" aria-pressed="${n === u.radiusKm}">${esc(n >= 10000 ? tt('radiusAny') : tt('kmN', n))}</button>`).join('')}</div></div><label class="field"><span>${esc(tt('upiId'))}</span><input name="upi" value="${esc(u.upi || '')}" maxlength="60" placeholder="name@upi" autocapitalize="none"></label><button class="btn" type="submit">${esc(tt('save'))}</button></form>
        <div class="skills"><h3 id="skL">${esc(tt('skillsLbl'))}</h3><p class="muted small">${esc(tt('skillsHint'))}</p><div class="chips" role="group" aria-labelledby="skL" id="skChips"></div></div>
        <div class="btn-row"><button class="btn ghost small" id="logout" type="button">${esc(tt('logout'))}</button></div>${delZone()}</details>`);
    root.classList.add('pt-work');
    bindProfileForms(u, () => paintMSetup());
    $$('[data-rad]', root).forEach((b) => { b.onclick = () => {
      $('#pf').radiusKm.value = b.dataset.rad;
      $$('[data-rad]', root).forEach((y) => y.setAttribute('aria-pressed', String(y === b)));
    }; });
    let me = u; let openJobs = null; let locating = false; let pending = false;
    // "Take jobs" is one state kept on the server (me.online): on = nearby jobs come to you and a 30 s
    // location beacon keeps your position fresh; off = both stop. A reload resumes the beacon from that flag.
    const paintOnline = () => {
      const on = !!me.online; const b = $('#onBtn'); if (!b) return;
      b.setAttribute('aria-checked', String(on)); b.classList.toggle('on', on);
      $('#onCard').classList.toggle('on', on);
      // before approval the switch cannot work (the server says not_approved): off, and it says when it will
      b.disabled = !me.approved && !on;
      $('#tjCount').textContent = !me.approved && !on ? tt('afterApproval') : locating ? tt('findingLoc') : on ? (!openJobs ? '' : tt('openWithin', openJobs, me.radiusKm || 10)) /* none: the list below says so */ : tt('takeJobsOff');
      $('#nearLive').hidden = !on;
    };
    const quietLoc = () => { // background pings never toast; the switch itself reports location problems
      const NT = window.GMNative;
      if (NT && NT.isNative) return NT.getLoc().then((l) => { if (l) P.lastLoc = l; return l; }, () => null);
      if (!('geolocation' in navigator)) return Promise.resolve(null);
      return new Promise((res) => navigator.geolocation.getCurrentPosition((p) => { P.lastLoc = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }; res(P.lastLoc); }, () => res(null), { enableHighAccuracy: true, timeout: 15000, maximumAge: 20000 }));
    };
    const beaconPing = async () => {
      if (!me.online) return null;
      const l = await quietLoc(); if (!l || !me.online || !$('#onBtn')) return null;
      const r = await api('/api/mechanic/beacon', l);
      if (!r.ok || !$('#onBtn')) return null;
      openJobs = r.data.openJobs;
      if (!r.data.online) me = { ...me, online: false };
      paintOnline();
      return r.data;
    };
    paintOnline();
    $('#onBtn').onclick = async () => {
      if (pending) return;
      const want = !me.online; pending = true; locating = want; paintOnline();
      const l = want ? await getLoc() : null;
      locating = false;
      if (want && !l) { pending = false; paintOnline(); return; }
      const r = await api('/api/mechanic/status', { online: want, ...(l || {}) });
      pending = false;
      if (!$('#onBtn')) return;
      if (!r.ok) { toast(errText(r)); paintOnline(); return; }
      me = r.data; P.user = r.data; openJobs = null; paintOnline();
      if (me.online) { Presence.start(); beaconPing(); } else Presence.end();
      loadLists();
    };
    if (me.online) beaconPing();
    every(30000, beaconPing);
    // skills complete the profile (one fee point lower); each tap saves
    let skills = [...(u.skills || [])];
    const SKILLS = Object.keys(tt('skillNames'));
    const paintSkills = () => {
      const all = [...SKILLS, ...skills.filter((s) => !SKILLS.includes(s))];
      $('#skChips').innerHTML = all.map((s) => `<button type="button" class="chip${skills.includes(s) ? ' on' : ''}" data-sk="${esc(s)}" aria-pressed="${skills.includes(s)}">${skills.includes(s) ? ic('check', 14) : ''}${esc(tt('skillNames')[s] || s)}</button>`).join('');
    };
    paintSkills();
    // first run: what a new mechanic sets up before (and while) waiting for approval, each ticked from their own
    // profile and each opening the place where it is done. It goes away once all are done.
    const paintMSetup = () => {
      const box = $('#mSetup'); if (!box) return;
      const cur = { ...me, ...(P.user && P.user.id === me.id ? P.user : {}) };
      const kst = cur.kycStatus || (cur.kycVerified ? 'verified' : 'none');
      const steps = [
        { k: 'loc', done: !!cur.loc, label: tt('mSetupLoc') },
        { k: 'skills', done: skills.length > 0, label: tt('mSetupSkills') },
        { k: 'kyc', done: kst === 'verified', label: tt('mSetupKyc'), sub: kst === 'submitted' ? tt('kycSubmitted') : tt('mSetupKycWhy') },
        { k: 'upi', done: !!cur.upi, label: tt('setupUpi') },
      ];
      if (steps.every((x) => x.done)) { box.replaceChildren(); return; }
      const n = steps.filter((x) => x.done).length;
      const row = (x, i) => {
        const sub = x.done ? tt('setupDone') : x.sub;
        const inner = `<span class="setup-mark">${x.done ? ic('check', 18) : i + 1}</span><span class="setup-label">${esc(x.label)}${sub ? `<small class="muted">${esc(sub)}</small>` : ''}</span>`;
        if (x.done) return `<li class="done"><span class="setup-row">${inner}</span></li>`;
        return x.k === 'kyc' ? `<li><a class="setup-row" href="#/kyc">${inner}${ic('chev', 18)}</a></li>` : `<li><button class="setup-row" type="button" data-msetup="${x.k}">${inner}${ic('chev', 18)}</button></li>`;
      };
      box.innerHTML = `<div class="card setup-card"><h2>${esc(tt('mSetupTitle'))}</h2><p class="muted small">${esc(tt('setupSub', n, steps.length))}</p><ol class="plain setup-steps">${steps.map(row).join('')}</ol></div>`;
      $$('[data-msetup]', box).forEach((b) => { b.onclick = async () => {
        const k = b.dataset.msetup;
        if (k === 'loc') {
          b.disabled = true; const l = await getLoc(); if (!l) { b.disabled = false; return; }
          const ll = `${l.lat.toFixed(5)}, ${l.lng.toFixed(5)}`;
          const ok = await A.ui.ask({ title: tt('locAskT'), body: tt('locAskB', ll, l.acc ? Math.round(l.acc) : 0), yes: tt('locAskYes'), no: tt('cancel'), link: { href: `https://www.google.com/maps?q=${l.lat},${l.lng}`, text: tt('locMap') } });
          if (!ok) { b.disabled = false; return; }
          const x = await api('/api/me', { loc: l }); b.disabled = false;
          if (!x.ok) { toast(errText(x)); return; }
          P.user = x.data; me = { ...me, loc: x.data.loc }; toast(tt('locSet')); paintMSetup(); return;
        }
        const d = $('#mProf'); if (d) d.open = true;
        const t = k === 'skills' ? $('#skChips .chip') : $('#pf [name="upi"]');
        if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => t.focus({ preventScroll: true }), 300); }
      }; });
    };
    paintMSetup();
    $('#skChips').onclick = async (e) => {
      const b = e.target.closest('[data-sk]'); if (!b) return;
      const s = b.dataset.sk; const prev = skills;
      if (skills.includes(s)) skills = skills.filter((x) => x !== s); else if (skills.length >= 12) { toast(tt('skillsMax')); return; } else skills = [...skills, s];
      paintSkills(); const again = $(`#skChips [data-sk="${CSS.escape(s)}"]`); if (again) again.focus();
      const r = await api('/api/me', { skills });
      if (r.ok) { P.user = r.data; toast(tt('saved')); paintMSetup(); } else { skills = prev; paintSkills(); toast(errText(r)); }
    };
    // walk-in customers: the ones this mechanic added, one tap to start their next job
    const loadCust = async () => {
      const box = $('#myCust'); if (!box) return;
      const x = await api('/api/mechanic/customers'); if (!x.ok || !x.data.length) { box.innerHTML = ''; return; }
      box.innerHTML = `<h3 class="ledger-h">${esc(tt('myCustomers'))}</h3><ul class="plain cust-list">${x.data.slice(0, 30).map((c, i) => `<li><span><b>${esc(c.name)}</b><small class="muted">${[c.phone, c.vehicles && c.vehicles[0] && (c.vehicles[0].model || c.vehicles[0].reg), c.verified ? tt('custOnApp') : tt('custNotYet')].filter(Boolean).map(esc).join(' · ')}</small></span><button class="btn small ghost" data-ci="${i}" type="button">${esc(tt('custNew'))}</button></li>`).join('')}</ul>`;
      $$('[data-ci]', box).forEach((b) => { b.onclick = () => {
        const c = x.data[Number(b.dataset.ci)]; const f = $('#cf'); if (!c || !f) return;
        f.name.value = c.name; f.phone.value = c.phone; f.vehicle.value = (c.vehicles && c.vehicles[0] && [c.vehicles[0].model, c.vehicles[0].reg].filter(Boolean).join(' ')) || '';
        f.problem.focus(); f.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }; });
    };
    $('#walkIn').ontoggle = async (e) => {
      if (!e.target.open || !$('#custHint') || $('#custHint').textContent) return;
      loadCust();
      const x = await api('/api/rewards'); if (x.ok && $('#custHint')) $('#custHint').textContent = tt('custHint', x.data.incentives.own, x.data.incentives.onboardBonus);
    };
    const cf = $('#cf');
    if (cf) cf.onsubmit = async (e) => {
      e.preventDefault(); const f = e.target; const btn = $('button[type=submit]', f);
      if (!me.approved) return toast(tt('approveFirst'));
      btn.disabled = true;
      const loc = P.lastLoc || (await getLoc());
      const a = await api('/api/mechanic/customers', { name: f.name.value, phone: f.phone.value, vehicle: f.vehicle.value });
      if (!a.ok) { btn.disabled = false; return toast(errText(a)); }
      if (a.data.existing && !a.data.mine) toast(tt('existingCust'));
      const j = await api('/api/jobs/direct', { customerPhone: f.phone.value, customerName: f.name.value, problem: f.problem.value, vehicle: f.vehicle.value, loc });
      btn.disabled = false;
      if (!j.ok) return toast(errText(j));
      // a new customer gets the app's welcome message from the mechanic, on WhatsApp, before the bill is made
      if (a.data.joinText && (await A.ui.ask({ title: tt('walkInDone'), body: `${tt('inviteCust')}: “${a.data.joinText}”`, yes: tt('refShare'), no: tt('billTitle') }))) {
        window.open(`https://wa.me/91${encodeURIComponent(f.phone.value)}?text=${encodeURIComponent(a.data.joinText + ' ' + location.origin)}`, '_blank', 'noopener');
      } else if (!a.data.joinText) toast(tt('walkInDone'));
      location.hash = '#/job/' + j.data.id;
    };

    $('#voiceLog').onclick = () => { history.replaceState(null, '', location.pathname); A.mechanicFlow(); };
    $('#aiAskWork').onclick = () => { location.hash = '#/assistant'; };
    const URG_IC = { red: 'stop', amber: 'clock', green: 'calendar' };
    const urgOf = (j) => (j.sos || j.light === 'red' ? 'red' : j.light === 'green' ? 'green' : 'amber');
    // a request sent without GPS has a landmark instead of a distance: say where, never "null km"
    const reqCard = (j) => { const g = urgOf(j); const noGps = j.locApprox || j.km == null; return `<div class="req-card l-${g}"><div class="rq-top"><span class="urg urg-${g}">${ic(URG_IC[g], 16)}${esc(tt('urg')[g])}</span>${noGps ? '' : `<span class="dist">${esc(tt('kmN', j.km))}</span>`}</div>
      <b class="rq-title">${esc(probText(j))}</b>
      <small>${[j.vehicle, ago(j.createdAt), !noGps && j.eta ? tt('aboutMin', j.eta) : ''].filter(Boolean).map(esc).join(' · ')}</small>
      ${noGps ? `<p class="rq-nogps">${ic('pin', 16)}<span>${esc(tt('noGpsLine', j.landmark || '—'))}</span></p>` : ''}
      ${j.estimate ? `<div class="rq-est">${esc(tt('estimate'))}: <b>${money(j.estimate.min)} – ${money(j.estimate.max)}</b></div>` : ''}
      <button class="btn rq-accept" data-accept="${esc(j.id)}" type="button">${ic('check', 20)}${esc(tt('acceptJob'))}</button>
      <a class="rq-view" href="#/job/${esc(encodeURIComponent(j.id))}">${esc(tt('viewJob'))}</a></div>`; };
    // what the mechanic does next on a job he holds, in his own words (never the customer's "Mechanic assigned")
    const nextStep = (j) => {
      const who = j.customer ? j.customer.name : tt('roles').customer;
      if (['accepted', 'en_route'].includes(j.status)) return tt('mGoTo', who) + (j.eta ? ' · ' + tt('minN', j.eta) : '');
      if (j.status === 'billed' && j.payState === 'claimed') return tt('mjUpiTitle', firstName(j.customer) || tt('roles').customer);
      return { arrived: tt('mAtCust'), working: tt('mMakeBill'), billed: tt('mWaitPay') }[j.status] || tt('jobStatus')[j.status] || '';
    };
    // a new nearby request rings like the shop's order alert, so a phone in the pocket is heard
    const seenReq = new Set(); let primed = false;
    const ring = (list) => {
      toast(list.map((j) => tt('newReq', probText(j))).join(' · '));
      try { const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC(); [880, 1320, 880].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.connect(g); g.connect(ac.destination); o.frequency.value = f; const t = ac.currentTime + i * 0.2; g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.start(t); o.stop(t + 0.4); }); } catch (e) { /* no audio */ }
      try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) { /* no vibration */ }
    };
    const paintBox = (box, html, bind) => { if (box.dataset.html === html) return; box.dataset.html = html; box.innerHTML = html; bind(box); };
    let wFails = 0;
    const failed = (r) => { if (r.status === 401) return; wFails += 1; loadFail($('#wFail'), () => loadLists(), false, failWhy(r, 'jobs_unloaded', wFails)); };
    const accepting = new Set(); // job ids whose accept is on its way: a repaint while polling keeps their button disabled
    const loadLists = async () => {
      const mine = await api('/api/jobs/mine');
      if (!$('#near')) return;
      if (!mine.ok) failed(mine);
      if (mine.ok) {
        const act = mine.data.filter((j) => j.you === 'mechanic' && !['completed', 'cancelled'].includes(j.status));
        paintBox($('#active'), act.map((j) => { const go = ['accepted', 'en_route'].includes(j.status); return `<button class="live-card" data-job="${esc(j.id)}" type="button">${pulse(j)}<div><b>${esc(nextStep(j))}</b><small>${[probText(j), go ? j.vehicle : j.customer && j.customer.name].filter(Boolean).map(esc).join(' · ')}</small></div>${ic('chev', 20)}</button>`; }).join(''),
          (box) => $$('[data-job]', box).forEach((b) => { b.onclick = () => { location.hash = '#/job/' + b.dataset.job; }; }));
        const month = new Date().toISOString().slice(0, 7); const today = new Date().toISOString().slice(0, 10);
        const done = mine.data.filter((j) => j.you === 'mechanic' && j.status === 'completed');
        const at = (j) => ((j.timeline || []).find((t) => t.s === 'completed') || {}).at || j.createdAt;
        $('#earn').textContent = compact(done.filter((j) => at(j).startsWith(month)).reduce((a, j) => a + (j.bill ? j.bill.total : 0), 0));
        $('#earnToday').textContent = money(done.filter((j) => at(j).startsWith(today)).reduce((a, j) => a + (j.bill ? j.bill.total : 0), 0));
        $('#jobsToday').textContent = String(done.filter((j) => at(j).startsWith(today)).length);
        // the mechanic's own history: open a past job, and rate customers not rated yet
        const past = mine.data.filter((j) => j.you === 'mechanic' && ['completed', 'cancelled'].includes(j.status)).slice(0, 5);
        $('#recentSec').hidden = !past.length;
        paintBox($('#recentList'), past.map((j) => { const unrated = j.status === 'completed' && j.customer && !(j.rated || []).includes(j.customer.id);
          const moneyOpen = j.disputed || ['confirming', 'claimed', 'disputed'].includes(j.payState);
          return `<a class="row-card" href="#/job/${esc(encodeURIComponent(j.id))}"><span class="ri">${ic('wrench', 18)}</span><div><b>${esc(probText(j))}</b><small>${[j.customer && j.customer.name, j.bill ? money(j.bill.total) : '', ago(at(j))].filter(Boolean).map(esc).join(' · ')}</small></div>${unrated && !moneyOpen ? `<span class="chip-status s-billed rate-chip">${A.STAR}${esc(tt('rateBtn'))}</span>` : jobChip(j)}</a>`; }).join(''), () => {});
      }
      let html;
      if (me.online && me.approved) {
        if ($('#nearSec')) $('#nearSec').hidden = false;
        if ($('#mechWait')) $('#mechWait').hidden = true;
        const here = P.lastLoc || me.loc;
        const near = await api(`/api/jobs/nearby${here ? `?lat=${here.lat}&lng=${here.lng}` : ''}`);
        if (!$('#near')) return;
        if (near.ok) {
          const fresh = near.data.filter((j) => !seenReq.has(j.id));
          near.data.forEach((j) => seenReq.add(j.id));
          if (primed && fresh.length) ring(fresh);
          primed = true;
        } else { // the last list stays (or nothing, before the first one): never "no requests nearby" after an error
          failed(near);
          if (!$('#near').dataset.html) paintBox($('#near'), '', () => {});
          return;
        }
        if (mine.ok) { wFails = 0; $('#wFail').replaceChildren(); }
        html = near.data.length ? near.data.map(reqCard).join('')
          : `<p class="empty">${ic('pin', 26)}<span>${esc(tt('noRequests'))}</span><span class="empty-help">${esc(tt('reqEmptyHelp'))}</span></p>`;
        // the time-critical state, as a sign: someone near is waiting for a mechanic
        const top = near.ok && near.data[0];
        paintBox($('#ptAlert'), top ? ptAlert(tt('alertReq', near.data.length), [probText(top), top.locApprox || top.km == null ? top.landmark : tt('kmN', top.km)].filter(Boolean).join(' · '), `<button class="btn big" type="button" data-to-near>${esc(tt('alertReqGo'))}</button>`) : '',
          (box) => { const g = $('[data-to-near]', box); if (g) g.onclick = () => { $('#near').scrollIntoView({ behavior: 'smooth', block: 'start' }); const a = $('#near [data-accept]'); if (a) setTimeout(() => a.focus({ preventScroll: true }), 400); }; });
      } else {
        if (mine.ok) { wFails = 0; $('#wFail').replaceChildren(); }
        paintBox($('#ptAlert'), '', () => {});
        // before approval the banner above says it once, with what happens next; the empty list would only repeat it
        const ns = $('#nearSec'); if (ns) ns.hidden = !me.approved;
        const mw = $('#mechWait'); if (mw) mw.hidden = !!me.approved;
        html = me.approved ? `<p class="empty">${ic('bolt', 26)}<span>${esc(tt('reqOffTitle'))}</span><span class="empty-help">${esc(tt('reqOffHelp'))}</span></p>` : '';
      }
      paintBox($('#near'), html, (box) => $$('[data-accept]', box).forEach((b) => {
        b.disabled = accepting.has(b.dataset.accept);
        b.onclick = async () => {
          const id = b.dataset.accept;
          if (accepting.has(id)) return;
          accepting.add(id); b.disabled = true;
          try {
            const r = await api(`/api/jobs/${id}/accept`, {});
            if (r.ok) location.hash = '#/job/' + id; else toast(errText(r));
          } finally {
            accepting.delete(id); b.disabled = false;
            if (location.hash === '#/work') await loadLists(); // a stale offer that someone else took disappears
          }
        };
      }));
    };
    // what the mechanic logged by voice (work and amount) and the reminders set with it; each in the reader's language
    let logShown = 5;
    const dayOf = (d) => { try { return new Date(String(d).length === 10 ? d + 'T00:00:00' : d).toLocaleDateString(A.S.lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' }); } catch (e) { return String(d); } };
    const loadLog = async () => {
      const [lg, rm] = await Promise.all([api('/api/service-log'), api('/api/reminders')]);
      if (!$('#logSec')) return;
      if (lg.ok) {
        const all = lg.data; $('#logSec').hidden = !all.length; $('#logCount').textContent = all.length ? String(all.length) : '';
        const work = (x) => (x.workI18n && x.workI18n[A.S.lang]) || x.work || '';
        paintBox($('#logList'), all.slice(0, logShown).map((x) => `<div class="row-card static"><span class="ri">${ic('wrench', 18)}</span><div><b>${esc(work(x))}</b><small>${[x.owner, x.vehicle, dayOf(x.createdAt)].filter(Boolean).map(esc).join(' · ')}</small></div><b class="lg-amt">${money(x.amount)}</b></div>`).join('')
          + (all.length > logShown ? `<button class="btn ghost" type="button" data-logmore>${esc(tt('showMore'))} (${all.length - logShown})</button>` : ''),
        (box) => { const b = $('[data-logmore]', box); if (b) b.onclick = () => { logShown += 10; loadLog(); }; });
      } else if (lg.status !== 401 && !$('#logList').dataset.html) $('#logSec').hidden = true;
      if (rm.ok) {
        $('#remSec').hidden = !rm.data.length; $('#remCount').textContent = rm.data.length ? String(rm.data.length) : '';
        paintBox($('#remList'), rm.data.slice(0, 10).map((r) => `<div class="row-card static" data-rem="${esc(r.id)}"><span class="ri">${ic('calendar', 18)}</span><div><b>${esc(tt(r.overdue ? 'remOverdueM' : 'remDueM', dayOf(r.due)))}</b><small>${[r.owner, r.vehicle].filter(Boolean).map(esc).join(' · ')}</small></div><button class="btn ghost small" type="button" data-remdone aria-label="${esc(tt('remDoneT', r.owner || ''))}">${ic('check', 16)}${esc(tt('remDoneM'))}</button></div>`).join(''),
        (box) => $$('[data-remdone]', box).forEach((b) => { b.onclick = async () => {
          b.disabled = true; const id = b.closest('[data-rem]').dataset.rem;
          const x = await api(`/api/reminders/${encodeURIComponent(id)}/done`, {}); if (!x.ok) { b.disabled = false; toast(errText(x)); return; }
          toast(tt('saved')); loadLog();
        }; }));
      }
    };
    await loadLists();
    every(6000, loadLists);
    loadLog();
    every(60000, loadLog);
  }

  // ---------------------------------------------------- vehicle service book ----
  async function renderGarage() {
    const u = await guard(['customer'], '#/garage');
    if (!u) return;
    const root = page(`<div class="page-head"><h1>${esc(tt('garage'))}</h1></div><p class="muted small">${esc(tt('garageS'))}</p>
      <div class="kpis" id="gKpis">${skeleton(2)}</div>
      <section><div class="sec-head"><h2>${esc(tt('upNext'))}</h2><button class="btn ghost small" id="remAddBtn" type="button">${ic('plus', 16)}${esc(tt('remAdd'))}</button></div>
        <form class="card form rem-form" id="remForm" hidden></form><div id="gUp">${skeleton(1)}</div></section>
      <section><h2>${esc(tt('vehicles'))}</h2><div class="stack" id="gVeh">${skeleton(2)}</div></section>
      <section><h2>${esc(tt('otherWork'))}</h2><div id="gHist">${skeleton(3)}</div></section>`);
    const day = (d) => { try { return new Date(d + 'T00:00:00').toLocaleDateString(A.S.lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return d; } };
    const daysTo = (d) => Math.round((Date.parse(d + 'T00:00:00') - Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00')) / 86400000);
    const vehOpts = (u.vehicles || []).map(vehLabel);
    const form = $('#remForm', root);
    const openForm = () => {
      if (!vehOpts.length) { form.hidden = false; form.innerHTML = `<p class="warn-line">${esc(tt('remNoVeh'))}</p><div class="btn-row"><button class="btn" type="button" data-to-me>${esc(tt('addVehicleChip'))}</button></div>`; $('[data-to-me]', form).onclick = () => { location.hash = '#/me'; }; return; }
      const in3m = new Date(); in3m.setMonth(in3m.getMonth() + 3);
      form.innerHTML = `<label class="field"><span>${esc(tt('remWhat'))}</span><select name="kind">${Object.entries(tt('remKinds')).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
        <label class="field"><span>${esc(tt('remVehicle'))}</span><select name="vehicle">${vehOpts.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}</select></label>
        <label class="field"><span>${esc(tt('remDue'))}</span><input name="due" type="date" required min="${new Date().toISOString().slice(0, 10)}" value="${in3m.toISOString().slice(0, 10)}"></label>
        <label class="field"><span>${esc(tt('remNote'))}</span><input name="note" maxlength="80"></label>
        <p class="field-err" id="remErr" role="alert" hidden></p>
        <div class="btn-row"><button class="btn ghost" type="button" data-cancel>${esc(tt('cancel'))}</button><button class="btn" type="submit">${esc(tt('remSave'))}</button></div>`;
      form.hidden = false; $('#remAddBtn').hidden = true;
      $('[data-cancel]', form).onclick = () => { form.hidden = true; $('#remAddBtn').hidden = false; $('#remAddBtn').focus(); };
      form.kind.focus();
    };
    form.onsubmit = async (e) => {
      e.preventDefault(); const b = form.querySelector('[type=submit]'); b.disabled = true;
      const r = await api('/api/garage/reminders', { kind: form.kind.value, vehicle: form.vehicle.value, due: form.due.value, note: form.note.value });
      b.disabled = false;
      if (!r.ok) { const er = $('#remErr', form); er.textContent = errText(r); er.hidden = false; return; }
      toast(tt('remSaved')); renderGarage();
    };
    $('#remAddBtn', root).onclick = openForm;
    const [g, f] = await Promise.all([api('/api/garage'), api('/api/fleet')]);
    if (!$('#gKpis')) return;
    if (!g.ok) { $('#gKpis').innerHTML = ''; $('#gUp').innerHTML = `<p class="empty">${esc(errText(g))}</p>`; return; }
    const t = f.ok ? f.data.totals : null;
    $('#gKpis').innerHTML = t && (t.repairs || t.parts || t.spend) // the totals wait for a first record: four zero tiles say nothing
      ? `${kpi(tt('spendAll'), esc(compact(t.spend)))}${kpi(tt('thisMonth'), esc(compact(t.thisMonth)))}${kpi(tt('repairs'), String(t.repairs))}${kpi(tt('partsCount'), String(t.parts))}`
      : '';
    $('#gKpis').hidden = !$('#gKpis').innerHTML;
    const up = g.data.upNext || [];
    const kindName = (k) => (tt('remKinds')[k] || tt('remKinds').service);
    const PAPER_KINDS = ['insurance', 'permit', 'fitness', 'puc']; // papers are renewed; a service is done
    $('#gUp').innerHTML = up.length
      ? `<div class="list">${up.map((r) => { const n = daysTo(r.due); return `<div class="row-card static rem-row${n <= 7 ? ' soon' : ''}"><span class="ri">${ic(PAPER_KINDS.includes(r.kind) ? 'book' : 'wrench', 18)}</span><div><b>${esc(kindName(r.kind))} · ${esc(day(r.due))}</b><small>${esc(r.vehicle || '—')} · ${esc(n < 0 ? tt('remLate', -n) : tt('remIn', n))}${r.note ? ' · ' + esc(r.note) : ''}${r.customerId ? '' : ' · ' + esc(tt('remFromMech'))}</small></div><button class="btn ghost small" data-rdone="${esc(r.id)}" type="button" aria-label="${esc(tt('remDoneAria', kindName(r.kind), r.vehicle || ''))}">${ic('check', 16)}${esc(tt(PAPER_KINDS.includes(r.kind) ? 'remRenewed' : r.kind === 'service' ? 'remServiced' : 'remDone'))}</button></div>`; }).join('')}</div>`
      : `<p class="empty">${ic('clock', 26)}<span>${esc(tt('remNone'))}</span></p>`;
    // marking a reminder done removes it, so it waits 5 seconds with an Undo first
    $$('[data-rdone]', root).forEach((b) => { b.onclick = () => {
      const row = b.closest('.rem-row'); const keep = row.innerHTML; let undone = false;
      row.classList.add('rem-pending');
      row.innerHTML = `<span class="ri">${ic('check', 18)}</span><div><b>${esc(tt('remMarked'))}</b></div><button class="btn ghost small" type="button">${esc(tt('undo'))}</button>`;
      $('button', row).onclick = () => { undone = true; row.classList.remove('rem-pending'); row.innerHTML = keep; renderGarage(); };
      setTimeout(async () => {
        if (undone || !row.isConnected) return;
        const r = await api(`/api/garage/reminders/${encodeURIComponent(b.dataset.rdone)}/done`, {});
        if (!r.ok) { toast(errText(r)); renderGarage(); return; }
        toast(tt('remDoneOk')); renderGarage();
      }, 5000);
    }; });
    const veh = g.data.vehicles || [];
    const histTitle = (x) => (x.titleI18n && x.titleI18n[A.S.lang]) || (x.kind === 'part' ? A.titleCase(x.title) : x.title);
    $('#gVeh').innerHTML = veh.length
      ? veh.map((v) => `<div class="card svc-veh"><div class="person-row"><span class="ri">${ic('truck', 20)}</span><div class="pr-main"><b>${esc(v.model || '—')}</b><small>${esc([v.reg, `${tt('spendAll')} ${money(v.spend || 0)}`, `${v.services} ${tt('repairs')}`, v.lastAt ? `${tt('lastService')} ${ago(v.lastAt)}` : ''].filter(Boolean).join(' · '))}</small></div></div>
        ${(v.history || []).length ? `<ul class="plain cart-lines">${v.history.map((x, i) => `<li${i >= 5 ? ' hidden' : ''}><span>${esc(histTitle(x))}</span><b>${money(x.amount || 0)}</b><small class="muted">${esc(ago(x.at))}</small></li>`).join('')}</ul>${v.history.length > 5 ? `<button class="btn ghost small" type="button" data-allhist>${esc(tt('showMore', v.history.length - 5))}</button>` : ''}` : ''}</div>`).join('')
      : `<div class="empty">${ic('truck', 26)}<span>${esc(tt('noVehRec'))}</span><button class="btn small" type="button" data-addveh>${ic('plus', 16)}${esc(tt('addVehicleChip'))}</button></div>`;
    const av = $('[data-addveh]', root); if (av) av.onclick = () => { location.hash = '#/me'; setTimeout(() => { const b = $('#vehAdd'); if (b) b.click(); }, 600); };
    // work already listed under a vehicle card is not repeated: this section keeps parts orders and work for other vehicles
    $$('[data-allhist]', root).forEach((b) => { b.onclick = () => { $$('li[hidden]', b.closest('.svc-veh')).forEach((li) => { li.hidden = false; }); b.remove(); }; });
    const seen = new Set(veh.flatMap((v) => (v.history || []).map((x) => `${x.at}|${x.title}`)));
    const hist = (g.data.history || []).filter((x) => !seen.has(`${x.at}|${x.title}`));
    $('#gHist').closest('section').hidden = !hist.length && veh.length > 0;
    $('#gHist').innerHTML = hist.length
      ? `<div class="list">${hist.slice(0, 12).map((x) => `<div class="row-card static"><span class="ri">${ic(x.kind === 'part' ? 'box' : 'wrench', 18)}</span><div><b>${esc(histTitle(x))}</b><small>${x.vehicle ? esc(x.vehicle) + ' · ' : ''}${money(x.amount || 0)} · ${esc(ago(x.at))}</small></div>${x.kind === 'part' ? statusChip('orderStatus', 'delivered') : statusChip('jobStatus', 'completed')}</div>`).join('')}</div>`
      : `<p class="empty">${ic('truck', 26)}<span>${esc(tt('noService'))}</span></p>`;
    if (!veh.length && !hist.length && !up.length && !(u.vehicles || []).length) await garageEmpty(root);
  }
  /** An empty service book: one way in, "add a vehicle", named after the vehicle of the last request when there was one. */
  async function garageEmpty(root) {
    $$('section', root).forEach((s) => { s.hidden = true; }); // no three empty sections flashing while the last vehicle loads
    $('#gKpis').hidden = true;
    const jr = await api('/api/jobs/mine');
    if (!$('#gVeh') || !root.isConnected) return;
    const last = jr.ok ? (jr.data || []).filter((j) => j.you === 'customer' || !j.you).map((j) => String(j.vehicle || '').trim()).find(Boolean) : '';
    const model = last && !last.includes(' · ') ? last.slice(0, 40) : '';
    $$('section', root).forEach((s) => { s.hidden = true; });
    $('#gKpis').hidden = true;
    const box = el(`<div class="empty svc-empty">${ic('book', 28)}<b>${esc(tt('svcEmptyT'))}</b><span>${esc(tt('svcEmptyB'))}</span><button class="btn big" type="button">${ic('plus', 18)}<span>${esc(tt('svcAddVeh', model ? (A.vName ? A.vName(model) : model) : ''))}</span></button></div>`);
    $('#gKpis').after(box);
    $('button', box).onclick = () => {
      location.hash = '#/me';
      setTimeout(() => { const b = $('#vehAdd'); if (b) b.click(); const m = $('#vf [name=model]'); if (m && model && !m.value) m.value = model; }, 600);
    };
  }

  // ------------------------------------------------------------- customer orders ----
  const ORDER_STEPS = ['placed', 'packed', 'out_for_delivery', 'delivered'];
  const ORDER_LIVE = ['awaiting_store', 'quoting', 'placed', 'packed', 'out_for_delivery'];
  const orderPays = async () => { const r = await api('/api/payments'); return r.ok ? r.data.filter((p) => p.contextType === 'order') : []; };
  /** A stocked part whose English or Hindi name a bill line says exactly (a typed or spoken line can be one too). */
  const stockByName = (label) => { const l = String(label || '').trim().toLowerCase(); return l ? ((A.S.cfg && A.S.cfg.parts) || []).find((p) => String(p.en || '').toLowerCase() === l || p.hi === String(label).trim()) : null; };
  /** A bill line's name: a stocked part in the reader's language while the line still says that part; words the mechanic changed stay as typed. */
  const billItemName = (it) => {
    const p = (it.partId && ((A.S.cfg && A.S.cfg.parts) || []).find((x) => x.id === it.partId)) || stockByName(it.label);
    return p && stockByName(it.label) === p ? A.pick(p) : it.label;
  };
  /** A stocked part shows its Hindi name in Hindi; catalogue parts keep the catalogue's name. */
  const partLabel = (name, partId) => { const p = partId && A.S.lang === 'hi' && ((A.S.cfg && A.S.cfg.parts) || []).find((x) => x.id === partId); return p && p.hi ? p.hi : A.titleCase(name || ''); };
  /** An order's name: one part (Hindi name for stocked parts) × qty, or a cart as its first part + "2 more" in the reader's language. */
  const orderName = (o) => {
    const ls = o.lines || [];
    if (ls.length > 1) return `${partLabel(ls[0].name, ls[0].partId)} ${tt('moreItems', ls.length - 1)}`;
    return `${partLabel((ls[0] && ls[0].name) || o.part, (ls[0] && ls[0].partId) || o.partId)} × ${(ls[0] && ls[0].qty) || o.qty}`;
  };
  /** The store's badge is dropped when its name already says "Warehouse". */
  const whTag = (s) => (s ? whBadge(s.name, s.warehouse) : ''); // the shared helper drops the badge when the name already says it
  /** "Due today / tomorrow / 14 Dec", worked out now from the stored date; late when the day has passed. */
  const istToday = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  const dueLabel = (o) => {
    if (!ORDER_LIVE.includes(o.status)) return null;
    if (!o.deliveryDate) return o.delivery && tt('deliveryDay')[o.delivery] ? { text: tt('deliverBy', tt('deliveryDay')[o.delivery]) } : null;
    const today = istToday(); const tom = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
    const day = new Date(o.deliveryDate + 'T00:00:00Z').toLocaleDateString(A.S.lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    if (o.deliveryDate < today) return { text: tt('overdueSince', day), late: true };
    return { text: o.deliveryDate === today ? tt('dueToday') : o.deliveryDate === tom ? tt('dueTomorrow') : tt('dueOn', day) };
  };
  const viewerOf = (o, u) => (o.customerId === u.id ? 'customer' : u.role === 'shop' ? 'store' : u.role === 'rider' ? 'rider' : ['admin', 'accountant'].includes(u.role) ? 'staff' : 'other');

  async function renderOrders() {
    const u = await guard(['customer', 'mechanic', 'shop'], '#/orders');
    if (!u) return;
    page(`<div class="page-head"><h1>${esc(tt('myOrders'))}</h1><button class="btn small" id="newOrder" type="button">${ic('plus', 16)}${esc(tt('orderNew'))}</button></div><a class="row-card" href="#/market/orders"><span class="ri">${ic('cart', 18)}</span><div><b>${esc(tt('mkOrders'))}</b><small>${esc(tt('mkOrdersS'))}</small></div>${ic('chev', 18)}</a><div id="olist" class="stack">${skeleton(2)}</div>`);
    $('#newOrder').onclick = () => orderSheet({});
    let oFails = 0;
    const load = async () => {
      const [r, pays] = await Promise.all([api('/api/orders/mine'), orderPays()]);
      const box = $('#olist'); if (!box) return;
      if (!r.ok) { if (r.status !== 401 && (++oFails >= 2 || !box.dataset.key)) loadFail(box, () => { oFails = 1; load(); }, !!box.dataset.key, r.status === 429 ? r : box.dataset.key ? null : { data: { error: 'orders_unloaded' } }); return; }
      oFails = 0; const lf = box.querySelector(':scope > .load-fail'); if (lf) lf.remove();
      const mine = r.data.filter((o) => o.customerId === u.id);
      const nb = $('#newOrder'); if (nb) nb.hidden = !mine.length; // with no orders the empty state's one button is the way in
      if (!mine.length) { box.innerHTML = `<div class="empty">${ic('box', 28)}<span>${esc(tt('noOrders'))}</span><button class="btn" type="button" data-new>${ic('plus', 18)}<span>${esc(tt('newOrderTitle'))}</span></button></div>`; $('[data-new]', box).onclick = () => orderSheet({}); return; }
      if (typingIn('#olist form') || $('#olist details[open]')) return;
      const key = JSON.stringify([istToday(), mine.map((o) => [o.id, o.status, o.due, o.riderLoc, !!o.deliveryLoc, o.offer && o.offer.shopId, (o.quotes || []).map((q) => q.status), o.rated, o.ret && o.ret.status, o.refundOwed, o.refunded, o.cancelRequest]), pays.map((p) => p.id + p.status)]);
      if (key === box.dataset.key) return;
      box.dataset.key = key;
      // Active: full cards only where something is needed now (on its way, money to pay or confirm, a quote to pick,
      // a refund or a return in progress, a cancellation asked for). Everything else is one row that opens #/order/<id>,
      // where the invoice, the return and the rating live: one tap away, never lost.
      const needsNow = (o) => ORDER_LIVE.includes(o.status) || o.due > 0 || o.refundOwed > 0 || (o.cancelRequest && !o.cancelRequest.decided)
        || (o.ret && ['requested', 'approved', 'received'].includes(o.ret.status)) || pays.some((p) => p.contextId === o.id && ['recorded', 'claimed'].includes(p.status));
      const active = mine.filter(needsNow);
      const delivered = mine.filter((o) => !active.includes(o) && o.status === 'delivered');
      const past = mine.filter((o) => !active.includes(o) && o.status !== 'delivered').slice(0, 15);
      box.innerHTML = '';
      if (active.length) {
        box.appendChild(el(`<h2 class="past-head">${esc(tt('secActive'))}</h2>`));
        active.forEach((o) => box.appendChild(orderCard(o, load, pays, { viewer: 'customer' })));
      }
      const rows = (list, head, limit) => {
        if (!list.length) return;
        box.appendChild(el(`<h2 class="past-head">${esc(head)}</h2>`));
        const wrap = el('<div class="list order-rows"></div>');
        list.forEach((o, i) => { const r = el(orderRow(o)); if (limit && i >= limit) r.hidden = true; wrap.appendChild(r); });
        box.appendChild(wrap);
        if (limit && list.length > limit) {
          const more = el(`<button class="btn ghost show-more" type="button">${esc(tt('showMore', list.length - limit))}</button>`);
          more.onclick = () => { $$('.row-card[hidden]', wrap).forEach((r) => { r.hidden = false; }); more.remove(); };
          box.appendChild(more);
        }
      };
      rows(delivered, tt('secDelivered'), 5);
      rows(past, tt('pastOrders'), 0);
      countdowns(box);
    };
    await load();
    every(4000, load);
  }

  /** One order on its own page (#/order/<id>): the same card, with only the actions this viewer may take. */
  async function renderOrder(id) {
    const u = await guard(null, '#/order/' + id);
    if (!u) return;
    page(skeleton(2));
    const first0 = await api('/api/orders/' + encodeURIComponent(id));
    if (!first0.ok && first0.status !== 401 && (!first0.status || first0.status >= 500 || first0.status === 429)) {
      const rootF = page(`<div class="page-head">${backBtn()}<h1>${esc(tt('myOrders'))}</h1></div><div id="oFail"></div>`);
      loadFail($('#oFail', rootF), () => { if ((location.hash || '').startsWith('#/order/')) renderOrder(id); }, false, first0.status === 429 ? first0 : { data: { error: 'order_unloaded' } });
      return;
    }
    if (!first0.ok) { page(`<div class="page-head">${backBtn()}<h1>${esc(tt('myOrders'))}</h1></div><div class="card stack"><p>${esc(errText(first0))}</p><a class="btn" href="${homeOf(u)}">${esc(tt('goHome'))}</a></div>`); return; }
    page(`<div class="page-head">${backBtn()}<h1>${esc(tt('orderTitle', first0.data.id))}</h1></div><div id="odet" class="stack"></div>`);
    let oFails = 0;
    const load = async () => {
      const box = $('#odet'); if (!box || typingIn('#odet form') || $('#odet details[open]')) return;
      const [r, pays] = await Promise.all([api('/api/orders/' + encodeURIComponent(id)), orderPays()]);
      if (!$('#odet')) return;
      if (!r.ok) { if (r.status !== 401 && ++oFails >= 2) loadFail(box, () => { oFails = 1; load(); }, true, r.status === 429 ? r : null); return; }
      oFails = 0; const lf = box.querySelector(':scope > .load-fail'); if (lf) lf.remove();
      const key = JSON.stringify([istToday(), r.data.status, r.data.due, r.data.riderLoc, !!r.data.deliveryLoc, (r.data.quotes || []).map((q) => q.status), r.data.rated, r.data.ret && r.data.ret.status, r.data.refunded, r.data.refundOwed, r.data.cancelRequest, pays.map((p) => p.id + p.status)]);
      if (key === box.dataset.key) return;
      box.dataset.key = key; box.innerHTML = '';
      box.appendChild(orderCard(r.data, load, pays, { viewer: viewerOf(r.data, u) }));
      countdowns(box);
    };
    await load();
    every(4000, load);
  }

  /** One delivered or closed order as a row: part × qty · store · date · total, and at most one hint of what is left to do. */
  function orderRow(o) {
    const day = (iso) => new Date(iso).toLocaleDateString(A.S.lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' });
    const recent = Date.now() - Date.parse(o.deliveredAt || o.createdAt) < 7 * 86400000;
    const hint = dpOpen(o) ? { t: tt('dpTitle'), k: 'warn' } // [partner screens] a delivery on hold
      : o.ret && o.ret.status === 'refunded' ? { t: tt('hintRefunded', money(o.ret.refunded || o.refunded || 0)), k: 'ok' }
      : o.refunded > 0 ? { t: tt('hintRefunded', money(o.refunded)), k: 'ok' }
        : o.status === 'delivered' && recent && [o.rider, o.shop].some((p) => p && !(o.rated || []).includes(p.id)) ? { t: tt('hintRate'), k: 'star' }
          : o.returnOpen && o.returnUntil ? { t: tt('hintReturn', day(o.returnUntil)), k: 'info' } : null;
    const meta = [o.shop && o.shop.name, day(o.deliveredAt || o.createdAt), o.total ? money(o.total) : ''].filter(Boolean).join(' · ');
    return `<a class="row-card order-row" href="#/order/${esc(o.id)}"><span class="ri">${ic('box', 18)}</span><div><b>${esc(orderName(o))}</b><small>${esc(meta)}</small></div>${hint ? `<span class="hint-chip ${hint.k}">${hint.k === 'star' ? A.STAR : ''}${esc(hint.t)}</span>` : o.status !== 'delivered' ? statusChip('orderStatus', o.status) : ''}${ic('chev', 18)}</a>`;
  }

  /** Refund state in words: owed, paid back (when and the reference), or part paid back. */
  function refundLines(o) {
    const out = [];
    const day = (iso) => new Date(iso).toLocaleDateString(A.S.lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' });
    (o.refunds || []).forEach((x) => out.push(`<p class="ok-line">${ic('check', 18)}<span>${esc(tt('refundedLine', money(x.amount), day(x.at), x.reference))}</span></p>`));
    if (o.refundOwed > 0 && o.refunded > 0) out.push(`<p class="muted small">${esc(tt('refundPartial', money(o.refunded), money(o.refunded + o.refundOwed)))}</p>`);
    if (o.refundOwed > 0) out.push(`<p class="info-line">${ic('rupee', 18)}<span>${esc(tt('refundOwedLine', money(o.refundOwed)))}</span></p>`);
    return out.join('');
  }

  function orderCard(o, reload, pays, opts = {}) {
    const viewer = opts.viewer || 'customer';
    const isCust = viewer === 'customer'; const isStore = viewer === 'store' || viewer === 'staff';
    const idx = ORDER_STEPS.indexOf(o.status);
    const myPays = (pays || []).filter((p) => p.contextId === o.id);
    const toConfirm = myPays.filter((p) => p.status === 'recorded' && p.recordedBy !== o.customerId && !(p.disputeUntil && Date.parse(p.disputeUntil) < Date.now()));
    const claimed = myPays.filter((p) => p.status === 'claimed' || (p.status === 'recorded' && p.recordedBy === o.customerId));
    const won = (o.quotes || []).find((q) => q.status === 'won');
    const due = dueLabel(o);
    const when = [due ? due.text : '', ORDER_LIVE.includes(o.status) && won && won.etaHours ? tt('etaIn', won.etaHours) : ''].filter(Boolean).join(' · ');
    const c = el(`<div class="card order-card"><div class="oc-head"><span class="ri">${ic('box', 20)}</span><div><b>${esc(orderName(o))}</b><small>${esc(o.id)}${o.catalogueCode ? ' · ' + esc(o.catalogueCode) : ''} · ${esc(ago(o.createdAt))}</small>${when ? `<small class="oc-when${due && due.late ? ' late' : ''}">${ic('clock', 14)}${esc(when)}</small>` : ''}</div>${statusChip('orderStatus', o.status)}</div>
      ${idx >= 0 ? `<ol class="steps4">${ORDER_STEPS.map((s, i) => `<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}"><i></i><span>${esc(tt('orderStatus')[s])}</span></li>`).join('')}</ol>` : ''}${linesHtml(o)}</div>`);
    if (o.status === 'no_store' && o.problems && o.problems.length) c.appendChild(el(`<div class="warn-line"><p>${esc(tt('cartProblem'))}</p><ul class="plain">${o.problems.map((l) => `<li>${esc(partLabel(l.name, l.partId || ((o.lines || []).find((x) => x.code === l.code) || {}).partId))} × ${l.qty}</li>`).join('')}</ul></div>`));
    // [partner screens] a delivery stopped after pickup: the customer reads why in their words, the store and staff in theirs
    if (dpOpen(o)) c.appendChild(el(`<p class="warn-line dp-line">${ic('hazard', 18)}<span>${esc(isCust ? tt('dpCust', tt('dpWhyCust')[o.deliveryProblem.reason] || '') : `${tt('dpTitle')}: ${tt('dpWhy')[o.deliveryProblem.reason] || ''}`)}</span></p>`));
    if (o.status === 'awaiting_store' && o.offer) {
      c.appendChild(el(`<div class="wait-box"><span class="radar small"></span><div><b>${esc(tt('waitingStore', o.offer.shop ? o.offer.shop.name : ''))}</b>${whTag(o.offer.shop)}${cd(o.offer.expiresAt, 10)}</div></div>`));
    }
    if (o.status === 'quoting') {
      const quoted = o.quotes.filter((q) => q.status === 'quoted');
      const cheapest = quoted.length ? Math.min(...quoted.map((q) => q.total)) : null;
      const fastest = quoted.length ? Math.min(...quoted.map((q) => q.etaHours)) : null;
      c.appendChild(el(`<div class="wait-box"><span class="radar small"></span><div><b>${esc(tt('waitingQuotes'))}</b><small class="muted">${quoted.length}/${o.quotes.length}</small>${cd(o.quoteDeadline, 15)}</div></div>`));
      const list = el(`<div class="quotes">${o.quotes.map((q) => `<div class="quote ${q.status}">${avatar(q.shop || { name: '?', role: 'shop' })}<div class="q-main"><b>${esc(q.shop ? q.shop.name : '')}</b>${whTag(q.shop)}
          <small>${q.shop && q.shop.rating ? `${A.STAR}${q.shop.rating} · ` : ''}${q.shop && q.shop.km != null ? esc(tt('kmOnly', q.shop.km)) + ' · ' : ''}${q.status === 'quoted' ? esc(tt('hoursEta', q.etaHours)) : esc((tt('quoteStatus')[q.status]) || q.status)}${q.note ? ' · ' + esc(q.note) : ''}</small>
          ${q.status === 'quoted' ? `<div class="q-tags">${q.total === cheapest ? `<span class="tag green">${esc(tt('cheapest'))}</span>` : ''}${q.etaHours === fastest ? `<span class="tag blue">${esc(tt('fastest'))}</span>` : ''}</div>` : ''}</div>
          ${q.status === 'quoted' && isCust ? `<div class="q-side"><b>${money(q.total)}</b><button class="btn small" data-choose="${esc(q.shopId)}" type="button">${esc(tt('choose'))}</button></div>` : q.status === 'quoted' ? `<div class="q-side"><b>${money(q.total)}</b></div>` : q.status === 'pending' ? '<div class="q-side"><span class="dots"><i></i><i></i><i></i></span></div>' : ''}</div>`).join('')}</div>`);
      $$('[data-choose]', list).forEach((b) => { b.onclick = async () => { const r = await api(`/api/orders/${o.id}/choose`, { shopId: b.dataset.choose }); if (!r.ok) toast(errText(r)); reload(); }; });
      c.appendChild(list);
    }
    if (o.status === 'no_store') {
      c.appendChild(el(`<p class="warn-line">${esc(tt('noStore'))}</p>`));
      if (isCust && !(o.refundOwed > 0) && (o.lines || []).length) {
        const again = el(`<button class="btn" type="button">${ic('refresh', 18)}<span>${esc(tt('retry'))}</span></button>`);
        again.onclick = async () => {
          again.disabled = true;
          const items = o.lines.map((l) => (l.partId ? { partId: l.partId, qty: l.qty } : { catalogueCode: l.catalogueCode || l.code, qty: l.qty }));
          const r = await api('/api/orders', { state: A.S.state, items, vehicle: o.vehicle, delivery: o.delivery, loc: o.deliveryLoc || P.lastLoc });
          again.disabled = false;
          if (!r.ok) { toast(errText(r)); return; }
          toast(tt('ordered', r.data.id)); reload();
        };
        c.appendChild(again);
      }
    }
    if (o.status === 'cancelled' && o.cancelReason) c.appendChild(el(`<p class="muted">${esc(tt('cancelledNote', o.cancelReason))}</p>`));
    const refunds = refundLines(o); if (refunds) c.appendChild(el(`<div class="stack refund-lines">${refunds}</div>`));
    // a cancellation the customer asked for: open, or turned down with the store's reason
    if (o.cancelRequest && !o.cancelRequest.decided) c.appendChild(el(`<p class="info-line">${ic('clock', 18)}<span>${esc(isCust ? tt('cancelPending') : tt('custAsksCancel', o.cancelRequest.reason))}</span></p>`));
    if (o.cancelRequest && o.cancelRequest.decided === 'declined' && ORDER_LIVE.includes(o.status)) c.appendChild(el(`<p class="muted">${esc(tt('cancelDeclinedNote', o.cancelRequest.note || ''))}</p>`));
    // the store needs a place to deliver to
    if (isCust && ORDER_LIVE.includes(o.status) && !o.deliveryLoc) {
      const share = el(`<div class="loc-ask"><p class="warn-line">${esc(tt('needDeliveryLoc'))}</p><button class="btn" type="button">${ic('pin', 18)}<span>${esc(tt('shareDelivery'))}</span></button></div>`);
      const b = $('button', share);
      b.onclick = async () => {
        b.disabled = true;
        const l = await getLoc();
        if (!l) { b.disabled = false; return; }
        const r = await api(`/api/orders/${o.id}/location`, l);
        b.disabled = false;
        if (!r.ok) { toast(errText(r)); return; }
        toast(tt('locSent')); reload();
      };
      c.appendChild(share);
    }
    if (o.shop && ['placed', 'packed', 'out_for_delivery', 'delivered'].includes(o.status)) c.appendChild(el(`<div class="person-row small">${avatar(o.shop)}<div class="pr-main"><b>${esc(o.shop.name)}</b>${whTag(o.shop)}<div>${stars(o.shop.rating, o.shop.ratingCount)}</div></div></div>`));
    if (o.status === 'packed' && o.rider) c.appendChild(el(`<p class="ok-line">${esc(tt('rPicking', o.rider.name))}</p>`));
    if (o.status === 'out_for_delivery') {
      const m = el('<div class="map-wrap"><div class="map-box small"></div><div class="map-cap"></div></div>');
      c.appendChild(m);
      drawMap($('.map-box', m), { me: o.deliveryLoc, other: o.riderLoc, otherLabel: o.rider ? o.rider.name : o.shop && o.shop.name, km: o.km, eta: o.eta, meIcon: 'truck', otherIcon: o.rider ? 'box' : 'store' });
      if (o.rider) c.appendChild(el(`<div class="person-row small">${avatar(o.rider)}<div class="pr-main"><b>${esc(o.rider.name)}</b><div>${stars(o.rider.rating, o.rider.ratingCount)}</div></div>${o.rider.phone ? `<a class="round-btn" href="tel:+91${esc(o.rider.phone)}" aria-label="${esc(tt('callName', o.rider.name))}">${ic('phone', 18)}</a>` : ''}</div>`));
    }
    if (isCust && o.deliveryCode) c.appendChild(el(`<div class="dcode"><span>${esc(tt('dCode'))}</span><b>${esc(o.deliveryCode)}</b><small>${esc(tt('dCodeTell'))}</small></div>`));
    if (o.listPrice && o.netPrice) c.appendChild(el(`<div class="price-row"><span class="pt"><s>${money(o.listPrice)}</s> <b>${money(o.netPrice)}</b> <small>+ GST</small></span>${o.discountPct ? `<span class="off-tag">${esc(tt('off', o.discountPct))}</span>` : ''}<small class="muted">× ${o.qty}</small></div>`));
    if (o.itemsTotal != null && o.total != null) c.appendChild(el(`<p class="muted small">${esc(tt('itemsLine', o.itemsTotal, o.deliveryFee))}</p>`));
    if (o.total != null && !['cancelled', 'no_store'].includes(o.status)) c.appendChild(el(`<div class="bill-total"><span>${esc(tt('total'))} ${money(o.total)}${o.gstRate ? ` <small class="muted">${esc(tt('inclGst', Math.round(o.gstRate * 100)))}</small>` : ''}</span><b class="${o.due > 0 ? 'due' : ''}">${esc(tt('due'))} ${money(o.due)}</b></div>`));
    // money on its way: the customer confirms what the rider or store recorded; the store confirms a UPI the customer reported
    if (isCust) toConfirm.forEach((p) => c.appendChild(payConfirmCard(p, p.recordedRole === 'rider' ? (o.rider && firstName(o.rider)) : (o.shop && o.shop.name), reload)));
    if (isCust && claimed.length) c.appendChild(el(`<p class="info-line">${esc(tt('upiWaitConfirm', o.shop ? o.shop.name : ''))}</p>`));
    if (isStore) claimed.forEach((p) => c.appendChild(upiReceiveCard(p, o.customer ? firstName(o.customer) : '', reload)));
    // pay only once a store has the order: before that EMI and online payment cannot be taken back cleanly
    if (isCust && o.total != null && o.due > 0 && !toConfirm.length) {
      if (['awaiting_store', 'quoting'].includes(o.status)) c.appendChild(el(`<p class="muted small">${esc(tt('payAfterStore'))}</p>`));
      else if (['placed', 'packed', 'out_for_delivery', 'delivered'].includes(o.status)) {
        const slot = el('<div class="stack pay-slot"></div>'); c.appendChild(slot);
        creditFor('order', o.id).then((rec) => {
          if (!slot.isConnected) return;
          const line = emiStateLine(rec); if (line) slot.appendChild(el(`<div>${line}</div>`));
          if (emiBlocks(rec)) return;
          if (o.online) { const b = el(`<button class="btn big" type="button">${ic('rupee', 20)}<span>${esc(tt('payOnline'))}</span></button>`); b.onclick = () => payOnline('order', o.id, reload); slot.appendChild(b); } else slot.appendChild(el(`<p class="muted small">${esc(tt('onlineOff'))}</p>`));
          if (o.payUpi) slot.appendChild(upiForm('order', o.id, o.payUpi, reload));
          if (creditOn(o.due)) slot.appendChild(emiLink('order', o.id, o.due, reload));
        });
      }
    }
    if (o.status === 'delivered') {
      const row = el('<div class="btn-row"></div>');
      // the store's own sale document: a GST tax invoice, or a plain bill from a store without GSTIN
      if (o.invoiceNo || (o.shop && o.shop.warehouse)) row.appendChild(el(`<a class="btn ghost small" target="_blank" rel="noopener" href="/api/orders/${esc(o.id)}/invoice">${ic('book', 16)}${esc(tt(o.invoiceKind && o.invoiceKind !== 'tax' ? 'billDoc' : 'invoice'))}</a>`));
      if (isCust && o.returnOpen) { const rb = el(`<button class="btn ghost small" type="button">${ic('refresh', 16)}${esc(tt('returnBtn'))}</button>`); rb.onclick = () => returnSheet(o, reload); row.appendChild(rb); }
      if (row.children.length) c.appendChild(row);
      if (o.ret) c.appendChild(retBlock(o, isCust));
    }
    if (myPays.length) { const rows = myPays.filter((p) => p.status !== 'created' && !toConfirm.includes(p) && !claimed.includes(p)); if (rows.length) c.appendChild(el(`<div class="list">${rows.map(payRow).join('')}</div>`)); }
    // one place to rate the delivery: the rider and the store together, stars first
    if (isCust && o.status === 'delivered') {
      const left = [o.rider, o.shop].filter((p) => p && !o.rated.includes(p.id));
      if (left.length) c.appendChild(ratingForm('order', o.id, left, reload, { fold: true, title: tt('rateDelivery') }));
    }
    const statusCall = async (body) => { const r = await api(`/api/orders/${o.id}/status`, body); if (!r.ok) { toast(errText(r)); return false; } reload(); return true; };
    // the customer: cancel while nothing is paid and no store has packed it; after that, ask the store
    if (isCust && o.canCancel) {
      const x = el(`<button class="btn ghost small cancel-order" type="button">${esc(tt('cancelOrder'))}</button>`);
      x.onclick = async () => {
        if (!(await A.ui.ask({ title: tt('cancelOrderQ'), body: tt('cancelOrderBody'), yes: tt('jcCancelYes'), no: tt('keepOrder'), danger: true }))) return;
        if (await statusCall({ status: 'cancelled' })) toast(tt('orderCancelled'));
      };
      c.appendChild(x);
    }
    if (isCust && o.canRequestCancel) {
      const x = el(`<button class="btn ghost small cancel-order" type="button">${esc(tt('requestCancel'))}</button>`);
      x.onclick = async () => {
        const why = await askReason({ title: tt('requestCancelQ'), body: tt('requestCancelBody'), choices: tt('reasonsOrderCancel'), yes: tt('send'), no: tt('keepOrder') });
        if (why) statusCall({ status: 'cancel_request', reason: why });
      };
      c.appendChild(x);
    }
    // the store or staff: decide the customer's request, or cancel what they cannot fulfil (with a reason)
    if (isStore && o.canDecideCancel) {
      const row = el(`<div class="btn-row"><button class="btn small" type="button" data-ok>${esc(tt('approveCancel'))}</button><button class="btn ghost small" type="button" data-no>${esc(tt('declineCancel'))}</button></div>`);
      $('[data-ok]', row).onclick = async () => { if (await A.ui.ask({ title: tt('cantFulfilQ'), body: tt('cantFulfilBody'), yes: tt('approveCancel'), no: tt('back'), danger: true })) statusCall({ status: 'cancelled', reason: o.cancelRequest.reason }); };
      $('[data-no]', row).onclick = async () => { const why = await askReason({ title: tt('declineWhy'), yes: tt('declineCancel'), no: tt('back') }); if (why) statusCall({ status: 'cancel_declined', reason: why }); };
      c.appendChild(row);
    } else if (isStore && o.canCancel) {
      const x = el(`<button class="btn ghost small cancel-order" type="button">${esc(tt('cantFulfil'))}</button>`);
      x.onclick = async () => {
        const why = await askReason({ title: tt('cantFulfilQ'), body: tt('cantFulfilBody'), choices: tt('reasonsStore'), yes: tt('jcCancelYes'), no: tt('back'), danger: true });
        if (why && (await statusCall({ status: 'cancelled', reason: why }))) toast(tt('orderCancelled'));
      };
      c.appendChild(x);
    }
    return c;
  }
  /** A return in words: its state, and once the store says yes, where to take the part and what happens next. */
  function retBlock(o, isCust) {
    const r = o.ret;
    const amt = money(r.refundDue || 0);
    const box = el(`<div class="stack ret-block"><p class="${r.status === 'refunded' ? 'ok-line' : 'muted small'}">${esc(tt('retStatus')[r.status] || r.status)}${r.status === 'refunded' ? ' · ' + money(r.refunded) : r.refundDue ? ' · ' + money(r.refundDue) : ''}</p></div>`);
    if (isCust && r.status === 'approved') {
      const to = o.returnTo || (o.shop ? { name: o.shop.name } : null);
      box.appendChild(el(`<div class="ret-how"><h4>${ic('box', 18)}<span>${esc(tt('retHowTitle'))}</span></h4><ol class="plain">
        ${to ? `<li>${esc(tt('retTakeTo', to.name, to.address))}</li>` : ''}<li>${esc(tt('retBring'))}</li><li>${esc(tt('retNext', amt))}</li></ol></div>`));
    }
    if (isCust && r.status === 'received') box.appendChild(el(`<p class="info-line">${esc(tt('retReceivedNext', amt))}</p>`));
    return box;
  }

  /**
   * Order a part directly: search the fixed-price parts and the catalogue, pick, how many, when, confirm.
   * `pre` = { code, partId, kind: 'catalogue' | 'part', qty, vehicle, source } opens it on that part (the AI check uses this).
   */
  async function orderSheet(pre = {}) {
    const who = await ensureLogin('customer');
    if (!who) return;
    const R = (A.S.cfg && A.S.cfg.orderRules) || { minOrder: 200, deliveryFee: 40, freeAbove: 1000 };
    const stocked = (A.S.cfg && A.S.cfg.parts) || [];
    const served = !A.S.cfg.orderState || A.S.state === A.S.cfg.orderState;
    const vehs = (who.vehicles || []).map(vehLabel);
    const wrap = el(`<div class="sheet order-sheet"><div class="sheet-back"></div><div class="sheet-panel" aria-labelledby="osT"><div class="sheet-grab"></div>
      <div class="sheet-head"><h2 id="osT">${esc(tt('newOrderTitle'))}</h2>${sheetX()}</div>
      <div class="os-wait" data-wait ${served ? 'hidden' : ''}><p class="warn-line">${esc(tt('notServed'))}</p><p class="muted small">${esc(A.t('privacyNote'))}</p><button class="btn ghost" type="button" data-waitlist>${ic('clock', 18)}<span>${esc(tt('waitlistBtn'))}</span></button></div>
      <form class="form" novalidate>
        ${A.Voice && A.Voice.supported ? `<button class="btn big say-btn os-say" type="button" data-voice aria-pressed="false">${ic('mic', 24)}<span>${esc(tt('sayPart'))}</span></button><p class="muted small os-heard" data-heard hidden></p>` : ''}
        <label class="field"><span>${esc(tt('vehicle'))}</span><input name="vehicle" maxlength="60" list="osVeh" autocomplete="off" value="${esc(pre.vehicle || vehs[0] || '')}"><datalist id="osVeh">${[...vehs, ...A.S.cfg.vehicles.map((v) => v.name)].map((v) => `<option value="${esc(v)}">`).join('')}</datalist></label>
        <div class="os-find"><label class="field"><span>${esc(tt('findPart'))}</span><input type="search" name="q" autocomplete="off" enterkeyhint="search" placeholder="${esc(tt('searchPartPh'))}"></label><div class="find-res" data-res></div></div>
        <div class="os-pick" data-pick hidden></div>
        <div class="row2"><label class="field"><span>${esc(tt('qty'))}</span><input name="qty" type="number" inputmode="numeric" min="1" max="50" value="${Math.min(50, Math.max(1, parseInt(pre.qty, 10) || 1))}"></label>
          <label class="field"><span>${esc(tt('deliverWhen'))}</span><select name="delivery">${['today', 'tomorrow', 'dayafter'].map((d) => `<option value="${d}" ${d === (pre.delivery || 'tomorrow') ? 'selected' : ''}>${esc(tt('deliveryDay')[d])}</option>`).join('')}</select></label></div>
        <div class="os-sum" data-sum hidden></div>
        <p class="os-drop" data-drop aria-live="polite"><span>${esc(tt('findingLocShort'))}</span></p>
        <button class="btn big" type="submit" disabled>${ic('box', 20)}<span>${esc(tt('placeOrder'))}</span></button>
      </form></div></div>`);
    document.body.appendChild(wrap);
    const f = $('form', wrap); const res = $('[data-res]', wrap); const pickBox = $('[data-pick]', wrap); const sumBox = $('[data-sum]', wrap); const go = $('button[type=submit]', f);
    let part = null; let busy = false;
    let release = () => {};
    const close = () => { if (!wrap.isConnected) return; wrap.remove(); release(); };
    release = A.ui.modal($('.sheet-panel', wrap), close);
    $('.sheet-back', wrap).onclick = close; $('[data-x]', wrap).onclick = close;
    // outside the delivery area: join the waitlist with the signed-in number instead
    const showWait = () => { $('[data-wait]', wrap).hidden = false; go.disabled = true; };
    $('[data-waitlist]', wrap).onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true;
      const me = who.phone ? who : (await loadMe()) || who;
      const r = await api('/api/waitlist', { phone: me.phone, state: A.S.state, partId: part ? (part.partId || part.code) : undefined, vehicle: f.vehicle.value.trim(), consent: true });
      if (!r.ok) { b.disabled = false; toast(errText(r)); return; }
      b.replaceWith(el(`<p class="ok-line">${ic('check', 18)}<span>${esc(tt('waitlisted'))}</span></p>`));
    };
    const vehId = () => { const v = window.GM && window.GM.detectVehicle ? window.GM.detectVehicle(f.vehicle.value) : null; return v ? v.id : ''; };
    const qtyNow = () => Math.min(50, Math.max(1, parseInt(f.qty.value, 10) || 1));
    // one shape for both kinds: fixed-price parts (posted as partId) and catalogue parts (posted as catalogueCode)
    const fromStock = (p) => ({ kind: 'part', partId: p.id, name: A.pick(p), sub: A.S.lang === 'hi' ? p.en : p.hi, unit: p.price });
    const fromCat = (p) => ({ kind: 'catalogue', code: p.code, name: A.titleCase(p.name), sub: [p.spec && A.titleCase(p.spec), p.code].filter(Boolean).join(' · '), fit: p.fit, unit: p.price ? p.price.total : null, price: p.price });
    const money3 = () => {
      const qty = qtyNow(); const items = part && part.unit != null ? part.unit * qty : null;
      const fee = items == null ? null : items >= R.freeAbove ? 0 : R.deliveryFee;
      return { qty, items, fee, total: items == null ? null : items + fee };
    };
    const showPick = () => {
      pickBox.hidden = !part; sumBox.hidden = !part;
      $('.os-find', wrap).hidden = !!part;
      if (!part) { pickBox.innerHTML = ''; sumBox.innerHTML = ''; go.disabled = true; return; }
      const m = money3();
      pickBox.innerHTML = `<div class="os-part"><b>${esc(part.name)}</b>${part.sub ? `<small>${esc(part.sub)}</small>` : ''}${part.fit && tt('fits')[part.fit] ? `<small class="fit ${esc(part.fit)}">${ic(part.fit === 'related' ? 'hazard' : 'check', 14)}${esc(tt('fits')[part.fit])}</small>` : ''}</div><button class="link-btn" type="button" data-change>${esc(tt('changePart'))}</button>`;
      $('[data-change]', pickBox).onclick = () => { part = null; showPick(); f.q.focus(); };
      const low = m.items != null && m.items < R.minOrder;
      const plusOk = low && part.unit * (m.qty + 1) >= R.minOrder && m.qty < 50;
      sumBox.innerHTML = m.items == null
        ? `<dl class="kv"><dt>${esc(tt('price'))}</dt><dd>${esc(tt('storeQuotes'))}</dd><dt>${esc(tt('deliveryLbl'))}</dt><dd>${esc(tt('deliveryDay')[f.delivery.value])}</dd></dl>`
        : `<dl class="kv"><dt>${esc(tt('price'))}</dt><dd>${money(part.unit)} × ${m.qty} = ${money(m.items)}</dd><dt>${esc(tt('deliveryLbl'))}</dt><dd>${m.fee ? money(m.fee) : esc(tt('feeFree'))} · ${esc(tt('deliveryDay')[f.delivery.value])}</dd><dt>${esc(tt('total'))}</dt><dd><b>${money(m.total)}</b>${part.kind === 'catalogue' ? ` <small class="muted">${esc(tt('inclGstShort'))}</small>` : ''}</dd></dl>
          ${m.fee ? `<p class="muted small">${esc(tt('freeOver', money(R.freeAbove)))}</p>` : ''}
          ${low ? `<p class="warn-line os-min">${esc(tt(plusOk ? 'minOrderMsg' : 'minOrderMsg2', money(R.minOrder)))}${plusOk ? ` <button class="btn small" type="button" data-plus>${ic('plus', 16)}${esc(tt('addOne'))}</button>` : ''}</p>` : ''}`;
      const plus = $('[data-plus]', sumBox); if (plus) plus.onclick = () => { f.qty.value = m.qty + 1; showPick(); };
      go.disabled = busy || low || !served;
    };
    const choose = async (p) => {
      part = p; res.innerHTML = ''; f.q.value = ''; showPick();
      if (p.kind === 'catalogue') { // a fresh price, not the one from the search list or from the AI's answer
        const r = await api('/api/catalogue?code=' + encodeURIComponent(p.code));
        if (part === p && r.ok && r.data.parts && r.data.parts[0]) { part = { ...fromCat(r.data.parts[0]), fit: p.fit || r.data.parts[0].fit }; showPick(); }
      }
    };
    let ft = 0;
    const search = () => {
      clearTimeout(ft); const q = f.q.value.trim();
      if (q.length < 2) { res.innerHTML = ''; return; }
      ft = setTimeout(async () => {
        const words = q.toLowerCase().split(/\s+/).filter(Boolean);
        const mine = stocked.filter((p) => { const t = `${p.en} ${p.hi} ${p.id.replace(/_/g, ' ')}`.toLowerCase(); return words.every((w) => t.includes(w)); }).slice(0, 3).map(fromStock);
        const v = vehId();
        const r = await api('/api/catalogue?q=' + encodeURIComponent(q) + (v ? '&vehicle=' + encodeURIComponent(v) : ''));
        if (f.q.value.trim() !== q || !wrap.isConnected) return;
        showList([...mine, ...(r.ok ? (r.data.parts || []).slice(0, 6 - mine.length).map(fromCat) : [])]);
      }, 300);
    };
    function showList(list) {
      res.innerHTML = list.length ? list.map((p, i) => `<button type="button" class="find-row" data-i="${i}"><span><b>${esc(p.name)}</b><small>${esc([p.sub, p.fit && tt('fits')[p.fit]].filter(Boolean).join(' · '))}</small></span>${p.unit != null ? `<b>${money(p.unit)}</b>` : ''}</button>`).join('') : `<p class="muted small">${esc(tt('noPartOrder'))}</p>`;
      $$('.find-row', res).forEach((b) => { b.onclick = () => choose(list[Number(b.dataset.i)]); });
    }
    // Order by voice, here in the sheet: listen once, read the part, how many, the vehicle and the day from what was said
    // (the same parser as the voice order), fill the sheet, and let the person check it and order as usual.
    const sayB = $('[data-voice]', wrap);
    if (sayB) {
      sayB.onclick = async () => {
        if (sayB.classList.contains('listening')) { if (A.Voice.finish) A.Voice.finish(); return; } // tap again: done speaking
        if (A.Voice.stopSpeak) A.Voice.stopSpeak();
        sayB.classList.add('listening'); sayB.setAttribute('aria-pressed', 'true'); $('span', sayB).textContent = tt('listeningTap');
        let r; try { r = await A.Voice.listen(A.S.lang); } catch (e) { r = { error: 'fail' }; }
        if (!sayB.isConnected) return;
        sayB.classList.remove('listening'); sayB.setAttribute('aria-pressed', 'false'); $('span', sayB).textContent = tt('sayPart');
        if (!r || !r.text) { toast(tt(r && (r.error === 'not-allowed' || r.error === 'service-not-allowed') ? 'micDenied' : 'speakBad')); return; }
        const heard = $('[data-heard]', wrap); heard.hidden = false; heard.textContent = tt('youSaid', r.text);
        const G = window.GM; const saidVeh = G && G.detectVehicle ? G.detectVehicle(r.text) : null;
        const p = await api('/api/parse-order', { text: r.text + (!saidVeh && f.vehicle.value ? ' ' + f.vehicle.value : '') });
        if (!wrap.isConnected) return;
        if (!p.ok || !p.data) { part = null; showPick(); f.q.value = r.text.slice(0, 60); search(); return; }
        const d = p.data;
        if (saidVeh && d.vehicle) { const mine = vehs.find((v) => v.toLowerCase().includes(String(d.vehicle).toLowerCase())); f.vehicle.value = mine || d.vehicle; }
        if (d.qty > 1 && d.qty <= 50) f.qty.value = d.qty;
        if (d.delivery && f.delivery.querySelector(`option[value="${d.delivery}"]`)) f.delivery.value = d.delivery;
        const hits = [...(d.matches || []).map((m) => stocked.find((x) => x.id === m.id)).filter(Boolean).map(fromStock), ...(d.catalogue || []).map(fromCat)].slice(0, 6);
        if (hits.length === 1 || (d.clear && (d.matches || []).length === 1 && hits[0] && hits[0].kind === 'part' && !(d.catalogue || []).length)) { choose(hits[0]); return; }
        part = null; showPick(); f.q.value = '';
        if (hits.length) showList(hits); else { f.q.value = r.text.slice(0, 60); search(); }
      };
    }
    f.q.oninput = search;
    f.q.onkeydown = (e) => { if (e.key === 'Enter') e.preventDefault(); };
    f.qty.oninput = showPick; f.delivery.onchange = showPick;
    const preStock = (pre.kind === 'part' || pre.partId) && stocked.find((p) => p.id === (pre.partId || pre.code));
    if (preStock) choose(fromStock(preStock));
    else if (pre.code) {
      const r = await api('/api/catalogue?code=' + encodeURIComponent(pre.code));
      if (r.ok && r.data.parts && r.data.parts[0]) choose(fromCat(r.data.parts[0]));
    } else if (pre.query) { f.q.value = pre.query; search(); }
    if (!served) showWait();
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      if (!part) { toast(tt('pickPartFirst')); return; }
      const qty = parseInt(f.qty.value, 10);
      if (!(qty >= 1 && qty <= 50)) { toast(tt('qtyMax')); f.qty.focus(); return; }
      busy = true; go.disabled = true; // the server has no repeat protection: one tap, one order
      try {
        const m = money3(); const when = tt('deliveryDay')[f.delivery.value];
        const title = tt('orderQ', part.name, qty);
        const body = [tt('orderBody', m.total != null ? money(m.total) : '', when), m.fee ? tt('feeIncl', money(m.fee)) : '', (drop ? tt('deliverTo', Math.max(5, Math.round(drop.acc || 0))) : who.loc ? tt('deliverSaved') : tt('deliverNone')) + '.', who.role !== 'customer' ? tt('orderForMech') : ''].filter(Boolean).join(' ');
        try { if (A.Voice && A.Voice.speak) A.Voice.speak(`${title} ${body}`, A.S.lang); } catch (x) { /* no voice on this phone */ }
        const ok = await A.ui.ask({ title, body, yes: tt('placeOrder'), no: tt('back') });
        if (A.Voice && A.Voice.stopSpeak) A.Voice.stopSpeak();
        if (!ok) return;
        const loc = (await getLoc()) || drop; // a fresh fix at order time; never an old one from earlier in the day
        showDrop(loc);
        const base = { state: A.S.state, qty, vehicle: f.vehicle.value.trim(), delivery: f.delivery.value, loc, source: pre.source || undefined };
        const r = await api('/api/orders', part.kind === 'part' ? { ...base, items: [{ partId: part.partId, qty }] } : { ...base, catalogueCode: part.code });
        if (!r.ok) {
          const code = r.data && r.data.error;
          if (code === 'below_minimum') { showPick(); toast(tt('minOrderMsg2', money((r.data && r.data.min) || R.minOrder))); return; }
          if (code === 'not_serviceable') { showWait(); return; }
          toast(errText(r)); return;
        }
        close();
        toast(r.data.status === 'quoting' ? tt('orderedQuote', r.data.id) : r.data.status === 'no_store' ? tt('orderedNoStore', r.data.id) : tt('ordered', r.data.id));
        if (location.hash === '#/orders') handle('#/orders'); else location.hash = '#/orders';
      } finally { busy = false; if (wrap.isConnected) showPick(); }
    };
    if (!part) setTimeout(() => { if (wrap.isConnected) f.q.focus(); }, 60);
    // the drop point is said out loud before ordering, from a fresh location (not one saved earlier)
    let drop = null;
    function showDrop(l) {
      const p = $('[data-drop]', wrap); if (!p) return;
      p.innerHTML = `${ic('pin', 18)}<span>${esc(l ? tt('deliverTo', Math.max(5, Math.round(l.acc || 0))) : who.loc ? tt('deliverSaved') : tt('deliverNone'))}</span> <button class="link-btn" type="button" data-relocate>${esc(tt('updateLoc'))}</button>`;
      $('[data-relocate]', p).onclick = async () => { p.querySelector('span').textContent = tt('findingLocShort'); drop = (await getLoc()) || drop; showDrop(drop); };
    }
    getLoc().then((l) => { drop = l; if (wrap.isConnected) showDrop(l); });
  }

  // ---------------------------------------------------------------- store ----
  // A short typed answer (a reason, a UTR) in an in-app sheet in the app's language, never the browser's
  // prompt. Resolves the trimmed text, or null when cancelled.
  function askText({ title, body, label, yes, no, danger, max, opt, value }) {
    return new Promise((resolve) => {
      const wrap = el(`<div class="sheet ask-sheet"><div class="sheet-back"></div><div class="sheet-panel" role="dialog" aria-labelledby="atT"${body ? ' aria-describedby="atB"' : ''}><div class="sheet-grab"></div><h2 id="atT">${esc(title)}</h2>${body ? `<p id="atB" class="ask-body">${esc(body)}</p>` : ''}
        <form class="form"><label class="field"><span>${esc(label)}</span><input name="v" maxlength="${max || 120}"${opt ? '' : ' required'} value="${esc(value || '')}" autocomplete="off" autofocus></label>
        <div class="sheet-actions"><button class="btn ghost" type="button" data-a="no">${esc(no || tt('cancel'))}</button><button class="btn${danger ? ' red' : ''}" type="submit">${esc(yes)}</button></div></form></div></div>`);
      document.body.appendChild(wrap);
      let release = () => {};
      const onNav = () => finish(null);
      const finish = (v) => { if (!wrap.isConnected) return; wrap.remove(); window.removeEventListener('hashchange', onNav); release(); resolve(v); };
      window.addEventListener('hashchange', onNav);
      release = A.ui.modal($('.sheet-panel', wrap), () => finish(null));
      $('.sheet-back', wrap).onclick = () => finish(null);
      $('[data-a="no"]', wrap).onclick = () => finish(null);
      $('form', wrap).onsubmit = (e) => { e.preventDefault(); const v = e.target.v.value.trim(); if (v || opt) finish(v); };
    });
  }
  // the warehouse badge, unless the name already says it ("… Raipur Warehouse")
  const whBadge = (name, isWh) => (isWh && !/warehouse|वेयरहाउस|गोदाम/i.test(name || '') ? ` <span class="badge wh">${esc(tt('warehouse'))}</span>` : '');
  const callBtn = (phone, name) => (phone ? `<a class="round-btn" href="tel:+91${esc(phone)}" aria-label="${esc(tt('callName', name || ''))}">${ic('phone', 18)}</a>` : '');
  // A cart's name in the reader's language: the first part (its Hindi name when it is a known part) and "+ N more".
  const orderPart = (o) => {
    const ls = o.lines || []; const ps = o.partSum || (ls.length ? { first: ls[0].name, firstId: ls[0].partId || ls[0].code, more: ls.length - 1 } : { first: o.part, firstId: o.partId, more: 0 });
    return partLabel(ps.first || o.part, ps.firstId) + (ps.more ? ' ' + tt('moreItems', ps.more) : '');
  };
  const orderPartQty = (o) => { const more = (o.partSum && o.partSum.more) || ((o.lines || []).length > 1 ? 1 : 0); return orderPart(o) + (more ? '' : ` × ${o.qty}`); };
  // a stock row or candidate by its Hindi name when the server knows one (KB parts); trade names stay as they are
  const stockName = (x) => (A.S.lang === 'hi' && (x.nameHi || partLabel('', x.code) || '')) || x.name || x.code || '';
  // A partner's one time-critical state, as a yellow road sign (the driver result boards' vocabulary): pictogram,
  // what to do now, one action. Never red: red is for stop and danger.
  // What loadFail says when a partner screen could not load: a rate limit or a refusal in its own words (a 429 retries itself
  // once: only the first in a row carries the status), anything else in the screen's words
  const failWhy = (r, code, tries) => (r && r.status === 429 ? (tries > 1 ? { data: r.data } : r) : r && [403, 404].includes(r.status) ? { data: r.data } : { data: { error: code || 'page_unloaded' } });
  // a whole page that could not load: its heading stays, with the shared retry row under it
  // failures of one screen in a row (within two minutes): only the first 429 retries by itself
  const failCount = (key) => { P.pgTries = P.pgTries || {}; const t = P.pgTries[key]; const n = t && Date.now() - t.at < 120000 ? t.n + 1 : 1; P.pgTries[key] = { n, at: Date.now() }; return n; };
  const pageFail = (title, r, retry, key) => {
    const root = page(`<div class="page-head"><h1>${esc(title)}</h1></div><div id="pgFail"></div>`);
    if (r.status !== 401) loadFail($('#pgFail', root), retry, false, failWhy(r, 'page_unloaded', failCount(key)));
    return root;
  };
  const pageOk = (key) => { if (P.pgTries) delete P.pgTries[key]; };
  const ptAlert = (title, sub, action, note) => `<section class="board board-amber pt-alert" role="status"><div class="board-head">${A.signSvg ? A.signSvg('amber') : ic('hazard', 40)}<div>${sub ? `<div class="board-sub">${esc(sub)}</div>` : ''}<h2 class="board-verdict">${esc(title)}</h2></div></div>${action || note ? `<div class="board-body">${note ? `<p class="muted small pt-alert-note">${esc(note)}</p>` : ''}${action || ''}</div>` : ''}</section>`;
  // A customer's request to cancel an accepted (or paid) order: the store or staff approve it, or decline with a reason.
  function cancelReqBlock(o, after) {
    const cr = o.cancelRequest || {};
    const c = el(`<div class="cancel-req" role="group" aria-label="${esc(tt('cancelReqTitle'))}"><p class="cr-title">${ic('close', 18)}<b>${esc(tt('cancelReqTitle'))}</b></p>${cr.reason ? `<p class="cr-why">${esc(tt('cancelReqWhy', cr.reason))}</p>` : ''}
      <div class="btn-row"><button class="btn small" data-cr="yes" type="button">${esc(tt('approveCancel'))}</button><button class="btn small ghost" data-cr="no" type="button">${esc(tt('rejectBtn'))}</button></div></div>`);
    $('[data-cr="yes"]', c).onclick = async (e) => {
      const body = [tt('approveCancelB'), o.rider ? tt('cancelRiderB', o.rider.name) : ''].filter(Boolean).join(' ');
      if (!(await A.ui.ask({ title: tt('approveCancelT'), body, yes: tt('approveCancel'), no: tt('back') }))) return;
      e.target.disabled = true;
      const r = await api(`/api/orders/${o.id}/status`, { status: 'cancelled', reason: cr.reason || tt('cancelReqTitle') });
      toast(r.ok ? tt('saved') : errText(r)); if (!r.ok) e.target.disabled = false; if (after) after();
    };
    $('[data-cr="no"]', c).onclick = async () => {
      const reason = await askText({ title: tt('declineCancelT'), label: tt('declineCancelLbl'), yes: tt('rejectBtn'), no: tt('back'), max: 200 }); if (!reason) return;
      const r = await api(`/api/orders/${o.id}/status`, { status: 'cancel_declined', reason });
      toast(r.ok ? tt('saved') : errText(r)); if (after) after();
    };
    return c;
  }
  // ---- delivery problems after pickup (the rider, the store, staff and the customer all read the same state)
  const DP_REASONS = ['not_reachable', 'refused', 'wrong_address', 'no_code', 'vehicle'];
  const dpOpen = (o) => !!(o && o.status === 'out_for_delivery' && o.deliveryProblem && !o.deliveryProblem.decided);
  const dpKey = (o) => (o.deliveryProblem ? o.deliveryProblem.reason + ':' + (o.deliveryProblem.decided || '') : '');
  const dpChip = () => `<span class="chip-status s-problem">${esc(tt('dpTitle'))}</span>`;
  // one reason from a short list (48px rows), plus an optional note; a vehicle problem shows the 112 line right away
  function askChoice({ title, body, label, choices, noteLabel, yes }) {
    return new Promise((resolve) => {
      const wrap = el(`<div class="sheet ask-sheet"><div class="sheet-back"></div><div class="sheet-panel" role="dialog" aria-labelledby="acT"${body ? ' aria-describedby="acB"' : ''}><div class="sheet-grab"></div><h2 id="acT">${esc(title)}</h2>${body ? `<p id="acB" class="ask-body">${esc(body)}</p>` : ''}
        <form class="form"><fieldset class="choice-list"><legend>${esc(label)}</legend>${choices.map(([v, l]) => `<label class="choice-row"><input type="radio" name="c" value="${esc(v)}" required><span>${esc(l)}</span></label>`).join('')}</fieldset>
        <div class="danger-hazard dp-112" hidden><p>${esc(tt('dp112'))}</p><a href="tel:112">${ic('phone', 20)}${esc(A.t('call112'))}</a></div>
        <label class="field"><span>${esc(noteLabel)}</span><input name="n" maxlength="200" autocomplete="off"></label>
        <div class="sheet-actions"><button class="btn ghost" type="button" data-a="no">${esc(tt('cancel'))}</button><button class="btn" type="submit">${esc(yes)}</button></div></form></div></div>`);
      document.body.appendChild(wrap);
      let release = () => {};
      const onNav = () => finish(null);
      const finish = (v) => { if (!wrap.isConnected) return; wrap.remove(); window.removeEventListener('hashchange', onNav); release(); resolve(v); };
      window.addEventListener('hashchange', onNav);
      release = A.ui.modal($('.sheet-panel', wrap), () => finish(null));
      $('.sheet-back', wrap).onclick = () => finish(null);
      $('[data-a="no"]', wrap).onclick = () => finish(null);
      const f = $('form', wrap);
      f.onchange = () => { $('.dp-112', wrap).hidden = !(f.c.value === 'vehicle'); };
      f.onsubmit = (e) => { e.preventDefault(); if (f.c.value) finish({ value: f.c.value, note: f.n.value.trim() }); };
    });
  }
  // For the store and staff: why it stopped, who holds the parts and any cash, and the two ways on (try again with a new
  // code, or close the order once the parts are back on the counter).
  function dpBlock(o, after) {
    const dp = o.deliveryProblem || {};
    const who = o.selfDelivery ? '' : o.rider ? o.rider.name : '';
    const why = tt('dpWhy')[dp.reason] || dp.reason;
    const c = el(`<div class="dp-block" role="group" aria-label="${esc(tt('dpTitle'))}"><p class="dp-title">${ic('hazard', 18)}<b>${esc(tt('dpTitle'))}</b><small class="muted">${esc(ago(dp.at))}</small></p>
      <p class="dp-why">${esc(why)}${dp.note ? ` · <span class="muted">${esc(dp.note)}</span>` : ''}</p>
      ${who ? `<p class="muted small">${esc(dp.cash > 0 ? tt('dpRiderCash', who, money(dp.cash)) : tt('dpRiderHas', who))}</p>` : ''}
      <div class="btn-row dp-calls">${o.rider && o.rider.phone ? `<a class="btn ghost small" href="tel:+91${esc(o.rider.phone)}">${ic('phone', 16)}${esc(tt('dpCallRider'))}</a>` : ''}${o.customer && o.customer.phone ? `<a class="btn ghost small" href="tel:+91${esc(o.customer.phone)}">${ic('phone', 16)}${esc(tt('dpCallCust'))}</a>` : ''}</div>
      <div class="btn-row dp-acts"><button class="btn" data-dp="retry" type="button">${ic('refresh', 18)}${esc(tt('dpRetry'))}</button><button class="btn ghost" data-dp="back" type="button">${ic('box', 18)}${esc(tt('dpBack'))}</button></div></div>`);
    $('[data-dp="retry"]', c).onclick = async (e) => {
      if (!(await A.ui.ask({ title: tt('dpRetryT'), body: tt('dpRetryB'), yes: tt('dpRetryYes'), no: tt('cancel') }))) return;
      e.target.disabled = true;
      const r = await api(`/api/orders/${o.id}/status`, { status: 'delivery_retry' });
      toast(r.ok ? tt('dpRetryDone') : errText(r)); if (!r.ok) e.target.disabled = false; if (after) after();
    };
    $('[data-dp="back"]', c).onclick = async (e) => {
      const paid = (o.paidAmount || 0) + (o.pendingAmount || 0);
      const body = [tt('dpBackB'), paid > 0 ? tt('dpBackPaid', money(paid)) : '', who && dp.cash > 0 ? tt('dpBackCash', who, money(dp.cash)) : ''].filter(Boolean).join(' ');
      const reason = await askText({ title: tt('dpBackT'), body, label: tt('dpBackLbl'), value: tt('dpBackReason', tt('dpWhyCust')[dp.reason] || why), yes: tt('dpBackYes'), no: tt('back'), danger: true, max: 200 });
      if (!reason) return;
      e.target.disabled = true;
      const r = await api(`/api/orders/${o.id}/status`, { status: 'returned_to_store', reason });
      toast(r.ok ? tt('saved') : errText(r)); if (!r.ok) e.target.disabled = false; if (after) after();
    };
    return c;
  }
  const realCode = (c) => (/^[A-Z0-9]{2,}-[A-Z0-9-]+$/.test(c || '') && !/^CU-/.test(c) ? c : '');
  // the GST state names the server accepts (lib/gst.js), for a store's state
  const GST_STATES = ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
  async function renderShop() {
    const u = await guard(['shop'], '#/shop');
    if (!u) return;
    const root = page(`<div class="greet">${avatar(u, 'lg')}<div><h1>${esc(u.name)}</h1><p class="muted">${whBadge(u.name, u.warehouse) ? whBadge(u.name, u.warehouse).trim() + ' ' : ''}${esc(tt('pShop'))}${u.rating ? ' · ' + stars(u.rating, u.ratingCount) : ''}</p></div></div>
      ${u.approved ? '' : `<p class="banner">${esc(tt('shopWait'))}</p>`}
      <section id="shSetup"></section>
      <section id="storeBar"></section>
      <div id="ptAlert"></div>
      <div class="kpis" id="sk"${u.approved ? '' : ' hidden'}>${kpi(tt('newOffers'), '—')}${kpi(tt('salesToday'), '—')}${kpi(tt('pendingOffers'), '—')}</div>
      <div id="sq" class="stack"${u.approved ? '' : ' hidden'}>${skeleton(3)}</div>
      <section id="shHist"${u.approved ? '' : ' hidden'}></section>
      <section id="cashBox"></section>
      <section id="retBox"></section>
      <details class="card more" id="stSetupBox"><summary>${esc(tt('storeSetup'))}</summary>
        <div class="form"><div id="stEdit"></div>
        <form class="form st-add" id="addSt"><h3>${esc(tt('addStore'))}</h3><p class="muted small">${esc(tt('storeAddedLoc'))}</p>
        <label class="field"><span>${esc(tt('storeName'))}</span><input name="n" required minlength="2" maxlength="60"></label>
        <div class="row2"><label class="field"><span>${esc(tt('storeCity'))}</span><input name="c" required minlength="2" maxlength="40"></label><label class="field"><span>${esc(tt('deliveryRadius'))}</span><input name="r" type="number" min="1" max="300" value="15"></label></div>
        <p class="muted small">${esc(tt('otherState'))}</p><button class="btn ghost" type="submit">${ic('pin', 18)}${esc(tt('addStore'))}</button></form>
        <div class="btn-row"><button class="btn ghost small" id="logout" type="button">${esc(tt('logout'))}</button></div>${delZone()}</div></details>`);
    root.classList.add('pt-shop');
    bindProfileForms(u);
    // the store you work in: every detail the customer, the rider and the GST invoice use, editable here
    const storeForm = (s) => {
      const box = $('#stEdit'); if (!box) return;
      const upi = (P.user && P.user.upi) || u.upi || '';
      box.innerHTML = `<form class="form st-edit" id="stF"><h3>${esc(tt('storeDetails', s.name))}</h3>
        <label class="field"><span>${esc(tt('storeName'))}</span><input name="n" value="${esc(s.name)}" required minlength="2" maxlength="60"></label>
        <div class="row2"><label class="field"><span>${esc(tt('storeCity'))}</span><input name="c" value="${esc(s.city || '')}" maxlength="40"></label>
        <label class="field"><span>${esc(tt('stateLbl'))}</span><select name="st"><option value="">${esc(tt('pickState'))}</option>${GST_STATES.map((x) => [x, A.stateName ? A.stateName(x) : x]).sort((a, b) => a[1].localeCompare(b[1], A.S.lang === 'hi' ? 'hi' : 'en')).map(([x, nm]) => `<option value="${esc(x)}" ${x === s.state ? 'selected' : ''}>${esc(nm)}</option>`).join('')}</select></label></div>
        <label class="field"><span>${esc(tt('address'))}</span><input name="ad" value="${esc(s.address || '')}" maxlength="160"></label>
        <div class="row2"><label class="field"><span>${esc(tt('deliveryRadius'))}</span><input name="r" type="number" inputmode="numeric" min="1" max="300" value="${s.radiusKm || 15}"></label>
        <label class="field"><span>${esc(tt('gstin'))}</span><input name="g" value="${esc(s.gstin || '')}" maxlength="15" autocapitalize="characters" autocomplete="off" spellcheck="false"></label></div>
        <p class="muted small inv-kind">${ic('book', 16)}<span>${esc(u.warehouse ? tt('invWh') : s.gstin ? tt('invTax') : tt('invBill'))}</span></p>
        <label class="field"><span>${esc(tt('upiShop'))}</span><input name="upi" value="${esc(upi)}" maxlength="60" placeholder="name@okaxis" autocapitalize="none" autocomplete="off" spellcheck="false"></label>
        <p class="muted small">${esc(tt('upiShopHint'))}</p>
        <div class="st-loc"><span class="muted small">${ic('pin', 16)}${esc(s.loc ? tt('locSet') : tt('setLoc'))}</span><button class="btn ghost small" id="stLoc" type="button">${esc(tt('useMyLoc'))}</button></div>
        <button class="btn" type="submit">${esc(tt('save'))}</button>
        ${s.main ? '' : `<button class="link-btn danger" id="stClose" type="button">${esc(tt('closeStore'))}</button>`}</form>`;
      const f = $('#stF');
      const send = (body) => (s.main ? api('/api/me', body) : api('/api/shop/stores/' + s.id, body));
      const gstErr = (x) => errText(x.data && x.data.error === 'bad_state' ? { data: { error: 'bad_gst_state' } } : x);
      f.onsubmit = async (e) => {
        e.preventDefault(); const b = $('button[type=submit]', f); b.disabled = true;
        const body = { name: f.n.value, city: f.c.value, address: f.ad.value, radiusKm: parseInt(f.r.value, 10), gstin: f.g.value.trim() };
        if (f.st.value) body.state = f.st.value;
        if (s.main) body.upi = f.upi.value.trim();
        let x = await send(body);
        if (x.ok && !s.main && f.upi.value.trim() !== upi) x = await api('/api/me', { upi: f.upi.value.trim() });
        b.disabled = false;
        if (!x.ok) return toast(gstErr(x));
        if (x.data && x.data.role) P.user = x.data;
        toast(tt('saved')); loadStores();
      };
      $('#stLoc').onclick = async () => { const l = await getLoc(); if (!l) return; const x = await send({ loc: l }); toast(x.ok ? tt('locSet') : errText(x)); if (x.ok) loadStores(); };
      const cl = $('#stClose');
      if (cl) cl.onclick = async () => {
        if (!(await A.ui.ask({ title: tt('closeT', s.name), body: tt('closeB'), yes: tt('closeYes'), no: tt('cancel'), danger: true }))) return;
        const x = await api('/api/shop/stores/' + s.id, { closed: true });
        if (!x.ok) return toast(errText(x));
        localStorage.removeItem('gm_store'); toast(tt('saved')); loadStores(); load();
      };
    };
    // several stores: pick the one you are standing in; orders from every store still show here
    const loadStores = async () => {
      const r = await api('/api/shop/stores'); const bar = $('#storeBar'); if (!r.ok || !bar) return;
      const list = r.data; let cur = localStorage.getItem('gm_store');
      if (!list.some((s) => s.id === cur)) { localStorage.removeItem('gm_store'); cur = u.id; }
      const active = list.find((s) => s.id === cur) || list[0];
      bar.innerHTML = list.length > 1 ? `<div class="card store-bar"><label class="field"><span>${esc(tt('workingIn'))}</span><select id="stSel">${list.map((s) => `<option value="${esc(s.id)}" ${s.id === active.id ? 'selected' : ''}>${esc(s.name)}${s.city ? ' · ' + esc(s.city) : ''}${s.main ? ' · ' + esc(tt('mainStore')) : ''}</option>`).join('')}</select></label></div>` : '';
      if ($('#stSel')) $('#stSel').onchange = (e) => { if (e.target.value === u.id) localStorage.removeItem('gm_store'); else localStorage.setItem('gm_store', e.target.value); loadStores(); load(); };
      if (!typingIn('#stF')) storeForm(active);
      paintSetup(active);
    };
    // first run: the three things a new shop needs before orders can come and be paid, each ticked when done
    // and each opening the place where it is done. It goes away once all three are done.
    const paintSetup = async (s) => {
      const st = await api('/api/shop/stock'); const box = $('#shSetup'); if (!box) return;
      const me2 = P.user || u;
      const steps = [{ k: 'loc', done: !!(s && s.loc), label: tt('setLoc') }, { k: 'upi', done: !!me2.upi, label: tt('setupUpi') }, { k: 'stock', done: st.ok ? st.data.length > 0 : null, label: tt('setupStock') }];
      if (steps.every((x) => x.done !== false)) { box.replaceChildren(); return; }
      const n = steps.filter((x) => x.done).length;
      const row = (x, i) => {
        const inner = `<span class="setup-mark">${x.done ? ic('check', 18) : i + 1}</span><span class="setup-label">${esc(x.label)}${x.done ? `<small class="muted">${esc(tt('setupDone'))}</small>` : ''}</span>`;
        if (x.done) return `<li class="done"><span class="setup-row">${inner}</span></li>`;
        return x.k === 'stock' ? `<li><a class="setup-row" href="#/stock">${inner}${ic('chev', 18)}</a></li>` : `<li><button class="setup-row" type="button" data-setup="${x.k}">${inner}${ic('chev', 18)}</button></li>`;
      };
      box.innerHTML = `<div class="card setup-card"><h2>${esc(tt('setupTitle'))}</h2><p class="muted small">${esc(tt('setupSub', n, steps.length))}</p><ol class="plain setup-steps">${steps.map(row).join('')}</ol></div>`;
      $$('[data-setup]', box).forEach((b) => { b.onclick = () => {
        const d = $('#stSetupBox'); if (d) d.open = true;
        const t = b.dataset.setup === 'loc' ? $('#stLoc') : $('#stF [name="upi"]');
        if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => t.focus({ preventScroll: true }), 300); }
      }; });
    };
    $('#addSt').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target; const loc = await getLoc(); if (!loc) return;
      const x = await api('/api/shop/stores', { name: f.n.value, city: f.c.value, radiusKm: parseInt(f.r.value, 10), loc });
      toast(x.ok ? tt('storeAdded') : errText(x)); if (x.ok) { f.reset(); localStorage.setItem('gm_store', x.data.id); loadStores(); load(); }
    };
    // a return comes back in two clear steps, both recorded on the server: the part is in hand (1: /received),
    // then can it be sold again (2: /condition). A return already received without a condition opens at step 2.
    let lastRet = [];
    const needsCondition = (x) => ['received', 'refunded'].includes(x.status) && x.resellable == null;
    const paintReturns = () => {
      const box = $('#retBox'); if (!box) return;
      const open = lastRet.filter((x) => ['requested', 'approved'].includes(x.status) || needsCondition(x));
      const step = (x) => (needsCondition(x)
        ? `<p class="rt-step">${esc(tt('stepOf', 2))}</p><p class="ok-line rt-done">${ic('check', 16)}${esc(tt('partGotDone'))}</p><p class="rt-q">${esc(tt('resellQ2'))}</p><div class="btn-row"><button class="btn small" data-rg="${esc(x.id)}" data-v="1" type="button">${esc(tt('resellYes'))}</button><button class="btn small ghost" data-rg="${esc(x.id)}" data-v="0" type="button">${esc(tt('resellNo'))}</button></div>`
        : `<p class="rt-step">${esc(tt('stepOf', 1))}</p><p class="muted small">${esc(tt('partGotHint'))}</p><button class="btn q-main" data-got="${esc(x.id)}" type="button">${ic('box', 18)}${esc(tt('markPartGot'))}</button>`);
      box.innerHTML = open.length ? `<div class="sec-head"><h2>${esc(tt('returnsTitle'))}</h2><span class="count">${open.length}</span></div><div class="stack">${open.map((x) => `<div class="card"><div class="oc-head"><span class="ri">${ic('box', 20)}</span><div><b>${esc(partLabel(x.part, x.code))} × ${x.qty}</b><small>${esc(tt('reasons')[x.reason])}${x.note ? ' · ' + esc(x.note) : ''}</small></div><b>${money(x.refundDue)}</b></div>
        ${x.status === 'requested' ? `<div class="btn-row"><button class="btn small" data-ra="${esc(x.id)}" type="button">${esc(tt('approve'))}</button><button class="btn small ghost" data-rr="${esc(x.id)}" type="button">${esc(tt('rejectBtn'))}</button></div>` : step(x)}</div>`).join('')}</div>` : '';
      $$('[data-ra]', box).forEach((b) => { b.onclick = async () => { b.disabled = true; const x = await api(`/api/returns/${b.dataset.ra}/decide`, { action: 'approve' }); if (!x.ok) toast(errText(x)); loadReturns(); }; });
      $$('[data-rr]', box).forEach((b) => { b.onclick = async () => { const note = await askText({ title: tt('retRejT'), label: tt('rejNote'), yes: tt('retRejYes'), max: 200 }); if (!note) return; const x = await api(`/api/returns/${b.dataset.rr}/decide`, { action: 'reject', note }); if (!x.ok) toast(errText(x)); loadReturns(); }; });
      $$('[data-got]', box).forEach((b) => { b.onclick = async () => {
        b.disabled = true; const id = b.dataset.got;
        const x = await api(`/api/returns/${id}/received`, {});
        if (!x.ok) { b.disabled = false; toast(errText(x)); return; }
        await loadReturns(); const f = $(`[data-rg="${CSS.escape(id)}"]`, box); if (f) f.focus();
      }; });
      $$('[data-rg]', box).forEach((b) => { b.onclick = async () => {
        $$(`[data-rg="${CSS.escape(b.dataset.rg)}"]`, box).forEach((y) => { y.disabled = true; });
        const x = await api(`/api/returns/${b.dataset.rg}/condition`, { resellable: b.dataset.v === '1' });
        toast(x.ok ? tt('saved') : errText(x));
        loadReturns();
      }; });
    };
    const loadReturns = async () => {
      const r = await api('/api/returns'); if (!$('#retBox')) return;
      lastRet = r.ok ? r.data : []; paintReturns();
    };
    const loadCash = async () => {
      const r = await api('/api/shop/rider-cash'); const box = $('#cashBox'); if (!box) return;
      const rows = r.ok ? r.data : [];
      const key = JSON.stringify(rows.map((g) => [g.riderId, g.amount]));
      if (box.dataset.key === key) return;
      box.dataset.key = key;
      box.innerHTML = rows.length ? `<div class="sec-head"><h2>${esc(tt('cashRiders'))}</h2><span class="count">${rows.length}</span></div><div class="stack">${rows.map((g) => `<div class="card"><div class="person-row small">${avatar({ name: g.name, role: 'rider' })}<div class="pr-main"><b>${esc(g.name)}</b><div class="muted small">${esc(tt('cashFrom', g.name, g.count))} · ${esc(ago(g.since))}</div></div><b class="cash-amt">${money(g.amount)}</b>${callBtn(g.phone, g.name)}</div>
        <button class="btn small" data-cash="${esc(g.riderId)}" data-amt="${g.amount}" data-name="${esc(g.name)}" type="button">${ic('check', 16)}${esc(tt('markCashGot', g.amount.toLocaleString('en-IN')))}</button></div>`).join('')}</div>` : '';
      $$('[data-cash]', box).forEach((b) => { b.onclick = async () => {
        if (!(await A.ui.ask({ title: tt('cashAskT', Number(b.dataset.amt).toLocaleString('en-IN'), b.dataset.name), body: tt('cashAskB'), yes: tt('cashYes'), no: tt('cancel') }))) return;
        const x = await api('/api/shop/rider-cash/' + b.dataset.cash, { amount: Number(b.dataset.amt) }); toast(x.ok ? tt('saved') : errText(x)); box.dataset.key = ''; loadCash();
      }; });
    };
    loadStores(); loadReturns(); loadCash();
    every(15000, loadCash);
    // incoming-order alert: chime + toast + system notification when the queue gains a new offer/quote request
    const seen = new Set(); let primed = false;
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    const chime = () => { try { const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC(); [880, 1320].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.connect(g); g.connect(ac.destination); o.frequency.value = f; const t = ac.currentTime + i * 0.18; g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.start(t); o.stop(t + 0.4); }); } catch {} };
    const notifyNew = (list) => {
      const msg = list.map((o) => tt('alertNewOrder').replace('{part}', orderPart(o)).replace('{qty}', o.qty)).join('  ·  ');
      toast(msg); chime();
      if ('Notification' in window && Notification.permission === 'granted') list.forEach((o) => { try { new Notification('GaadiMitra — ' + tt('newOffers'), { body: msg, tag: 'gm-shop' }); } catch {} });
    };
    // the store's history: finished and cancelled orders (today / 7 days / all, in pages), invoices, and the fate of its quotes
    let lastRows = []; let hf = '7'; let hShown = 5;
    const paintHist = () => {
      const box = $('#shHist'); if (!box) return;
      const mine = (o) => (o.ownerId || o.shopId) === u.id;
      const at = (o) => o.deliveredAt || o.acceptedAt || o.createdAt;
      const since = hf === 'today' ? new Date().toISOString().slice(0, 10) : hf === '7' ? new Date(Date.now() - 7 * 86400000).toISOString() : '';
      const past = lastRows.filter((o) => mine(o) && ['delivered', 'cancelled'].includes(o.status) && String(at(o)) >= since).sort((a, b) => String(at(b)).localeCompare(String(at(a))));
      const qs = lastRows.map((o) => ({ o, q: (o.quotes || []).find((x) => (x.ownerId || x.shopId) === u.id && x.status !== 'pending') })).filter((x) => x.q).slice(0, 10);
      const html = `<div class="sec-head"><h2>${esc(tt('pastOrders'))}</h2><span class="count">${past.length}</span></div>
        <div class="seg hist-f" role="group" aria-label="${esc(tt('pastOrders'))}">${[['today', tt('fToday')], ['7', tt('f7')], ['all', tt('fAll')]].map(([v, l]) => `<button type="button" data-hf="${v}" aria-pressed="${hf === v}">${esc(l)}</button>`).join('')}</div>
        ${past.length ? `<div class="list">${past.slice(0, hShown).map((o) => `<div class="row-card static"><span class="ri">${ic('box', 18)}</span><div><b>${esc(orderPartQty(o))}</b><small>${[o.id, ago(at(o)), o.total != null ? money(o.total) : '', o.status === 'cancelled' && o.cancelledBy === 'store' ? tt('cancelledBy') : '', o.cancelReason || ''].filter(Boolean).map(esc).join(' · ')}</small>${o.invoiceNo ? `<a class="hist-inv" target="_blank" rel="noopener" href="/api/orders/${esc(encodeURIComponent(o.id))}/invoice">${esc(o.invoiceKind === 'bill' ? tt('billDoc') : tt('invoice'))} ${esc(o.invoiceNo)}</a>` : ''}</div>${statusChip('orderStatus', o.status)}</div>`).join('')}</div>
          ${past.length > hShown ? `<button class="btn ghost" data-hmore type="button">${esc(tt('showMore'))} (${past.length - hShown})</button>` : ''}` : `<p class="muted small">${esc(tt('noOrders'))}</p>`}
        ${qs.length ? `<details class="card more"><summary>${esc(tt('quotesTitle'))}</summary><ul class="plain ledger">${qs.map(({ o, q }) => `<li><span>${esc(orderPartQty(o))} <small class="muted">${esc(o.id)}${q.unitPrice ? ' · ' + money(q.unitPrice * o.qty) : ''}</small></span><b class="${q.status === 'won' ? 'ok' : ''}">${esc(tt('qSt')[q.status] || q.status)}</b></li>`).join('')}</ul></details>` : ''}`;
      if (box.dataset.html === html) return;
      box.dataset.html = html; box.innerHTML = html;
      $$('[data-hf]', box).forEach((b) => { b.onclick = () => { hf = b.dataset.hf; hShown = 5; paintHist(); const nb = $(`[data-hf="${hf}"]`, box); if (nb) nb.focus(); }; });
      const mb = $('[data-hmore]', box); if (mb) mb.onclick = () => { hShown += 10; paintHist(); };
    };
    let sFails = 0;
    const load = async () => {
      if (typingIn('#sq form') || $('#sq details.more-opts[open]')) return; // never redraw under an open menu or a half-typed price
      const [q, rd, pays] = await Promise.all([api('/api/orders/queue'), api('/api/riders'), orderPays()]);
      const box = $('#sq'); if (!box) return;
      // a failed load keeps the last orders, numbers and sign on screen with one retry row: never 0 / ₹0 / "no orders"
      if (!q.ok) { if (q.status !== 401) { sFails += 1; loadFail(box, load, !!box.dataset.key, failWhy(q, 'queue_unloaded', sFails)); } return; }
      sFails = 0; const lf = box.querySelector(':scope > .load-fail'); if (lf) lf.remove();
      const rows = q.data; const riders = rd.ok ? rd.data : [];
      // a customer's "I paid by UPI" waits for this store to say the money arrived
      const claimsOf = (o) => pays.filter((p) => p.contextId === o.id && (p.status === 'claimed' || (p.status === 'recorded' && p.recordedBy === o.customerId)));
      const key = JSON.stringify(rows.map((o) => [o.id, o.status, o.due, o.canCancel, o.canDecideCancel, claimsOf(o).map((p) => p.id), o.transferPending, o.offer && o.offer.shopId, (o.quotes || []).map((x) => x.status), o.riderId, o.riderStage, o.riderSearch && o.riderSearch.open, o.riderStage === 'at_store' && Date.parse(o.riderAtStoreAt || 0) < Date.now() - 15 * 60000, dpKey(o)]));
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
      // the time-critical state, as a sign: a rider waiting at the counter, else packed orders still to send
      // a delivery stopped after pickup comes before everything else
      const probs = rows.filter((o) => ownedBy(o) && dpOpen(o));
      const here = rows.find((o) => ownedBy(o) && o.status === 'packed' && o.rider && o.riderStage === 'at_store');
      const toSend = rows.filter((o) => ownedBy(o) && o.status === 'packed' && !o.rider && !(o.riderSearch && o.riderSearch.open));
      const al = $('#ptAlert');
      if (al) {
        const target = probs[0] || here || toSend[0];
        const title = probs.length ? tt('alertDp', probs.length) : here ? tt('alertRiderHere', here.rider.name) : tt('alertDispatch', toSend.length);
        const sub = probs.length ? `${orderPartQty(target)} · ${tt('dpWhy')[target.deliveryProblem.reason] || ''}` : target ? orderPartQty(target) : '';
        al.innerHTML = target ? ptAlert(title, sub, `<button class="btn big" type="button" data-to-oid="${esc(target.id)}">${esc(tt('alertGo'))}</button>`) : '';
        const g = $('[data-to-oid]', al); if (g) g.onclick = () => { const cardEl = $(`#sq [data-oid="${CSS.escape(g.dataset.toOid)}"]`); if (cardEl) { cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); const b = $('.q-main, .dp-acts .btn', cardEl); if (b) setTimeout(() => b.focus({ preventScroll: true }), 400); } };
      }
      box.innerHTML = '';
      const section = (title, list, render) => { if (!list.length) return; box.appendChild(el(`<div class="sec-head"><h2>${esc(title)}</h2><span class="count">${list.length}</span></div>`)); list.forEach((o) => box.appendChild(render(o))); };
      const where = (o) => { const s = o.offer && o.offer.shop ? o.offer.shop : o.shop; return s && !s.main && s.name ? ` <span class="badge">${esc(s.name)}</span>` : ''; };
      const transfers = (o) => { const t = (o.offer && o.offer.transfers) || o.transfers || []; return t.length ? `<ul class="plain xfer">${t.map((x) => `<li>${ic('pickup', 14)}<span>${esc(partLabel(x.name || x.code, x.code))} × ${x.qty}</span><small>${esc(tt('fromStore', x.fromName || x.from))}</small></li>`).join('')}</ul>` : ''; };
      const head = (o) => `<div class="oc-head"><span class="ri">${ic('box', 20)}</span><div><b>${esc(orderPartQty(o))}</b>${where(o)}<small>${esc(o.id)}${o.catalogueCode ? ' · ' + esc(o.catalogueCode) : ''}${o.vehicle ? ' · ' + esc(o.vehicle) : ''} · ${esc(ago(o.createdAt))}</small></div>${o.total != null ? `<b>${money(o.total)}</b>` : ''}</div>${linesHtml(o)}${transfers(o)}`;
      // "Can't fulfil: cancel" before the parts leave the store. The server says when it is allowed (o.canCancel, also
      // after packing or payment once that transition exists); without the flag, only an unpaid order not yet packed.
      const addCancel = (c, o) => {
        const ok = o.canCancel != null ? !!o.canCancel : o.status === 'placed' && !(o.paidAmount > 0);
        if (!ok) return;
        const x = el(`<button class="link-btn cant-fulfil" type="button">${esc(tt('cantFulfil'))}</button>`);
        x.onclick = async () => {
          const body = [tt('cancelB'), o.paidAmount > 0 ? tt('cancelPaidB', Number(o.paidAmount).toLocaleString('en-IN')) : '', o.rider ? tt('cancelRiderB', o.rider.name) : ''].filter(Boolean).join(' ');
          const reason = await askText({ title: tt('cancelT'), body, label: tt('cancelLbl'), yes: tt('cancelYes'), no: tt('back'), danger: true, max: 200 }); if (!reason) return;
          x.disabled = true;
          const r = await api(`/api/orders/${o.id}/status`, { status: 'cancelled', reason }); toast(r.ok ? tt('saved') : errText(r)); if (!r.ok) x.disabled = false; load();
        };
        c.appendChild(x);
      };
      // the customer's money and cancel requests sit on the order they belong to
      const addClaims = (c, o) => claimsOf(o).forEach((p) => { const k = upiReceiveCard(p, firstName(o.customer), load); k.classList.add('in-card'); c.appendChild(k); });
      const addCancelReq = (c, o) => { if (o.canDecideCancel) c.appendChild(cancelReqBlock(o, load)); };
      section(tt('upiConfirmSec'), rows.filter((o) => ownedBy(o) && !['placed', 'packed', 'out_for_delivery'].includes(o.status) && claimsOf(o).length), (o) => {
        const c = el(`<div class="card">${head(o)}</div>`);
        addClaims(c, o);
        c.appendChild(el(`<a class="hist-inv" href="#/order/${esc(encodeURIComponent(o.id))}">${esc(tt('openOrder'))}</a>`));
        return c;
      });
      section(tt('newOffers'), offers, (o) => {
        const c = el(`<div class="card offer-card hot">${head(o)}${cd(o.offer.expiresAt, 10)}<div class="btn-row"><button class="btn" data-a="accept" type="button">${ic('check', 18)}${esc(tt('acceptOrder'))}</button><button class="btn ghost" data-a="decline" type="button">${esc(tt('pass'))}</button></div></div>`);
        $$('[data-a]', c).forEach((b) => { b.onclick = async () => {
          if (b.dataset.a === 'decline' && !(await A.ui.ask({ title: tt('passT'), body: tt('passB'), yes: tt('passYes'), no: tt('cancel'), danger: true }))) return;
          $$('[data-a]', c).forEach((y) => { y.disabled = true; });
          const r = await api(`/api/orders/${o.id}/offer`, { action: b.dataset.a });
          if (!r.ok) { toast(errText(r)); $$('[data-a]', c).forEach((y) => { y.disabled = false; }); } else if (r.data && r.data.reason === 'out_of_stock') toast(errText({ data: { error: 'out_of_stock' } }));
          load();
        }; });
        return c;
      });
      section(tt('quoteReqs'), quotes, (o) => {
        const c = el(`<div class="card offer-card">${head(o)}${cd(o.quoteDeadline, 15)}
          <form class="quote-form"><label class="field"><span>${esc(tt('unitPrice'))}</span><input name="p" type="number" inputmode="numeric" min="1" max="200000" required></label><label class="field"><span>${esc(tt('etaHours'))}</span><input name="h" type="number" inputmode="numeric" min="1" max="96" value="4" required></label>
          <label class="field q-note"><span>${esc(tt('quoteNote'))}</span><input name="n" maxlength="80" autocomplete="off"></label>
          <button class="btn" type="submit">${esc(tt('quoteSend'))}</button><button class="btn ghost" data-pass type="button">${esc(tt('pass'))}</button></form></div>`);
        $('form', c).onsubmit = async (e) => { e.preventDefault(); const f = e.target; const b = $('button[type=submit]', f); b.disabled = true; const r = await api(`/api/orders/${o.id}/quote`, { unitPrice: parseInt(f.p.value, 10), etaHours: parseInt(f.h.value, 10), note: f.n.value.trim() }); b.disabled = false; toast(r.ok ? tt('saved') : errText(r)); if (r.ok) { f.reset(); load(); } };
        $('[data-pass]', c).onclick = async () => {
          if (!(await A.ui.ask({ title: tt('qPassT'), body: tt('qPassB'), yes: tt('passYes'), no: tt('cancel') }))) return;
          const r = await api(`/api/orders/${o.id}/quote`, { decline: true }); if (!r.ok) toast(errText(r)); load();
        };
        return c;
      });
      section(tt('toPack'), rows.filter((o) => ownedBy(o) && o.status === 'placed'), (o) => {
        const c = el(`<div class="card">${head(o)}</div>`);
        addCancelReq(c, o); addClaims(c, o);
        if (o.transferPending) {
          c.appendChild(el(`<p class="warn-line">${esc(tt('waitTransfer'))}</p>`));
          const here = localStorage.getItem('gm_store') || u.id;
          if (here === o.shopId) { const t = el(`<button class="btn q-main" type="button">${ic('check', 18)}${esc(tt('markArrived'))}</button>`); t.onclick = async () => { t.disabled = true; const r = await api(`/api/orders/${o.id}/transfers-arrived`, { storeId: here }); if (!r.ok) { t.disabled = false; toast(errText(r)); } load(); }; c.appendChild(t); }
          else c.appendChild(el(`<p class="muted small">${esc(tt('arriveAt').replace('{s}', (o.shop && o.shop.name) || ''))}</p>`));
        } else { const b = el(`<button class="btn q-main" type="button">${ic('box', 18)}${esc(tt('markPacked'))}</button>`); b.onclick = async () => { b.disabled = true; const r = await api(`/api/orders/${o.id}/status`, { status: 'packed' }); if (!r.ok) { b.disabled = false; toast(errText(r)); } load(); }; c.appendChild(b); }
        if (o.due > 0) c.appendChild(offlineForm('order', o.id, o.due, load));
        // an accepted order the store cannot supply after all: cancel it with a reason the customer sees
        addCancel(c, o);
        return c;
      });
      // one primary action per card; the rest wait behind "More options"
      const moreOpts = (c) => { const d = el(`<details class="more-opts"><summary>${ic('dots', 18)}<span>${esc(tt('moreOpts'))}</span></summary><div class="mo-body"></div></details>`); c.appendChild(d); return $('.mo-body', d); };
      section(tt('toDispatch'), rows.filter((o) => ownedBy(o) && o.status === 'packed'), (o) => {
        const c = el(`<div class="card" data-oid="${esc(o.id)}">${head(o)}</div>`);
        addCancelReq(c, o); addClaims(c, o);
        if (o.rider) {
          // a rider accepted: the store hands the parts over at the counter, or drops a rider who is not coming
          c.appendChild(el(`<div class="person-row small">${avatar(o.rider)}<div class="pr-main"><b>${esc(o.riderStage === 'at_store' ? tt('rHere', o.rider.name) : tt('rComing', o.rider.name))}</b><div>${stars(o.rider.rating, o.rider.ratingCount)}${o.rider.vehicleNo ? ' · ' + esc(o.rider.vehicleNo) : ''}</div></div>${callBtn(o.rider.phone, o.rider.name)}</div>`));
          const stale = o.riderStage === 'at_store' && Date.parse(o.riderAtStoreAt || 0) < Date.now() - 15 * 60000;
          if (o.riderStage === 'at_store') {
            const give = el(`<button class="btn q-main" type="button">${ic('check', 18)}${esc(tt('markHanded', o.rider.name))}</button>`);
            give.onclick = async () => { if (!(await A.ui.ask({ title: tt('handAskT', o.rider.name), body: tt('handAskB'), yes: tt('handYes'), no: tt('cancel') }))) return; give.disabled = true; const r = await api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery' }); give.disabled = false; if (!r.ok) toast(errText(r)); load(); };
            c.appendChild(give);
          }
          const mo = moreOpts(c);
          if (o.riderStage !== 'at_store' || stale) {
            const drop = el(`<button class="link-btn" type="button">${esc(tt('rDropRider'))}</button>`);
            drop.onclick = async () => { if (!(await A.ui.ask({ title: tt('dropAskT', o.rider.name), body: tt('dropAskB'), yes: tt('dropYes'), no: tt('cancel'), danger: true }))) return; const r = await api(`/api/orders/${o.id}/status`, { status: 'released' }); if (!r.ok) toast(errText(r)); load(); };
            mo.appendChild(drop);
          }
          addCancel(mo, o);
          if (!mo.children.length) mo.parentNode.remove();
          return c;
        }
        const rs = o.riderSearch;
        if (rs && rs.open) c.appendChild(el(`<div class="wait-box"><span class="radar small"></span><div><b>${esc(tt('rFinding'))}</b>${cd(rs.expiresAt, 5)}</div></div>`));
        else {
          if (rs) c.appendChild(el(`<p class="muted small">${esc(tt('rNone'))}</p>`));
          const find = el(`<button class="btn q-main" type="button">${ic('pickup', 18)}${esc(tt('rFind'))}</button>`);
          find.onclick = async () => { find.disabled = true; const r = await api(`/api/orders/${o.id}/find-rider`, {}); if (!r.ok) toast(errText(r)); else if (!r.data.ridersNearby) toast(tt('rNoneNear')); load(); };
          c.appendChild(find);
        }
        const mo = moreOpts(c);
        const self = el(`<button class="btn ghost q-main" type="button">${ic('pickup', 18)}${esc(tt('selfDeliver'))}</button>`);
        self.onclick = async () => { if (!(await A.ui.ask({ title: tt('selfAskT'), body: tt('selfAskB'), yes: tt('selfYes'), no: tt('cancel') }))) return; self.disabled = true; const r = await api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', self: true }); self.disabled = false; if (!r.ok) toast(errText(r)); load(); };
        mo.appendChild(self);
        if (riders.length) {
          const f = el(`<form class="form assign-form"><label class="field"><span>${esc(tt('orRider'))}</span><select name="r">${riders.map((r) => `<option value="${esc(r.id)}">${esc(r.name)}${r.rating ? ' · ' + esc(tt('ratingN', r.rating)) : ''}</option>`).join('')}</select></label>
            <p class="muted small">${esc(tt('assignHelp'))}</p><button class="btn ghost" type="submit">${ic('pickup', 18)}${esc(tt('assignRider'))}</button><button class="link-btn hand-now" type="button">${esc(tt('handNow'))}</button></form>`);
          const riderName = () => { const x = riders.find((r) => r.id === f.r.value); return x ? x.name : ''; };
          f.onsubmit = async (e) => {
            e.preventDefault(); const b = $('button[type=submit]', f); b.disabled = true;
            const r = await api(`/api/orders/${o.id}/status`, { status: 'rider_assigned', riderId: f.r.value });
            b.disabled = false; toast(r.ok ? tt('assignedToast', riderName()) : errText(r)); load();
          };
          $('.hand-now', f).onclick = async () => {
            if (!(await A.ui.ask({ title: tt('handNowT', riderName()), body: tt('handNowB'), yes: tt('handYes'), no: tt('cancel') }))) return;
            const r = await api(`/api/orders/${o.id}/status`, { status: 'out_for_delivery', riderId: f.r.value }); if (!r.ok) toast(errText(r)); load();
          };
          mo.appendChild(f);
        }
        addCancel(mo, o);
        return c;
      });
      section(tt('onTheWay'), rows.filter((o) => ownedBy(o) && o.status === 'out_for_delivery').sort((a, b) => dpOpen(b) - dpOpen(a)), (o) => {
        const c = el(`<div class="card${dpOpen(o) ? ' dp-card' : ''}" data-oid="${esc(o.id)}">${head(o)}<p class="muted small">${dpOpen(o) ? dpChip() + ' ' : ''}${esc(o.selfDelivery ? tt('selfOut') : o.rider ? o.rider.name : '')}${o.eta ? ' · ' + esc(tt('away', o.km, o.eta)) : ''}</p></div>`);
        addClaims(c, o);
        if (dpOpen(o)) c.appendChild(dpBlock(o, load));
        if (o.selfDelivery) deliverControls(o, c, load, { slim: dpOpen(o) });
        return c;
      });
      // nothing to act on: say what happens next instead of an empty page
      if (!box.children.length) box.appendChild(el(`<p class="empty">${ic('box', 28)}<span>${esc(tt('shopEmptyT'))}</span><span class="empty-help">${esc(tt('shopEmptyHelp'))}</span></p>`));
      lastRows = rows; paintHist();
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
    const root = page(`<div class="page-head"><h1>${esc(tt('stockTitle'))}</h1></div>
      <div id="storeBar"></div>
      <div class="card" id="speakBox"></div>
      <div id="sk" class="kpis"></div>
      <label class="field" id="stQBox" hidden><input id="stQ" type="search" placeholder="${esc(tt('searchParts'))}" aria-label="${esc(tt('searchParts'))}" autocomplete="off"></label>
      <div id="stFail"></div><ul class="plain stock-list" id="stList">${skeleton(4)}</ul>
      <details class="card more"><summary>${esc(tt('stockLedger'))}</summary><ul class="plain ledger" id="ledList"></ul></details>
      <details class="card more"><summary>${esc(tt('stockManual'))}</summary><form class="form" id="stf"><p class="muted small">${esc(tt('stockHelp'))}</p>
        <textarea name="rows" rows="4" placeholder="CI-40-9751, 12" aria-label="${esc(tt('stockManual'))}"></textarea><button class="btn" type="submit">${esc(tt('stockSave'))}</button></form></details>`);
    root.classList.add('pt-stock');

    // store selector (same localStorage key as the shop page, so both follow the same store)
    let stores = []; let ss = null;
    const activeId = () => localStorage.getItem('gm_store') || u.id;
    const storeNow = () => { const id = activeId(); const s = stores.find((x) => x.id === id); return { id, name: s ? s.name : u.name, many: stores.length > 1 }; };
    const storeSel = async () => {
      const r = await api('/api/shop/stores'); const bar = $('#storeBar'); if (!r.ok || !bar) return;
      const list = r.data; stores = list; let cur = localStorage.getItem('gm_store');
      if (!list.some((s) => s.id === cur)) { localStorage.removeItem('gm_store'); cur = u.id; }
      bar.innerHTML = list.length > 1 ? `<div class="card store-bar"><label class="field"><span>${esc(tt('workingIn'))}</span><select id="stSel">${list.map((s) => `<option value="${esc(s.id)}" ${s.id === cur ? 'selected' : ''}>${esc(s.name)}${s.city ? ' · ' + esc(s.city) : ''}${s.main ? ' · ' + esc(tt('mainStore')) : ''}</option>`).join('')}</select></label></div>` : '';
      // a change previewed for one store never carries over to another
      if ($('#stSel')) $('#stSel').onchange = (e) => { if (e.target.value === u.id) localStorage.removeItem('gm_store'); else localStorage.setItem('gm_store', e.target.value); if (ss && ss.reset()) toast(tt('stockStoreChanged')); items = null; led = null; stFails = 0; paint(); render(); };
    };

    // stock and its history are fetched on load, every 15 s and after a change; typing only filters what is already here
    let q = ''; let items = null; let led = null; let stFails = 0;
    const norm = (v) => String(v || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
    // a row matches by its code, its English name, its Hindi name and the name as shown, word by word in any order
    const hay = (x) => norm([x.code, x.name, x.nameHi, partLabel('', x.code), stockName(x)].filter(Boolean).join(' '));
    const paint = () => {
      const list = $('#stList'); if (!list) return;
      if (items === null) { list.innerHTML = stFails ? '' : skeleton(4); return; } // never loaded: the retry row above says so, not "no stock"
      const words = norm(q).split(' ').filter(Boolean);
      const shown = words.length ? items.filter((x) => { const h = hay(x); return words.every((w) => h.includes(w)); }) : items;
      const low = items.filter((x) => x.qty <= 2).length;
      const qBox = $('#stQBox'); if (qBox) qBox.hidden = !items.length && !q; // nothing to search until a part is tracked
      const k = $('#sk');
      if (k) k.innerHTML = kpi(tt('stockParts'), items.length) + kpi(tt('lowStock'), low) + kpi(tt('stockUnits'), items.reduce((s, x) => s + (x.qty || 0), 0));
      // each row counts up or down in one tap, through the same store-checked delta path as the voice preview
      list.innerHTML = (shown.length ? shown.slice(0, 100).map((x) => { const nm = stockName(x); const low = x.qty <= 2; return `<li class="st-row" data-code="${esc(x.code)}"><span class="st-name">${esc(nm.slice(0, 44))}${realCode(x.code) ? ` <span class="st-code">${esc(x.code)}</span>` : ''}${low ? ` <span class="st-low">${esc(tt('lowStock'))}</span>` : ''}</span>
        <span class="st-ctl"><button class="st-step" type="button" data-step="-1" aria-label="${esc(tt('stockDec', nm))}" ${x.qty <= 0 ? 'disabled' : ''}>${ic('minus', 18)}</button><b class="${low ? 'low' : ''}" aria-live="polite">${x.qty}</b><button class="st-step" type="button" data-step="1" aria-label="${esc(tt('stockInc', nm))}">${ic('plus', 18)}</button></span></li>`; }).join('') : `<li class="muted small">${esc(words.length && items.length ? tt('stockNoMatch', q) : tt('stockEmpty'))}</li>`);
      const why = tt('ledgerWhy');
      const ledBox = $('#ledList');
      if (ledBox && led) ledBox.innerHTML = (led.length ? led.slice(0, 40).map((e) => `<li><span>${esc(stockName(e).slice(0, 40))} <small class="muted">${esc(why[e.reason] || e.reason)}${e.orderId ? ' · ' + esc(e.orderId) : ''} · ${esc(ago(e.at))}</small></span><b class="${e.delta < 0 ? 'neg' : 'ok'}">${e.delta > 0 ? '+' : ''}${e.delta == null ? '—' : e.delta}${e.after != null ? ` <small class="muted">→ ${e.after}</small>` : ''}</b></li>`).join('') : `<li class="muted small">${esc(tt('ledgerEmpty'))}</li>`);
    };
    const render = async () => {
      const [r, l] = await Promise.all([api('/api/shop/stock'), api('/api/shop/ledger')]);
      if (r.ok) { items = r.data; stFails = 0; $('#stFail').replaceChildren(); } else if (r.status !== 401) { stFails += 1; loadFail($('#stFail'), render, false, failWhy(r, 'stock_unloaded', stFails)); }
      if (l.ok) led = l.data;
      paint();
    };

    await storeSel();
    await render();
    every(15000, render);

    let qt = null;
    $('#stQ').oninput = (e) => { clearTimeout(qt); const v = e.target.value; qt = setTimeout(() => { q = v.trim(); paint(); }, 150); };
    $('#stList').onclick = async (e) => {
      const b = e.target.closest('[data-step]'); if (!b) return;
      const row = b.closest('[data-code]'); const up = b.dataset.step === '1';
      $$('[data-step]', row).forEach((y) => { y.disabled = true; });
      const r = await api('/api/shop/stock', { rows: [{ code: row.dataset.code, op: up ? 'add' : 'remove', delta: 1 }], storeId: activeId() });
      if (!r.ok) toast(r.data && r.data.error === 'stock_changed' ? tt('stockStoreChanged') : errText(r));
      await render();
      const again = $(`#stList [data-code="${CSS.escape(row.dataset.code)}"] [data-step="${up ? 1 : -1}"]`); if (again && !again.disabled) again.focus();
    };
    $('#stf').onsubmit = async (e) => {
      e.preventDefault();
      const rows = e.target.rows.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const [code, qty] = l.split(/[,\t;]/).map((x) => x.trim()); return { code, qty: qty === undefined || qty === '' ? null : Number(qty) }; });
      const r = await api('/api/shop/stock', { rows }); toast(r.ok ? tt('stockSaved', r.data.saved) + (r.data.rejected.length ? ' · ? ' + r.data.rejected.join(', ') : '') : errText(r)); if (r.ok) { e.target.rows.value = ''; render(); }
    };
    ss = speakStock($('#speakBox'), render, storeNow);
  }

  // ---------------------------------------------------------------- voice stock ----
  // Speak one or more changes ("बैटरी 12 जोड़ो, 2 फ़िल्टर कम करो") → LLM parses every part in the
  // utterance (regex fallback) → confirm each change with recent activity shown (double-count
  // guard) → save all in one shot. Unknown parts can be confirmed as new (custom) parts.
  function speakStock(box, refresh, storeNow) {
    if (!box) return null;
    let m = null;    // last /api/shop/stock/match result
    let ops = [];    // one entry per change: { action, qty, candidates, pick, name, last, lastLoading }
    let busy = false;
    let forStore = null; // the store this preview was made for; a change never lands on another store

    const newQty = (o) => {
      const cur = o.last && o.last.current != null ? o.last.current : 0;
      return o.action === 'set' ? o.qty : o.action === 'remove' ? Math.max(0, cur - o.qty) : cur + o.qty;
    };

    const lastHtml = (o) => {
      const cur = o.last && o.last.current != null ? o.last.current : null;
      const why = tt('ledgerWhy');
      const os = tt('orderStatus') || {};
      const rows = [`<div class="ss-now"><span>${esc(tt('nowHas'))}</span><b>${cur == null ? esc(tt('untracked')) : cur}</b></div>
        <div class="ss-now"><span>${esc(tt('willBe'))}</span><b class="ss-new ${o.action === 'remove' ? 'neg' : 'ok'}">${newQty(o)}</b></div>`];
      const acts = [];
      if (o.last.orders.length) acts.push(`<p class="muted small vs-gap-c">${esc(tt('recentAct'))}</p><ul class="plain ledger">${o.last.orders.map((x) => `<li><span>${esc(x.id)} · ${esc(os[x.status] || x.status)} · ${esc(tt('stockQty'))} ${x.qty} · ${esc(ago(x.at))}</span></li>`).join('')}</ul>`);
      if (o.last.ledger.length) acts.push(`<ul class="plain ledger">${o.last.ledger.map((e) => `<li><span>${esc((why[e.reason] || e.reason))}${e.orderId ? ' · ' + esc(e.orderId) : ''} · ${esc(ago(e.at))}</span><b class="${e.delta < 0 ? 'neg' : 'ok'}">${e.delta > 0 ? '+' : ''}${e.delta}${e.after != null ? ` <small class="muted">→ ${e.after}</small>` : ''}</b></li>`).join('')}</ul>`);
      rows.push(acts.length ? acts.join('') : `<p class="muted small vs-gap-b">${esc(tt('noRecent'))}</p>`);
      return rows.join('');
    };

    const opHtml = (o, i) => {
      const acts = [['add', tt('actAdd')], ['remove', tt('actRemove')], ['set', tt('actSet')]];
      const head = ops.length > 1 ? `<p class="muted small ss-op-head">${esc(tt('changeN', i + 1))}</p>` : '';
      const chips = o.candidates.map((x) => `<button type="button" class="chip ${x.source === 'custom' ? 'chip-new' : ''}" aria-pressed="${!!(o.pick && o.pick.code === x.code)}" data-ss="${i}" data-code="${esc(x.code)}">${esc((x.source === 'custom' ? String(x.name) : stockName(x)).slice(0, 48))}${x.source === 'custom' ? ` <small class="muted">· ${esc(tt('customPart'))}</small>` : ''}${realCode(x.code) ? ` <span class="st-code">${esc(x.code)}</span>` : ''}</button>`).join('');
      const nameIn = o.pick && o.pick.source === 'custom' ? `<label class="field ss-name"><span>${esc(tt('newPartName'))}</span><input id="ssn${i}" type="text" maxlength="40" value="${esc(o.name || '')}" autocomplete="off"></label>` : '';
      return `<div class="ss-op">${head}${chips ? `<div class="chips ss-chips">${chips}</div>` : ''}${nameIn}
        <div class="ss-row">
          <div class="seg">${acts.map(([k, l]) => `<button type="button" data-ssact="${i}" data-act="${k}" aria-pressed="${o.action === k}">${esc(l)}</button>`).join('')}</div>
          <label class="field ss-qty"><span>${esc(tt('stockQty'))}</span><input id="ssq${i}" type="number" min="0" max="100000" value="${o.qty}" inputmode="numeric"${o.qtyHeard ? '' : ` aria-describedby="ssqh${i}"`}></label>
        </div>${o.qtyHeard ? '' : `<p class="warn-line ss-qty-warn" id="ssqh${i}">${esc(tt('qtyNotHeard'))}</p>`}
        <div id="ssl${i}" class="ss-last">${o.lastLoading ? '<div class="skel"></div>' : o.last ? lastHtml(o) : ''}</div>
      </div>`;
    };

    const paint = () => {
      const out = $('#ssOut', box); if (!out) return;
      if (!m) { out.innerHTML = ''; return; }
      if (!ops.length) { out.innerHTML = `<p class="muted small vs-gap-d">${esc(tt('noMatch'))}</p>`; return; }
      const ai = m.source === 'llm' ? `<span class="ai-tag">AI</span> ` : '';
      out.innerHTML = `<p class="muted small vs-gap-a">${ai}${esc(tt('speakMatchQ'))}</p>${forStore && forStore.many ? `<p class="ss-for">${ic('store', 16)}${esc(tt('previewFor', forStore.name))}</p>` : ''}`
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
          if (!o.qtyHeard) { o.qtyHeard = true; const w = $(`#ssqh${i}`, out); if (w) w.remove(); qi.removeAttribute('aria-describedby'); }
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
      forStore = storeNow ? storeNow() : null;
      const list = m.ops && m.ops.length ? m.ops : [{ action: m.action || 'add', qty: m.qty || 1, candidates: m.candidates || [] }];
      ops = list.map((o) => {
        const candidates = o.candidates || [];
        const pick = candidates[0] || null;
        // no count heard: 1 is only a starting value, and the preview says so
        return { action: o.action || 'add', qty: o.qty || 1, qtyHeard: o.qty != null, candidates, pick,
          name: pick && pick.source === 'custom' ? (pick.name || '') : '', last: null, lastLoading: false };
      });
      paint();
      ops.forEach((o) => { if (o.pick) loadLast(o); });
    };

    const save = async () => {
      if (busy) return;
      // the store moved under the preview (another tab, the shop page): start again for the store in use now
      if (forStore && storeNow && storeNow().id !== forStore.id) { reset(); toast(tt('stockStoreChanged')); return; }
      const rows = [];
      for (const o of ops) {
        if (!o.pick) return toast(tt('noMatch'));
        // add / remove go as a change to whatever the count is when it lands; "set to" carries the count it was shown
        const row = o.action === 'set' ? { code: o.pick.code, qty: newQty(o), expected: o.last && o.last.current != null ? o.last.current : null }
          : { code: o.pick.code, op: o.action === 'remove' ? 'remove' : 'add', delta: o.qty };
        if (o.pick.source === 'custom') {
          const nm = String(o.name || '').trim();
          if (!nm) return toast(tt('newPartName'));
          row.name = nm.slice(0, 40);
        }
        rows.push(row);
      }
      busy = true;
      const r = await api('/api/shop/stock', { rows, storeId: forStore ? forStore.id : undefined });
      busy = false;
      if (!r.ok && r.data && r.data.error === 'stock_changed') {
        if (forStore && r.data.storeId && r.data.storeId !== forStore.id) { reset(); toast(tt('stockStoreChanged')); return; }
        // show the fresh counts and let the shopkeeper confirm again
        const cur = r.data.current || {};
        ops.forEach((o) => { if (o.pick && Object.prototype.hasOwnProperty.call(cur, o.pick.code)) o.last = { ...(o.last || { ledger: [], orders: [] }), current: cur[o.pick.code] }; });
        paint(); toast(errText(r)); return;
      }
      toast(r.ok ? tt('stockSaved', r.data.saved) : errText(r));
      if (r.ok) { reset(); const inp = $('#ssText', box); if (inp) inp.value = ''; if (refresh) refresh(); }
    };
    // clears the preview; true when there was one to clear
    const reset = () => { const had = !!m; m = null; ops = []; forStore = null; paint(); return had; };

    // speak or type: the text bar is a real form (Enter or the button), with a short placeholder and the example below it
    box.innerHTML = `<div class="ss-row ss-top">
        <button class="btn" type="button" id="ssMic">${ic('mic', 20)}<span>${esc(tt('speak'))}</span></button>
        <p class="muted small ss-help" id="ssHelp">${esc(tt('ssHelp'))}</p>
      </div>
      <form class="ss-form" id="ssForm"><label class="field ss-txt"><input id="ssText" type="text" enterkeyhint="go" placeholder="${esc(tt('speakPh'))}" aria-label="${esc(tt('speakPh'))}" aria-describedby="ssHelp" autocomplete="off"></label>
        <button class="btn ss-go" type="submit">${esc(tt('ssGo'))}</button></form><div id="ssOut"></div>`;
    const mic = $('#ssMic', box);
    if (!A.Voice || !A.Voice.supported) mic.disabled = true;
    mic.onclick = async () => {
      const b = $('#ssMic', box); if (!b) return;
      // the same button finishes the recording: a second tap means "done speaking", as on the driver's mic
      if (b.classList.contains('listening')) { if (A.Voice.finish) A.Voice.finish(); return; }
      b.classList.add('listening'); b.setAttribute('aria-pressed', 'true');
      const lab = $('span', b); const was = lab.textContent; lab.textContent = tt('ssListening');
      let r = null;
      try { r = await A.Voice.listen(A.S.lang); } catch (e) { r = { error: 'fail' }; }
      if (!$('#ssMic', box)) return;
      b.classList.remove('listening'); b.removeAttribute('aria-pressed'); lab.textContent = was;
      if (r && r.text) { $('#ssText', box).value = r.text; match(); }
      else toast(tt('speakBad'));
    };
    $('#ssForm', box).onsubmit = (e) => { e.preventDefault(); match(); };
    return { reset };
  }

  // whoever carries the parts (a rider, or the store itself): map, call, directions, cash at the door, the customer's code
  // opts.slim: a delivery on hold — only the code form (the customer may still turn up), no map and no second report
  function deliverControls(o, c, load, opts = {}) {
    if (opts.slim) {
      const d = el(`<details class="more-opts dp-after"><summary>${ic('dots', 18)}<span>${esc(tt('dpAfterAll'))}</span></summary><div class="mo-body"></div></details>`); c.appendChild(d);
      c = $('.mo-body', d);
    } else {
      const m = el('<div class="map-wrap"><div class="map-box small"></div></div>'); c.appendChild(m);
      drawMap($('.map-box', m), { me: o.riderLoc || P.lastLoc, other: o.deliveryLoc, otherLabel: o.customer && o.customer.name, km: o.km, eta: o.eta, meEmoji: '🛵', otherEmoji: '🏠' });
    }
    const row = el('<div class="btn-row"></div>');
    if (o.customer && o.customer.phone) row.appendChild(el(`<a class="btn ghost small" href="tel:+91${esc(o.customer.phone)}">${ic('phone', 16)}${esc(tt('call'))}</a>`));
    if (!opts.slim) {
      if (o.directions) row.appendChild(el(`<a class="btn ghost small" target="_blank" rel="noopener" href="${esc(o.directions)}">${ic('pin', 16)}${esc(tt('navigate'))}</a>`));
      const share = el(`<button class="btn small" type="button">${ic('pin', 16)}${esc(tt('shareLoc'))}</button>`); share.onclick = () => Track.start(`/api/orders/${o.id}/location`, () => {}); row.appendChild(share);
    }
    c.appendChild(row);
    if (o.due > 0) c.appendChild(offlineForm('order', o.id, o.due, load));
    const done = el(`<form class="dcode-form"><label>${esc(tt('dCodeAsk'))}<input name="code" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="one-time-code" required></label><button class="btn big" type="submit">${ic('check', 20)}${esc(tt('markDelivered'))}</button></form>`);
    done.onsubmit = async (e) => { e.preventDefault(); const x = await api(`/api/orders/${o.id}/status`, { status: 'delivered', code: done.code.value }); if (x.ok) { Track.stop(); done.code.blur(); load(); } else toast(errText(x)); };
    c.appendChild(done);
    if (opts.slim) return;
    // after pickup the one way out when the drop cannot happen: say why; the store and staff decide what is next
    const rep = el(`<button class="link-btn dp-report" type="button">${ic('hazard', 18)}<span>${esc(tt('dpReport'))}</span></button>`);
    rep.onclick = async () => {
      const a = await askChoice({ title: tt('dpReportT'), body: tt('dpReportB'), label: tt('dpReasonLbl'), choices: DP_REASONS.map((k) => [k, tt('dpWhy')[k]]), noteLabel: tt('dpNoteLbl'), yes: tt('dpReportYes') });
      if (!a) return;
      rep.disabled = true;
      const x = await api(`/api/orders/${o.id}/status`, { status: 'delivery_problem', reason: a.value, note: a.note });
      rep.disabled = false; toast(x.ok ? tt('dpSent') : errText(x)); load();
    };
    c.appendChild(rep);
  }

  // ---------------------------------------------------------------- rider ----
  // Ride-hailing style: go online, take a nearby delivery, head to the store, pick up, deliver with the customer's code.
  async function renderDeliveries() {
    const u = await guard(['rider'], '#/deliveries');
    if (!u) return;
    const root = page(`<div class="greet">${avatar(u, 'lg')}<div><h1>${esc(tt('hello', u.kind === 'fleet' ? u.name : u.name.split(' ')[0]))}</h1><p class="muted">${esc(tt('pRider'))}${u.rating ? ' · ' + stars(u.rating, u.ratingCount) : ''}<span id="rVeh"></span></p></div></div>
      ${u.approved ? '' : `<p class="banner">${esc(tt('riderWait'))}</p>`}
      <div class="hero-card" id="onCard"><div><small id="onSub"></small><b id="onTxt"></b></div><button class="switch" id="onBtn" type="button" role="switch" aria-labelledby="onTxt" aria-describedby="onSub"><span></span></button></div>
      <div id="rFail"></div>
      <div id="trip"></div>
      <section id="offersSec"><div class="sec-head"><h2>${esc(tt('rOffers'))}</h2><span class="live-dot" id="offLive" role="img" aria-label="${esc(tt('liveFeed'))}" title="${esc(tt('liveFeed'))}"></span></div><div class="stack" id="offers">${skeleton(1)}</div></section>
      <div class="kpis" id="rk">${kpi(tt('todayEarn'), '—')}${kpi(tt('rTrips'), '—')}${kpi(tt('rCash'), '—')}</div>
      <div id="rMoney"></div>
      <section id="rateLast"></section>
      <details class="card more"><summary>${esc(tt('rWeek'))}</summary><div id="rWeekBody"></div></details>
      <details class="card more"><summary>${esc(tt('profile'))}</summary><form class="form" id="rpf"><label class="field"><span>${esc(tt('yourName'))}</span><input name="name" value="${esc(u.name)}" maxlength="60" required></label>
        <label class="field"><span>${esc(tt('vehNo'))}</span><input name="veh" value="${esc(u.vehicleNo || '')}" maxlength="16" placeholder="${esc(tt('vehNoPh'))}" autocapitalize="characters" autocomplete="off"></label>
        <label class="field"><span>${esc(tt('upiId'))}</span><input name="upi" value="${esc(u.upi || '')}" maxlength="60" placeholder="name@upi" autocapitalize="none" autocomplete="off" spellcheck="false"></label>
        <button class="btn" type="submit">${esc(tt('save'))}</button></form>
        <div class="btn-row"><button class="btn ghost small" id="logout" type="button">${esc(tt('logout'))}</button></div>${delZone()}</details>`);
    root.classList.add('pt-rider');
    bindProfileForms(u);
    $('#rpf').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target; const b = $('button', f); b.disabled = true;
      const r = await api('/api/me', { name: f.name.value, vehicleNo: f.veh.value, upi: f.upi.value });
      b.disabled = false; toast(r.ok ? tt('saved') : errText(r));
      if (r.ok) { P.user = r.data; if (r.data.vehicleNo !== undefined && $('#rVeh')) $('#rVeh').textContent = r.data.vehicleNo ? ' · ' + r.data.vehicleNo : ''; }
    };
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
      $('#rk').innerHTML = kpi(tt('todayEarn'), money(d.today.earned), d.today.km ? esc(tt('kmToday', d.today.km)) : '', 'brand') + kpi(tt('rTrips'), String(d.today.trips)) + kpi(tt('rCash'), money(d.cashHeld), d.cashHeld ? esc((d.cashByStore || []).length > 1 ? tt('rCashStores', d.cashByStore.length) : tt('rCashSub')) : '');
      const mBox = $('#rMoney');
      // cash collected at the door belongs to the stores: one sign for it, with the store's number to call
      const cs = d.cashByStore || []; const c0 = cs[0];
      // one store: its amount and a call button; several: the total, then each store's share with its own call button,
      // so the total never reads like a mismatch with the first store's amount
      const split = `<ul class="plain cash-split">${cs.map((x) => `<li><span>${esc(tt('cashTo', x.amount.toLocaleString('en-IN'), x.name))}</span>${callBtn(x.phone, x.name)}</li>`).join('')}</ul>`;
      const mHtml = `${cs.length > 1 ? ptAlert(tt('alertCashAll', d.cashHeld.toLocaleString('en-IN')), tt('rCash'), split, tt('alertCashSub'))
        : c0 ? ptAlert(tt('alertCash', c0.amount.toLocaleString('en-IN'), c0.name), tt('rCash'), c0.phone ? `<a class="btn big" href="tel:+91${esc(c0.phone)}">${ic('phone', 20)}${esc(tt('callStore'))}</a>` : '', tt('alertCashSub')) : ''}<button class="wallet-row" data-go="#/rewards" type="button"><span>${esc(tt('rWallet'))}</span><b>${money(d.balance)}</b><span class="link">${esc(tt('rWithdraw'))} ${ic('chev', 16)}</span></button>`;
      if (mBox.dataset.html !== mHtml) { // redrawn only on change, so a tap is never lost to the 4-second refresh
        mBox.dataset.html = mHtml; mBox.innerHTML = mHtml;
        $$('[data-go]', mBox).forEach((b) => { b.onclick = () => { location.hash = b.dataset.go; }; });
      }
      if (d.vehicleNo && $('#rVeh')) $('#rVeh').textContent = ' · ' + d.vehicleNo;
      const vIn = $('#rpf') && $('#rpf').veh; if (vIn && d.vehicleNo && !vIn.value && document.activeElement !== vIn) vIn.value = d.vehicleNo;
      $('#rWeekBody').innerHTML = `<div class="kpis">${kpi(tt('rTripsWeek'), String(d.week.trips))}${kpi(tt('rEarnWeek'), money(d.week.earned))}${kpi(tt('rKm'), esc(tt('kmN', d.week.km)))}</div>
        <h3 class="ledger-h">${esc(tt('rRecent'))}</h3><ul class="plain">${d.recent.length ? d.recent.map((x) => `<li><span>${esc(orderPart(x).slice(0, 40))} <small class="muted">${esc(x.id)}${x.km != null ? ' · ' + esc(tt('kmN', x.km)) : ''} · ${esc(ago(x.at))}</small></span><b class="ok">${money(x.pay)}</b></li>`).join('') : `<li class="muted small">${esc(tt('rNoTrips'))}</li>`}</ul>`;
    };

    const tripMap = (c, o, to, label, km) => {
      const m = el('<div class="map-wrap"><div class="map-box small"></div><div class="map-cap"></div></div>'); c.appendChild(m);
      drawMap($('.map-box', m), { me: o.riderLoc || P.lastLoc, other: to, otherLabel: label, km, meEmoji: '🛵' });
    };
    const paintTrip = (o) => {
      const box = $('#trip');
      const key = o ? JSON.stringify([o.id, o.status, o.riderStage, o.due, dpKey(o)]) : '';
      if (box.dataset.key === key) return;
      box.dataset.key = key;
      if (!o) { box.innerHTML = ''; return; }
      const stage = o.status === 'out_for_delivery' ? 3 : o.riderStage === 'at_store' ? 2 : 1;
      const steps = [tt('rStep1'), tt('rStep2'), tt('rStep3')];
      const pk = o.pickup || {};
      const c = el(`<section class="card trip-card"><ol class="stepper trip-steps">${steps.map((l, i) => `<li class="${i + 1 < stage ? 'is-done' : i + 1 === stage ? 'is-active' : ''}"><span class="dot">${i + 1 < stage ? ic('check', 14) : i + 1}</span><span class="lab">${esc(l)}</span></li>`).join('')}</ol>
        <div class="trip-head"><div><small class="muted">${esc(stage === 3 ? tt('rDeliverTo') : tt('rPickupAt'))}</small><b>${esc(stage === 3 ? (o.customer ? o.customer.name : '') : (pk.name || ''))}</b>
        <small class="muted">${esc(orderPartQty(o))} · ${esc(o.id)}${stage < 3 && pk.address ? ' · ' + esc(pk.address) : ''}</small></div><div class="trip-pay"><b>${money(o.riderPay || 0)}</b><small>${esc(tt('rYouEarn'))}</small></div></div></section>`);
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
        back.onclick = async () => { if (!(await A.ui.ask({ title: tt('releaseAskT'), body: tt('releaseAskB'), yes: tt('releaseYes'), no: tt('cancel'), danger: true }))) return; const x = await api(`/api/orders/${o.id}/status`, { status: 'released' }); if (!x.ok) toast(errText(x)); else lastTrip = null; Track.stop(); load(); };
        c.appendChild(back);
      } else if (dpOpen(o)) riderOnHold(o, c);
      else {
        if (o.deliveryProblem && o.deliveryProblem.decided === 'retry') c.appendChild(el(`<p class="info-line">${ic('refresh', 18)}<span>${esc(tt('rRetryNote'))}</span></p>`));
        deliverControls(o, c, load);
      }
      box.innerHTML = ''; box.appendChild(c);
      Track.start(`/api/orders/${o.id}/location`, () => {}); // the store and the customer follow the rider on the map
    };

    // the delivery is on hold: what to do with the parts and any cash, the store's number and the way back
    const riderOnHold = (o, c) => {
      const dp = o.deliveryProblem; const pk = o.pickup || {}; const sName = pk.name || tt('theStore');
      const steps = [tt('dpDoBack', sName), dp.cash > 0 ? tt('dpDoCash', money(dp.cash), sName) : '', dp.reason === 'vehicle' ? tt('dpDoVehicle') : ''].filter(Boolean);
      const acts = `${pk.phone ? `<a class="btn big" href="tel:+91${esc(pk.phone)}">${ic('phone', 20)}${esc(tt('callStore'))}</a>` : ''}${o.returnDirections ? `<a class="btn ghost" target="_blank" rel="noopener" href="${esc(o.returnDirections)}">${ic('pin', 18)}${esc(tt('dpToStore'))}</a>` : ''}`;
      c.appendChild(el(`<section class="board board-amber pt-alert dp-hold" role="status"><div class="board-head">${A.signSvg ? A.signSvg('amber') : ic('hazard', 40)}<div><div class="board-sub">${esc(tt('dpWhy')[dp.reason] || '')}</div><h2 class="board-verdict">${esc(tt('dpReported'))}</h2></div></div>
        <div class="board-body">${dp.reason === 'vehicle' ? `<div class="danger-hazard dp-112"><p>${esc(tt('dp112'))}</p><a href="tel:112">${ic('phone', 20)}${esc(A.t('call112'))}</a></div>` : ''}
        <p class="dp-do-h">${esc(tt('dpDoTitle'))}</p><ol class="dp-steps">${steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol><div class="dp-hold-acts">${acts}</div></div></section>`));
      c.appendChild(el(`<div class="wait-box"><span class="radar small"></span><div><small class="muted">${esc(tt('dpWaiting'))}</small></div></div>`));
      deliverControls(o, c, load, { slim: true });
    };
    const offerCard = (x) => {
      const c = el(`<div class="card offer-card hot ride-offer" data-offer="${esc(x.id)}"><div class="ro-top"><div><b class="ro-pay">${money(x.pay)}</b><small class="muted">${esc(tt('rYouEarn'))}</small></div><span class="badge">${esc(tt('rItems', x.items))}</span></div>
        <ol class="plain ro-route"><li><span class="ro-dot"></span><span><b>${esc(x.pickup.name)}</b><small>${x.pickup.km != null ? esc(tt('away', x.pickup.km, x.pickup.eta)) : ''}</small></span></li><li><span class="ro-dot end"></span><span><b>${esc(tt('rDrop'))}</b><small>${x.drop.km != null ? esc(tt('rTrip', x.drop.km)) : ''}</small></span></li></ol>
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
    // every delivered trip of the last 7 days whose customer is not rated yet; one form open at a time, no card inside a card
    let rateOpen = null; let rateShown = 5; let rateList = false;
    const paintRate = (all) => {
      const box = $('#rateLast');
      const list = all.slice(0, rateShown);
      const key = all.map((o) => o.id).join(',') + '|' + rateOpen + '|' + rateShown + '|' + rateList;
      if (box.dataset.key === key) return;
      box.dataset.key = key;
      if (!all.length) { box.innerHTML = ''; return; }
      // earnings and trips come first: ratings wait behind one quiet row until the rider opens them
      if (!rateList) {
        box.innerHTML = `<button class="row-card rate-sum" type="button" aria-expanded="false"><span class="ri">${A.STAR}</span><div><b>${esc(tt('toRate', all.length))}</b></div><span class="link">${esc(tt('rateBtn'))} ${ic('chev', 16)}</span></button>`;
        $('.rate-sum', box).onclick = () => { rateList = true; paintRate(all); const h = $('#rateLast h2'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } };
        return;
      }
      box.innerHTML = `<div class="sec-head"><h2>${esc(tt('rateTrips'))}</h2><span class="count">${all.length}</span></div><div class="stack" id="rateList"></div>${all.length > rateShown ? `<button class="btn ghost rate-more" type="button">${esc(tt('showMore'))} (${all.length - rateShown})</button>` : ''}`;
      const wrap = $('#rateList', box);
      list.forEach((o) => {
        const row = el(`<div class="row-card static rate-row"><span class="ri">${ic('user', 18)}</span><div><b>${esc(o.customer.name)}</b><small>${esc(orderPart(o))} · ${esc(o.id)} · ${esc(ago(o.deliveredAt || o.createdAt))}</small></div>${rateOpen === o.id ? '' : `<button class="btn ghost small" type="button">${esc(tt('rateBtn'))}</button>`}</div>`);
        wrap.appendChild(row);
        const b = $('button', row); if (b) b.onclick = () => { rateOpen = o.id; paintRate(all); };
        if (rateOpen === o.id) { const f = ratingForm('order', o.id, o.customer, () => { rateOpen = null; load(); }); f.classList.add('rate-inline'); wrap.appendChild(f); }
      });
      const more = $('.rate-more', box); if (more) more.onclick = () => { rateShown += 5; paintRate(all); };
    };

    let rFails = 0;
    const load = async () => {
      if (typingIn('#trip form, #rateLast form')) return;
      const [s, mine, offers] = await Promise.all([api('/api/rider/summary'), api('/api/orders/mine'),
        me.online ? api('/api/rider/offers') : Promise.resolve({ ok: true, data: [] })]);
      if (!$('#trip')) return;
      // a failed load keeps the last trip, offers and numbers; one retry row says it could not refresh
      const bad = [s, mine, offers].find((x) => !x.ok && x.status !== 401);
      if (bad) { rFails += 1; loadFail($('#rFail'), () => load(), false, failWhy(bad, 'trips_unloaded', rFails)); } else { rFails = 0; $('#rFail').replaceChildren(); }
      if (s.ok) { paintSummary(s.data); if (s.data.online !== me.online) { me = { ...me, online: s.data.online }; paintOnline(); } }
      if (!mine.ok) { if (!$('#offers').dataset.mode) $('#offers').replaceChildren(); return; } // a network blip must not look like the trip was taken away
      const rows = mine.data.filter((o) => o.riderId === u.id);
      const trip = rows.find((o) => ['packed', 'out_for_delivery'].includes(o.status)) || null;
      if (lastTrip && !trip) { const d = rows.find((o) => o.id === lastTrip); toast(d && d.status === 'delivered' ? tt('rDone', d.riderPay || 0) : d && d.deliveryProblem && d.deliveryProblem.decided === 'returned' ? tt('rTripReturned') : tt('rTripGone')); }
      lastTrip = trip ? trip.id : null;
      paintTrip(trip);
      if (trip) paintOffers(null); else if (offers.ok) paintOffers(offers.data); else if (!$('#offers').dataset.mode) $('#offers').replaceChildren();
      paintRate(rows.filter((o) => o.status === 'delivered' && o.customer && !o.rated.includes(o.customer.id) && Date.now() - Date.parse(o.deliveredAt || o.createdAt) < 7 * 86400000)
        .sort((x, y) => Date.parse(y.deliveredAt || y.createdAt) - Date.parse(x.deliveredAt || x.createdAt))); // newest trip first
    };
    await load();
    every(4000, load);
    every(60000, heartbeat);
  }

  // ---------------------------------------------------------------- admin ----
  // One sub-tab per piece of work. #/admin/<tab> opens it (deep links), and switching tabs keeps the URL in step with
  // history.replaceState, so Back leaves the admin screen instead of walking through tabs. The accountant opens the
  // Money and Returns tabs from their own tab bar.
  const ADMIN_TABS = ['dashboard', 'users', 'jobs', 'orders', 'money', 'kyc', 'returns', 'more'];
  /** Staff to-do: open problem reports on jobs, money owed back for orders that never came, and (admins) AI plans people asked for. */
  const attentionHtml = (a) => (!a || (!(a.issues || []).length && !(a.refunds || []).length && !(a.planRequests || []).length) ? '' : `<section class="card attn"><h2>${ic('hazard', 20)} ${esc(tt('attnTitle'))}</h2><div class="list">
      ${(a.planRequests || []).map((x) => `<div class="row-card static"><span class="ri">${ic('stetho', 18)}</span><div><b>${esc(tt('attnPlan', x.name || x.phone, A.S.lang === 'hi' ? x.plan.hi : x.plan.en, money(x.price)))}</b><small>${x.phone ? `<a href="tel:${esc(x.phone)}">${esc(x.phone)}</a> · ` : ''}${esc(roleName(x.role) || '')} · ${esc(ago(x.at))}</small></div><button class="btn small" type="button" data-giveplan="${esc(x.userId)}" data-gpplan="${esc(x.planId)}" data-gpname="${esc(x.name || x.phone)}" data-gplabel="${esc(A.S.lang === 'hi' ? x.plan.hi : x.plan.en)}">${esc(tt('attnGivePlan'))}</button></div>`).join('')}
      ${(a.issues || []).map((j) => `<a class="row-card" href="#/job/${esc(j.id)}"><span class="ri">${ic('wrench', 18)}</span><div><b>${esc(tt('attnIssue', j.id))}</b><small>${esc(j.issue.reason)} · ${esc(ago(j.issue.at))}</small></div>${ic('chev', 18)}</a>`).join('')}
      ${(a.refunds || []).map((o) => `<div class="row-card static"><span class="ri">${ic('rupee', 18)}</span><div><b>${esc(tt('attnRefund', money(o.owed), o.customer || o.id))}</b><small>${esc(o.kind === 'job' ? (o.part || '') : partLabel(o.part || ''))} · <a href="#/${o.kind === 'job' ? 'job' : 'order'}/${esc(o.id)}">${esc(o.id)}</a> · ${esc((tt(o.kind === 'job' ? 'jobStatus' : 'orderStatus') || {})[o.status] || o.status)}</small></div><button class="btn small" type="button" data-owed="${esc(o.id)}" data-kind="${o.kind === 'job' ? 'jobs' : 'orders'}" data-amt="${o.owed}">${esc(tt('attnRecord'))}</button></div>`).join('')}</div></section>`);
  const bindAttention = (box, again) => { bindPlanGive(box, again); bindRefunds(box, again); };
  // a plan asked for while online payment is off: the admin calls, takes the money, then gives it here
  const bindPlanGive = (box, again) => $$('[data-giveplan]', box).forEach((b) => { b.onclick = async () => {
    if (!(await A.ui.ask({ title: tt('attnGiveT', b.dataset.gplabel, b.dataset.gpname), body: tt('attnGiveB'), yes: tt('attnGivePlan'), no: tt('cancel') }))) return;
    b.disabled = true;
    const r = await api(`/api/admin/users/${encodeURIComponent(b.dataset.giveplan)}/plan`, { planId: b.dataset.gpplan });
    b.disabled = false; toast(r.ok ? `${tt('grantDone')}: ${b.dataset.gpname}` : errText(r)); if (r.ok) again();
  }; });
  const bindRefunds = (box, again) => $$('[data-owed]', box).forEach((b) => { b.onclick = async () => {
    const owed = Number(b.dataset.amt);
    const amtStr = await askText({ title: tt('attnRefundT', money(owed)), body: tt('attnRefundB'), label: tt('attnAmt'), yes: tt('attnNext'), max: 7, value: String(owed) });
    if (!amtStr) return;
    const amount = parseInt(String(amtStr).replace(/[^\d]/g, ''), 10);
    if (!(amount >= 1 && amount <= owed)) { toast(tt('attnAmtBad', money(owed))); return; }
    const ref = await askText({ title: tt('attnRefundT', money(amount)), label: tt('refRef'), yes: tt('attnRecord'), max: 60 });
    if (!ref) return;
    b.disabled = true;
    const r = await api(`/api/admin/${b.dataset.kind || 'orders'}/${encodeURIComponent(b.dataset.owed)}/refund`, { amount, reference: ref });
    b.disabled = false; toast(r.ok ? tt('saved') : errText(r)); if (r.ok) again();
  }; });
  const staffProfile = () => `<details class="card more staff-prof"><summary>${esc(tt('profile'))}</summary><div class="btn-row"><button class="btn ghost small" id="logout" type="button">${esc(tt('logout'))}</button></div><p class="muted small">${esc(tt('staffNoDelete'))}</p></details>`;
  async function renderAdmin(tab) {
    const u = await guard(['admin', 'accountant'], (location.hash || '').startsWith('#/admin') ? location.hash : '#/admin');
    if (!u) return;
    const allowed = u.role === 'admin' ? ADMIN_TABS : ['returns', 'money'];
    const want = tab || (location.hash.split('/')[2] || '');
    tab = { overview: 'more', ratings: 'more' }[want] || want;
    if (!allowed.includes(tab)) tab = allowed[0];
    if (location.hash !== '#/admin/' + tab) history.replaceState(null, '', '#/admin/' + tab);
    const T = tt('admTabs');
    const isAdmin = u.role === 'admin';
    // five groups instead of eight tabs; a group with several screens shows them as a second, quieter row
    const GROUPS = [['dashboard', ['dashboard']], ['people', ['users', 'kyc']], ['work', ['jobs', 'orders', 'returns']], ['money', ['money']], ['more', ['more']]];
    const grp = (GROUPS.find(([, ts]) => ts.includes(tab)) || GROUPS[0]);
    const groups = GROUPS.map(([g]) => g);
    const subs = grp[1];
    const root = page(`<div class="page-head"><h1>${esc(T[isAdmin ? grp[0] : tab])}</h1></div>
      ${isAdmin ? `<div class="adm-tabs" role="tablist" aria-label="${esc(tt('adminTitle'))}">${GROUPS.map(([g, ts]) => `<button role="tab" id="at-${g}" aria-controls="ab" aria-selected="${g === grp[0]}" tabindex="${g === grp[0] ? 0 : -1}" data-tab="${ts.includes(tab) ? tab : ts[0]}" data-group="${g}" type="button">${esc(T[g])}</button>`).join('')}</div>
        ${subs.length > 1 ? `<div class="seg adm-sub" role="group" aria-label="${esc(T[grp[0]])}">${subs.map((t) => `<button type="button" data-tab="${t}" aria-pressed="${t === tab}">${esc(T[t])}</button>`).join('')}</div>` : ''}` : ''}
      <div id="ab" ${isAdmin ? `role="tabpanel" aria-labelledby="at-${grp[0]}"` : ''}>${skeleton(4)}</div>${staffProfile()}`);
    root.classList.add('pt-admin');
    bindProfileForms(u);
    const go = async (t, focus) => { history.replaceState(null, '', '#/admin/' + t); await renderAdmin(t); if (focus) { const b = $(`.adm-tabs [data-group="${focus}"]`); if (b) b.focus(); } };
    $$('[data-tab]', root).forEach((b) => { b.onclick = () => go(b.dataset.tab); });
    const tl = $('.adm-tabs', root);
    if (tl) tl.onkeydown = (e) => { // arrow keys move between groups, as in any tab list
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
      e.preventDefault(); const g = GROUPS[(groups.indexOf(grp[0]) + d + groups.length) % groups.length]; go(g[1][0], g[0]);
    };
    const box = $('#ab');
    const fail = (r) => { if (r.status === 401) return; loadFail(box, () => renderAdmin(tab), false, failWhy(r, 'page_unloaded', failCount('admin'))); };
    const empty = (icon, text) => `<p class="empty">${ic(icon, 26)}<span>${esc(text)}</span></p>`;
    const star = (v) => `<span class="stars-line">${A.STAR}${esc(v)}</span>`;
    const partner = (x) => ['mechanic', 'shop', 'rider'].includes(x.role);

    if (tab === 'dashboard') {
      // only the count of partners waiting: one row and the total, never the whole people list
      const [r, us, at] = await Promise.all([api('/api/admin/kpis'), api('/api/admin/users?f=waiting&limit=1'), api('/api/admin/attention')]);
      if (!r.ok) return fail(r);
      const k = r.data;
      const waiting = us.ok && us.data ? Number(us.data.total) || 0 : 0;
      const maxSales = Math.max(1, ...k.shops.map((s) => s.sales));
      const jobsN = k.series.reduce((a, d) => a + d.jobs, 0); const gmvN = k.series.reduce((a, d) => a + d.gmv, 0);
      box.innerHTML = `${waiting ? `<div class="adm-alert">${ic('user', 22)}<p>${esc(tt('waitingApproval', waiting))}</p><button class="btn small" id="toWaiting" type="button">${esc(tt('review'))}</button></div>` : ''}
        ${at.ok ? attentionHtml(at.data) : ''}
        <div class="kpis big">${kpi(tt('gmv'), compact(k.gmv), `${esc(tt('repairs'))} ${compact(k.repairGmv)} · ${esc(tt('partsSales'))} ${compact(k.partsGmv)}`, 'brand')}
          ${kpi(tt('jobs'), String(k.jobs), `${k.activeJobs} ${esc(tt('liveNow'))}`)}${kpi(tt('medianAccept'), k.medianAcceptMin != null ? k.medianAcceptMin + ' ' + esc(tt('min')) : '—')}${kpi(tt('onlineMech'), `${k.onlineMechanics}<small>/${k.mechanics}</small>`)}</div>
        <details class="card more adm-dash-more"><summary>${esc(tt('moreNumbers'))}</summary><div class="stack">
        <div class="kpis">${kpi(tt('avgRating'), k.avgRating != null ? star(k.avgRating) : '—')}${kpi(tt('feeRev'), compact(k.feeRevenue || 0))}${kpi(tt('creditVol'), compact(k.creditVolume || 0), `${esc(tt('creditCost'))} ${compact(k.creditCost || 0)}`)}${kpi(tt('planRev'), compact(k.planRevenue || 0))}${kpi(tt('onlinePay'), k.onlineShare + '%')}</div>
        <div class="chart-pair"><section class="card"><div class="sec-head"><h2>${esc(tt('jobsPerDay'))}</h2><span class="muted small">${esc(tt('inDays', jobsN, 14))}</span></div>${bars(k.series, 'jobs')}</section>
        <section class="card"><div class="sec-head"><h2>${esc(tt('gmvPerDay'))}</h2><span class="muted small">${esc(tt('inDays', compact(gmvN), 14))}</span></div>${bars(k.series, 'gmv', money)}</section></div>
        <div class="two-col"><section class="card"><h2>${esc(tt('storeSales'))}</h2><ul class="hbars">${k.shops.map((s) => `<li><span>${esc(s.name)}${whBadge(s.name, s.warehouse)}</span><div class="hb"><i class="${s.warehouse ? 'wh' : ''}" data-w="${Math.round((s.sales / maxSales) * 100)}"></i></div><b>${compact(s.sales)}</b></li>`).join('')}</ul></section>
        <section class="card"><h2>${esc(tt('topMech'))}</h2><ul class="plain lead">${k.top.map((m, i) => `<li><span><b class="rank">${i + 1}</b>${esc(m.name)}</span><span>${esc(tt('jobsN', m.jobs))}${m.rating ? ' · ' + star(m.rating) : ''}</span></li>`).join('')}</ul></section></div></div></details>`;
      $$('.hb i', box).forEach((i) => { i.style.width = i.dataset.w + '%'; });
      const tw = $('#toWaiting', box); if (tw) tw.onclick = () => { P.admFilter = 'waiting'; go('users'); };
      bindAttention(box, () => renderAdmin('dashboard'));
    }

    if (tab === 'users') {
      // one page of people at a time from the server; search and the filter ask the server again, "Show more" adds the next page
      let all = []; let more = false; let seq = 0;
      const fetchPeople = async (append) => {
        const my = ++seq;
        if (!append) { const m = $('#uMore', box); if (m) m.remove(); } // a new search: the old "Show more" would page the wrong list
        // "waiting": people approved or blocked here have left the server's list, so the next page starts after those still waiting
        const kept = f === 'waiting' ? all.filter((x) => partner(x) && !x.approved && !x.blocked).length : all.length;
        const p = new URLSearchParams({ offset: String(append ? kept : 0), limit: '40', f }); if (q) p.set('q', q);
        const r2 = await api('/api/admin/users?' + p);
        if (my !== seq) return null;
        if (r2.ok) { all = append ? all.concat(r2.data.items) : r2.data.items; more = r2.data.more; }
        return r2;
      };
      let q = ''; let f = P.admFilter || 'all'; P.admFilter = null;
      const r = await fetchPeople(false);
      if (!r) return;
      if (!r.ok) return fail(r);
      const ROLES = ['customer', 'mechanic', 'shop', 'rider', 'admin', 'accountant'];
      box.innerHTML = `<div class="adm-tools"><label class="field"><input id="uq" type="search" placeholder="${esc(tt('searchPeople'))}" aria-label="${esc(tt('searchPeople'))}" autocomplete="off"></label>
        <div class="seg" role="group" aria-label="${esc(tt('fStatus'))}">${[['all', tt('fAll')], ['waiting', tt('fWaiting')]].map(([v, l]) => `<button type="button" data-f="${v}" aria-pressed="${f === v}">${esc(l)}</button>`).join('')}</div></div>
        <div class="list" id="ul"></div>`;
      // each person: who they are, their state, and at most one action; the rest of the controls sit in a "⋯" sheet
      const row = (x) => {
        const chip = x.blocked ? `<span class="chip-status s-void">${esc(tt('blockedChip'))}</span>` : !x.approved && partner(x) ? `<span class="chip-status s-billed">${esc(tt('awaitingChip'))}</span>` : partner(x) ? `<span class="chip-status s-completed">${esc(tt('approvedChip'))}</span>` : '';
        // a partner's approval opens a review of what they set up (identity check, where they work, skills) first
        const primary = x.blocked ? `<button class="btn small ghost" data-act="block" type="button">${esc(tt('unblock'))}</button>` : !x.approved ? `<button class="btn small" data-act="${partner(x) ? 'review' : 'approve'}" type="button" ${partner(x) ? 'aria-haspopup="dialog"' : ''}>${esc(partner(x) ? tt('review') : tt('approve'))}</button>` : '';
        return `<div class="card user-row" data-uid="${esc(x.id)}"><div class="oc-head">${avatar(x)}<div><b>${esc(x.name)}</b>${whBadge(x.name, x.warehouse)}<small>${esc(x.phone)} · ${esc(roleName(x.role))}${x.rating ? ' · ' + x.rating + ' (' + x.ratingCount + ')' : ''}</small></div>${chip}<button class="btn small ghost ur-more" data-act="more" type="button" aria-haspopup="dialog" aria-label="${esc(tt('manageT', x.name))}">${ic('dots', 20)}</button></div>
        ${primary ? `<div class="btn-row ur-acts">${primary}</div>` : ''}<div class="uwarn"></div></div>`;
      };
      const ROLE_OPTS = (x) => ROLES.map((ro) => `<option value="${ro}" ${ro === x.role ? 'selected' : ''}>${esc(roleName(ro))}</option>`).join('');
      // the "⋯" sheet: role, approval, warehouse, block, erase; it closes before the chosen action asks its own question
      const manage = (x) => new Promise((resolve) => {
        const wrap = el(`<div class="sheet ask-sheet"><div class="sheet-back"></div><div class="sheet-panel" role="dialog" aria-labelledby="umT"><div class="sheet-grab"></div><h2 id="umT">${esc(tt('manageT', x.name))}</h2>
          <div class="form um-body"><label class="field"><span>${esc(tt('roleLbl'))}</span><select id="umRole">${ROLE_OPTS(x)}</select></label>
          ${partner(x) ? `<button class="btn ghost" data-um="${x.approved ? 'unapprove' : 'approve'}" type="button">${esc(x.approved ? tt('unapprove') : tt('approve'))}</button>` : ''}
          ${x.role === 'shop' ? `<button class="btn ghost" data-um="wh" type="button">${esc(x.warehouse ? tt('whRemove') : tt('whMake'))}</button>` : ''}
          <button class="btn ghost" data-um="block" type="button">${esc(x.blocked ? tt('unblock') : tt('block'))}</button>
          ${['admin', 'accountant'].includes(x.role) ? '' : `<button class="link-btn danger" data-um="erase" type="button">${esc(tt('eraseBtn'))}</button>`}</div>
          <div class="sheet-actions"><button class="btn ghost" type="button" data-um="close">${esc(tt('close'))}</button></div></div></div>`);
        document.body.appendChild(wrap);
        let release = () => {};
        const finish = (v) => { if (!wrap.isConnected) return; wrap.remove(); window.removeEventListener('hashchange', onNav); release(); resolve(v); };
        const onNav = () => finish(null);
        window.addEventListener('hashchange', onNav);
        release = A.ui.modal($('.sheet-panel', wrap), () => finish(null));
        $('.sheet-back', wrap).onclick = () => finish(null);
        $$('[data-um]', wrap).forEach((b) => { b.onclick = () => finish(b.dataset.um === 'close' ? null : { act: b.dataset.um }); });
        $('#umRole', wrap).onchange = (e) => finish({ act: 'role', role: e.target.value });
      });
      // approving a partner: what they set up, then Approve or Not now. Only what approval needs: no ID numbers, no exact location
      const review = (x) => new Promise((resolve) => {
        const kst = x.kycStatus || (x.kycVerified ? 'verified' : 'none');
        const kycTxt = kst === 'verified' ? tt('kycVerified') : kst === 'submitted' ? tt('kycSubmitted') : kst === 'rejected' ? tt('kycRejected') : tt('revKycNone');
        const kycCls = { verified: 's-completed', submitted: 's-billed', rejected: 's-cancelled' }[kst] || '';
        const sk = tt('skillNames') || {};
        const area = x.role === 'shop' ? [x.city, tt('revKm', x.radiusKm)] : x.role === 'mechanic' && x.radiusKm && x.radiusKm < 10000 ? [tt('revKm', x.radiusKm)] : [];
        const rows = [
          [tt('revRole'), esc(roleName(x.role))],
          [tt('kycTitle'), `<span class="chip-status ${kycCls}">${esc(kycTxt)}</span>${kst === 'submitted' ? ` <a href="#/admin/kyc">${esc(tt('revOpenKyc'))}</a>` : ''}`],
          [tt('revLoc'), esc(x.loc ? tt('locSet') : tt('revNone'))],
          ...(area.filter(Boolean).length ? [[tt('revArea'), esc(area.filter(Boolean).join(' · '))]] : []),
          ...(x.role === 'mechanic' ? [[tt('revSkills'), esc((x.skills || []).map((s) => sk[s] || s).join(', ') || tt('revNone'))]] : []),
          ...(x.role === 'rider' ? [[tt('revVeh'), esc(x.vehicleNo || tt('revNone'))]] : []),
          [tt('revUpi'), esc(x.upi ? tt('revSet') : tt('revNone'))],
        ];
        const kycOk = kst === 'submitted' || kst === 'verified';
        const wrap = el(`<div class="sheet ask-sheet"><div class="sheet-back"></div><div class="sheet-panel" role="dialog" aria-labelledby="urT"><div class="sheet-grab"></div><div class="sheet-head"><h2 id="urT">${esc(tt('revT', x.name))}</h2>${sheetX()}</div>
          <dl class="rev-list">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>
          ${kycOk ? '' : `<p class="warn-line">${esc(tt('revKycWarn'))}</p>`}
          <div class="sheet-actions"><button class="btn ghost" type="button" data-ur="no">${esc(tt('notNow'))}</button><button class="btn" type="button" data-ur="yes">${ic('check', 18)}<span>${esc(tt('approve'))}</span></button></div></div></div>`);
        document.body.appendChild(wrap);
        let release = () => {};
        const finish = (v) => { if (!wrap.isConnected) return; wrap.remove(); window.removeEventListener('hashchange', onNav); release(); resolve(v); };
        const onNav = () => finish(false);
        window.addEventListener('hashchange', onNav);
        release = A.ui.modal($('.sheet-panel', wrap), () => finish(false));
        $('.sheet-back', wrap).onclick = () => finish(false);
        $('[data-x]', wrap).onclick = () => finish(false);
        let sure = kycOk; // without KYC, the first tap on Approve asks again on the same button
        $$('[data-ur]', wrap).forEach((b) => { b.onclick = () => {
          if (b.dataset.ur === 'yes' && !sure) { sure = true; b.classList.add('red'); $('span', b).textContent = tt('revApproveAnyway'); return; }
          finish(b.dataset.ur === 'yes');
        }; });
      });
      const paint = () => {
        const list = all.filter((x) => f !== 'waiting' || (partner(x) && !x.approved && !x.blocked));
        $('#ul', box).innerHTML = (list.length ? list.map(row).join('') : empty('user', q ? tt('noneMatch') : tt('noneYet')))
          + (more ? `<button class="btn ghost adm-more" id="uMore" type="button">${esc(tt('showMore'))}</button>` : '');
      };
      const refetch = async (append) => { const x = await fetchPeople(append); if (!x || !$('#ul', box)) return; if (!x.ok) toast(errText(x)); paint(); };
      paint();
      let uqt = null;
      $('#uq', box).oninput = (e) => { clearTimeout(uqt); const v = e.target.value.trim(); uqt = setTimeout(() => { q = v; refetch(false); }, 250); };
      $$('[data-f]', box).forEach((b) => { b.onclick = () => { f = b.dataset.f; $$('[data-f]', box).forEach((y) => y.setAttribute('aria-pressed', String(y.dataset.f === f))); refetch(false); }; });
      const byId = (id) => all.find((x) => x.id === id);
      const patch = async (x, body) => {
        const r2 = await api('/api/admin/users/' + x.id, body);
        if (!r2.ok) { toast(errText(r2)); return false; }
        Object.assign(x, r2.data, body.blocked !== undefined ? { blocked: body.blocked } : {}); return true;
      };
      const ul = $('#ul', box);
      const doAct = async (a, x, card, opt) => {
        if (a === 'approve') { if (await patch(x, { approved: true })) { toast(tt('saved')); paint(); } return; }
        if (a === 'unapprove') { if (!(await A.ui.ask({ title: tt('unapproveT', x.name), body: tt('unapproveB'), yes: tt('unapprove'), no: tt('cancel'), danger: true }))) return; if (await patch(x, { approved: false })) paint(); return; }
        if (a === 'wh') { if (await patch(x, { isWarehouse: !x.warehouse })) paint(); return; }
        if (a === 'block') {
          if (!x.blocked && !(await A.ui.ask({ title: tt('blockAskT', x.name), body: tt('blockAskB'), yes: tt('block'), no: tt('cancel'), danger: true }))) return;
          if (await patch(x, { blocked: !x.blocked })) paint(); return;
        }
        if (a === 'role') {
          if (!opt || opt === x.role) return;
          if (!(await A.ui.ask({ title: tt('roleAskT', x.name, roleName(opt)), body: tt('roleAskB'), yes: tt('roleYes'), no: tt('cancel') }))) return;
          if (await patch(x, { role: opt })) { toast(tt('saved')); paint(); } return;
        }
        if (a === 'erase') {
          const reason = await askText({ title: tt('eraseT', x.name), body: tt('eraseB'), label: tt('eraseLbl'), yes: tt('eraseYes'), danger: true, max: 200 }); if (!reason) return;
          const r2 = await api(`/api/admin/users/${x.id}/erase`, { reason });
          if (r2.ok) { toast(tt('erased')); renderAdmin('users'); return; }
          const code = r2.data && r2.data.error;
          // open work blocks erasure: say whose work it is and link to where staff can cancel it
          if (code === 'active_job' || code === 'active_order') {
            const to = code === 'active_job' ? 'jobs' : 'orders';
            $('.uwarn', card).innerHTML = `<p class="warn-line">${esc(errText({ data: { error: 'adm_' + code } }))} <a href="#/admin/${to}">${esc(T[to])}</a></p>`;
          } else toast(errText(r2));
        }
      };
      ul.onclick = async (e) => {
        const mb = e.target.closest('#uMore'); if (mb) { mb.disabled = true; refetch(true); return; }
        const b = e.target.closest('[data-act]'); if (!b) return;
        const card = b.closest('[data-uid]'); const x = byId(card.dataset.uid); if (!x) return;
        if (b.dataset.act === 'review') {
          if (await review(x)) { await doAct('approve', x, card); return; }
          const again = $(`#ul [data-uid="${CSS.escape(x.id)}"] [data-act="review"]`); if (again) again.focus(); return;
        }
        if (b.dataset.act !== 'more') { doAct(b.dataset.act, x, card); return; }
        const pick = await manage(x);
        if (pick && pick.act === 'approve' && partner(x) && !(await review(x))) return;
        if (pick) await doAct(pick.act, x, $(`#ul [data-uid="${CSS.escape(x.id)}"]`) || card, pick.role);
        else { const again = $(`#ul [data-uid="${CSS.escape(x.id)}"] .ur-more`); if (again) again.focus(); }
      };
    }

    if (tab === 'jobs') {
      // newest first, one page at a time from the server; search and the status filter ask the server again
      const JST = ['all', 'open', 'completed', 'cancelled'];
      let q = ''; let st = 'all'; let shown = []; let more = false; let seq = 0;
      box.innerHTML = `<div class="adm-tools"><label class="field"><input id="jq" type="search" placeholder="${esc(tt('searchJobs'))}" aria-label="${esc(tt('searchJobs'))}" autocomplete="off"></label>
        <div class="seg" role="group" aria-label="${esc(tt('fStatus'))}">${JST.map((v) => `<button type="button" data-js="${v}" aria-pressed="${v === st}">${esc(tt('jobF')[v])}</button>`).join('')}</div></div>
        <div id="jl">${skeleton(3)}</div>`;
      const jobRow = (j) => `<a class="row-card" href="#/job/${esc(encodeURIComponent(j.id))}"><span class="ri">${ic('wrench', 18)}</span><div><b>${esc(probText(j))}</b><small>${[j.customer && j.customer.name, j.mechanic ? tt('mechOf', j.mechanic.name) : '', j.bill ? money(j.bill.total) : '', ago(j.createdAt)].filter(Boolean).map(esc).join(' · ')}</small></div>${jobChip(j)}</a>`;
      const paintJobs = () => {
        const jl = $('#jl', box); if (!jl) return;
        jl.innerHTML = shown.length ? `<div class="list">${shown.map(jobRow).join('')}</div>${more ? `<button class="btn ghost adm-more" id="jMore" type="button">${esc(tt('showMore'))}</button>` : ''}` : empty('wrench', q || st !== 'all' ? tt('noneMatch') : tt('noJobs'));
        const m = $('#jMore', box); if (m) m.onclick = () => { m.disabled = true; loadJobs(true); };
      };
      const loadJobs = async (append) => {
        const my = ++seq;
        if (!append) { const m = $('#jMore', box); if (m) m.remove(); } // a new search: the old "Show more" would page the wrong list
        const p = new URLSearchParams({ offset: String(append ? shown.length : 0), limit: '30' }); if (q) p.set('q', q); if (st !== 'all') p.set('status', st);
        const r = await api('/api/admin/jobs?' + p);
        if (my !== seq || !$('#jl', box)) return;
        if (!r.ok) { if (append) { toast(errText(r)); paintJobs(); } else fail(r); return; }
        shown = append ? shown.concat(r.data.items) : r.data.items; more = r.data.more; paintJobs();
      };
      let jt = null;
      $('#jq', box).oninput = (e) => { clearTimeout(jt); const v = e.target.value.trim(); jt = setTimeout(() => { q = v; loadJobs(false); }, 250); };
      $$('[data-js]', box).forEach((b) => { b.onclick = () => { st = b.dataset.js; $$('[data-js]', box).forEach((y) => y.setAttribute('aria-pressed', String(y.dataset.js === st))); loadJobs(false); }; });
      await loadJobs(false);
    }

    if (tab === 'orders') {
      const r = await api('/api/orders/queue');
      if (!r.ok) return fail(r);
      const OPEN = ['awaiting_store', 'quoting', 'price_pending', 'placed', 'packed', 'out_for_delivery'];
      const open0 = r.data.filter((o) => OPEN.includes(o.status)).sort((a, b) => dpOpen(b) - dpOpen(a)); // stopped deliveries first
      const done0 = r.data.filter((o) => !OPEN.includes(o.status));
      // search the loaded orders by id, customer, store, rider or part; finished ones a page at a time
      let oq = ''; let doneShown = 8;
      const norm = (v) => String(v || '').normalize('NFC').toLowerCase();
      const hay = (o) => norm([o.id, o.customer && o.customer.name, o.shop && o.shop.name, o.offer && o.offer.shop && o.offer.shop.name, o.rider && o.rider.name, o.catalogueCode, orderPartQty(o)].filter(Boolean).join(' '));
      const hit = (o) => { const w = norm(oq).split(/\s+/).filter(Boolean); if (!w.length) return true; const h = hay(o); return w.every((x) => h.includes(x)); };
      let open = open0;
      // the order id opens the order itself
      const line = (o) => [`<a class="id-link" href="#/order/${esc(encodeURIComponent(o.id))}">${esc(o.id)}</a>`, ...[o.customer && o.customer.name, (o.shop && o.shop.name) || (o.offer && o.offer.shop && o.offer.shop.name), o.rider && o.rider.name, ago(o.createdAt)].filter(Boolean).map(esc)].join(' · ');
      const card = (o) => {
        const acts = [];
        if (o.status === 'awaiting_store' && o.offer) acts.push(`<button class="btn small ghost" data-oa="accept" type="button">${esc(tt('acceptForStore'))}</button>`);
        if (o.status === 'placed' && o.transferPending) acts.push(`<button class="btn small ghost" data-oa="arrived" type="button">${esc(tt('markArrived'))}</button>`);
        if (o.riderId && o.rider && ['packed', 'out_for_delivery'].includes(o.status)) acts.push(`<button class="btn small ghost" data-oa="release" type="button">${esc(tt('dropYes'))}</button>`);
        if (o.canCancel != null ? o.canCancel : ['awaiting_store', 'quoting', 'placed', 'no_store'].includes(o.status) && !(o.paidAmount > 0)) acts.push(`<button class="link-btn danger" data-oa="cancel" type="button">${esc(tt('cancelYes'))}</button>`);
        return `<div class="card adm-order" data-oid="${esc(o.id)}"><div class="oc-head"><span class="ri">${ic('box', 20)}</span><div><b>${esc(orderPartQty(o))}</b><small>${line(o)}</small></div>${dpOpen(o) ? dpChip() : statusChip('orderStatus', o.status)}</div>
          ${o.total != null ? `<p class="muted small">${esc(tt('total'))} ${money(o.total)}${o.due > 0 ? ' · ' + esc(tt('due')) + ' ' + money(o.due) : ''}</p>` : ''}${acts.length ? `<div class="btn-row">${acts.join('')}</div>` : ''}</div>`;
      };
      box.innerHTML = `<div class="adm-tools"><label class="field"><input id="oq" type="search" placeholder="${esc(tt('searchOrders'))}" aria-label="${esc(tt('searchOrders'))}" autocomplete="off"></label></div><div id="olBox"></div>`;
      const paintOrders = () => {
        const ob = $('#olBox', box); if (!ob) return;
        open = open0.filter(hit); const doneAll = done0.filter(hit); const done = doneAll.slice(0, doneShown);
        ob.innerHTML = `<div class="sec-head"><h2>${esc(tt('openOrders'))}</h2><span class="count">${open.length}</span></div>${open.length ? `<div class="stack">${open.map(card).join('')}</div>` : empty('box', oq ? tt('noneMatch') : tt('noOpenOrders'))}
        ${done.length ? `<h2 class="past-head">${esc(tt('recentOrders'))}</h2><div class="list">${done.map((o) => `<div class="row-card static"><span class="ri">${ic('box', 18)}</span><div><b>${esc(orderPartQty(o))}</b><small>${line(o)}${o.cancelReason ? ' · ' + esc(o.cancelReason) : ''}</small></div>${statusChip('orderStatus', o.status)}</div>`).join('')}</div>` : ''}
        ${doneAll.length > done.length ? `<button class="btn ghost adm-more" id="oMore" type="button">${esc(tt('showMore'))} (${doneAll.length - done.length})</button>` : ''}`;
        // a customer asked to cancel: staff can decide for the store
        open.filter((o) => o.canDecideCancel).forEach((o) => { const cardEl = $(`[data-oid="${CSS.escape(o.id)}"]`, ob); if (cardEl) $('.oc-head', cardEl).after(cancelReqBlock(o, () => renderAdmin('orders'))); });
        // a delivery stopped after pickup: staff can decide for the store (try again, or close it once the parts are back)
        open.filter(dpOpen).forEach((o) => { const cardEl = $(`[data-oid="${CSS.escape(o.id)}"]`, ob); if (cardEl) $('.oc-head', cardEl).after(dpBlock(o, () => renderAdmin('orders'))); });
      };
      paintOrders();
      let oqt = null;
      $('#oq', box).oninput = (e) => { clearTimeout(oqt); const v = e.target.value.trim(); oqt = setTimeout(() => { oq = v; doneShown = 8; paintOrders(); }, 200); };
      box.onclick = async (e) => {
        const mb = e.target.closest('#oMore'); if (mb) { doneShown += 20; paintOrders(); const nx = $('#oMore', box); if (nx) nx.focus(); return; }
        const b = e.target.closest('[data-oa]'); if (!b) return;
        const o = r.data.find((x) => x.id === b.closest('[data-oid]').dataset.oid); if (!o) return;
        const a = b.dataset.oa; let x;
        if (a === 'cancel') {
          const reason = await askText({ title: tt('cancelT'), body: tt('cancelB'), label: tt('cancelLbl'), yes: tt('cancelYes'), no: tt('back'), danger: true, max: 200 }); if (!reason) return;
          x = await api(`/api/orders/${o.id}/status`, { status: 'cancelled', reason });
        } else if (a === 'release') {
          if (!(await A.ui.ask({ title: tt('dropAskT', o.rider.name), body: o.status === 'out_for_delivery' ? tt('aoReleaseB') : tt('dropAskB'), yes: tt('dropYes'), no: tt('cancel'), danger: true }))) return;
          x = await api(`/api/orders/${o.id}/status`, { status: 'released' });
        } else if (a === 'accept') x = await api(`/api/orders/${o.id}/offer`, { action: 'accept' });
        else if (a === 'arrived') x = await api(`/api/orders/${o.id}/transfers-arrived`, {});
        if (!x) return;
        toast(x.ok ? tt('saved') : errText(x)); renderAdmin('orders');
      };
    }

    if (tab === 'kyc') {
      const r = await api('/api/admin/kyc');
      if (!r.ok) return fail(r);
      const rows = r.data;
      const docs = (x) => (x.docs || []).map((dc) => (dc.mime === 'application/pdf'
        ? `<a class="kyc-doc pdf" href="${esc(dc.url)}" target="_blank" rel="noopener">${esc(tt(dc.side === 'back' ? 'kycBack' : 'kycFront'))} · ${esc(tt('docPdf'))}</a>`
        : `<a class="kyc-doc" href="${esc(dc.url)}" target="_blank" rel="noopener" title="${esc(tt('openDoc'))}"><img src="${esc(dc.url)}" alt="${esc(tt(dc.side === 'back' ? 'kycBack' : 'kycFront'))}" loading="lazy"></a>`)).join('');
      box.innerHTML = rows.length ? `<div class="list">${rows.map((x) => `<div class="row-card static kyc-review">${avatar(x)}<div><b>${esc(x.name)}</b> <small class="muted">${esc(roleName(x.role))} · ${esc(x.phone)}</small><small>${esc(x.kyc.legalName)}${x.kyc.businessName ? ' · ' + esc(x.kyc.businessName) : ''} · ${esc(tt('idTypes')[x.kyc.idType] || x.kyc.idType)} ••${esc(x.kyc.idLast4)}</small><small>${esc(x.kyc.address)}${x.kyc.city ? ', ' + esc(x.kyc.city) : ''}</small>
        ${(x.docs || []).length ? `<div class="kyc-docs">${docs(x)}</div>` : ''}<label class="field kyc-note"><span>${esc(tt('kycRejectWhy'))}</span><input data-kn="${esc(x.id)}" maxlength="120"></label></div>
        <div class="btn-row"><button class="btn small" data-kv="${esc(x.id)}" type="button">${esc(tt('kycVerify'))}</button><button class="btn small ghost" data-kr="${esc(x.id)}" type="button">${esc(tt('reject'))}</button></div></div>`).join('')}</div><p class="muted small">${esc(tt('kycDocsGone'))}</p>` : empty('check', tt('noKyc'));
      const note = (id) => { const i = $$('[data-kn]', box).find((n) => n.dataset.kn === id); return i ? i.value.trim() : ''; };
      $$('[data-kv]', box).forEach((b) => { b.onclick = async () => { const x = await api('/api/admin/kyc/' + b.dataset.kv, { action: 'verify', note: note(b.dataset.kv) }); if (!x.ok) toast(errText(x)); renderAdmin('kyc'); }; });
      $$('[data-kr]', box).forEach((b) => { b.onclick = async () => { const why = note(b.dataset.kr); if (!why) { toast(errText({ data: { error: 'note_required' } })); const i = $$('[data-kn]', box).find((n) => n.dataset.kn === b.dataset.kr); if (i) i.focus(); return; } const x = await api('/api/admin/kyc/' + b.dataset.kr, { action: 'reject', note: why }); if (!x.ok) toast(errText(x)); renderAdmin('kyc'); }; });
    }

    if (tab === 'returns') {
      const [rp, rl, at] = await Promise.all([api('/api/admin/returns/report'), api('/api/returns'), api('/api/admin/attention')]);
      if (!rl.ok) return fail(rl);
      const rep = rp.ok ? rp.data : { returns: 0, returnRate: 0, wrongFit: [] }; const rows = rl.data;
      box.innerHTML = `${at.ok ? attentionHtml(at.data) : ''}<div class="kpis">${kpi(tt('retCount'), String(rep.returns))}${kpi(tt('retRate'), rep.returnRate + '%')}${kpi(tt('refundedTotal'), compact(rep.refunded || 0))}</div>
        ${rep.wrongFit.length ? `<section class="card"><h2>${esc(tt('wrongFitTitle'))}</h2><ul class="plain lead">${rep.wrongFit.map((x) => `<li><span>${esc(partLabel(x.part, x.code).slice(0, 40))}${realCode(x.code) ? ` <span class="st-code">${esc(x.code)}</span>` : ''}</span><b>${x.count}</b></li>`).join('')}</ul></section>` : ''}
        ${rows.length ? `<div class="list">${rows.map((x) => `<div class="row-card static" data-rid="${esc(x.id)}"><span class="ri">${ic('box', 18)}</span><div><b>${esc(partLabel(x.part, x.code))} × ${x.qty}</b><small>${esc(tt('reasons')[x.reason] || x.reason)} · ${money(x.refundDue)} · ${esc(tt('retStatus')[x.status] || x.status)}</small>${x.status === 'received' && x.customerUpi ? `<small>${esc(tt('refundUpi', x.customerUpi))}</small>` : ''}${x.status === 'received' && x.refundError ? `<small class="warn-line">${esc(tt('refundRetry').replace('{n}', money((x.refundParts || []).reduce((a, d) => a + d.amount, 0))))}</small>` : ''}</div>
          ${x.status === 'received' ? `<button class="btn small" data-rf="${esc(x.id)}" type="button">${esc(tt(x.refundError ? 'retryRefund' : 'refundBtn'))}</button>` : ''}</div>`).join('')}</div>` : empty('box', tt('noneYet'))}`;
      $$('[data-rf]', box).forEach((b) => { b.onclick = async () => {
        const ret = rows.find((x) => x.id === b.dataset.rf); b.disabled = true;
        let x = await api(`/api/returns/${b.dataset.rf}/refund`, {});
        if (!x.ok && x.data && x.data.error === 'reference_required_for_manual_refund') {
          const ref = await askText({ title: tt('refundT'), body: ret && ret.customerUpi ? tt('refundUpi', ret.customerUpi) : '', label: tt('refRef'), yes: tt('refundBtn'), max: 60 });
          if (!ref) { b.disabled = false; return; }
          x = await api(`/api/returns/${b.dataset.rf}/refund`, { reference: ref });
        }
        toast(x.ok ? tt('saved') : errText(x)); renderAdmin('returns');
      }; });
      bindAttention(box, () => renderAdmin('returns'));
    }

    if (tab === 'money') {
      const r = await api('/api/admin/settlements');
      if (!r.ok) return fail(r);
      const rows = r.data;
      const amt = (n) => Number(n || 0).toLocaleString('en-IN');
      box.innerHTML = rows.length ? `<div class="stack">${rows.map((x) => `<div class="card adm-pay" data-sid="${esc(x.id)}"><div class="oc-head">${avatar({ name: x.name, role: x.role })}<div><b>${esc(x.name)}</b><small>${esc(roleName(x.role))}</small></div><b class="${x.balance < 0 ? 'due' : ''}">${money(x.balance)}</b></div>
        <p class="muted small">${x.role === 'rider' ? `${esc(tt('rEarned'))} ${money(x.earned)} · ${esc(tt('cashHeldBy'))} ${money(x.cashHeld)} · ${esc(tt('bonus'))} ${money(x.bonus)}` : `${esc(tt('online'))} ${money(x.online)} · ${esc(tt('cash'))} ${money(x.cash)} · ${esc(tt('feesPaid'))} ${money(x.feeTotal)} · ${esc(tt('bonus'))} ${money(x.bonus)}${x.refunds ? ' · ' + esc(tt('refunds')) + ' ' + money(x.refunds) : ''}`}</p>
        ${x.request ? `<p class="warn-line">${esc(tt('poAsked', amt(x.request.amount), x.request.upi))} · ${esc(ago(x.request.createdAt))}</p>` : ''}
        ${x.request || x.cashHeld > 0 || x.balance > 0 ? `<div class="btn-row">${x.request ? `<button class="btn small" data-a="settle" type="button" ${x.cashHeld > 0 ? 'disabled' : ''}>${esc(tt('payRequest', amt(x.request.amount)))}</button><button class="btn small ghost" data-a="reject" type="button">${esc(tt('rejectBtn'))}</button>` : ''}
          ${x.cashHeld > 0 ? `<button class="btn small ghost" data-a="cash" type="button">${esc(tt('cashClear', amt(x.cashHeld)))}</button>` : ''}${!x.request && !(x.cashHeld > 0) && x.balance > 0 ? `<button class="btn small" data-a="settle" type="button">${esc(tt('settle'))}</button>` : ''}</div>` : ''}</div>`).join('')}</div>` : empty('rupee', tt('noneYet'));
      box.onclick = async (e) => {
        const b = e.target.closest('[data-a]'); if (!b) return;
        const x = rows.find((y) => y.id === b.closest('[data-sid]').dataset.sid); if (!x) return;
        let res;
        if (b.dataset.a === 'settle') {
          // an open request is paid for exactly what was asked; the server takes the amount from the request
          const ref = await askText({ title: tt('settleT'), body: tt('settleB', x.name), label: tt('utrAsk'), yes: tt('settleYes'), max: 60 }); if (!ref) return;
          res = await api('/api/admin/settlements/' + x.id, { ...(x.request ? {} : { amount: x.balance }), reference: ref });
        } else if (b.dataset.a === 'reject') {
          const note = await askText({ title: tt('poRejT'), label: tt('rejNote'), yes: tt('rejectBtn'), danger: true, max: 200 }); if (!note) return;
          res = await api('/api/admin/settlements/' + x.id, { reject: true, note });
        } else if (b.dataset.a === 'cash') {
          // a store never confirmed the rider's cash: staff check with the store, then settle it with a note
          const note = await askText({ title: tt('cashClear', amt(x.cashHeld)), body: tt('cashClearAsk'), label: tt('cashClrLbl'), yes: tt('save'), max: 200 }); if (!note) return;
          res = await api('/api/admin/rider-cash/' + x.id, { amount: x.cashHeld, note });
        }
        if (!res) return;
        toast(res.ok ? tt('saved') : errText(res)); renderAdmin('money');
      };
    }

    if (tab === 'more') {
      const [ov, rt, cr, wa, er, pl, us, af] = await Promise.all([api('/api/admin'), api('/api/admin/ratings'), api('/api/admin/credit'), api('/api/whatsapp/outbox'), api('/api/admin/erasures'), api('/api/plans'), api('/api/admin/users'), api('/api/admin/agent-feedback')]);
      const d = ov.ok ? ov.data : { totals: {} };
      const totalsN = tt('totalsN');
      const plans = pl.ok ? pl.data.plans : [];
      const people = us.ok ? us.data.filter((x) => x.phone) : [];
      const ratings = rt.ok ? rt.data : [];
      // rated AI answers (read-only): helpful / not helpful, newest first
      const aiRows = af && af.ok ? (Array.isArray(af.data) ? af.data : (af.data && (af.data.rows || af.data.items)) || []).slice().sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))) : null;
      let aiF = 'all';
      // a rated answer: the row keeps the final answer under `answer` (what was said, the reply, the card); older rows had it flat
      const ans = (x) => x.answer || x;
      const aiSummary = (x) => {
        const a = ans(x); const causes = (a.diagnosis && a.diagnosis.causes) || [];
        const names = causes.slice(0, 2).map((c) => (typeof c === 'string' ? c : c && ((A.S.lang === 'hi' && c.hi) || c.en || c.name))).filter(Boolean);
        return names.length ? names.join(' · ') : String(a.reply || '').replace(/\s+/g, ' ').slice(0, 160);
      };
      // reasons are the chat's own words for them (the same labels the driver tapped), never the raw ids
      const whyLabel = (r) => { const v = A.t('agWhy_' + r); return v && v !== 'agWhy_' + r ? v : String(r).replace(/_/g, ' '); };
      const personaL = (p) => roleName(p === 'customer' ? 'customer' : p) || p;
      const paintAi = () => {
        const list = $('#aiFbList', box); if (!list || !aiRows) return;
        const rows = aiRows.filter((x) => aiF === 'all' || (aiF === 'yes' ? x.helpful : !x.helpful)).slice(0, 60);
        list.innerHTML = rows.length ? `<div class="stack">${rows.map((x) => { const a = ans(x); return `<div class="ai-fb"><div class="ai-fb-top"><span class="chip-status ${x.helpful ? 's-completed' : 's-recorded'}">${esc(x.helpful ? tt('fbYes') : tt('fbNo'))}</span>${x.reason ? `<span class="chip-status">${esc(whyLabel(x.reason))}</span>` : ''}<span class="muted small">${[a.provider, x.role || x.persona ? personaL(x.role || x.persona) : '', ago(x.at || a.at)].filter(Boolean).map(esc).join(' · ')}</span></div>
          ${a.said || a.question ? `<p class="ai-fb-q">${esc(String(a.said || a.question).slice(0, 200))}</p>` : ''}<p class="muted small">${esc(aiSummary(x))}</p></div>`; }).join('')}</div>` : `<p class="muted small">${esc(tt('noneYet'))}</p>`;
      };
      const c = cr.ok ? cr.data : null;
      const msgs = wa.ok ? wa.data.messages.slice(0, 30) : [];
      const erased = er.ok ? er.data.slice(0, 30) : [];
      const tail = (p) => (p ? '••' + String(p).slice(-4) : '');
      box.innerHTML = `<details class="card more"><summary>${esc(tt('ratings'))}</summary>${ratings.length ? `<div class="list">${ratings.slice(0, 80).map((x) => `<div class="row-card static"><span class="ri">${A.STAR}</span><div><b>${x.stars}/5</b><small>${esc(tt('ratedBy', roleName(x.fromRole), roleName(x.toRole)))}${x.comment ? ' · ' + esc(x.comment) : ''}</small></div>${x.comment ? `<button class="btn small ghost" data-hide="${esc(x.id)}" data-v="${x.hidden ? '0' : '1'}" type="button">${esc(x.hidden ? tt('showAgain') : tt('hide'))}</button>` : ''}</div>`).join('')}</div>` : empty('check', tt('noneYet'))}</details>
        ${aiRows ? `<details class="card more" id="aiFb"><summary>${esc(tt('aiAnswers'))}</summary><div><div class="seg ai-fb-f" role="group" aria-label="${esc(tt('aiAnswers'))}">${[['all', tt('fAll')], ['yes', tt('fbYes')], ['no', tt('fbNo')]].map(([v, l]) => `<button type="button" data-aif="${v}" aria-pressed="${v === 'all'}">${esc(l)}</button>`).join('')}</div><div id="aiFbList"></div></div></details>` : ''}
        <details class="card more"><summary>${esc(tt('grantPlan'))}</summary><form class="form" id="gp"><label class="field"><span>${esc(tt('grantWho'))}</span><input name="who" required maxlength="60" autocomplete="off" list="gpPeople"></label><datalist id="gpPeople">${people.slice(0, 300).map((x) => `<option value="${esc(x.phone)}">${esc(x.name)}</option>`).join('')}</datalist>
          <label class="field"><span>${esc(tt('planPick'))}</span><select name="plan">${plans.map((p) => `<option value="${esc(p.id)}">${esc(A.S.lang === 'hi' ? p.hi : p.en)} · ${p.quota} ${esc(tt('checks'))} · ₹${p.price}</option>`).join('')}</select></label>
          <button class="btn" type="submit">${ic('stetho', 18)}${esc(tt('grantPlan'))}</button></form></details>
        ${c ? `<details class="card more"><summary>${esc(tt('creditSum'))}</summary><div class="kpis">${kpi(tt('creditVol'), compact(c.volume || 0))}${kpi(tt('creditCost'), compact(c.subvention || 0))}${kpi(tt('creditApps'), String(c.applications))}${kpi(tt('creditOk'), String(c.approved))}${kpi(tt('creditNo'), String(c.rejected))}</div></details>` : ''}
        <details class="card more"><summary>${esc(tt('outbox'))}</summary>${msgs.length ? `<ul class="plain ledger">${msgs.map((m) => `<li><span>${esc(String(m.text || '').slice(0, 140))} <small class="muted">${esc(tail(m.to))} · ${esc(ago(m.at))}</small></span></li>`).join('')}</ul>` : `<p class="muted small">${esc(tt('noneYet'))}</p>`}</details>
        <details class="card more"><summary>${esc(tt('erasures'))}</summary>${erased.length ? `<ul class="plain ledger">${erased.map((x) => `<li><span>${esc(roleName(x.role))} · ${esc(x.reason)} <small class="muted">${esc(x.userId)} · ${esc(when(x.at))}</small></span></li>`).join('')}</ul>` : `<p class="muted small">${esc(tt('noneYet'))}</p>`}</details>
        <details class="card more"><summary>${esc(tt('sysTitle'))}</summary><div><p class="muted small">${esc(tt('storage'))}: ${esc(d.storage || '')}</p><div class="kpis">${Object.entries(d.totals || {}).map(([k, v]) => kpi(totalsN[k] || k, String(v))).join('')}</div>
          <h2 class="ledger-h">${esc(tt('waitlist'))}</h2>${(d.waitlist || []).length ? `<div class="table-wrap"><table><thead><tr><th>${esc(tt('wlState'))}</th><th>${esc(tt('wlPhone'))}</th><th>${esc(tt('wlPart'))}</th><th></th></tr></thead><tbody>${d.waitlist.map((w) => `<tr><td>${esc(w.state)}</td><td>${esc(w.phone)}</td><td>${esc(partLabel(w.partId || '', w.partId))}</td><td><button class="link-btn danger" data-wl="${esc(w.id)}" type="button">${esc(tt('wlDel'))}</button></td></tr>`).join('')}</tbody></table></div>` : `<p class="muted small">${esc(tt('noneYet'))}</p>`}
          <h2 class="ledger-h">${esc(tt('diagFb'))}</h2>${(d.feedback || []).length ? `<div class="table-wrap"><table><thead><tr><th>${esc(tt('fbSymptom'))}</th><th>${esc(tt('fbYes'))}</th><th>${esc(tt('fbNo'))}</th></tr></thead><tbody>${d.feedback.map((f) => `<tr><td>${esc(f.label ? (A.S.lang === 'hi' ? f.label.hi : f.label.en) : String(f.symptom).replace(/_/g, ' '))}</td><td>${f.helpful}</td><td>${f.notHelpful}</td></tr>`).join('')}</tbody></table></div>` : `<p class="muted small">${esc(tt('noneYet'))}</p>`}</div></details>`;
      paintAi();
      $$('[data-aif]', box).forEach((b) => { b.onclick = () => { aiF = b.dataset.aif; $$('[data-aif]', box).forEach((y) => y.setAttribute('aria-pressed', String(y.dataset.aif === aiF))); paintAi(); }; });
      $$('[data-hide]', box).forEach((b) => { b.onclick = async () => { const x = await api(`/api/admin/ratings/${b.dataset.hide}/hide`, { hidden: b.dataset.v === '1' }); if (!x.ok) toast(errText(x)); renderAdmin('more'); }; });
      $$('[data-wl]', box).forEach((b) => { b.onclick = async () => {
        if (!(await A.ui.ask({ title: tt('wlDelT'), body: tt('wlDelB'), yes: tt('wlDel'), no: tt('cancel'), danger: true }))) return;
        const x = await api('/api/admin/delete', { table: 'waitlist', id: b.dataset.wl }); if (!x.ok) toast(errText(x)); else b.closest('tr').remove();
      }; });
      const gp = $('#gp', box);
      if (gp) gp.onsubmit = async (e) => {
        e.preventDefault(); const who = gp.who.value.trim().toLowerCase(); const digits = who.replace(/\D/g, '');
        const hits = digits.length >= 4 ? people.filter((x) => String(x.phone).endsWith(digits.slice(-10))) : people.filter((x) => String(x.name).toLowerCase() === who);
        const near = hits.length ? hits : people.filter((x) => String(x.name).toLowerCase().includes(who));
        if (near.length !== 1) { toast(tt('grantNone')); return; }
        const x = await api(`/api/admin/users/${near[0].id}/plan`, { planId: gp.plan.value });
        toast(x.ok ? `${tt('grantDone')}: ${near[0].name}` : errText(x)); if (x.ok) gp.reset();
      };
    }
  }

  // ---------------------------------------------------------------- ledger ----
  // Every payment, filtered and paged on the server (GET /api/admin/ledger): totals, "not reconciled" and the bulk
  // action cover the whole filtered range, never just the rows on screen. Rows are compact (amount and method, then
  // reference · context · time) with a quiet Reconcile each. Filters live in P.lgState across reloads.
  async function renderLedger() {
    const u = await guard(['accountant'], '#/ledger');
    if (!u) return;
    page(skeleton(4));
    const st = P.lgState && 'rec' in P.lgState ? P.lgState : (P.lgState = { from: '', to: '', method: '', state: '', rec: '' });
    const qs = (extra) => { const q = new URLSearchParams(); if (st.from) q.set('from', st.from); if (st.to) q.set('to', st.to); if (st.method) q.set('method', st.method); if (st.state) q.set('state', st.state); if (st.rec) q.set('reconciled', st.rec === 'done' ? '1' : '0'); Object.entries(extra || {}).forEach(([k, v]) => { if (v != null) q.set(k, v); }); return q.toString(); };
    const filtered = !!(st.from || st.to || st.method || st.state || st.rec);
    const [r, att, all] = await Promise.all([api('/api/admin/ledger?' + qs({ limit: 40 })), api('/api/admin/attention'), filtered ? api('/api/admin/ledger?limit=1') : null]);
    const allOpen = all && all.ok ? all.data.totals.unreconciledCount : null; // to say how many the filters hide
    if (!r.ok) { pageFail(tt('ledgerTitle'), r, () => renderLedger(), 'ledger'); return; }
    pageOk('ledger');
    let rows = r.data.rows; let next = r.data.nextCursor; let totals = r.data.totals;
    const GOT = ['captured', 'recorded', 'confirmed'];
    const recable = (p) => !p.reconciled && GOT.includes(p.status);
    const mLabel = (m) => tt('methods')[m] || A.titleCase(String(m || '').replace(/_/g, ' '));
    const chipLabel = (p) => (p.method === 'razorpay' ? [tt('onlineM'), p.payMethod && (tt('pm')[p.payMethod] || A.titleCase(p.payMethod))].filter(Boolean).join(' · ') : mLabel(p.method));
    const ctxLabel = (p) => `${tt('ctx')[p.contextType] || p.contextType} ${(p.contextType === 'plan' && (tt('planNames') || {})[p.contextId]) || p.contextId || ''}`.trim();
    // an order or a job named in a row opens it
    const ctxHtml = (p) => (['order', 'job'].includes(p.contextType) && p.contextId ? `<a class="id-link" href="#/${p.contextType}/${esc(encodeURIComponent(p.contextId))}">${esc(ctxLabel(p))}</a>` : esc(ctxLabel(p)));
    const today = new Date().toISOString().slice(0, 10);
    const methodsIn = [...new Set([...(r.data.methods || []), st.method].filter(Boolean))];
    const statesIn = [...new Set([...(r.data.states || []), st.state].filter(Boolean))];
    const root = page(`<div class="page-head"><h1>${esc(tt('ledgerTitle'))}</h1></div>
      ${att.ok ? attentionHtml(att.data) : ''}
      <div class="kpis" id="lgK"></div>
      <section class="card" id="lgMeth"></section>
      <section class="card lg-filter-card"><div class="row2"><label class="field"><span>${esc(tt('csvFrom'))}</span><input type="date" id="lgFrom" value="${esc(st.from)}" max="${today}"></label><label class="field"><span>${esc(tt('csvTo'))}</span><input type="date" id="lgTo" value="${esc(st.to)}" max="${today}"></label></div>
        <div class="row2 lg-filters"><label class="field"><span>${esc(tt('method'))}</span><select id="lgM"><option value="">${esc(tt('fAll'))}</option>${methodsIn.map((m) => `<option value="${esc(m)}" ${st.method === m ? 'selected' : ''}>${esc(mLabel(m))}</option>`).join('')}</select></label>
        <label class="field"><span>${esc(tt('fStatus'))}</span><select id="lgS"><option value="">${esc(tt('fAll'))}</option>${statesIn.map((s) => `<option value="${esc(s)}" ${st.state === s ? 'selected' : ''}>${esc(tt('payStatus')[s] || s)}</option>`).join('')}</select></label>
        <label class="field"><span>${esc(tt('fRec'))}</span><select id="lgR"><option value="">${esc(tt('fAll'))}</option>${Object.entries(tt('recStates')).map(([k, l]) => `<option value="${k}" ${st.rec === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>
        <button class="btn ghost" id="lgCsv" type="button">${ic('share', 18)}${esc(tt('csv'))}</button></section>
      <p class="muted small lg-legend">${esc(tt('lgLegend'))}</p>
      <div id="lgBulk"></div><div class="lg-list" id="lgList"></div><div id="lgMore"></div>${staffProfile()}`);
    root.classList.add('pt-ledger');
    bindProfileForms(u);
    bindAttention(root, () => renderLedger());
    const paintTotals = () => {
      const t = totals;
      $('#lgK').innerHTML = kpi(tt('lgReceived'), compact(t.received), esc(tt('lgCount', t.count)), 'brand') + kpi(tt('lgFees'), compact(t.fees)) + kpi(tt('lgPaidOut'), compact(t.paidOut))
        + kpi(tt('toReconcile'), String(t.unreconciledCount), t.unreconciledCount ? compact(t.unreconciledAmount) : '') + kpi(tt('payStatus').disputed, compact(t.disputed || 0)) + kpi(tt('payStatus').reversed, compact(t.reversed || 0));
      const by = t.byMethod || {}; const sum = Object.values(by).reduce((a, v) => a + v, 0) || 1;
      $('#lgMeth').innerHTML = `<h2>${esc(tt('method'))}</h2><div class="stackbar">${Object.entries(by).map(([m, v]) => `<i class="m-${esc(m)}" data-w="${Math.round((v / sum) * 100)}" title="${esc(mLabel(m))}"></i>`).join('')}</div>
        <ul class="legend">${Object.entries(by).map(([m, v]) => `<li><span class="sw m-${esc(m)}"></span>${esc(mLabel(m))} · ${compact(v)}</li>`).join('')}</ul>`;
      $$('.stackbar i', $('#lgMeth')).forEach((i) => { i.style.width = i.dataset.w + '%'; });
      const hidden = allOpen != null ? allOpen - t.unreconciledCount : 0;
      // "Reconcile all" takes gateway payments (a settlement report to match); cash and direct UPI only with that one method
      // chosen, and the rows it leaves out are named with their counts
      const bk = t.bulk || { count: t.unreconciledCount, gatewayOnly: !st.method };
      const left = t.bulkLeft && t.bulkLeft.count ? Object.entries(t.bulkLeft.byMethod).map(([m, v]) => `${mLabel(m)} · ${v.count}`).join(', ') : '';
      $('#lgBulk').innerHTML = (bk.count > 1 ? `<button class="btn ghost" id="recAll" type="button">${ic('check', 18)}${esc(bk.gatewayOnly ? tt('recAllGw', bk.count) : tt('recAllM', bk.count, mLabel(st.method)))}</button>` : '')
        + (left ? `<p class="muted small lg-left">${esc(tt('recLeft', left))}</p>` : '') + (hidden > 0 ? `<p class="muted small lg-hidden">${esc(tt('lgHidden', hidden))}</p>` : '');
      const ra = $('#recAll'); if (ra) ra.onclick = bulk;
      // the export follows every filter on screen, and says how many rows it holds
      const cb = $('#lgCsv'); if (cb) { cb.innerHTML = `${ic('share', 18)}${esc(tt('csvN', t.count))}`; cb.disabled = !t.count; }
    };
    // the bulk action touches exactly the number it shows; if that changed meanwhile, nothing is written
    const bulk = async () => {
      const bk = totals.bulk || { count: totals.unreconciledCount, amount: totals.unreconciledAmount, byMethod: {}, gatewayOnly: !st.method };
      const n = bk.count;
      const split = Object.entries(bk.byMethod || {}).map(([m, v]) => `${mLabel(m)}: ${v.count} · ${money(v.amount)}`).join('; ');
      const title = bk.gatewayOnly ? tt('recGwT', n, money(bk.amount)) : tt('recMT', n, mLabel(st.method), money(bk.amount));
      if (!(await A.ui.ask({ title, body: [split, bk.gatewayOnly ? tt('recGwB') : tt('recMB')].filter(Boolean).join('. '), yes: tt('recAllYes', n), no: tt('cancel') }))) return;
      const ra = $('#recAll'); if (ra) ra.disabled = true;
      const filter = { from: st.from || undefined, to: st.to || undefined, method: st.method || undefined, state: st.state || undefined, reconciled: st.rec === 'done' ? '1' : '0' };
      const x = await api('/api/admin/ledger/reconcile', { filter, expectedCount: n });
      if (x.ok) toast(tt('recDone', x.data.reconciled)); else toast(errText(x));
      renderLedger();
    };
    const rowHtml = (p) => `<div class="lg-row" data-pid="${esc(p.id)}"><div class="lg-main"><div class="lg-l1"><b class="lg-amt">${money(p.amount)}</b><span class="lg-method">${esc(chipLabel(p))}</span></div>
        <div class="lg-l2">${esc(p.id)} · ${ctxHtml(p)} · ${esc(ago(p.createdAt))}${p.reference ? ' · ' + esc(p.reference) : ''}</div></div>
      <div class="lg-side">${statusChip('payStatus', p.status)}${p.reconciled ? `<span class="lg-done">${ic('check', 14)}${esc(tt('reconciled'))}</span>` : recable(p) ? `<button class="btn ghost small lg-rec" data-rec type="button">${esc(tt('reconcile'))}</button>` : ''}</div>
      ${p.status === 'disputed' ? `<div class="lg-dispute">${p.disputeNote ? `<p class="muted small">${esc(p.disputeNote)}</p>` : ''}<div class="btn-row"><button class="btn small" data-res="1" type="button">${esc(tt('countPaid'))}</button><button class="btn small ghost" data-res="0" type="button">${esc(tt('countVoid'))}</button></div></div>` : ''}</div>`;
    const paintRows = () => {
      $('#lgList').innerHTML = rows.length ? rows.map(rowHtml).join('') : `<p class="empty">${ic('rupee', 26)}<span>${esc(tt('noPayments'))}</span></p>`;
      const left = totals.count - rows.length;
      $('#lgMore').innerHTML = next ? `<button class="btn ghost" id="lgMoreB" type="button">${esc(tt('showMore'))}${left > 0 ? ` (${left})` : ''}</button>` : '';
      const mb = $('#lgMoreB'); if (mb) mb.onclick = async () => {
        mb.disabled = true; const x = await api('/api/admin/ledger?' + qs({ limit: 40, cursor: next }));
        if (!x.ok) { mb.disabled = false; toast(errText(x)); return; }
        rows = rows.concat(x.data.rows); next = x.data.nextCursor; paintRows();
      };
    };
    // a single reconcile changes the totals: fetch them again (one row is enough for the totals)
    const refreshTotals = async () => { const x = await api('/api/admin/ledger?' + qs({ limit: 1 })); if (x.ok && $('#lgK')) { totals = x.data.totals; paintTotals(); } };
    paintTotals(); paintRows();
    const set = (k) => (e) => { st[k] = e.target.value; renderLedger(); };
    $('#lgFrom').onchange = set('from'); $('#lgTo').onchange = set('to');
    $('#lgM').onchange = set('method'); $('#lgS').onchange = set('state'); $('#lgR').onchange = set('rec');
    $('#lgList').onclick = async (e) => {
      const b = e.target.closest('[data-rec], [data-res]'); if (!b) return;
      const p = rows.find((x) => x.id === b.closest('[data-pid]').dataset.pid); if (!p) return;
      if (b.hasAttribute('data-rec')) {
        b.disabled = true; const x = await api(`/api/payments/${p.id}/reconcile`, {});
        if (x.ok) { p.reconciled = true; paintRows(); refreshTotals(); } else { b.disabled = false; toast(errText(x)); }
        return;
      }
      const valid = b.dataset.res === '1';
      const note = await askText({ title: tt(valid ? 'resPaidT' : 'resVoidT'), body: tt(valid ? 'resPaidB' : 'resVoidB'), label: tt('noteOpt'), yes: tt(valid ? 'countPaid' : 'countVoid'), opt: true, max: 200 });
      if (note === null) return;
      const x = await api(`/api/payments/${p.id}/resolve`, { valid, note });
      if (x.ok) renderLedger(); else toast(errText(x));
    };
    // the CSV holds exactly the payments the screen counts: every filter goes along
    $('#lgCsv').onclick = () => {
      const a = document.createElement('a'); a.href = '/api/payments.csv?' + qs(); a.download = `payments-${st.from || 'all'}-${st.to || today}${st.method ? '-' + st.method : ''}${st.state ? '-' + st.state : ''}${st.rec ? '-' + st.rec : ''}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
    };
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
  const kycRow = (k) => { const st = (k && k.status) || 'none'; return `<section class="card kyc-row"><div><h2>${esc(tt('kycTitle'))}</h2>${st === 'none' ? `<p class="muted small">${esc(tt('kycWhy'))}</p>` : kycChip(st)}</div><button class="btn ${st === 'verified' || st === 'submitted' ? 'ghost ' : ''}small" data-go="#/kyc" type="button">${esc(tt(st === 'verified' || st === 'submitted' ? 'kycView' : 'kycStart'))}</button></section>`; };

  async function renderKyc() {
    const u = await guard(['mechanic', 'shop', 'rider'], '#/kyc');
    if (!u) return;
    page(skeleton(2));
    const r = await api('/api/rewards');
    if (!r.ok) { pageFail(tt('kycTitle'), r, () => renderKyc(), 'kyc'); return; }
    pageOk('kyc');
    const d = r.data; const k = d.kyc || {};
    try { // back from DigiLocker: /?kyc=ok#/kyc
      const back = new URLSearchParams(location.search).get('kyc');
      if (back) { history.replaceState(null, '', location.pathname + location.hash); toast(back === 'ok' ? tt('kycVerified') : errText({ data: { error: back } })); }
    } catch (e) { /* old browser */ }
    const root = page(`<div class="page-head">${backBtn()}<h1>${esc(tt('kycTitle'))}</h1></div><p class="muted small kyc-why">${esc(tt('kycWhy'))}</p>
      <section class="card" id="kycBox"></section>`);
    root.classList.add('compact', 'pt-money');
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
          <form class="form kyc-panel" id="kf"${opt.digilocker ? ' hidden' : ''}><h2 class="kyc-group">${esc(tt('kycIdGroup'))}</h2><label class="field"><span>${esc(tt('idType'))}</span><select name="idType">${Object.entries(tt('idTypes')).map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label>
          <label class="field"><span>${esc(tt('idLast4'))}</span><input name="idLast4" maxlength="4" required></label>
          ${[['front', 'kycFront', ' required'], ['back', 'kycBack', '']].map(([n, l, req]) => `<div class="field file-field"><span id="kf-${n}">${esc(tt(l))}</span><label class="btn ghost file-pick">${ic('camera', 18)}<span>${esc(tt('takePhoto'))}</span><input class="sr-only" type="file" name="${n}" accept="${accept}" aria-labelledby="kf-${n}"${req}></label><small class="muted file-name" data-fname="${n}" aria-live="polite">${esc(tt('noFile'))}</small></div>`).join('')}
          <p class="muted small">${esc(tt('kycUploadNote'))}</p>
          <h2 class="kyc-group">${esc(tt('kycYouGroup'))}</h2>
          <label class="field"><span>${esc(tt('legalName'))}</span><input name="legalName" maxlength="80" required></label>
          <label class="field"><span>${esc(tt('bizName'))}</span><input name="businessName" maxlength="80"></label>
          <label class="field"><span>${esc(tt('address'))}</span><input name="address" maxlength="160" required></label>
          <label class="field"><span>${esc(tt('city'))}</span><input name="city" maxlength="40"></label>
          <p class="muted small">${esc(tt('kycNote'))}</p><button class="btn" type="submit">${esc(tt('submit'))}</button></form>`;
        $('#kycDigi').onclick = async () => { const x = await api('/api/kyc/digilocker/start'); if (x.ok) location.href = x.data.url; else toast(errText(x)); };
        $$('input[name=kway]', box).forEach((r) => { r.onchange = () => { const up = r.value === 'up'; $('#kf').hidden = !up; $('#kpDigi').hidden = up; }; });
        $$('#kf input[type=file]', box).forEach((i) => { i.onchange = () => { const s = $(`[data-fname="${i.name}"]`, box); if (s) s.textContent = i.files[0] ? i.files[0].name : tt('noFile'); }; });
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

  // partners' money: the balance we hold for them first, then how to withdraw it to their UPI
  function payoutCard(d) {
    const p = d.payout; const se = d.shopEarnings; const re = d.riderEarnings; const me = d.earnings;
    const stats = re ? kpi(tt('available'), money(p.available), '', 'brand') + kpi(tt('rCashHold'), money(re.cashHeld))
      : se ? kpi(tt('balance'), money(p.balance), '', 'brand') + kpi(tt('held'), money(se.held))
      : kpi(tt('available'), money(p.available), '', 'brand');
    // the balance as one plain sum: received − taken off = left, each side naming only what is in it
    const e = re || se || me;
    const part = (label, v) => (v ? `${esc(label)} ${money(v)}` : '');
    const gotParts = e ? [part(re ? tt('rEarned') : se ? tt('msOrdersOnline') : tt('msOnline'), re ? re.earned : e.online), part(tt('bonus'), e.bonus)] : [];
    const cutParts = e ? [part(tt('feesPaid'), e.feeTotal), part(tt('refunds'), e.refunds), part(tt('riderCost'), e.riderCost), part(tt('paidOut'), e.paidOut)] : [];
    const got = e ? (re ? re.earned : e.online) + (e.bonus || 0) : 0;
    const gotTxt = gotParts.filter(Boolean).join(' · '); const cutTxt = cutParts.filter(Boolean).join(' · ');
    const sum = e ? `<dl class="money-sum">
        ${got || gotTxt ? `<div><dt>${esc(tt('msGot'))}${gotTxt ? `<small class="muted">${gotTxt}</small>` : ''}</dt><dd>${money(got)}</dd></div>` : ''}
        ${got - e.balance || cutTxt ? `<div><dt>− ${esc(tt('msCut'))}${cutTxt ? `<small class="muted">${cutTxt}</small>` : ''}</dt><dd>− ${money(got - e.balance)}</dd></div>` : ''}
        <div class="ms-total"><dt>= ${esc(tt('msLeft'))}</dt><dd>${money(e.balance)}</dd></div></dl>` : '';
    let action;
    if (p.open) action = `<p class="banner">${esc(tt('payoutOpen', p.open.amount.toLocaleString('en-IN'), p.open.upi))}</p>`;
    else if (!p.kycOk) action = ''; // the KYC card right below says once that withdrawing needs it
    else if (p.cashHeld > 0) action = `<p class="warn-line">${esc(tt('payoutCash', p.cashHeld.toLocaleString('en-IN')))}</p>`;
    else if (p.available < p.min) action = `<p class="muted small">${esc(p.available > 0 ? tt('payoutMin', p.min) : tt('moneyNone'))}</p>`;
    else action = `<form class="form" id="poForm"><h3>${esc(tt('payoutTitle'))}</h3><div class="row2"><label class="field"><span>${esc(tt('upiId'))}</span><input name="upi" required maxlength="60" autocomplete="off" spellcheck="false" placeholder="name@okaxis" value="${esc(p.upi)}"></label>
      <label class="field"><span>${esc(tt('amount'))}</span><input name="amt" type="number" inputmode="numeric" required min="${p.min}" max="${p.available}" value="${p.available}"></label></div>
      <button class="btn" type="submit">${ic('rupee', 18)}${esc(tt('withdraw'))}</button></form>`;
    const hist = p.history.length ? `<details class="fold"><summary>${esc(tt('payoutHist'))}</summary><ul class="plain">${p.history.map((h) => `<li><span>${money(h.amount)} <small class="muted">${esc(h.upi || '')} · ${esc(ago(h.paidAt || h.decidedAt || h.createdAt))}${h.reference ? ' · ' + esc(h.reference) : ''}${h.note ? ' · ' + esc(h.note) : ''}</small></span><b class="${h.status === 'rejected' ? 'due' : h.status === 'paid' ? 'ok' : ''}">${esc(tt('poStatus')[h.status] || h.status)}</b></li>`).join('')}</ul></details>` : '';
    return `<section class="card money-card"><h2>${esc(tt('rWallet'))}</h2><div class="kpis">${stats}</div>${me && !re && !se ? `<p class="muted small">${esc(tt('online'))} ${money(me.online)} · ${esc(tt('cash'))} ${money(me.cash)}</p>` : ''}${sum}${action}${hist}</section>`;
  }

  // Partners land on "Revenue" (mechanic, shop) or "Earnings" (rider): balance, withdraw, fee and KYC first, then "Invite & earn".
  // A driver sees only "Invite & earn" and their AI check-ups: no reputation, app score, KYC or tier.
  async function renderRewards() {
    const u = await guard(null, '#/rewards');
    if (!u) return;
    page(skeleton(4));
    const partnerRole = ['mechanic', 'shop', 'rider'].includes(u.role);
    // a partner's page is named as its tab: a shop's or mechanic's revenue, a rider's earnings
    const moneyTitle = tt('tabs')[u.role === 'rider' ? 'earnings' : 'revenue'];
    const [r, pl] = await Promise.all([api('/api/rewards'), partnerRole ? Promise.resolve(null) : api('/api/plans')]);
    if (!r.ok) { pageFail(u.role === 'shop' && u.warehouse ? tt('salesTitle') : partnerRole ? moneyTitle : tt('rewards'), r, () => renderRewards(), 'rewards'); return; }
    pageOk('rewards');
    const d = r.data; const k = d.kyc; const inc = d.incentives; const rp = d.reputation || {};
    const partner = ['mechanic', 'shop', 'rider'].includes(d.role);
    const link = `${location.origin}/?ref=${d.refCode}`;
    const rr = d.refReward || { as: 'cash', next: 1, amount: inc.refBonus, tiers: [] };
    const reason = (key) => ({ kyc: tt('feeKyc'), profile: tt('feeProfile'), referrals: tt('feeReferrals'), onboarded: tt('feeOnboarded'), rating: tt('feeRating') }[key] || key);
    const feeCard = d.earnings && d.feePct != null ? `<section class="card fee-card"><div class="fee-heading"><h2>${esc(tt('feeNow'))}</h2><strong class="fee-big">${esc(tt('feePer', d.feePct))}</strong></div>
        <dl class="fee-own"><dt>${esc(tt('feeOwn'))}</dt><dd><strong>${esc(tt('feePer', inc.own))}</strong></dd></dl>
        ${(d.feeReasons || []).length ? `<div class="fee-section"><h3>${esc(tt('feeApplied'))}</h3>
          <ul class="plain fee-reductions">${d.feeReasons.map((x) => `<li><span>${esc(reason(x.key))}</span><b>${esc(tt('feeReduction', x.off))}</b></li>`).join('')}</ul></div>` : ''}
        <details class="fold fee-section"><summary>${esc(tt('feeHow'))}</summary>
          <dl class="fee-rules">
            <div><dt>${esc(tt('feeKyc'))}</dt><dd>${esc(tt('feeReduction', 2))}</dd></div>
            <div><dt>${esc(tt('feeProfile'))}</dt><dd>${esc(tt('feeReduction', 1))}</dd></div>
            <div><dt>${esc(tt('feeReferrals'))}</dt><dd>${[['1–2', 1], ['3–5', 2], ['6+', 3]].map(([n, off]) => `<span>${esc(tt('feeReferralReduction', n, off))}</span>`).join('')}</dd></div>
            <div><dt>${esc(tt('feeOnboarded'))}</dt><dd>${[['5–14', 1], ['15+', 2]].map(([n, off]) => `<span>${esc(tt('feeOnboardedReduction', n, off))}</span>`).join('')}</dd></div>
            <div><dt>${esc(tt('feeRating'))}</dt><dd>${esc(tt('feeReduction', 1))}</dd></div>
          </dl></details></section>` : '';
    const invite = `<section class="card ref-card"><div class="ref-head"><h2>${esc(tt('inviteEarn'))}</h2><span class="muted small">${esc(tt('refCode'))}: <b class="ref-code">${esc(d.refCode)}</b></span></div>
        <p class="muted small">${esc(tt('inviteHow', rr.amount))}</p><p class="muted small ref-stats">${esc(partner ? tt('refStats', d.referrals.total, d.referrals.verified) : tt('refStatsD', d.referrals.total, d.referrals.verified))}</p>
        <a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(tt('refText', d.refCode, rr.amount) + ' ' + link)}">${ic('share', 18)}${esc(tt('refShare'))}</a>
        <div class="ref-as"><span class="muted small" id="refAsL">${esc(tt('refAs'))}</span><div class="seg" role="group" aria-labelledby="refAsL">${[['cash', tt('asCash')], ['credits', tt('asCredits')], ['checks', tt('asChecks', rr.checkupCredit || 10)]].filter(([v]) => !rr.forms || rr.forms.includes(v)).map(([v, label]) => `<button type="button" data-as="${v}" aria-pressed="${rr.as === v}">${esc(label)}</button>`).join('')}</div></div>
        ${d.credits || d.bonusChecks ? `<p class="muted small">${esc(tt('creditsLbl'))}: <b>₹${d.credits || 0}</b> · ${esc(tt('freeChecks'))}: <b>${d.bonusChecks || 0}</b></p>` : ''}
        <p class="muted small" id="creditsNote"${rr.as === 'credits' || d.credits ? '' : ' hidden'}>${esc(tt('creditsNote'))}</p>
        <details class="fold"><summary>${esc(tt('refMore'))}</summary>
          <p class="ref-now"><b>${esc(tt('refNow', rr.next, rr.amount))}</b><small class="muted">${esc(rr.nextAt ? tt('refNext', rr.nextAt, rr.nextAmount) : tt('refTop'))}</small></p>
          ${rr.tiers.length ? `<div class="tier-grid" role="list" aria-label="${esc(tt('refTiers'))}">${rr.tiers.map((t) => `<div role="listitem" class="${t.from <= rr.next && (t.to == null || rr.next <= t.to) ? 'on' : ''}"><small>${esc(tt('refRange', t.from, t.to))}</small><b>₹${t.amount}</b></div>`).join('')}</div>` : ''}</details></section>`;
    // one public star rating (what customers see); the app score is a level with plain steps up, never a second rating
    const LV = ['bronze', 'silver', 'gold', 'platinum']; const LV_AT = { silver: 35, gold: 60, platinum: 80 };
    const MAXW = { mechanic: { kyc: 25, profile: 10, work: 20, reliability: 15, referrals: 15, onboarded: 15 }, shop: { kyc: 25, profile: 10, work: 25, reliability: 25, referrals: 15 }, rider: { kyc: 30, profile: 10, work: 35, reliability: 10, referrals: 15 } }; // as lib/reputation.js WEIGHTS
    const tierName = (t) => (tt('tier') || {})[t] || t || '';
    const tier = rp.tier || 'bronze'; const pts = rp.points || 0; const nextT = LV[LV.indexOf(tier) + 1];
    const lvSteps = Object.entries(MAXW[d.role] || {}).map(([key, max]) => [key, max - ((rp.parts || {})[key] || 0)]).filter(([, gap]) => gap > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const rep = `<section class="card rep-card"><h2>${esc(tt('yourRating'))}</h2><div class="rep-top">${avatar(u, 'lg')}<div><b>${u.rating ? stars(u.rating, u.ratingCount) : esc(tt('newUser'))}</b><small class="muted">${esc(tt('publicRating'))}</small></div></div>
        <h3 class="lv-h">${esc(tt('yourLevel'))}</h3><p class="lv-line"><span class="tier t-${esc(tier)}">${esc(tt('levelLine', tierName(tier), pts))}</span></p>
        <p class="muted small">${esc(nextT ? tt('levelNext', tierName(nextT), Math.max(1, LV_AT[nextT] - pts)) : tt('levelTop'))}</p>
        ${nextT && lvSteps.length ? `<p class="muted small lv-how">${esc(tt('levelHow'))}</p><ul class="plain lv-steps">${lvSteps.map(([key]) => `<li>${ic('check', 16)}<span>${esc(tt('levelSteps')[key] || key)}</span></li>`).join('')}</ul>` : ''}</section>`;
    // the warehouse is Gaadi Mitra's own store: no payout of its own, so its tab shows its sales instead of an empty Revenue page
    const wh = d.role === 'shop' && !!u.warehouse;
    const [sl, rc] = wh ? await Promise.all([api('/api/shop/sales'), api('/api/shop/rider-cash')]) : [null, null];
    const cashRiders = rc && rc.ok ? rc.data.reduce((a, g) => a + (g.amount || 0), 0) : 0;
    const sales = wh && sl && sl.ok ? `<section class="card sales-card"><div class="kpis">${kpi(tt('slToday'), compact(sl.data.today.amount), esc(tt('salesOrders', sl.data.today.orders)), 'brand')}${kpi(tt('slMonth'), compact(sl.data.month.amount), esc(tt('salesOrders', sl.data.month.orders)))}
        ${kpi(tt('salesDelivered'), String(sl.data.deliveredMonth))}${kpi(tt('salesOpen'), String(sl.data.open))}${kpi(tt('salesDue'), compact(sl.data.due))}${kpi(tt('salesCash'), compact(cashRiders))}</div>
        <p class="muted small">${esc(tt('salesWhere'))}</p></section>` : '';
    const ai = pl && pl.ok ? pl.data.ai : null;
    const root = page(wh
      ? `<div class="page-head"><h1>${esc(tt('salesTitle'))}</h1></div>${sales}${invite}${rep}`
      : partner
      ? `<div class="page-head"><h1>${esc(moneyTitle)}</h1></div>
        ${d.payout ? payoutCard(d) : ''}${kycRow(k)}${feeCard}
        <details class="card more rewards-more"><summary>${esc(tt('rewardsLevel'))}</summary><div class="stack">${invite}${rep}</div></details>
        ${aiOn() ? `<button class="btn ghost plans-link" data-go="#/plans" type="button">${ic('stetho', 18)}${esc(tt('plansTitle'))}</button>` : ''}`
      : `<div class="page-head"><h1>${esc(tt('rewards'))}</h1></div>${invite}
        ${aiOn() ? `<section class="card ai-left"><h2>${esc(tt('myPlan'))}</h2>${ai ? `<p class="ai-left-n"><b>${esc(tt('aiLeft', ai.remaining))}</b></p>` : ''}<button class="btn ghost" data-go="#/plans" type="button">${ic('stetho', 18)}${esc(tt('seePlans'))}</button></section>` : ''}`);
    root.classList.add('compact', 'pt-money');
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
    if (!r.ok) { pageFail(tt('plansTitle'), r, () => renderPlans(), 'plans'); return; }
    pageOk('plans');
    const { plans, ai, online, requested } = r.data;
    if (!ai.enabled) { page(`<div class="page-head">${backBtn()}<h1>${esc(tt('plansTitle'))}</h1></div><p class="card">${esc(tt('plansAiOff'))}</p>`); return; } // nothing to sell while AI checks are off
    const pName = (id) => { const p = plans.find((x) => x.id === id); return p ? (A.S.lang === 'hi' && p.hi ? p.hi : p.en) : ''; };
    const credits = ai.credits || 0;
    const anyCredit = plans.some((p) => credits >= p.price);
    // no online payment: ask the team for a plan right here (they call back and switch it on), or call / WhatsApp them when a support line is set
    const sup = (A.S.cfg && A.S.cfg.support) || {};
    const waText = tt('planWaText', u.name || '', u.phone || '');
    const teamBtns = [sup.phone ? `<a class="btn ghost" href="tel:${esc(sup.phone)}">${ic('phone', 18)}${esc(tt('callTeam'))}</a>` : '',
      sup.whatsapp ? `<a class="btn ghost" href="https://wa.me/${esc(sup.whatsapp)}?text=${encodeURIComponent(waText)}" target="_blank" rel="noopener">${ic('chat', 18)}${esc(tt('waTeam'))}</a>` : ''].join('');
    const asked = requested && plans.some((p) => p.id === requested.planId) ? requested : null;
    const root = page(`<div class="page-head">${backBtn()}<h1>${esc(tt('plansTitle'))}</h1></div>
      <section class="card hero-ai"><small>${esc(tt('myPlan'))}</small><b>${ai.remaining} <span>${esc(tt('left'))}</span></b>
        <p class="muted small">${ai.freeLeft}/${ai.freeLimit} ${esc(tt('free'))} ${esc(tt('perMonth'))}${ai.plan ? ` · ${ai.plan.left}/${ai.plan.quota} ${esc(pName(ai.plan.id))} ${esc(tt('planUntil'))} ${esc(new Date(ai.plan.expiresAt).toLocaleDateString(A.S.lang === 'hi' ? 'hi-IN' : 'en-IN'))}` : ''}</p></section>
      ${online ? '' : `<div class="card plans-off"><p>${esc(tt(anyCredit ? 'plansOffCredit' : 'plansOff'))}</p>${asked ? `<p class="ok-line" role="status">${ic('check', 18)} ${esc(tt('planAskedLine', pName(asked.planId), ago(asked.at)))}</p>` : ''}${teamBtns ? `<div class="plans-team">${teamBtns}</div>` : ''}</div>`}
      <div class="plans">${plans.map((p) => `<div class="plan ${p.id === 'quarterly' ? 'best' : ''}"><div><b>${esc(A.S.lang === 'hi' ? p.hi : p.en)}</b><small>${p.quota} ${esc(tt('checks'))} · ${p.days} ${esc(tt('days'))}</small><small class="muted">${esc(tt('perCheckOne', p.perCheck))}</small></div>
        <div class="plan-buy"><b>₹${p.price}</b>${online ? `<button class="btn small" data-plan="${esc(p.id)}" type="button">${esc(tt('buyPlan'))}</button>` : ''}${credits >= p.price ? `<button class="btn small ghost" data-plancr="${esc(p.id)}" type="button">${esc(tt('payCredits', p.price))}</button>` : ''}${!online && credits < p.price ? (asked && asked.planId === p.id ? `<button class="btn small ghost" type="button" disabled>${ic('check', 16)}${esc(tt('planAskedBtn'))}</button>` : `<button class="btn small" data-planreq="${esc(p.id)}" type="button">${esc(tt('planAsk'))}</button>`) : ''}</div></div>`).join('')}</div>
      ${credits || ai.bonusChecks ? `<p class="muted small">${esc(tt('creditsLbl'))}: ₹${credits} · ${esc(tt('freeChecks'))}: ${ai.bonusChecks || 0}</p>` : ''}
      <p class="muted small">${esc(tt('planNote'))}</p>`);
    root.classList.add('pt-money');
    $$('[data-planreq]', root).forEach((b) => { b.onclick = async () => {
      const p = plans.find((x) => x.id === b.dataset.planreq); if (!p) return;
      if (!(await A.ui.ask({ title: tt('planAskT', pName(p.id), p.price), body: tt('planAskB', u.phone || ''), yes: tt('planAskYes'), no: tt('cancel') }))) return;
      b.disabled = true;
      const x = await api('/api/plans/request', { planId: p.id });
      if (!x.ok) { b.disabled = false; toast(errText(x)); return; }
      toast(tt('planAsked', u.phone || '')); renderPlans();
    }; });
    $$('[data-plancr]', root).forEach((b) => { b.onclick = async () => { b.disabled = true; const x = await api('/api/plans/buy-with-credits', { planId: b.dataset.plancr }); toast(x.ok ? tt('paidOk') : errText(x)); if (x.ok) renderPlans(); else b.disabled = false; }; });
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
    if (path === 'order' && arg) return renderOrder(arg);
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
    if ((path === 'market' || path === 'sell' || path === 'madmin') && window.GMMarket) return window.GMMarket.handle(hash.slice(2).split('/').map((x) => decodeURIComponent(x)));
    location.hash = '';
  }

  window.GMPortal = {
    handle,
    homeExtras,
    homeFor: homeOf,
    voicePending: () => { const v = P.voiceOrder; P.voiceOrder = false; return v; },
    leave() { clearTimers(); Track.stop(); P.page = ''; },
    ensureLogin,
    signOut,
    user: () => P.user,
    whoAmI: () => (P.loaded ? Promise.resolve(P.user) : loadMe()),
    lastLoc: () => P.lastLoc,
    getLoc,
    setPendingHelp: (h) => { P.pendingHelp = h; keepHelpDraft(h); },
    /** Opens the order sheet on one catalogue part: { code, qty, vehicle } (used by the AI check's "order this part"). */
    orderPart: (o) => orderSheet(o || {}),
    /** What the marketplace screens (market.js) share with the portal, so they look and behave the same. */
    kit: { page, api, toast, guard, backBtn, errText, loadRazorpay, ensureLogin, tt, user: () => P.user },
  };
  loadMe();
})();
