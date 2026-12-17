/*
 * Gaadi Mitra marketplace screens (API: lib/market, docs/MARKETPLACE.md).
 *   #/market                     shop: search, my vehicle, categories, filters, results
 *   #/market/p/<id>              product page          #/market/seller/<id>   a seller's shop
 *   #/market/cart  #/market/checkout  #/market/orders  #/market/order/<id>  #/market/invoice/<id>  #/market/wishlist
 *   #/sell  #/sell/listings  #/sell/new  #/sell/edit/<id>  #/sell/orders  #/sell/returns  #/sell/payouts
 *   #/madmin  (sellers, listings to review, orders and refunds, payouts) — admin and accountant
 * Uses the portal's kit (page, api, toast, guard...) so it looks and behaves like the rest of the app.
 */
(() => {
  'use strict';
  const A = window.GMApp;
  if (!A || !window.GMPortal || !window.GMPortal.kit) return;
  const K = window.GMPortal.kit;
  const { esc, ic } = A;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const rs = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

  const S = {
    hi: {
      shop: 'मार्केट', search: 'पार्ट, ब्रांड या पार्ट नंबर खोजिए', myVehicle: 'मेरी गाड़ी', anyVehicle: 'सभी गाड़ियाँ', setVehicle: 'गाड़ी चुनें', type: 'गाड़ी का प्रकार', make: 'कंपनी', model: 'मॉडल', year: 'साल', apply: 'लागू करें', clear: 'हटाएँ',
      categories: 'कैटेगरी', results: (n) => `${n} सामान`, none: 'कुछ नहीं मिला। दूसरे शब्द या दूसरी गाड़ी आज़माइए।', sort: 'क्रम', sorts: { relevance: 'सबसे मिलता', popular: 'सबसे ज़्यादा बिका', price_asc: 'सस्ता पहले', price_desc: 'महँगा पहले', rating: 'रेटिंग', newest: 'नया' },
      brand: 'ब्रांड', price: 'कीमत', minP: 'कम से कम ₹', maxP: 'ज़्यादा से ज़्यादा ₹', inStock: 'सिर्फ़ स्टॉक में', more: 'और दिखाएँ', filters: 'फ़िल्टर',
      fits: 'आपकी गाड़ी में फिट', universal: 'सभी गाड़ियों में', fitList: 'किन गाड़ियों में लगेगा', outOfStock: 'स्टॉक में नहीं', off: (p) => `${p}% छूट`, mrp: 'MRP', inclTax: 'सभी टैक्स सहित',
      addCart: 'कार्ट में डालें', buyNow: 'अभी ख़रीदें', added: 'कार्ट में डाल दिया', soldBy: 'विक्रेता', specs: 'जानकारी', reviews: 'रिव्यू', noReviews: 'अभी कोई रिव्यू नहीं', warranty: (m) => `${m} महीने वारंटी`, returnable: 'वापसी हो सकती है', notReturnable: 'मन बदलने पर वापसी नहीं',
      cart: 'कार्ट', cartEmpty: 'कार्ट ख़ाली है।', goShop: 'ख़रीदारी करें', remove: 'हटाएँ', items: 'सामान', delivery: 'डिलीवरी', total: 'कुल', checkout: 'आगे बढ़ें', unavailable: 'अभी उपलब्ध नहीं', lowStock: (n) => `सिर्फ़ ${n} बचे`,
      address: 'डिलीवरी का पता', addAddress: 'नया पता', name: 'नाम', phone: 'मोबाइल', line1: 'मकान / गली', line2: 'इलाका / लैंडमार्क', city: 'शहर', state: 'राज्य', pin: 'पिन कोड', gstin: 'GSTIN (बिज़नेस के लिए, वैकल्पिक)', save: 'सेव करें',
      payBy: 'पेमेंट', payOnline: 'ऑनलाइन (UPI / कार्ड / नेटबैंकिंग)', payCod: 'डिलीवरी पर नकद', codNo: (m) => `₹${m} से ऊपर नकद नहीं`, placeOrder: (t) => `ऑर्डर करें · ${t}`, perSeller: 'हर विक्रेता अलग से भेजेगा', etd: (d) => `लगभग ${d} दिन में`, gstIn: (g) => `GST ${rs(g)} शामिल`,
      orders: 'मेरे ऑर्डर', noOrders: 'अभी कोई ऑर्डर नहीं।', order: 'ऑर्डर', status: { pending_payment: 'पेमेंट बाकी', placed: 'ऑर्डर हुआ', accepted: 'पैक हो रहा है', shipped: 'रास्ते में', delivered: 'पहुँच गया', cancelled: 'रद्द', rto: 'वापस गया', returned: 'वापस हुआ' },
      cancel: 'ऑर्डर रद्द करें', cancelQ: 'यह ऑर्डर रद्द करें? पेमेंट हुआ है तो पैसे वापस आएँगे।', track: 'ट्रैकिंग', invoice: 'GST बिल', print: 'प्रिंट / PDF', returnReq: 'वापसी का अनुरोध', reason: 'कारण', reasons: { wrong_fit: 'गाड़ी में फिट नहीं', damaged: 'टूटा / ख़राब आया', not_as_described: 'जैसा बताया वैसा नहीं', missing_parts: 'कुछ हिस्से नहीं', changed_mind: 'मन बदल गया (10% कटेगा)' },
      rate: 'रेटिंग दीजिए', rateText: 'कुछ लिखिए (वैकल्पिक)', send: 'भेजें', thanks: 'धन्यवाद!', paidOk: 'पेमेंट हो गया। ऑर्डर विक्रेता को भेज दिया।', payFail: 'पेमेंट नहीं हुआ। ऑर्डर 30 मिनट तक रुका रहेगा, फिर से पे कीजिए।', payNow: 'अभी पे करें', refunded: (n) => `${rs(n)} वापस`,
      wishlist: 'पसंदीदा', wishEmpty: 'अभी कुछ पसंद नहीं किया।', saved: 'पसंदीदा में जोड़ा',
      sell: 'बेचें', sellTitle: 'विक्रेता केंद्र', apply: 'विक्रेता बनें', applySub: 'GST या PAN, पिकअप पता और पैसे लेने का खाता भरिए। KYC और एडमिन की मंज़ूरी के बाद आप सामान बेच सकेंगे।', business: 'कंपनी / दुकान का क़ानूनी नाम', displayName: 'दुकान का नाम (ग्राहकों को दिखेगा)', pan: 'PAN', pickup: 'पिकअप का पता', upi: 'UPI ID', bankName: 'खाताधारक का नाम', bankAcct: 'खाता नंबर', ifsc: 'IFSC', freeShip: 'इतने से ऊपर फ़्री डिलीवरी (₹, वैकल्पिक)', returnDays: 'वापसी के दिन', terms: 'मैं विक्रेता शर्तें मानता/मानती हूँ: असली सामान, सही MRP, 48 घंटे में भेजना, कमीशन और TCS/TDS कटौती।',
      sStatus: { pending: 'जाँच बाकी', approved: 'मंज़ूर', rejected: 'नामंज़ूर', suspended: 'निलंबित' }, kycFirst: 'पहले KYC पूरा कीजिए', doKyc: 'KYC करें',
      listings: 'मेरे सामान', newListing: 'नया सामान', orders2: 'ऑर्डर', returns: 'वापसी', payouts: 'पेमेंट', lStatus: { draft: 'ड्राफ़्ट', pending: 'जाँच में', live: 'लाइव', rejected: 'नामंज़ूर', paused: 'रुका', deleted: 'हटाया' },
      title: 'नाम (कम से कम 8 अक्षर)', partNo: 'पार्ट नंबर', sku: 'आपका SKU', category: 'कैटेगरी', sub: 'उप-कैटेगरी', desc: 'विवरण', highlights: 'ख़ास बातें (हर लाइन एक)', specsL: 'जानकारी (हर लाइन: नाम: मान)', condition: 'हालत', conds: { new: 'नया', refurbished: 'रिफ़र्बिश्ड', used: 'पुराना' },
      sellPrice: 'बिक्री कीमत (GST सहित)', mrpL: 'MRP', gstRate: 'GST दर', hsn: 'HSN', stock: 'स्टॉक', weight: 'वज़न (kg, पैकिंग के साथ)', dims: 'पैकेट का माप (cm): लंबाई × चौड़ाई × ऊँचाई', photos: 'फ़ोटो (8 तक)', addPhoto: 'फ़ोटो जोड़ें', fitUniversal: 'सभी गाड़ियों में लगता है', addFit: 'गाड़ी जोड़ें', yFrom: 'से', yTo: 'तक', warrantyL: 'वारंटी (महीने)', returnableL: 'मन बदलने पर वापसी',
      saveDraft: 'ड्राफ़्ट सेव', submitReview: 'जाँच के लिए भेजें', pause: 'रोकें', resume: 'फिर चालू', del: 'हटाएँ', edit: 'बदलें', quick: 'कीमत / स्टॉक', sentReview: 'जाँच के लिए भेजा', saved2: 'सेव हो गया', why: 'कारण',
      accept: 'स्वीकार करें', ship: 'भेजें (कूरियर बुक)', selfShip: 'ख़ुद के कूरियर से', awb: 'AWB / ट्रैकिंग नंबर', courier: 'कूरियर', markDelivered: 'पहुँच गया', label: 'लेबल', approve: 'मंज़ूर', reject: 'नामंज़ूर', received: 'सामान वापस मिला', resellable: 'फिर से बिक सकता है',
      due: 'भुगतान बाकी (वापसी समय ख़त्म)', inWindow: 'वापसी समय में', net: 'आपको मिलेगा', commission: 'कमीशन', commissionGst: 'कमीशन पर GST', tcs: 'GST TCS', tds: 'TDS 194-O', shipCost: 'कूरियर ख़र्च', paidOn: 'भेजा',
      admin: 'मार्केट एडमिन', sellers: 'विक्रेता', toReview: 'जाँच बाकी', refundsDue: 'रिफ़ंड बाकी', payoutsDue: 'भुगतान बाकी', createPayout: 'पेआउट बनाएँ', markPaid: 'भेजा (UTR डालें)', ref: 'UTR / रेफ़रेंस', csv: 'CSV डाउनलोड', suspend: 'निलंबित करें', refundDone: 'रिफ़ंड किया',
      conditionNote: 'हालत का विवरण', ptypes: { genuine: 'जेन्युइन (कंपनी का)', oem: 'OEM', aftermarket: 'आफ़्टरमार्केट', universal: 'यूनिवर्सल' }, ptype: 'पार्ट का प्रकार', exactPart: 'पार्ट नंबर मिला', nSellers: (n, p) => `${n} विक्रेता · ${p} से`, searchHint: 'पार्ट नंबर (जैसे 55810-M68K00), नाम या गाड़ी लिखिए', sugKinds: { part: 'पार्ट नं.', product: 'सामान', brand: 'ब्रांड', vehicle: 'गाड़ी', term: 'खोज' }, fuel: 'ईंधन', fuels: { petrol: 'पेट्रोल', diesel: 'डीज़ल', cng: 'CNG', lpg: 'LPG', electric: 'इलेक्ट्रिक', hybrid: 'हाइब्रिड' }, variant: 'वेरिएंट', engine: 'इंजन', any: 'कोई भी', checkFit: 'अपनी गाड़ी चुनकर देखें कि फिट होगा या नहीं', noFit: (v) => `${v} के लिए यह लिस्टेड नहीं है। खरीदने से पहले पार्ट नंबर मिलाइए।`, partNoShort: 'पार्ट नं.', posNames: { front: 'आगे', rear: 'पीछे', left: 'बाएँ', right: 'दाएँ', upper: 'ऊपर', lower: 'नीचे', inner: 'अंदर', outer: 'बाहर' }, surfaceOnly: 'सिर्फ़ सड़क से डिलीवरी', compatNote: 'यह आफ़्टरमार्केट पार्ट है जो नीचे दिए OEM नंबर की जगह लगता है; यह गाड़ी कंपनी का अपना पार्ट नहीं है।', fitGuarantee: 'फिट न हो तो पूरी वापसी', otherSellers: (n) => `और ${n} विक्रेता`, partNumbers: 'पार्ट नंबर', oemNos: 'OEM नंबर (किसकी जगह)', crossRefs: 'दूसरे ब्रांड के बराबर नंबर (हर लाइन: ब्रांड: नंबर)', declarations: 'कानूनी जानकारी', dMaker: 'निर्माता', dPacker: 'पैक करने वाला', dImporter: 'आयातक', dNet: 'कुल मात्रा', dMfg: 'बनने का महीना/साल', dUnit: 'प्रति यूनिट कीमत', dCare: 'ग्राहक सेवा', dBis: 'BIS लाइसेंस', alternatives: 'दूसरे ब्रांड के बराबर पार्ट', partIdentity: 'पार्ट की पहचान', position: 'जगह', conditionNoteHint: 'पुराने/रिफ़र्बिश्ड हों तो हालत बताइए', attributes: 'तकनीकी जानकारी', declHint: 'Legal Metrology नियमों के लिए ज़रूरी: निर्माता/आयातक, मात्रा, बनने का महीना, ग्राहक सेवा।', hazmat: 'ख़तरनाक सामान', hazNames: { none: 'नहीं', 'battery-lead-acid': 'लेड-एसिड बैटरी', 'battery-lithium': 'लिथियम बैटरी', 'flammable-liquid': 'ज्वलनशील तरल', aerosol: 'एरोसोल', corrosive: 'संक्षारक' }, brandAuth: 'मैं इस ब्रांड का अधिकृत विक्रेता हूँ (जेन्युइन/OEM के लिए ज़रूरी)', brandAuthDoc: 'अधिकार पत्र की फ़ोटो', uploaded: 'अपलोड हो गया', noAttrs: 'इस उप-कैटेगरी के लिए कोई तय जानकारी नहीं।', required: 'ज़रूरी', address: 'पता', missingNames: { origin: 'कहाँ बना', unitPrice: 'प्रति यूनिट कीमत', axle: 'धुरी (आगे/पीछे)', manufacturer: 'निर्माता का नाम-पता', netQty: 'मात्रा', mfgDate: 'बनने का महीना', consumerCare: 'ग्राहक सेवा', bisLicence: 'BIS लाइसेंस', brandAuth: 'ब्रांड अधिकार पत्र', conditionNote: 'हालत का विवरण', partNo: 'पार्ट नंबर', images: 'फ़ोटो' }, bulk: 'CSV से कई सामान एक साथ', bulkHint: 'टेम्पलेट लीजिए, Excel में भरिए, CSV के रूप में सेव करके अपलोड कीजिए (500 लाइन तक)। नए सामान ड्राफ़्ट बनेंगे; फ़ोटो जोड़कर जाँच के लिए भेजिए। वही SKU दोबारा हो तो सामान अपडेट होगा।', bulkTpl: 'टेम्पलेट', bulkUp: 'CSV अपलोड', bulkBig: 'फ़ाइल बहुत बड़ी है (900 KB तक)।', bulkDone: (c, u, f) => `${c} नए, ${u} अपडेट, ${f} में गलती`, row: 'लाइन', refreshList: 'नई सूची देखें', origin: 'कहाँ बना', policies: 'वापसी, डिलीवरी और विक्रेता नीतियाँ', readTerms: 'शर्तें पढ़ें', grievance: 'शिकायत अधिकारी', rfStatus: { pending: 'वापसी शुरू', processed: 'वापस हो गया', due: 'टीम हाथ से लौटाएगी' }, rStatus: { requested: 'अनुरोध भेजा', approved: 'मंज़ूर: पिकअप होगा', rejected: 'नामंज़ूर', receiving: 'वापस मिल रहा है', refunded: 'पैसे लौटाए' }, pickupBooked: 'कूरियर सामान ले जाएगा', shopsOnly: 'मार्केट में बेचने के लिए पार्ट दुकान के रूप में पार्टनर लॉग इन कीजिए (इसमें KYC भी है)।', partnerSignup: 'पार्टनर लॉग इन', rtoBack: 'लौटा पार्सल मिल गया', awbPending: 'कूरियर बुक है, AWB आना बाकी। फिर से भेजें दबाइए।', takedown: 'हटाएँ (टेकडाउन)', view: 'देखें', codPending: 'COD पैसा कूरियर से आना बाकी', codRemitted: 'पैसा आ गया', inTransit: 'रास्ते में', hideReview: 'रिव्यू छिपाएँ', finishBooking: 'पिकअप/लेबल फिर से', entityType: 'व्यवसाय का प्रकार', entities: { individual: 'व्यक्ति', huf: 'HUF', firm: 'फ़र्म', llp: 'LLP', company: 'कंपनी', other: 'अन्य' }, enrolmentId: 'GST एनरोलमेंट ID (GSTIN न हो तो)', taxUnusual: (r, u, h) => `GST ${r}% इस कैटेगरी के सामान्य ${u}% से अलग है (HSN ${h})। मंज़ूर करें?`, usual: 'सामान्य', brandCheck: 'क्या आपने ब्रांड का अधिकार पत्र देखकर जाँचा?', enrolCheck: (e, p) => `क्या आपने GST पोर्टल पर देखा कि एनरोलमेंट ID ${e} इसी PAN ${p} और राज्य को मिली है?`, stuck: 'अटका काम', courierCancelled: 'कूरियर ने AWB के बाद शिपमेंट रद्द किया', ccBack: 'पार्सल विक्रेता के पास: स्टॉक वापस, पैसे वापस', ccLost: 'पार्सल खोया: सिर्फ़ पैसे वापस', extRefund: 'Razorpay पर इतनी रकम का रिफ़ंड हमारे रेफ़रेंस के बिना मिला', extConfirm: 'Razorpay में देखकर पुष्टि करें', stuckS: 'सिस्टम बार-बार कोशिश कर रहा है (जैसे कूरियर बुकिंग रद्द करना)। Shiprocket पैनल में देखिए।', pickupFailed: 'वापसी का पिकअप बुक नहीं हुआ', bookPickup: 'पिकअप फिर से बुक करें',
      login: 'पहले लॉग इन कीजिए', back: 'वापस', loading: 'लोड हो रहा है…', retry: 'फिर कोशिश करें', noneHere: 'यहाँ अभी कुछ नहीं।', ask: 'पक्का?', yes: 'हाँ', no: 'नहीं',
    },
    en: {
      shop: 'Market', search: 'Search parts, brands or part numbers', myVehicle: 'My vehicle', anyVehicle: 'All vehicles', setVehicle: 'Choose vehicle', type: 'Vehicle type', make: 'Make', model: 'Model', year: 'Year', apply: 'Apply', clear: 'Clear',
      categories: 'Categories', results: (n) => `${n} item${n === 1 ? '' : 's'}`, none: 'Nothing found. Try other words or another vehicle.', sort: 'Sort', sorts: { relevance: 'Best match', popular: 'Best selling', price_asc: 'Price: low to high', price_desc: 'Price: high to low', rating: 'Rating', newest: 'Newest' },
      brand: 'Brand', price: 'Price', minP: 'Min ₹', maxP: 'Max ₹', inStock: 'In stock only', more: 'Show more', filters: 'Filters',
      fits: 'Fits your vehicle', universal: 'Fits all vehicles', fitList: 'Fits these vehicles', outOfStock: 'Out of stock', off: (p) => `${p}% off`, mrp: 'MRP', inclTax: 'Inclusive of all taxes',
      addCart: 'Add to cart', buyNow: 'Buy now', added: 'Added to cart', soldBy: 'Sold by', specs: 'Details', reviews: 'Reviews', noReviews: 'No reviews yet', warranty: (m) => `${m}-month warranty`, returnable: 'Returnable', notReturnable: 'No change-of-mind returns',
      cart: 'Cart', cartEmpty: 'Your cart is empty.', goShop: 'Start shopping', remove: 'Remove', items: 'Items', delivery: 'Delivery', total: 'Total', checkout: 'Checkout', unavailable: 'Not available now', lowStock: (n) => `Only ${n} left`,
      address: 'Delivery address', addAddress: 'New address', name: 'Name', phone: 'Mobile', line1: 'House / street', line2: 'Area / landmark', city: 'City', state: 'State', pin: 'PIN code', gstin: 'GSTIN (for business, optional)', save: 'Save',
      payBy: 'Payment', payOnline: 'Online (UPI / card / net banking)', payCod: 'Cash on delivery', codNo: (m) => `No cash on delivery above ₹${m}`, placeOrder: (t) => `Place order · ${t}`, perSeller: 'Each seller ships separately', etd: (d) => `in about ${d} days`, gstIn: (g) => `incl. GST ${rs(g)}`,
      orders: 'My orders', noOrders: 'No orders yet.', order: 'Order', status: { pending_payment: 'Payment pending', placed: 'Placed', accepted: 'Being packed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', rto: 'Returned to seller', returned: 'Returned' },
      cancel: 'Cancel order', cancelQ: 'Cancel this order? Any payment will be refunded.', track: 'Tracking', invoice: 'GST invoice', print: 'Print / PDF', returnReq: 'Request a return', reason: 'Reason', reasons: { wrong_fit: 'Does not fit my vehicle', damaged: 'Arrived damaged', not_as_described: 'Not as described', missing_parts: 'Parts missing', changed_mind: 'Changed my mind (10% fee)' },
      rate: 'Rate it', rateText: 'Write something (optional)', send: 'Send', thanks: 'Thank you!', paidOk: 'Paid. Your order went to the seller.', payFail: 'Payment did not go through. The order is held for 30 minutes: pay again.', payNow: 'Pay now', refunded: (n) => `${rs(n)} refunded`,
      wishlist: 'Wishlist', wishEmpty: 'Nothing saved yet.', saved: 'Saved to wishlist',
      sell: 'Sell', sellTitle: 'Seller centre', apply: 'Become a seller', applySub: 'Add your GSTIN or PAN, pickup address and payout account. You can sell once your KYC is done and an admin approves you.', business: 'Legal business name', displayName: 'Shop name (shown to buyers)', pan: 'PAN', pickup: 'Pickup address', upi: 'UPI ID', bankName: 'Account holder', bankAcct: 'Account number', ifsc: 'IFSC', freeShip: 'Free delivery above (₹, optional)', returnDays: 'Return days', terms: 'I accept the seller terms: genuine goods, true MRP, ship within 48 hours, commission and TCS/TDS deductions.',
      sStatus: { pending: 'Under review', approved: 'Approved', rejected: 'Rejected', suspended: 'Suspended' }, kycFirst: 'Finish your KYC first', doKyc: 'Do KYC',
      listings: 'My listings', newListing: 'New listing', orders2: 'Orders', returns: 'Returns', payouts: 'Payouts', lStatus: { draft: 'Draft', pending: 'In review', live: 'Live', rejected: 'Rejected', paused: 'Paused', deleted: 'Deleted' },
      title: 'Title (at least 8 characters)', partNo: 'Part number', sku: 'Your SKU', category: 'Category', sub: 'Subcategory', desc: 'Description', highlights: 'Highlights (one per line)', specsL: 'Details (one per line: name: value)', condition: 'Condition', conds: { new: 'New', refurbished: 'Refurbished', used: 'Used' },
      sellPrice: 'Selling price (incl. GST)', mrpL: 'MRP', gstRate: 'GST rate', hsn: 'HSN', stock: 'Stock', weight: 'Weight (kg, packed)', dims: 'Box size (cm): length × width × height', photos: 'Photos (up to 8)', addPhoto: 'Add photo', fitUniversal: 'Fits all vehicles', addFit: 'Add vehicle', yFrom: 'from', yTo: 'to', warrantyL: 'Warranty (months)', returnableL: 'Change-of-mind returns',
      saveDraft: 'Save draft', submitReview: 'Send for review', pause: 'Pause', resume: 'Resume', del: 'Delete', edit: 'Edit', quick: 'Price / stock', sentReview: 'Sent for review', saved2: 'Saved', why: 'Reason',
      accept: 'Accept', ship: 'Ship (book courier)', selfShip: 'Use my own courier', awb: 'AWB / tracking number', courier: 'Courier', markDelivered: 'Delivered', label: 'Label', approve: 'Approve', reject: 'Reject', received: 'Item is back', resellable: 'Can be sold again',
      due: 'Payable now (return window over)', inWindow: 'In return window', net: 'You get', commission: 'Commission', commissionGst: 'GST on commission', tcs: 'GST TCS', tds: 'TDS 194-O', shipCost: 'Courier cost', paidOn: 'Paid',
      admin: 'Market admin', sellers: 'Sellers', toReview: 'To review', refundsDue: 'Refunds due', payoutsDue: 'Payouts due', createPayout: 'Create payout', markPaid: 'Mark paid (enter UTR)', ref: 'UTR / reference', csv: 'Download CSV', suspend: 'Suspend', refundDone: 'Refunded',
      conditionNote: 'Condition note', ptypes: { genuine: 'Genuine (vehicle maker)', oem: 'OEM', aftermarket: 'Aftermarket', universal: 'Universal' }, ptype: 'Part type', exactPart: 'Part number match', nSellers: (n, p) => `${n} sellers · from ${p}`, searchHint: 'Type a part number (e.g. 55810-M68K00), a name or your vehicle', sugKinds: { part: 'Part no.', product: 'Product', brand: 'Brand', vehicle: 'Vehicle', term: 'Search' }, fuel: 'Fuel', fuels: { petrol: 'Petrol', diesel: 'Diesel', cng: 'CNG', lpg: 'LPG', electric: 'Electric', hybrid: 'Hybrid' }, variant: 'Variant', engine: 'Engine', any: 'any', checkFit: 'Choose your vehicle to check the fit', noFit: (v) => `Not listed for ${v}. Match the part number before buying.`, partNoShort: 'Part no.', posNames: { front: 'Front', rear: 'Rear', left: 'Left', right: 'Right', upper: 'Upper', lower: 'Lower', inner: 'Inner', outer: 'Outer' }, surfaceOnly: 'Ships by road only', compatNote: 'Aftermarket part that replaces the OEM numbers below; it is not the vehicle maker\'s own part.', fitGuarantee: 'Full refund if it does not fit', otherSellers: (n) => `${n} more seller${n === 1 ? '' : 's'}`, partNumbers: 'Part numbers', oemNos: 'OEM numbers (replaces)', crossRefs: 'Other brands\' equivalent numbers (one per line: Brand: number)', declarations: 'Legal declarations', dMaker: 'Manufacturer', dPacker: 'Packer', dImporter: 'Importer', dNet: 'Net quantity', dMfg: 'Month/year of manufacture', dUnit: 'Unit sale price', dCare: 'Consumer care', dBis: 'BIS licence', alternatives: 'Equivalent parts from other brands', partIdentity: 'Part identity', position: 'Position', conditionNoteHint: 'For used/refurbished parts, describe the condition', attributes: 'Technical details', declHint: 'Required by the Legal Metrology rules: manufacturer or importer, net quantity, month of manufacture, consumer care.', hazmat: 'Dangerous goods', hazNames: { none: 'None', 'battery-lead-acid': 'Lead-acid battery', 'battery-lithium': 'Lithium battery', 'flammable-liquid': 'Flammable liquid', aerosol: 'Aerosol', corrosive: 'Corrosive' }, brandAuth: 'I am authorised by the brand to sell this as genuine/OEM', brandAuthDoc: 'Photo of the authorisation letter', uploaded: 'Uploaded', noAttrs: 'No set details for this subcategory.', required: 'required', address: 'Address', missingNames: { origin: 'country of origin', unitPrice: 'unit sale price', axle: 'axle (front/rear)', manufacturer: 'manufacturer name and address', netQty: 'net quantity', mfgDate: 'month of manufacture', consumerCare: 'consumer care', bisLicence: 'BIS licence', brandAuth: 'brand authorisation', conditionNote: 'condition note', partNo: 'part number', images: 'photo' }, bulk: 'Upload many listings (CSV)', bulkHint: 'Genuine/OEM claims need the brand letter, added in the listing editor. Get the template, fill it in Excel, save as CSV and upload (up to 500 rows). New rows become drafts: add photos and send for review. A known SKU updates that listing.', bulkTpl: 'Template', bulkUp: 'Upload CSV', bulkBig: 'The file is too large (900 KB max).', bulkDone: (c, u, f) => `${c} new, ${u} updated, ${f} with errors`, row: 'Row', refreshList: 'Show updated listings', origin: 'Country of origin', policies: 'Returns, shipping and seller policies', readTerms: 'Read the terms', grievance: 'Grievance officer', rfStatus: { pending: 'refund initiated', processed: 'refunded', due: 'our team will refund by hand' }, rStatus: { requested: 'Requested', approved: 'Approved: pickup booked', rejected: 'Rejected', receiving: 'Being received', refunded: 'Refunded' }, pickupBooked: 'The courier will collect it', shopsOnly: 'To sell on the market, sign in as a parts shop with partner sign-in (it includes KYC).', partnerSignup: 'Partner sign in', rtoBack: 'Returned parcel received', awbPending: 'Courier booked, AWB awaited. Tap Ship again.', takedown: 'Take down', view: 'View', codPending: 'COD cash awaited from courier', codRemitted: 'Cash received', inTransit: 'In transit', hideReview: 'Hide review', finishBooking: 'Retry pickup/label', entityType: 'Business type', entities: { individual: 'Individual', huf: 'HUF', firm: 'Partnership firm', llp: 'LLP', company: 'Company', other: 'Other' }, enrolmentId: 'GST enrolment ID (if no GSTIN)', taxUnusual: (r, u, h) => `GST ${r}% differs from this category's usual ${u}% (HSN ${h}). Approve anyway?`, usual: 'usual', brandCheck: 'Have you checked the brand authorisation letter?', enrolCheck: (e, p) => `Have you checked on the GST portal that enrolment ID ${e} was allotted to PAN ${p} for this state?`, stuck: 'Stuck work', courierCancelled: 'The courier cancelled the shipment after the AWB', ccBack: 'Parcel is with the seller: restock and refund', ccLost: 'Parcel lost: refund only', extRefund: 'Razorpay has a refund of this amount without our reference', extConfirm: 'Confirm after checking Razorpay', stuckS: 'The system keeps retrying this (for example cancelling a courier booking). Check it in the Shiprocket panel.', pickupFailed: 'Return pickup not booked', bookPickup: 'Book pickup again',
      login: 'Please sign in first', back: 'Back', loading: 'Loading…', retry: 'Try again', noneHere: 'Nothing here yet.', ask: 'Are you sure?', yes: 'Yes', no: 'No',
    },
  };
  const ERR = {
    en: {
      cart_changed: 'Some items changed. Check your cart.', low_stock: 'Not enough stock.', unavailable: 'This item is not available now.', own_listing: 'You cannot buy your own listing.', cart_empty: 'Your cart is empty.', cart_full: 'Your cart is full.',
      pin_not_served: 'The courier does not deliver to this PIN code yet.', cod_not_allowed: 'Cash on delivery is not available for this amount.', below_min_order: 'The order is below the minimum.', total_changed: 'The total changed. Please check again.',
      address_incomplete: 'Fill in name, street and city.', bad_state: 'Choose a state.', bad_pin: 'Enter a 6-digit PIN code.', bad_phone: 'Enter a 10-digit mobile number.', bad_gstin: 'That GSTIN does not look right.', bad_pan: 'That PAN does not look right.',
      gstin_or_pan_required: 'Enter your GSTIN or PAN.', gstin_state_mismatch: 'Your GSTIN is from another state than the pickup address.', bad_bank: 'Check the bank account number, IFSC and name.', bad_upi: 'That UPI ID does not look right.', payout_account_required: 'Add a UPI ID or bank account for payouts.',
      accept_terms: 'Please accept the seller terms.', business_required: 'Enter your business name.', not_a_seller: 'Become a seller first.', seller_not_approved: 'Your seller account is not approved yet.', kyc_not_verified: 'KYC is not verified.',
      bad_category: 'Choose a category.', price_above_mrp: 'The price cannot be above MRP.', bad_price: 'Enter a price.', fitment_required: 'Add the vehicles it fits, or mark it universal.', bad_fitment: 'Check the vehicle list.', title_too_short: 'The title is too short.', brand_required: 'Enter the brand.', bad_hsn: 'HSN must be 4 to 8 digits.',
      bad_image: 'Use a JPEG, PNG or WebP photo.', image_too_large: 'The photo is too large.', return_window_over: 'The return window is over.', return_open: 'A return is already open.', not_returnable: 'This item cannot be returned for a change of mind.', too_late_to_cancel: 'It has shipped: request a return after delivery.',
      already_reviewed: 'You already reviewed this.', buy_first: 'Only buyers can review.', online_payments_off: 'Online payment is not available. Choose cash on delivery.', reason_required: 'Give a reason.', ref_required: 'Enter the reference.', nothing_due: 'Nothing is due.', awb_required: 'Enter the AWB and courier.', courier_pickup_failed: 'The courier could not register the pickup address. Check it and try again.', marketplace_off: 'The market is closed for now.', payment_window_over: 'The time to pay is over. Please order again.', seller_in_state_only: 'A seller in your cart delivers only inside their own state. Remove their items or use an address in that state.', cod_needs_platform_courier: 'Cash-on-delivery orders go with the platform courier.', awb_pending: 'Courier booked, AWB awaited. Try again in a minute.', sellers_are_shops: 'Sign in as a parts shop to sell.', seller_under_review: 'The seller is under review.', payment_not_captured: 'Payment not received yet.', entity_type_required: 'Choose your business type.', enrolment_id_required: 'Without a GSTIN, enter your GST enrolment ID.', tax_rate_unusual: 'The GST rate differs from the category: confirm it.', gstin_required: 'Enter your GSTIN. Selling without GST registration is not open yet.', enrolment_unverified: 'Check the GST enrolment ID on the GST portal first.', seller_changed: 'The seller changed their details: reload and review again.', cod_not_remitted: 'Record the courier remittance first.', pan_gstin_mismatch: 'The PAN must be the one inside your GSTIN.', brand_auth_unchecked: 'Check the brand authorisation first.', new_only_part: 'Brake, steering, tyre and helmet parts can be sold only new.', glass_needs_bis: 'Automotive glass needs a BIS licence: add it and send for review again.', bad_document: 'Upload the brand letter again.', csv_bad: 'The CSV has a quote that is never closed.', bad_number: 'A number column has something that is not a number.', listing_incomplete: 'Add what is missing before review', bad_attribute: 'A technical detail is out of range.', csv_empty: 'The CSV has no rows.', csv_too_long: 'Up to 500 rows per file.', refund_mismatch: 'That Razorpay refund id and amount do not match.', refund_already_attributed: 'That Razorpay refund is already counted for another order.', already_paid_out: 'The seller was already paid for this order: adjust by hand.', already_paid: 'This is already paid.',
    },
    hi: {
      cart_changed: 'कुछ सामान बदल गया। कार्ट देखिए।', low_stock: 'इतना स्टॉक नहीं है।', unavailable: 'यह सामान अभी उपलब्ध नहीं।', own_listing: 'अपना सामान ख़ुद नहीं ख़रीद सकते।', cart_empty: 'कार्ट ख़ाली है।', pin_not_served: 'इस पिन कोड पर अभी कूरियर नहीं जाता।',
      cod_not_allowed: 'इतनी रकम पर नकद डिलीवरी नहीं।', total_changed: 'कुल रकम बदल गई। फिर देखिए।', bad_pin: '6 अंकों का पिन कोड डालिए।', bad_phone: '10 अंकों का मोबाइल नंबर डालिए।', bad_state: 'राज्य चुनिए।', address_incomplete: 'नाम, गली और शहर भरिए।',
      gstin_or_pan_required: 'GSTIN या PAN डालिए।', accept_terms: 'विक्रेता शर्तें मानिए।', price_above_mrp: 'कीमत MRP से ज़्यादा नहीं हो सकती।', fitment_required: 'किन गाड़ियों में लगेगा, जोड़िए या "सभी गाड़ियों में" चुनिए।', title_too_short: 'नाम छोटा है।',
      return_window_over: 'वापसी का समय ख़त्म।', too_late_to_cancel: 'सामान भेज दिया गया है। पहुँचने के बाद वापसी माँगिए।', already_reviewed: 'आप रिव्यू दे चुके हैं।', online_payments_off: 'ऑनलाइन पेमेंट अभी नहीं। नकद डिलीवरी चुनिए।', seller_not_approved: 'विक्रेता खाता अभी मंज़ूर नहीं।',
    },
  };
  const t = (k, ...a) => { const v = (S[A.S.lang] || S.en)[k] ?? S.en[k]; return typeof v === 'function' ? v(...a) : v; };
  const err = (r) => { const c = r && r.data && r.data.error; return (ERR[A.S.lang] || {})[c] || ERR.en[c] || K.errText(r); };
  const pickL = (o) => (o ? (A.S.lang === 'hi' && o.hi ? o.hi : o.en) : '');

  let META = null;
  const meta = async () => { if (META) return META; const r = await K.api('/api/market/meta'); if (r.ok) META = r.data; return META; };
  const catName = (id) => { const c = META && META.categories.find((x) => x.id === id); return c ? pickL(c) : id; };
  const subName = (cat, id) => { const c = META && META.categories.find((x) => x.id === cat); const s = c && c.sub.find((x) => x.id === id); return s ? pickL(s) : (id || ''); };

  // the buyer's vehicle, kept on this phone: { type, make, model, year }
  const myV = { get() { try { return JSON.parse(localStorage.getItem('gm_mk_vehicle') || 'null'); } catch (e) { return null; } }, set(v) { try { if (v) localStorage.setItem('gm_mk_vehicle', JSON.stringify(v)); else localStorage.removeItem('gm_mk_vehicle'); } catch (e) { /* storage blocked */ } } };
  const vLabel = (v) => (v ? [v.make, v.model, v.variant, v.year, v.fuel ? (t('fuels') || {})[v.fuel] || v.fuel : null].filter(Boolean).join(' ') || pickL((META && META.vehicleTypes.find((x) => x.id === v.type)) || { en: v.type }) : t('anyVehicle'));

  const loading = (title) => K.page(`<div class="page-head">${K.backBtn()}<h1>${esc(title)}</h1></div><div class="card"><div class="skel"></div><div class="skel"></div></div>`);
  const failed = (title, r, again) => { const root = K.page(`<div class="page-head">${K.backBtn()}<h1>${esc(title)}</h1></div><p class="card">${esc(err(r))}</p><div class="btn-row"><button class="btn" id="mkRetry" type="button">${esc(t('retry'))}</button></div>`); $('#mkRetry', root).onclick = again; };
  const stars = (r) => (r && r.n ? `<span class="mk-stars" aria-label="${r.avg} / 5">★ ${r.avg} <small>(${r.n})</small></span>` : '');
  const priceHtml = (l) => `<span class="mk-price"><b>${rs(l.price)}</b>${l.mrp > l.price ? ` <s>${rs(l.mrp)}</s> <em>${esc(t('off', l.off))}</em>` : ''}</span>`;
  const img = (src, alt, cls) => (src ? `<img class="${cls || 'mk-img'}" src="${esc(src)}" alt="${esc(alt || '')}" loading="lazy" decoding="async">` : `<span class="${cls || 'mk-img'} mk-noimg" aria-hidden="true">${ic('box', 34)}</span>`);
  const ptBadge = (pt) => (pt && pt !== 'aftermarket' ? `<span class="mk-badge mk-pt-${esc(pt)}">${esc((t('ptypes') || {})[pt] || pt)}</span>` : '');
  const card = (l) => `<a class="mk-card" href="#/market/p/${esc(l.id)}">${img(l.image, l.title)}<span class="mk-card-b"><span class="mk-title">${esc(l.title)}</span>
    <small class="muted">${esc(l.brand)}${l.partNo ? ' · <span class="mk-pn">' + esc(l.partNo) + '</span>' : ''}${l.size ? ' · ' + esc(l.size) : ''}</small>
    ${ptBadge(l.partType)}${l.condition && l.condition !== 'new' ? `<span class="mk-badge">${esc((t('conds') || {})[l.condition] || l.condition)}</span>` : ''}${l.partMatch ? `<span class="mk-badge mk-s-live">${esc(t('exactPart'))}</span>` : ''}
    ${priceHtml(l)}${l.offers > 1 ? `<small class="mk-offers">${esc(t('nSellers', l.offers, rs(l.fromPrice)))}</small>` : (l.seller ? `<small class="muted">${esc(l.seller)}</small>` : '')}${stars(l.rating)}${l.inStock === false ? `<small class="mk-oos">${esc(t('outOfStock'))}</small>` : ''}</span></a>`;
  const badge = (s, map) => `<span class="mk-badge mk-s-${esc(s)}">${esc((t(map) || {})[s] || s)}</span>`;
  const when = (iso) => { try { return new Date(iso).toLocaleDateString(A.S.lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return iso; } };
  const confirmQ = (body) => (A.ui && A.ui.ask ? A.ui.ask({ title: t('ask'), body, yes: t('yes'), no: t('no') }) : Promise.resolve(window.confirm(body)));
  const busy = async (btn, fn) => { if (btn) btn.disabled = true; try { return await fn(); } finally { if (btn && btn.isConnected) btn.disabled = false; } };
  const subNav = (items, on) => `<nav class="mk-subnav" aria-label="${esc(t('sell'))}">${items.map(([h, k]) => `<a href="${h}" class="${on === h ? 'on' : ''}"${on === h ? ' aria-current="page"' : ''}>${esc(t(k))}</a>`).join('')}</nav>`;

  // ================================================================ buyer ====
  const Q = { q: '', cat: '', sub: '', brand: '', min: '', max: '', instock: false, sort: '', page: 0, ptype: '', cond: '', attrs: {} };
  const vParams = (p, v) => { if (!v) return; p.set('vtype', v.type); ['make', 'model', 'year', 'fuel', 'variant'].forEach((k) => { if (v[k]) p.set(k, v[k]); }); };
  async function renderShop(sub) {
    await meta();
    if (!META) return failed(t('shop'), { data: { error: 'network' } }, () => renderShop(sub));
    if (sub) Q.cat = sub;
    const v = myV.get();
    const root = K.page(`<div class="page-head"><h1>${esc(t('shop'))}</h1><span class="mk-headbtns"><a class="btn small ghost" href="#/market/orders">${esc(t('orders'))}</a><a class="btn small ghost" href="#/market/wishlist" aria-label="${esc(t('wishlist'))}">${ic('heart', 18)}</a><a class="btn small" href="#/market/cart" id="mkCartBtn">${ic('cart', 18)}<span>${esc(t('cart'))}</span></a></span></div>
      <form class="mk-search" id="mkSearch" role="search"><label class="sr-only" for="mkQ">${esc(t('search'))}</label><div class="mk-q"><input id="mkQ" type="search" role="combobox" aria-expanded="false" aria-controls="mkSug" aria-autocomplete="list" aria-label="${esc(t('search'))}" enterkeyhint="search" placeholder="${esc(t('search'))}" value="${esc(Q.q)}" autocomplete="off"><ul id="mkSug" class="mk-sug" role="listbox" hidden></ul></div><button class="btn small" type="submit" aria-label="${esc(t('search'))}">${ic('search', 18)}</button></form>
      <p class="muted small mk-hint">${esc(t('searchHint'))}</p>
      <button class="row-card mk-veh" id="mkVeh" type="button"><span class="ri">${ic('auto', 18)}</span><div><small class="muted">${esc(t('myVehicle'))}</small><b>${esc(vLabel(v))}</b></div>${ic('chev', 18)}</button>
      <div class="mk-cats" role="list">${META.categories.map((c) => `<button type="button" role="listitem" class="mk-cat ${Q.cat === c.id ? 'on' : ''}" data-cat="${esc(c.id)}" aria-pressed="${Q.cat === c.id}">${esc(pickL(c))}</button>`).join('')}</div>
      <div class="mk-cats" id="mkSubs" role="list"></div>
      <details class="card mk-filters"${Q.brand || Q.min || Q.max || Q.instock || Q.ptype || Q.cond || Object.keys(Q.attrs).length ? ' open' : ''}><summary>${ic('filter', 16)} ${esc(t('filters'))}</summary>
        <div class="mk-frow"><label class="field">${esc(t('ptype'))}<select id="mkPt"><option value="">—</option>${META.partTypes.map((x) => `<option value="${x}"${Q.ptype === x ? ' selected' : ''}>${esc(t('ptypes')[x] || x)}</option>`).join('')}</select></label>
        <label class="field">${esc(t('condition'))}<select id="mkCond"><option value="">—</option>${Object.entries(t('conds')).map(([k, n]) => `<option value="${k}"${Q.cond === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>
        <div class="mk-frow" id="mkAttrF"></div>
        <div class="mk-frow"><label class="field">${esc(t('sort'))}<select id="mkSort">${Object.entries(t('sorts')).map(([k, n]) => `<option value="${k}"${Q.sort === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        <label class="field">${esc(t('brand'))}<select id="mkBrand"><option value="">—</option></select></label></div>
        <div class="mk-frow"><label class="field">${esc(t('minP'))}<input id="mkMin" inputmode="numeric" value="${esc(Q.min)}"></label><label class="field">${esc(t('maxP'))}<input id="mkMax" inputmode="numeric" value="${esc(Q.max)}"></label></div>
        <label class="field row"><input type="checkbox" id="mkStock"${Q.instock ? ' checked' : ''}> ${esc(t('inStock'))}</label>
        <div class="btn-row"><button class="btn small" id="mkApply" type="button">${esc(t('apply'))}</button><button class="btn small ghost" id="mkClear" type="button">${esc(t('clear'))}</button></div></details>
      <p class="muted small" id="mkCount" role="status"></p><div class="mk-grid" id="mkGrid"></div><div class="btn-row"><button class="btn ghost" id="mkMore" type="button" hidden>${esc(t('more'))}</button></div>
      <p class="muted small"><a href="market-policies.html" target="_blank" rel="noopener">${esc(t('policies'))}</a></p>
      ${META.grievance ? `<p class="muted small">${esc(t('grievance'))}: ${esc(META.grievance.name)}${META.grievance.email ? ` · <a href="mailto:${esc(META.grievance.email)}">${esc(META.grievance.email)}</a>` : ''}${META.grievance.phone ? ` · <a href="tel:${esc(META.grievance.phone)}">${esc(META.grievance.phone)}</a>` : ''}</p>` : ''}`);
    const grid = $('#mkGrid', root);
    let seq = 0;
    const load = async (append) => {
      const mine = ++seq; // only the latest request may paint
      if (!append) { Q.page = 0; grid.innerHTML = '<div class="skel"></div><div class="skel"></div>'; }
      const p = new URLSearchParams();
      if (Q.q) p.set('q', Q.q); if (Q.cat) p.set('cat', Q.cat); if (Q.brand) p.set('brand', Q.brand); if (Q.min) p.set('min', Q.min); if (Q.max) p.set('max', Q.max);
      if (Q.instock) p.set('instock', '1'); if (Q.sort) p.set('sort', Q.sort); if (Q.page) p.set('page', Q.page);
      if (Q.sub) p.set('sub', Q.sub); if (Q.ptype) p.set('ptype', Q.ptype); if (Q.cond) p.set('cond', Q.cond);
      Object.entries(Q.attrs).forEach(([k, x]) => { if (x) p.set('a.' + k, x); });
      vParams(p, v);
      const r = await K.api('/api/market/search?' + p);
      if (!root.isConnected || mine !== seq) return;
      if (!r.ok) { grid.innerHTML = `<p class="card">${esc(err(r))}</p>`; return; }
      const d = r.data;
      if (!append) grid.innerHTML = '';
      grid.insertAdjacentHTML('beforeend', d.items.map(card).join(''));
      if (!d.total) grid.innerHTML = `<p class="card">${esc(t('none'))}</p>`;
      $('#mkCount', root).textContent = t('results', d.total);
      $('#mkMore', root).hidden = !d.more;
      const bs = $('#mkBrand', root);
      if (!append) bs.innerHTML = `<option value="">—</option>${d.facets.brands.map((b) => `<option${b.id === Q.brand ? ' selected' : ''}>${esc(b.id)}</option>`).join('')}`;
      // attribute filters for the chosen subcategory, with the values that exist
      const af = $('#mkAttrF', root);
      if (!append) af.innerHTML = Q.sub ? (META.attrs[Q.sub] || []).map((a) => { const vals = (d.facets.attrs[a.id] || []); return vals.length || Q.attrs[a.id] ? `<label class="field">${esc(a.en)}<select data-attr="${esc(a.id)}"><option value="">—</option>${vals.map((x) => `<option${String(Q.attrs[a.id]) === String(x.id) ? ' selected' : ''} value="${esc(x.id)}">${esc(x.id)} (${x.n})</option>`).join('')}</select></label>` : ''; }).join('') : '';
    };
    const subs = () => {
      const c = META.categories.find((x) => x.id === Q.cat);
      $('#mkSubs', root).innerHTML = c ? c.sub.map((x) => `<button type="button" role="listitem" class="mk-cat ${Q.sub === x.id ? 'on' : ''}" data-sub="${esc(x.id)}" aria-pressed="${Q.sub === x.id}">${esc(pickL(x))}</button>`).join('') : '';
      $$('[data-sub]', root).forEach((b) => { b.onclick = () => { Q.sub = Q.sub === b.dataset.sub ? '' : b.dataset.sub; Q.attrs = {}; subs(); load(); }; });
    };
    subs();
    // as-you-type suggestions: part numbers, products, brands, vehicles
    const qi = $('#mkQ', root); const sug = $('#mkSug', root); let sugT = null; let sugItems = []; let sugAt = -1;
    const closeSug = () => { sug.hidden = true; qi.setAttribute('aria-expanded', 'false'); sugAt = -1; };
    const pick = (x) => {
      closeSug();
      if (x.kind === 'vehicle') { myV.set({ type: x.type, make: x.make, model: x.model, year: null }); Q.q = ''; renderShop(); return; }
      if ((x.kind === 'part' || x.kind === 'product') && x.id) { location.hash = '#/market/p/' + x.id; return; }
      if (x.kind === 'brand') { Q.brand = x.label; Q.q = ''; } else Q.q = x.label;
      qi.value = Q.q; load();
    };
    qi.oninput = () => {
      clearTimeout(sugT);
      const v2 = qi.value.trim();
      if (v2.length < 2) return closeSug();
      sugT = setTimeout(async () => {
        const r2 = await K.api('/api/market/suggest?q=' + encodeURIComponent(v2));
        if (!r2.ok || !root.isConnected || qi.value.trim() !== v2) return;
        sugItems = r2.data.items;
        if (!sugItems.length) return closeSug();
        sug.innerHTML = sugItems.map((x, i) => `<li role="option" id="mkSug${i}" data-i="${i}"><span class="mk-badge">${esc(t('sugKinds')[x.kind] || x.kind)}</span> ${esc(x.label)}${x.brand ? ` <small class="muted">${esc(x.brand)}</small>` : ''}</li>`).join('');
        sug.hidden = false; qi.setAttribute('aria-expanded', 'true');
        $$('li', sug).forEach((li) => { li.onmousedown = (e) => { e.preventDefault(); pick(sugItems[Number(li.dataset.i)]); }; });
      }, 180);
    };
    qi.onkeydown = (e) => {
      if (sug.hidden) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sugAt = (sugAt + (e.key === 'ArrowDown' ? 1 : -1) + sugItems.length) % sugItems.length; $$('li', sug).forEach((li, i) => li.setAttribute('aria-selected', String(i === sugAt))); qi.setAttribute('aria-activedescendant', 'mkSug' + sugAt); }
      else if (e.key === 'Enter' && sugAt >= 0) { e.preventDefault(); pick(sugItems[sugAt]); } else if (e.key === 'Escape') closeSug();
    };
    qi.onblur = () => setTimeout(closeSug, 150);
    $('#mkSearch', root).onsubmit = (e) => { e.preventDefault(); Q.q = $('#mkQ', root).value.trim(); load(); };
    $$('[data-cat]', root).forEach((b) => { b.onclick = () => { Q.cat = Q.cat === b.dataset.cat ? '' : b.dataset.cat; Q.brand = ''; Q.sub = ''; Q.attrs = {}; $$('[data-cat]', root).forEach((x) => { x.classList.toggle('on', x.dataset.cat === Q.cat); x.setAttribute('aria-pressed', String(x.dataset.cat === Q.cat)); }); subs(); load(); }; });
    $('#mkApply', root).onclick = () => { Q.sort = $('#mkSort', root).value; Q.brand = $('#mkBrand', root).value; Q.min = $('#mkMin', root).value.replace(/\D/g, ''); Q.max = $('#mkMax', root).value.replace(/\D/g, ''); Q.instock = $('#mkStock', root).checked; Q.ptype = $('#mkPt', root).value; Q.cond = $('#mkCond', root).value; Q.attrs = {}; $$('[data-attr]', root).forEach((x) => { if (x.value) Q.attrs[x.dataset.attr] = x.value; }); load(); };
    $('#mkClear', root).onclick = () => { Object.assign(Q, { brand: '', min: '', max: '', instock: false, sort: '', ptype: '', cond: '', attrs: {} }); renderShop(); };
    $('#mkMore', root).onclick = () => { Q.page += 1; load(true); };
    $('#mkVeh', root).onclick = () => vehicleSheet(() => renderShop());
    load();
    cartCount(root);
  }
  async function cartCount(root) {
    if (!K.user()) return;
    const r = await K.api('/api/market/cart');
    const b = $('#mkCartBtn', root);
    if (r.ok && b && r.data.count) b.insertAdjacentHTML('beforeend', `<span class="mk-count">${r.data.count}</span>`);
  }

  function vehicleSheet(done) {
    const cur = myV.get() || { type: 'car' };
    const wrap = document.createElement('div');
    wrap.className = 'mk-modal'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', t('setVehicle'));
    wrap.innerHTML = `<div class="mk-modal-p card"><h2>${esc(t('setVehicle'))}</h2>
      <div class="seg" role="group" aria-label="${esc(t('type'))}">${META.vehicleTypes.map((v) => `<button type="button" data-vt="${v.id}" aria-pressed="${cur.type === v.id}">${esc(pickL(v))}</button>`).join('')}</div>
      <label class="field">${esc(t('make'))}<select id="vMake"></select></label><label class="field">${esc(t('model'))}<select id="vModel"></select></label>
      <div class="mk-frow"><label class="field">${esc(t('year'))}<input id="vYear" inputmode="numeric" maxlength="4" value="${esc(cur.year || '')}"></label>
      <label class="field">${esc(t('fuel'))}<select id="vFuel"><option value="">—</option>${META.fuels.map((f) => `<option value="${f}"${cur.fuel === f ? ' selected' : ''}>${esc(t('fuels')[f] || f)}</option>`).join('')}</select></label>
      <label class="field">${esc(t('variant'))}<input id="vVar" maxlength="40" placeholder="VXi, ZXi, 1.2 K12M…" value="${esc(cur.variant || '')}"></label></div>
      <div class="btn-row"><button class="btn" id="vOk" type="button">${esc(t('apply'))}</button><button class="btn ghost" id="vAll" type="button">${esc(t('anyVehicle'))}</button></div></div>`;
    document.body.appendChild(wrap);
    let type = cur.type;
    const fill = async (keep) => {
      $('#vMake', wrap).innerHTML = `<option value="">—</option>${(META.makes[type] || []).map((m) => `<option${keep && m === cur.make ? ' selected' : ''}>${esc(m)}</option>`).join('')}`;
      await models(keep);
    };
    const models = async (keep) => {
      const mk = $('#vMake', wrap).value;
      const r = mk ? await K.api(`/api/market/vehicles?type=${encodeURIComponent(type)}&make=${encodeURIComponent(mk)}`) : null;
      $('#vModel', wrap).innerHTML = `<option value="">—</option>${(r && r.ok ? r.data.models : []).map((m) => `<option${keep && m === cur.model ? ' selected' : ''}>${esc(m)}</option>`).join('')}`;
    };
    $$('[data-vt]', wrap).forEach((b) => { b.onclick = () => { type = b.dataset.vt; $$('[data-vt]', wrap).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); fill(false); }; });
    $('#vMake', wrap).onchange = () => models(false);
    const close = () => { wrap.remove(); window.removeEventListener('hashchange', close); };
    window.addEventListener('hashchange', close);
    wrap.onclick = (e) => { if (e.target === wrap) close(); };
    wrap.onkeydown = (e) => { if (e.key === 'Escape') close(); };
    $('#vOk', wrap).onclick = () => { const y = Number($('#vYear', wrap).value); myV.set({ type, make: $('#vMake', wrap).value || null, model: $('#vModel', wrap).value || null, year: y >= 1980 && y <= 2100 ? y : null, fuel: $('#vFuel', wrap).value || null, variant: $('#vVar', wrap).value.trim() || null }); close(); done(); };
    $('#vAll', wrap).onclick = () => { myV.set(null); close(); done(); };
    fill(true).then(() => { const f = $('[aria-pressed="true"]', wrap) || $('button', wrap); if (f) f.focus(); });
  }

  async function renderProduct(id) {
    loading(t('shop'));
    await meta();
    const v = myV.get();
    const qp = new URLSearchParams(); vParams(qp, v);
    const r = await K.api('/api/market/listings/' + encodeURIComponent(id) + (v ? '?' + qp : ''));
    if (!r.ok) return failed(t('shop'), r, () => renderProduct(id));
    const { listing: l, seller: s, reviews, offers = [], alternatives = [], fit } = r.data;
    const vtName = (ty) => pickL(META.vehicleTypes.find((x) => x.id === ty) || { en: ty });
    const fitLine = (f) => `${esc([f.make || vtName(f.type), f.model, f.variant, f.engine].filter(Boolean).join(' '))}${f.fuel ? ` <span class="mk-badge">${esc(t('fuels')[f.fuel] || f.fuel)}</span>` : ''}${f.yearFrom || f.yearTo ? ` <small class="muted">${f.yearFrom || ''}–${f.yearTo || ''}</small>` : ''}`;
    const fitRows = l.universal ? `<p>${esc(t('universal'))}</p>` : `<ul class="mk-fit">${(l.fitment || []).map((f) => `<li>${fitLine(f)}</li>`).join('')}</ul>`;
    const attrDefs = META.attrs[l.sub] || [];
    const attrRows = attrDefs.filter((a) => l.attrs[a.id] !== undefined).map((a) => `<dt>${esc(a.en)}</dt><dd>${esc(String(l.attrs[a.id]))}</dd>`).join('');
    const d = l.declarations || {};
    const party = (x) => (x && x.name ? `${esc(x.name)}${x.address ? ', ' + esc(x.address) : ''}` : '');
    const decl = [[t('dMaker'), party(d.manufacturer)], [t('dPacker'), party(d.packer)], [t('dImporter'), party(d.importer)], [t('dNet'), esc(d.netQty || '')],
      [t('dMfg'), esc(d.mfgDate || '')], [t('dUnit'), esc(d.unitPrice || '')], [t('origin'), esc(l.origin || '')], [t('dCare'), esc(d.consumerCare || '')], [t('dBis'), esc(d.bisLicence || '')], ['MRP', rs(l.mrp) + ' ' + esc(t('inclTax'))]].filter(([, x]) => x);
    const fitHtml = !v ? `<p class="muted small"><button class="btn-link small" id="mkFitV" type="button">${esc(t('checkFit'))}</button></p>`
      : (fit && fit.fits ? `<p class="ok-line">${ic('check', 16)} ${esc(t('fits'))}: ${esc(vLabel(v))}${fit.row && fit.row.fuel ? '' : ''}</p>`
        : `<p class="warn-line">${esc(t('noFit', vLabel(v)))}</p>`);
    const root = K.page(`<div class="page-head">${K.backBtn()}<h1 class="mk-h1">${esc(l.title)}</h1></div>
      <div class="mk-gallery" id="mkGal">${(l.images.length ? l.images : [null]).map((src, i) => img(src, l.title + ' ' + (i + 1), 'mk-gimg')).join('')}</div>
      <section class="card"><small class="muted">${esc(l.brand)}${l.partNo ? ' · ' + esc(t('partNoShort')) + ' <b class="mk-pn">' + esc(l.partNo) + '</b>' : ''} · ${esc(catName(l.category))}${l.sub ? ' / ' + esc(subName(l.category, l.sub)) : ''}</small>
        <p>${ptBadge(l.partType)}${l.condition !== 'new' ? `<span class="mk-badge">${esc(t('conds')[l.condition] || l.condition)}</span>` : ''}${(l.positions || []).map((x) => `<span class="mk-badge">${esc(t('posNames')[x] || x)}</span>`).join('')}${d.hazmat && d.hazmat !== 'none' ? `<span class="mk-badge">${esc(t('surfaceOnly'))}</span>` : ''}</p>
        <p class="mk-bigprice">${priceHtml(l)}</p><small class="muted">${esc(t('inclTax'))}${l.mrp > l.price ? ` · ${esc(t('mrp'))} ${rs(l.mrp)}` : ''}</small> ${stars(l.rating)}
        ${fitHtml}
        ${l.condition !== 'new' && l.conditionNote ? `<p class="warn-line">${esc(t('conditionNote'))}: ${esc(l.conditionNote)}</p>` : ''}
        ${l.partType === 'aftermarket' && l.oemNumbers.length ? `<p class="muted small">${esc(t('compatNote'))}</p>` : ''}
        <p>${l.inStock ? (l.stock < 5 ? `<span class="warn-line">${esc(t('lowStock', l.stock))}</span>` : '') : `<span class="mk-oos">${esc(t('outOfStock'))}</span>`}</p>
        <label class="field row">${esc(t('items'))} <select id="mkQty" aria-label="${esc(t('items'))}">${Array.from({ length: Math.max(1, Math.min(10, l.stock)) }, (_, i) => `<option>${i + 1}</option>`).join('')}</select></label>
        <div class="btn-row"><button class="btn" id="mkAdd" type="button"${l.inStock ? '' : ' disabled'}>${ic('cart', 18)} ${esc(t('addCart'))}</button><button class="btn ghost" id="mkBuy" type="button"${l.inStock ? '' : ' disabled'}>${esc(t('buyNow'))}</button><button class="btn small ghost" id="mkWish" type="button" aria-label="${esc(t('wishlist'))}">${ic('heart', 18)}</button></div>
        <p class="muted small">${[l.warrantyMonths ? t('warranty', l.warrantyMonths) : '', l.returnable ? t('returnable') : t('notReturnable'), t('fitGuarantee')].filter(Boolean).map(esc).join(' · ')}</p></section>
      ${s ? `<a class="row-card" href="#/market/seller/${esc(s.id)}"><span class="ri">${ic('store', 18)}</span><div><small class="muted">${esc(t('soldBy'))}</small><b>${esc(s.displayName)}</b><small>${esc([s.business !== s.displayName ? s.business : '', s.city, s.stateName].filter(Boolean).join(', '))} ${stars(s.rating)}</small></div>${ic('chev', 18)}</a>` : ''}
      ${offers.length ? `<section class="card"><h2>${esc(t('otherSellers', offers.length))}</h2>${offers.map((o) => `<a class="mk-offer" href="#/market/p/${esc(o.id)}"><span><b>${esc(o.seller || '')}</b> <small class="muted">${esc(o.city || '')}</small> ${stars(o.sellerRating)}${o.condition !== 'new' ? ` <span class="mk-badge">${esc(t('conds')[o.condition] || o.condition)}</span>` : ''}</span><b>${o.inStock ? rs(o.price) : esc(t('outOfStock'))}</b></a>`).join('')}</section>` : ''}
      <section class="card"><h2>${esc(t('fitList'))}</h2>${fitRows}</section>
      ${l.partNo || l.oemNumbers.length || l.crossRefs.length ? `<section class="card"><h2>${esc(t('partNumbers'))}</h2><dl class="mk-specs">${l.partNo ? `<dt>${esc(l.brand)}</dt><dd class="mk-pn">${esc(l.partNo)}</dd>` : ''}${l.oemNumbers.length ? `<dt>${esc(t('oemNos'))}</dt><dd class="mk-pn">${l.oemNumbers.map(esc).join(', ')}</dd>` : ''}${l.crossRefs.map((x) => `<dt>${esc(x.brand)}</dt><dd class="mk-pn">${esc(x.partNo)}</dd>`).join('')}</dl></section>` : ''}
      ${attrRows || l.description || l.highlights.length || Object.keys(l.specs || {}).length ? `<section class="card"><h2>${esc(t('specs'))}</h2>${attrRows ? `<dl class="mk-specs">${attrRows}</dl>` : ''}${l.highlights.length ? `<ul>${l.highlights.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${l.description ? `<p class="mk-desc">${esc(l.description)}</p>` : ''}
        ${Object.keys(l.specs || {}).length ? `<dl class="mk-specs">${Object.entries(l.specs).map(([k, x]) => `<dt>${esc(k)}</dt><dd>${esc(x)}</dd>`).join('')}</dl>` : ''}<dl class="mk-specs"><dt>HSN</dt><dd>${esc(l.hsn)}</dd><dt>GST</dt><dd>${l.gstRate}%</dd></dl></section>` : ''}
      ${decl.length ? `<section class="card"><h2>${esc(t('declarations'))}</h2><dl class="mk-specs">${decl.map(([k, x]) => `<dt>${esc(k)}</dt><dd>${x}</dd>`).join('')}</dl></section>` : ''}
      ${alternatives.length ? `<section class="card"><h2>${esc(t('alternatives'))}</h2><div class="mk-grid">${alternatives.map(card).join('')}</div></section>` : ''}
      <section class="card"><h2>${esc(t('reviews'))}</h2>${reviews.length ? reviews.map((x) => `<div class="mk-review"><b>★ ${x.stars}</b> <small class="muted">${esc(x.name)} · ${esc(when(x.at))}</small>${x.text ? `<p>${esc(x.text)}</p>` : ''}${K.user() && K.user().role === 'admin' ? `<button class="btn small ghost" data-hide="${esc(x.id)}" type="button">${esc(t('hideReview'))}</button>` : ''}</div>`).join('') : `<p class="muted">${esc(t('noReviews'))}</p>`}</section>`);
    const fv = $('#mkFitV', root); if (fv) fv.onclick = () => vehicleSheet(() => renderProduct(id));
    const add = async (btn, go) => {
      const u = K.user() || await K.ensureLogin('customer', t('login'));
      if (!u) return;
      await busy(btn, async () => {
        const x = await K.api('/api/market/cart', { listingId: l.id, qty: Number($('#mkQty', root).value), add: true });
        if (!x.ok) return K.toast(err(x));
        if (go) location.hash = '#/market/cart'; else K.toast(t('added'));
      });
    };
    $('#mkAdd', root).onclick = (e) => add(e.currentTarget, false);
    $('#mkBuy', root).onclick = (e) => add(e.currentTarget, true);
    $$('[data-hide]', root).forEach((b) => { b.onclick = async () => { const x = await busy(b, () => K.api(`/api/market/admin/reviews/${b.dataset.hide}/hide`, {})); if (x.ok) b.closest('.mk-review').remove(); else K.toast(err(x)); }; });
    $('#mkWish', root).onclick = async () => { const u = K.user() || await K.ensureLogin('customer', t('login')); if (!u) return; const x = await K.api('/api/market/wishlist', { listingId: l.id }); K.toast(x.ok ? t('saved') : err(x)); };
  }

  async function renderSellerShop(id) {
    loading(t('shop'));
    const r = await K.api('/api/market/sellers/' + encodeURIComponent(id));
    if (!r.ok) return failed(t('shop'), r, () => renderSellerShop(id));
    const { seller: s, listings, count } = r.data;
    K.page(`<div class="page-head">${K.backBtn()}<h1>${esc(s.displayName)}</h1></div><section class="card"><p>${esc(s.city || '')} ${stars(s.rating)}</p><small class="muted">${esc(t('results', count))}${s.freeShipAbove != null ? ' · ' + esc(t('delivery')) + ' 0 > ' + rs(s.freeShipAbove) : ''}</small></section>
      <div class="mk-grid">${listings.map(card).join('') || `<p class="card">${esc(t('noneHere'))}</p>`}</div>`);
  }

  async function renderWishlist() {
    if (!(await K.guard(null, '#/market/wishlist'))) return;
    const r = await K.api('/api/market/wishlist');
    if (!r.ok) return failed(t('wishlist'), r, renderWishlist);
    K.page(`<div class="page-head">${K.backBtn()}<h1>${esc(t('wishlist'))}</h1></div><div class="mk-grid">${r.data.items.map(card).join('') || `<p class="card">${esc(t('wishEmpty'))}</p>`}</div>`);
  }

  async function renderCart() {
    if (!(await K.guard(null, '#/market/cart'))) return;
    const r = await K.api('/api/market/cart');
    if (!r.ok) return failed(t('cart'), r, renderCart);
    const c = r.data;
    const root = K.page(`<div class="page-head">${K.backBtn()}<h1>${esc(t('cart'))}</h1></div>
      ${c.lines.length ? `<div class="mk-lines">${c.lines.map((x) => `<div class="card mk-line">${img(x.image, x.title, 'mk-thumb')}<div class="mk-line-b"><a href="#/market/p/${esc(x.listingId)}"><b>${esc(x.title || x.listingId)}</b></a><small class="muted">${esc(x.seller || '')}</small>
        ${x.available ? `<span>${rs(x.price)} × <select data-qty="${esc(x.listingId)}" aria-label="${esc(t('items'))}">${Array.from({ length: Math.max(x.qty, Math.min(10, x.stock || x.qty)) }, (_, i) => `<option${i + 1 === x.qty ? ' selected' : ''}>${i + 1}</option>`).join('')}</select> = <b>${rs(x.price * x.qty)}</b></span>` : `<span class="warn-line">${esc(x.problem === 'low_stock' ? t('lowStock', x.stock) : t('unavailable'))}</span>`}
        <button class="btn small ghost" data-rm="${esc(x.listingId)}" type="button">${esc(t('remove'))}</button></div></div>`).join('')}</div>
        <section class="card mk-sum"><span>${esc(t('items'))}</span><b>${rs(c.itemsTotal)}</b></section>
        <button class="btn big" id="mkGo" type="button"${c.lines.some((x) => !x.available) ? ' disabled' : ''}>${esc(t('checkout'))}</button>` : `<p class="card">${esc(t('cartEmpty'))}</p><a class="btn big" href="#/market">${esc(t('goShop'))}</a>`}`);
    $$('[data-qty]', root).forEach((s) => { s.onchange = async () => { const x = await K.api('/api/market/cart', { listingId: s.dataset.qty, qty: Number(s.value) }); if (!x.ok) K.toast(err(x)); renderCart(); }; });
    $$('[data-rm]', root).forEach((b) => { b.onclick = async () => { await K.api('/api/market/cart', { listingId: b.dataset.rm, qty: 0 }); renderCart(); }; });
    const go = $('#mkGo', root); if (go) go.onclick = () => { location.hash = '#/market/checkout'; };
  }

  const STATES = () => Object.values((A.S.cfg && A.S.cfg.gstStates) || {}).length ? Object.values(A.S.cfg.gstStates) : ['Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
  const addrFields = (a, prefix, withGstin) => `<div class="mk-form">
    <label class="field">${esc(t('name'))}<input name="${prefix}name" autocomplete="name" value="${esc(a.name || '')}" required></label>
    <label class="field">${esc(t('phone'))}<input name="${prefix}phone" inputmode="tel" autocomplete="tel-national" value="${esc(a.phone || '')}" required></label>
    <label class="field">${esc(t('line1'))}<input name="${prefix}line1" autocomplete="address-line1" value="${esc(a.line1 || '')}" required></label>
    <label class="field">${esc(t('line2'))}<input name="${prefix}line2" autocomplete="address-line2" value="${esc(a.line2 || '')}"></label>
    <div class="mk-frow"><label class="field">${esc(t('city'))}<input name="${prefix}city" autocomplete="address-level2" value="${esc(a.city || '')}" required></label><label class="field">${esc(t('pin'))}<input name="${prefix}pin" inputmode="numeric" maxlength="6" autocomplete="postal-code" value="${esc(a.pin || '')}" required></label></div>
    <label class="field">${esc(t('state'))}<select name="${prefix}state" required><option value="">—</option>${STATES().map((s) => `<option${s === a.state ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
    ${withGstin ? `<label class="field">${esc(t('gstin'))}<input name="${prefix}gstin" autocapitalize="characters" maxlength="15" value="${esc(a.gstin || '')}"></label>` : ''}</div>`;
  const formAddr = (form, prefix) => { const g = (k) => (form.elements[prefix + k] ? form.elements[prefix + k].value.trim() : ''); return { name: g('name'), phone: g('phone'), line1: g('line1'), line2: g('line2'), city: g('city'), pin: g('pin'), state: g('state'), gstin: g('gstin') }; };

  async function renderCheckout(state) {
    const u = await K.guard(null, '#/market/checkout');
    if (!u) return;
    const ar = await K.api('/api/market/addresses');
    if (!ar.ok) return failed(t('checkout'), ar, () => renderCheckout(state));
    const list = ar.data.items;
    const st = state || { addressId: list.length ? list[list.length - 1].id : null, payMethod: 'online' };
    const root = K.page(`<div class="page-head">${K.backBtn()}<h1>${esc(t('checkout'))}</h1></div>
      <section class="card"><h2>${esc(t('address'))}</h2>${list.map((a) => `<label class="mk-radio"><input type="radio" name="addr" value="${esc(a.id)}"${a.id === st.addressId ? ' checked' : ''}><span><b>${esc(a.name)}</b> · ${esc(a.phone)}<br><small>${esc([a.line1, a.line2, a.city, a.state, a.pin].filter(Boolean).join(', '))}${a.gstin ? ' · GSTIN ' + esc(a.gstin) : ''}</small></span></label>`).join('')}
        <details${list.length ? '' : ' open'}><summary>${ic('plus', 16)} ${esc(t('addAddress'))}</summary><form id="mkAddr">${addrFields({ name: u.name, phone: u.phone }, 'a_', true)}<p class="field-err" id="aErr" hidden></p><button class="btn" type="submit">${esc(t('save'))}</button></form></details></section>
      <div id="mkQuote"></div>`);
    $('#mkAddr', root).onsubmit = async (e) => {
      e.preventDefault();
      const x = await busy(e.submitter, () => K.api('/api/market/addresses', formAddr(e.currentTarget, 'a_')));
      if (!x.ok) { const er = $('#aErr', root); er.hidden = false; er.textContent = err(x); return; }
      renderCheckout({ ...st, addressId: x.data.address.id });
    };
    $$('[name="addr"]', root).forEach((r) => { r.onchange = () => renderCheckout({ ...st, addressId: r.value }); });
    if (!st.addressId) return;
    const box = $('#mkQuote', root);
    box.innerHTML = '<div class="card"><div class="skel"></div></div>';
    const q = await K.api('/api/market/quote', { addressId: st.addressId, payMethod: st.payMethod });
    if (!root.isConnected) return;
    if (!q.ok) {
      box.innerHTML = `<p class="card warn-line">${esc(err(q))}</p>${q.data && q.data.error === 'cart_changed' ? `<a class="btn" href="#/market/cart">${esc(t('cart'))}</a>` : ''}`;
      return;
    }
    const d = q.data;
    const pm = d.payMethod;
    box.innerHTML = `${d.orders.map((o) => `<section class="card"><small class="muted">${esc(t('soldBy'))} <b>${esc(o.seller.displayName)}</b>${o.etdDays ? ' · ' + esc(t('etd', o.etdDays)) : ''}</small>
        ${o.items.map((i) => `<div class="mk-qline"><span>${esc(i.title)} × ${i.qty}</span><b>${rs(i.price * i.qty)}</b></div>`).join('')}
        <div class="mk-qline"><span>${esc(t('delivery'))}</span><b>${o.shippingFee ? rs(o.shippingFee) : '₹0'}</b></div><small class="muted">${esc(t('gstIn', o.gst))}</small></section>`).join('')}
      ${d.orders.length > 1 ? `<p class="muted small">${esc(t('perSeller'))}</p>` : ''}
      <section class="card"><h2>${esc(t('payBy'))}</h2>
        ${d.onlinePay ? `<label class="mk-radio"><input type="radio" name="pm" value="online"${pm === 'online' ? ' checked' : ''}><span>${esc(t('payOnline'))}</span></label>` : ''}
        <label class="mk-radio"><input type="radio" name="pm" value="cod"${pm === 'cod' ? ' checked' : ''}${d.cod ? '' : ' disabled'}><span>${esc(t('payCod'))}${d.cod ? '' : ` <small class="muted">${esc(t('codNo', (META && META.cod && META.cod.max) || ''))}</small>`}</span></label>
        <div class="mk-qline mk-total"><span>${esc(t('total'))}</span><b>${rs(d.total)}</b></div></section>
      <p class="muted small"><a href="market-policies.html#returns" target="_blank" rel="noopener">${esc(t('policies'))}</a></p>
      <button class="btn big" id="mkPlace" type="button"${pm === 'cod' && !d.cod ? ' disabled' : ''}>${esc(t('placeOrder', rs(d.total)))}</button>`;
    $$('[name="pm"]', box).forEach((r) => { r.onchange = () => renderCheckout({ ...st, payMethod: r.value }); });
    const idemKey = st.idemKey || (st.idemKey = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10)); // a retry of this tap is the same order
    $('#mkPlace', box).onclick = (e) => busy(e.currentTarget, async () => {
      const x = await K.api('/api/market/checkout', { addressId: st.addressId, payMethod: pm, expectTotal: d.total, idemKey });
      if (!x.ok) { K.toast(err(x)); if (x.data && ['total_changed', 'cart_changed'].includes(x.data.error)) renderCheckout(st); return; }
      if (x.data.payMethod === 'cod') { K.toast(t('thanks')); location.hash = '#/market/orders'; return; }
      payRazorpay(x.data.razorpay, () => { location.hash = '#/market/orders'; });
    });
  }

  async function payRazorpay(o, after) {
    if (!(await K.loadRazorpay())) { K.toast(K.tt('payLoadFail')); after(); return; }
    const rz = new window.Razorpay({ key: o.keyId, amount: o.amount, currency: o.currency, order_id: o.orderId, name: o.name, description: o.description, prefill: o.prefill, theme: { color: '#0f5a3e' },
      handler: async (resp) => { const v = await K.api('/api/payments/razorpay/verify', resp); K.toast(v.ok ? t('paidOk') : err(v)); after(); },
      modal: { ondismiss: () => { K.toast(t('payFail')); after(); } } });
    rz.on('payment.failed', () => K.toast(t('payFail')));
    rz.open();
  }

  const orderRow = (o, href) => `<a class="card mk-orow" href="${href}"><div><b>${esc(o.id)}</b> ${badge(o.status, 'status')}<br><small class="muted">${esc(when(o.createdAt))} · ${o.items.map((i) => esc(i.title)).join(', ').slice(0, 90)}</small></div><b>${rs(o.total)}</b></a>`;
  async function renderOrders() {
    if (!(await K.guard(null, '#/market/orders'))) return;
    const r = await K.api('/api/market/orders/mine');
    if (!r.ok) return failed(t('orders'), r, renderOrders);
    K.page(`<div class="page-head">${K.backBtn()}<h1>${esc(t('orders'))}</h1><a class="btn small ghost" href="#/market">${esc(t('shop'))}</a></div>${r.data.items.map((o) => orderRow(o, '#/market/order/' + o.id)).join('') || `<p class="card">${esc(t('noOrders'))}</p>`}`);
  }

  const timeline = (o) => `<ol class="mk-tl">${(o.timeline || []).map((x) => `<li><b>${esc((t('status') || {})[x.s] || x.s)}</b> <small class="muted">${esc(when(x.at))}</small></li>`).join('')}</ol>`;
  async function renderOrder(id) {
    if (!(await K.guard(null, '#/market/order/' + id))) return;
    const r = await K.api('/api/market/orders/' + encodeURIComponent(id));
    if (!r.ok) return failed(t('order'), r, () => renderOrder(id));
    const o = r.data.order;
    const root = K.page(`<div class="page-head">${K.backBtn()}<h1>${esc(t('order'))} ${esc(o.id)}</h1></div>
      <section class="card"><p>${badge(o.status, 'status')} ${o.awb ? `<small>${esc(t('track'))}: ${esc(o.courier || '')} <b>${esc(o.awb)}</b></small>` : ''}</p>
        ${o.items.map((i) => `<div class="mk-qline"><a href="#/market/p/${esc(i.listingId)}">${esc(i.title)} × ${i.qty}</a><b>${rs(i.price * i.qty)}</b></div>`).join('')}
        <div class="mk-qline"><span>${esc(t('delivery'))}</span><b>${rs(o.shippingFee)}</b></div><div class="mk-qline mk-total"><span>${esc(t('total'))}</span><b>${rs(o.total)}</b></div>
        ${(o.refunds || []).map((x) => `<p class="${x.status === 'processed' ? 'ok-line' : 'warn-line'}">${esc(t('refunded', x.amount))} · ${esc(t('rfStatus')[x.status] || x.status)}</p>`).join('')}<small class="muted">${esc([o.address.name, o.address.line1, o.address.city, o.address.state, o.address.pin].join(', '))}</small></section>
      <div class="btn-row">
        ${o.status === 'pending_payment' ? `<button class="btn" id="oPay" type="button">${esc(t('payNow'))}</button>` : ''}
        ${['pending_payment', 'placed', 'accepted'].includes(o.status) ? `<button class="btn ghost" id="oCancel" type="button">${esc(t('cancel'))}</button>` : ''}
        ${o.invoiceNo ? `<a class="btn ghost" href="#/market/invoice/${esc(o.id)}">${esc(t('invoice'))}</a>` : ''}
        ${o.status === 'delivered' && !o.returnOpen ? `<button class="btn ghost" id="oReturn" type="button">${esc(t('returnReq'))}</button>` : ''}</div>
      ${o.status === 'delivered' ? `<section class="card"><h2>${esc(t('rate'))}</h2>${o.items.map((i) => `<form class="mk-rate" data-l="${esc(i.listingId)}"><b>${esc(i.title)}</b><div class="mk-starpick" role="radiogroup" aria-label="${esc(t('rate'))}">${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="s" value="${n}"><span>★</span><span class="sr-only">${n}</span></label>`).join('')}</div><input name="txt" class="mk-in" placeholder="${esc(t('rateText'))}" maxlength="1000"><button class="btn small" type="submit">${esc(t('send'))}</button></form>`).join('')}</section>` : ''}
      <div id="oReturns"></div>
      <section class="card">${timeline(o)}</section>`);
    K.api('/api/market/returns?order=' + encodeURIComponent(o.id)).then((rr) => {
      const box = $('#oReturns', root); if (!box || !rr.ok || !rr.data.items.length) return;
      box.innerHTML = rr.data.items.map((x) => `<section class="card"><h2>${esc(t('returnReq'))} · <span class="mk-badge mk-s-${esc(x.status)}">${esc(t('rStatus')[x.status] || x.status)}</span></h2>
        <p>${esc(t('reasons')[x.reason] || x.reason)} · ${x.lines.map((l) => esc(l.title) + ' × ' + l.qty).join(', ')} · ${rs(x.refund)}</p>
        ${x.status === 'approved' && x.pickup ? `<p class="ok-line">${esc(t('pickupBooked'))}: ${esc(x.pickup.courier || '')} <b>${esc(x.pickup.awb || '')}</b></p>` : ''}${x.why ? `<p class="warn-line">${esc(t('why'))}: ${esc(x.why)}</p>` : ''}</section>`).join('');
    });
    const pay = $('#oPay', root);
    if (pay) pay.onclick = () => busy(pay, async () => {
      const x = await K.api(`/api/market/groups/${o.groupId}/pay`, {});
      if (!x.ok) { K.toast(err(x)); return; }
      payRazorpay(x.data.razorpay, () => renderOrder(id));
    });
    const cancel = $('#oCancel', root);
    if (cancel) cancel.onclick = async () => { if (!(await confirmQ(t('cancelQ')))) return; const x = await busy(cancel, () => K.api(`/api/market/orders/${o.id}/cancel`, {})); if (!x.ok) K.toast(err(x)); renderOrder(id); };
    const ret = $('#oReturn', root);
    if (ret) ret.onclick = () => {
      const left = o.items.map((i) => ({ ...i, left: i.qty - ((o.returnedQty || {})[i.listingId] || 0) })).filter((i) => i.left > 0);
      ret.replaceWith(Object.assign(document.createElement('form'), { className: 'card mk-form', id: 'retForm', innerHTML: `${left.map((i) => `<label class="field row">${esc(i.title)} <select name="q_${esc(i.listingId)}" aria-label="${esc(t('items'))}">${Array.from({ length: i.left + 1 }, (_, n) => `<option${n === i.left ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`).join('')}<label class="field">${esc(t('reason'))}<select name="reason">${Object.entries(t('reasons')).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></label><label class="field">${esc(t('desc'))}<textarea name="note" maxlength="300"></textarea></label><button class="btn" type="submit">${esc(t('send'))}</button>` }));
      $('#retForm', root).onsubmit = async (e) => { e.preventDefault(); const f = e.currentTarget; const lines = left.map((i) => ({ listingId: i.listingId, qty: Number(f.elements['q_' + i.listingId].value) })).filter((l) => l.qty > 0); if (!lines.length) return; const x = await busy(e.submitter, () => K.api(`/api/market/orders/${o.id}/return`, { reason: f.elements.reason.value, note: f.elements.note.value, lines })); K.toast(x.ok ? t('thanks') : err(x)); if (x.ok) renderOrder(id); };
    };
    $$('.mk-rate', root).forEach((f) => { f.onsubmit = async (e) => { e.preventDefault(); const s = f.querySelector('input[name="s"]:checked'); if (!s) return; const x = await busy(e.submitter, () => K.api('/api/market/reviews', { orderId: o.id, listingId: f.dataset.l, stars: Number(s.value), text: f.elements.txt.value })); K.toast(x.ok ? t('thanks') : err(x)); if (x.ok || (x.data && x.data.error === 'already_reviewed')) f.remove(); }; });
  }

  async function renderInvoice(id) {
    if (!(await K.guard(null, '#/market/invoice/' + id))) return;
    const r = await K.api(`/api/market/orders/${encodeURIComponent(id)}/invoice`);
    if (!r.ok) return failed(t('invoice'), r, () => renderInvoice(id));
    const v = r.data.invoice; const a = v.seller.address || {};
    const root = K.page(`<div class="page-head no-print">${K.backBtn()}<h1>${esc(t('invoice'))}</h1><button class="btn small" id="invPrint" type="button">${esc(t('print'))}</button></div>
      <article class="card mk-invoice"><h2>${v.type === 'bill_of_supply' ? 'Bill of supply' : 'Tax invoice'}</h2><p><b>${esc(v.seller.name)}</b><br>${esc([a.line1, a.city, a.state, a.pin].filter(Boolean).join(', '))}<br>${v.seller.gstin ? 'GSTIN ' + esc(v.seller.gstin) : 'PAN ' + esc(v.seller.pan || '')}</p>
        <p>Invoice <b>${esc(v.no)}</b> · ${esc(when(v.date))} · Order ${esc(v.orderId)}<br>Place of supply: ${esc(v.placeOfSupply)}</p>
        <p>Bill / ship to: <b>${esc(v.buyer.name)}</b>, ${esc([v.buyer.line1, v.buyer.line2, v.buyer.city, v.buyer.state, v.buyer.pin].filter(Boolean).join(', '))}${v.buyer.gstin ? '<br>GSTIN ' + esc(v.buyer.gstin) : ''}</p>
        <div class="oc-scroll"><table class="mk-table"><thead><tr><th>Item</th><th>HSN</th><th>Qty</th><th>Rate</th><th>Taxable</th><th>GST</th><th>Total</th></tr></thead><tbody>
        ${v.lines.map((l) => `<tr><td>${esc(l.title)}</td><td>${esc(l.hsn)}</td><td>${l.qty}</td><td>${rs(l.rate)}</td><td>${l.taxable.toFixed(2)}</td><td>${l.gstRate}% · ${l.gst.toFixed(2)}</td><td>${rs(l.total)}</td></tr>`).join('')}
        ${v.shipping.amount ? `<tr><td>Delivery</td><td>996812</td><td>1</td><td>${rs(v.shipping.amount)}</td><td>${v.shipping.taxable.toFixed(2)}</td><td>${v.shipping.gstRate}% · ${v.shipping.gst.toFixed(2)}</td><td>${rs(v.shipping.amount)}</td></tr>` : ''}</tbody></table></div>
        <p>Taxable ₹${v.taxable.toFixed(2)} · ${v.interstate ? `IGST ₹${v.igst.toFixed(2)}` : `CGST ₹${v.cgst.toFixed(2)} · SGST ₹${v.sgst.toFixed(2)}`} · <b>Total ${rs(v.total)}</b></p><small class="muted">${esc(v.note)}</small></article>
      ${(v.creditNotes || []).map((n) => `<article class="card mk-invoice"><h2>Credit note</h2><p><b>${esc(n.no)}</b> · ${esc(when(n.at))} · against ${esc(n.against)}</p><p>Taxable ₹${n.taxable.toFixed(2)} · ${n.interstate ? `IGST ₹${n.gst.toFixed(2)}` : `CGST ₹${(n.gst / 2).toFixed(2)} · SGST ₹${(n.gst - Math.round(n.gst * 50) / 100).toFixed(2)}`} · <b>Total ${rs(n.amount)}</b></p></article>`).join('')}`);
    $('#invPrint', root).onclick = () => window.print();
  }

  // ================================================================ seller ====
  const SELL_NAV = [['#/sell', 'sellTitle'], ['#/sell/listings', 'listings'], ['#/sell/orders', 'orders2'], ['#/sell/returns', 'returns'], ['#/sell/payouts', 'payouts']];
  async function sellerCtx(here) {
    const u = await K.guard(null, here);
    if (!u) return null;
    const r = await K.api('/api/market/seller/profile');
    if (!r.ok) { failed(t('sellTitle'), r, () => window.dispatchEvent(new Event('hashchange'))); return null; }
    return { u, seller: r.data.seller, kycStatus: r.data.kycStatus };
  }

  async function renderSellHome() {
    const c = await sellerCtx('#/sell');
    if (!c) return;
    if (c.u.role !== 'shop' && !c.seller) {
      K.page(`<div class="page-head"><h1>${esc(t('sellTitle'))}</h1></div><section class="card"><p>${esc(t('shopsOnly'))}</p><a class="btn" href="#/partner">${esc(t('partnerSignup'))}</a></section>`);
      return;
    }
    const s = c.seller || {}; const p = s.pickup || {};
    const root = K.page(`<div class="page-head"><h1>${esc(t('sellTitle'))}</h1></div>${c.seller ? subNav(SELL_NAV, '#/sell') : ''}
      ${c.seller ? `<section class="card"><p>${badge(s.status, 'sStatus')} ${s.reason ? `<small class="muted">${esc(s.reason)}</small>` : ''}</p>${c.kycStatus !== 'verified' ? `<p class="warn-line">${esc(t('kycFirst'))} <a href="#/kyc">${esc(t('doKyc'))}</a></p>` : ''}</section>` : `<p class="lede">${esc(t('applySub'))}</p>${c.kycStatus !== 'verified' ? `<p class="warn-line card">${esc(t('kycFirst'))} · <a href="#/kyc">${esc(t('doKyc'))}</a></p>` : ''}`}
      <form class="card mk-form" id="sForm"><h2>${esc(c.seller ? t('edit') : t('apply'))}</h2>
        <label class="field">${esc(t('business'))}<input name="business" value="${esc(s.business || '')}" required maxlength="100"></label>
        <label class="field">${esc(t('displayName'))}<input name="displayName" value="${esc(s.displayName || '')}" maxlength="60"></label>
        <div class="mk-frow"><label class="field">GSTIN<input name="gstin" value="${esc(s.gstin || '')}" maxlength="15" autocapitalize="characters"></label><label class="field">${esc(t('pan'))}<input name="pan" value="${esc(s.pan || '')}" maxlength="10" autocapitalize="characters"></label></div>
        <div class="mk-frow"><label class="field">${esc(t('entityType'))}<select name="entityType"><option value="">—</option>${Object.entries(t('entities')).map(([k, n]) => `<option value="${k}"${k === s.entityType ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
          <label class="field">${esc(t('enrolmentId'))}<input name="enrolmentId" value="${esc(s.enrolmentId || '')}" maxlength="20" autocapitalize="characters"></label></div>
        <h3>${esc(t('pickup'))}</h3>${addrFields(p, 'p_', false)}
        <h3>${esc(t('payouts'))}</h3><label class="field">${esc(t('upi'))}<input name="upi" value="${esc(s.upi || '')}" maxlength="60"></label>
        <div class="mk-frow"><label class="field">${esc(t('bankName'))}<input name="bname" value="${esc((s.bank && s.bank.name) || '')}"></label><label class="field">${esc(t('bankAcct'))}<input name="bacct" inputmode="numeric" placeholder="${esc((s.bank && s.bank.account) || '')}"></label><label class="field">${esc(t('ifsc'))}<input name="bifsc" value="${esc((s.bank && s.bank.ifsc) || '')}" maxlength="11" autocapitalize="characters"></label></div>
        <div class="mk-frow"><label class="field">${esc(t('freeShip'))}<input name="freeShip" inputmode="numeric" value="${esc(s.freeShipAbove ?? '')}"></label><label class="field">${esc(t('returnDays'))}<input name="returnDays" inputmode="numeric" value="${esc(s.returnDays ?? 7)}"></label></div>
        <label class="field row"><input type="checkbox" name="terms"${s.status ? ' checked' : ''}> <span>${esc(t('terms'))} <a href="market-policies.html#terms" target="_blank" rel="noopener">${esc(t('readTerms'))}</a></span></label>
        <p class="field-err" id="sErr" hidden></p><button class="btn big" type="submit">${esc(t('save'))}</button></form>`);
    $('#sForm', root).onsubmit = async (e) => {
      e.preventDefault();
      const f = e.currentTarget; const g = (k) => f.elements[k].value.trim();
      const body = { business: g('business'), displayName: g('displayName'), gstin: g('gstin'), pan: g('pan'), entityType: g('entityType'), enrolmentId: g('enrolmentId'), pickup: formAddr(f, 'p_'), upi: g('upi'),
        bank: g('bacct') ? { name: g('bname'), account: g('bacct'), ifsc: g('bifsc') } : undefined, freeShipAbove: g('freeShip') === '' ? null : Number(g('freeShip')), returnDays: Number(g('returnDays')), acceptTerms: f.elements.terms.checked };
      const x = await busy(e.submitter, () => K.api('/api/market/seller/profile', body));
      if (!x.ok) { const er = $('#sErr', root); er.hidden = false; er.textContent = err(x); er.scrollIntoView({ block: 'center' }); return; }
      K.toast(t('saved2')); renderSellHome();
    };
  }

  async function renderListings() {
    const c = await sellerCtx('#/sell/listings');
    if (!c) return;
    if (!c.seller) { location.hash = '#/sell'; return; }
    await meta();
    const r = await K.api('/api/market/seller/listings');
    if (!r.ok) return failed(t('listings'), r, renderListings);
    const items = r.data.items.filter((l) => l.status !== 'deleted');
    const root = K.page(`<div class="page-head"><h1>${esc(t('listings'))}</h1><a class="btn small" href="#/sell/new">${ic('plus', 16)} ${esc(t('newListing'))}</a></div>${subNav(SELL_NAV, '#/sell/listings')}
      <details class="card"><summary>${ic('box', 16)} ${esc(t('bulk'))}</summary><p class="muted small">${esc(t('bulkHint'))}</p>
        <div class="btn-row"><a class="btn small ghost" id="lTpl" download="gaadimitra-listings.csv" href="#">${esc(t('bulkTpl'))}</a><label class="btn small mk-file">${esc(t('bulkUp'))}<input type="file" accept=".csv,text/csv" id="lCsv" hidden></label></div><div id="lBulkOut"></div></details>
      ${items.map((l) => `<div class="card mk-line">${img(l.image, l.title, 'mk-thumb')}<div class="mk-line-b"><b>${esc(l.title)}</b> ${badge(l.status, 'lStatus')}${l.reason ? `<small class="warn-line">${esc(t('why'))}: ${esc(l.reason)}</small>` : ''}
        <small class="muted">${rs(l.price)} · ${esc(t('stock'))} ${l.stock} · ${esc(catName(l.category))}</small>
        <form class="mk-quick" data-q="${esc(l.id)}"><label>${esc(t('price'))}<input name="price" inputmode="numeric" value="${l.price}"></label><label>${esc(t('mrpL'))}<input name="mrp" inputmode="numeric" value="${l.mrp}"></label><label>${esc(t('stock'))}<input name="stock" inputmode="numeric" value="${l.stock}"></label><button class="btn small" type="submit">${esc(t('save'))}</button></form>
        <div class="btn-row"><a class="btn small ghost" href="#/sell/edit/${esc(l.id)}">${esc(t('edit'))}</a>${l.status === 'live' ? `<button class="btn small ghost" data-act="pause" data-id="${esc(l.id)}" type="button">${esc(t('pause'))}</button>` : ''}${l.status === 'paused' ? `<button class="btn small ghost" data-act="resume" data-id="${esc(l.id)}" type="button">${esc(t('resume'))}</button>` : ''}${['draft', 'rejected'].includes(l.status) && c.seller.status === 'approved' ? `<button class="btn small" data-act="submit" data-id="${esc(l.id)}" type="button">${esc(t('submitReview'))}</button>` : ''}<button class="btn small ghost" data-act="delete" data-id="${esc(l.id)}" type="button">${esc(t('del'))}</button></div></div></div>`).join('') || `<p class="card">${esc(t('noneHere'))}</p>`}`);
    $$('[data-act]', root).forEach((b) => { b.onclick = async () => { if (b.dataset.act === 'delete' && !(await confirmQ(t('del')))) return; const x = await busy(b, () => K.api('/api/market/seller/listings/' + b.dataset.id, { action: b.dataset.act })); if (!x.ok) K.toast(err(x)); renderListings(); }; });
    $$('[data-q]', root).forEach((f) => { f.onsubmit = async (e) => { e.preventDefault(); const n = (k) => Number(f.elements[k].value); const x = await busy(e.submitter, () => K.api('/api/market/seller/listings/' + f.dataset.q, { price: n('price'), mrp: n('mrp'), stock: n('stock') })); K.toast(x.ok ? t('saved2') : err(x)); if (x.ok) renderListings(); }; });
    const tpl = ['sku,title,brand,partNo,oemNumbers,category,sub,partType,condition,price,mrp,gstRate,hsn,stock,weightKg,universal,fitment,attr.axle,manufacturer,manufacturerAddress,netQty,mfgDate,unitPrice,consumerCare,bisLicence,hazmat,origin,warrantyMonths,description',
      'PAD-SW-F,"Front brake pads, Maruti Swift",Bosch,F002H23,55810M68K00,brakes,pads,aftermarket,new,1180,1520,18,8708,20,1.1,no,"car|Maruti Suzuki|Swift|2011|2024|petrol|VXi;car|Maruti Suzuki|Dzire|2012|2024",front,Bosch Ltd,"Hosur Road, Bengaluru 560030",1 set (4 pads),2026-09,1800-123-4567,,none,India,6,Ceramic pads'].join('\n').replace('1 set (4 pads),2026-09,', '1 set (4 pads),2026-09,,');
    $('#lTpl', root).href = URL.createObjectURL(new Blob([tpl], { type: 'text/csv' }));
    $('#lCsv', root).onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      if (file.size > 900 * 1024) { K.toast(t('bulkBig')); return; }
      const x = await K.api('/api/market/seller/listings/bulk', { csv: await file.text() });
      const out = $('#lBulkOut', root);
      if (!x.ok) { out.innerHTML = `<p class="field-err">${esc(err(x))}</p>`; return; }
      const d = x.data;
      out.innerHTML = `<p class="ok-line">${esc(t('bulkDone', d.created, d.updated, d.failed))}</p>${d.report.filter((r2) => !r2.ok).map((r2) => `<p class="warn-line">${esc(t('row'))} ${r2.row}${r2.sku ? ' (' + esc(r2.sku) + ')' : ''}: ${esc(err({ data: { error: r2.error } }))}${r2.missing ? ' — ' + esc(r2.missing.join(', ')) : ''}</p>`).join('')}`;
      e.target.value = '';
      if ((d.created || d.updated) && !d.failed) setTimeout(renderListings, 2500);
      else if (d.created || d.updated) out.insertAdjacentHTML('beforeend', `<button class="btn small ghost" id="lReload" type="button">${esc(t('refreshList'))}</button>`), $('#lReload', root).onclick = renderListings; // errors stay on screen
    };
  }

  // photos are shrunk on the phone (longest side 1280 px, JPEG) before upload
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file); const im = new Image();
      im.onload = () => {
        const k = Math.min(1, 1280 / Math.max(im.width, im.height));
        const cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
        resolve(cv.toDataURL('image/jpeg', 0.82));
      };
      im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
      im.src = url;
    });
  }

  async function renderEditor(id) {
    const c = await sellerCtx(id ? '#/sell/edit/' + id : '#/sell/new');
    if (!c) return;
    if (!c.seller) { location.hash = '#/sell'; return; }
    await meta();
    let l = { category: 'accessories', gstRate: 18, condition: 'new', universal: false, fitment: [], images: [], imageIds: [], highlights: [], specs: {}, dims: {}, returnable: true, stock: 1, weightKg: 0.5 };
    if (id) { const r = await K.api('/api/market/listings/' + encodeURIComponent(id)); if (!r.ok) return failed(t('edit'), r, () => renderEditor(id)); l = r.data.listing; }
    const images = (l.imageIds || []).map((x) => ({ id: x, url: '/api/market/media/' + x }));
    let fit = (l.fitment || []).map((f) => ({ ...f }));
    const catOpts = META.categories.map((x) => `<option value="${x.id}"${x.id === l.category ? ' selected' : ''}>${esc(pickL(x))}</option>`).join('');
    const root = K.page(`<div class="page-head">${K.backBtn()}<h1>${esc(id ? t('edit') : t('newListing'))}</h1></div>
      <form class="card mk-form" id="lForm">
        <label class="field">${esc(t('title'))}<input name="title" value="${esc(l.title || '')}" maxlength="140" required></label>
        <div class="mk-frow"><label class="field">${esc(t('brand'))}<input name="brand" value="${esc(l.brand || '')}" required></label><label class="field">${esc(t('partNo'))}<input name="partNo" value="${esc(l.partNo || '')}"></label><label class="field">${esc(t('sku'))}<input name="sku" value="${esc(l.sku || '')}"></label></div>
        <div class="mk-frow"><label class="field">${esc(t('category'))}<select name="category">${catOpts}</select></label><label class="field">${esc(t('sub'))}<select name="sub"></select></label><label class="field">${esc(t('condition'))}<select name="condition">${Object.entries(t('conds')).map(([k, n]) => `<option value="${k}"${k === l.condition ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>
        <div class="mk-frow"><label class="field">${esc(t('sellPrice'))}<input name="price" inputmode="numeric" value="${esc(l.price || '')}" required></label><label class="field">${esc(t('mrpL'))}<input name="mrp" inputmode="numeric" value="${esc(l.mrp || '')}"></label>${id ? '' : `<label class="field">${esc(t('stock'))}<input name="stock" inputmode="numeric" value="${esc(l.stock ?? 1)}"></label>`}</div>
        <div class="mk-frow"><label class="field">${esc(t('gstRate'))}<select name="gstRate">${META.gstRates.map((g) => `<option${g === l.gstRate ? ' selected' : ''}>${g}</option>`).join('')}</select></label><label class="field">${esc(t('hsn'))}<input name="hsn" inputmode="numeric" value="${esc(l.hsn || '')}" maxlength="8"></label><label class="field">${esc(t('warrantyL'))}<input name="warranty" inputmode="numeric" value="${esc(l.warrantyMonths || 0)}"></label></div>
        <div class="mk-frow"><label class="field">${esc(t('weight'))}<input name="weight" inputmode="decimal" value="${esc(l.weightKg || 0.5)}"></label><label class="field">${esc(t('dims'))}<span class="mk-dims"><input name="dl" inputmode="numeric" value="${esc((l.dims && l.dims.l) || 20)}" aria-label="L"><input name="db" inputmode="numeric" value="${esc((l.dims && l.dims.b) || 15)}" aria-label="W"><input name="dh" inputmode="numeric" value="${esc((l.dims && l.dims.h) || 10)}" aria-label="H"></span></label></div>
        <label class="field">${esc(t('desc'))}<textarea name="description" maxlength="4000">${esc(l.description || '')}</textarea></label>
        <label class="field">${esc(t('highlights'))}<textarea name="highlights">${esc((l.highlights || []).join('\n'))}</textarea></label>
        <label class="field">${esc(t('specsL'))}<textarea name="specs">${esc(Object.entries(l.specs || {}).map(([k, v]) => k + ': ' + v).join('\n'))}</textarea></label>
        <h3>${esc(t('partIdentity'))}</h3>
        <div class="mk-frow"><label class="field">${esc(t('ptype'))}<select name="partType">${META.partTypes.map((x) => `<option value="${x}"${x === (l.partType || 'aftermarket') ? ' selected' : ''}>${esc(t('ptypes')[x] || x)}</option>`).join('')}</select></label>
          <label class="field">${esc(t('oemNos'))}<input name="oemNumbers" placeholder="55810M68K00, 55810-77R00" value="${esc((l.oemNumbers || []).join(', '))}"></label></div>
        <label class="field">${esc(t('crossRefs'))}<textarea name="crossRefs" placeholder="TVS Girling: TG-1180">${esc((l.crossRefs || []).map((x) => x.brand + ': ' + x.partNo).join('\n'))}</textarea></label>
        <fieldset class="mk-pos"><legend>${esc(t('position'))}</legend>${META.positions.map((x) => `<label><input type="checkbox" name="pos" value="${x}"${(l.positions || []).includes(x) ? ' checked' : ''}> ${esc(t('posNames')[x] || x)}</label>`).join('')}</fieldset>
        <label class="field">${esc(t('conditionNote'))}<input name="conditionNote" maxlength="300" placeholder="${esc(t('conditionNoteHint'))}" value="${esc(l.conditionNote || '')}"></label>
        <h3>${esc(t('attributes'))}</h3><div class="mk-frow" id="lAttrs"></div>
        <h3>${esc(t('declarations'))}</h3><p class="muted small">${esc(t('declHint'))}</p>
        <div class="mk-frow"><label class="field">${esc(t('dMaker'))}<input name="mfgName" value="${esc(((l.compliance || {}).manufacturer || {}).name || '')}"></label><label class="field">${esc(t('address'))}<input name="mfgAddr" value="${esc(((l.compliance || {}).manufacturer || {}).address || '')}"></label></div>
        <div class="mk-frow"><label class="field">${esc(t('dImporter'))}<input name="impName" value="${esc(((l.compliance || {}).importer || {}).name || '')}"></label><label class="field">${esc(t('address'))}<input name="impAddr" value="${esc(((l.compliance || {}).importer || {}).address || '')}"></label></div>
        <div class="mk-frow"><label class="field">${esc(t('dNet'))}<input name="netQty" placeholder="1 set (4 pads) / 3.5 L / 1 N" value="${esc((l.compliance || {}).netQty || '')}"></label><label class="field">${esc(t('dMfg'))}<input name="mfgDate" type="month" value="${esc((l.compliance || {}).mfgDate || '')}"></label><label class="field">${esc(t('dUnit'))}<input name="unitPrice" placeholder="₹457 per litre" value="${esc((l.compliance || {}).unitPrice || '')}"></label></div>
        <div class="mk-frow"><label class="field">${esc(t('dCare'))}<input name="consumerCare" placeholder="1800-…, care@…" value="${esc((l.compliance || {}).consumerCare || '')}"></label><label class="field">${esc(t('dBis'))} <small class="muted" id="lBisNote"></small><input name="bisLicence" placeholder="CM/L-1234567" value="${esc((l.compliance || {}).bisLicence || '')}"></label></div>
        <div class="mk-frow"><label class="field">${esc(t('hazmat'))}<select name="hazmat">${META.hazmat.map((x) => `<option value="${x}"${x === ((l.compliance || {}).hazmat || 'none') ? ' selected' : ''}>${esc(t('hazNames')[x] || x)}</option>`).join('')}</select></label>
          <label class="field">${esc(t('origin'))} *<input name="origin" value="${esc(l.origin || '')}" placeholder="India" maxlength="40" required></label></div>
        <div id="lAuth"><label class="field row"><input type="checkbox" name="brandAuth"${(l.compliance || {}).brandAuth ? ' checked' : ''}> <span>${esc(t('brandAuth'))}</span></label>
          <label class="btn small ghost mk-file">${ic('camera', 16)} ${esc(t('brandAuthDoc'))}<input type="file" accept="image/*" id="lAuthFile" hidden></label> <small class="muted" id="lAuthDoc">${(l.compliance || {}).brandAuthDoc ? esc(t('uploaded')) : ''}</small></div>
        <label class="field row"><input type="checkbox" name="returnable"${l.returnable !== false ? ' checked' : ''}> ${esc(t('returnableL'))}</label>
        <h3>${esc(t('photos'))}</h3><div class="mk-photos" id="lPhotos"></div><label class="btn small ghost mk-file">${ic('camera', 16)} ${esc(t('addPhoto'))}<input type="file" accept="image/*" multiple id="lFile" hidden></label>
        <h3>${esc(t('fitList'))}</h3><label class="field row"><input type="checkbox" name="universal"${l.universal ? ' checked' : ''}> ${esc(t('fitUniversal'))}</label>
        <div id="lFit"></div><button class="btn small ghost" type="button" id="lAddFit">${ic('plus', 16)} ${esc(t('addFit'))}</button>
        <p class="field-err" id="lErr" hidden></p>
        <div class="btn-row"><button class="btn" type="submit" data-submit="1">${esc(t('submitReview'))}</button>${id ? '' : `<button class="btn ghost" type="submit" data-submit="0">${esc(t('saveDraft'))}</button>`}</div></form>`);
    const f = $('#lForm', root);
    const subs = () => { const cat = META.categories.find((x) => x.id === f.elements.category.value); f.elements.sub.innerHTML = `<option value="">—</option>${(cat ? cat.sub : []).map((s) => `<option value="${s.id}"${s.id === l.sub ? ' selected' : ''}>${esc(pickL(s))}</option>`).join('')}`; };
    f.elements.category.onchange = subs; subs();
    const drawPhotos = () => { $('#lPhotos', root).innerHTML = images.map((x, i) => `<span class="mk-ph"><img src="${esc(x.url)}" alt=""><button type="button" data-rmimg="${i}" aria-label="${esc(t('remove'))}">${ic('close', 14)}</button></span>`).join(''); $$('[data-rmimg]', root).forEach((b) => { b.onclick = () => { images.splice(Number(b.dataset.rmimg), 1); drawPhotos(); }; }); };
    drawPhotos();
    $('#lFile', root).onchange = async (e) => {
      for (const file of [...e.target.files].slice(0, 8 - images.length)) {
        try { const x = await K.api('/api/market/seller/media', { dataUrl: await shrink(file) }); if (x.ok) images.push(x.data); else K.toast(err(x)); } catch (er) { K.toast(err({ data: { error: 'bad_image' } })); }
        drawPhotos();
      }
      e.target.value = '';
    };
    let authDoc = (l.compliance || {}).brandAuthDoc || null;
    const drawAttrs = () => {
      const sub = f.elements.sub.value; const have = l.attrs || {};
      $('#lAttrs', root).innerHTML = (META.attrs[sub] || []).map((a) => `<label class="field">${esc(a.en)}${a.key ? ' *' : ''}${a.type === 'enum'
        ? `<select data-attr="${a.id}"><option value="">—</option>${a.values.map((x) => `<option${String(have[a.id]) === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>`
        : `<input data-attr="${a.id}" ${a.type === 'num' ? 'inputmode="decimal"' : ''} value="${esc(have[a.id] ?? '')}">`}</label>`).join('') || `<p class="muted small">${esc(t('noAttrs'))}</p>`;
      $('#lBisNote', root).textContent = META.bisRequired[sub] ? '(' + t('required') + ': ' + META.bisRequired[sub] + ')' : '';
    };
    f.elements.sub.addEventListener('change', drawAttrs); f.elements.category.addEventListener('change', () => setTimeout(drawAttrs));
    drawAttrs();
    const authSync = () => { $('#lAuth', root).hidden = !['genuine', 'oem'].includes(f.elements.partType.value); };
    f.elements.partType.onchange = authSync; authSync();
    $('#lAuthFile', root).onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try { const x = await K.api('/api/market/seller/media', { dataUrl: await shrink(file), purpose: 'document' }); if (x.ok) { authDoc = x.data.id; $('#lAuthDoc', root).textContent = t('uploaded'); } else K.toast(err(x)); } catch (er) { K.toast(err({ data: { error: 'bad_image' } })); }
    };
    const drawFit = () => {
      $('#lFit', root).innerHTML = fit.map((x, i) => `<div class="mk-fitrow" data-i="${i}"><select data-k="type">${META.vehicleTypes.map((v) => `<option value="${v.id}"${v.id === x.type ? ' selected' : ''}>${esc(pickL(v))}</option>`).join('')}</select>
        <select data-k="make"><option value="">${esc(t('make'))}: —</option>${(META.makes[x.type] || []).map((m) => `<option${m === x.make ? ' selected' : ''}>${esc(m)}</option>`).join('')}</select><select data-k="model"><option value="">${esc(t('model'))}: —</option></select>
        <input data-k="yearFrom" inputmode="numeric" maxlength="4" placeholder="${esc(t('yFrom'))}" value="${esc(x.yearFrom || '')}"><input data-k="yearTo" inputmode="numeric" maxlength="4" placeholder="${esc(t('yTo'))}" value="${esc(x.yearTo || '')}">
        <select data-k="fuel"><option value="">${esc(t('fuel'))}: ${esc(t('any'))}</option>${META.fuels.map((fu) => `<option value="${fu}"${fu === x.fuel ? ' selected' : ''}>${esc(t('fuels')[fu] || fu)}</option>`).join('')}</select>
        <input data-k="variant" maxlength="40" placeholder="${esc(t('variant'))}" value="${esc(x.variant || '')}"><input data-k="engine" maxlength="40" placeholder="${esc(t('engine'))}" value="${esc(x.engine || '')}"><button type="button" class="btn small ghost" data-rmfit="${i}" aria-label="${esc(t('remove'))}">${ic('close', 14)}</button></div>`).join('');
      $$('.mk-fitrow', root).forEach(async (row) => {
        const x = fit[Number(row.dataset.i)];
        const ms = row.querySelector('[data-k="model"]');
        if (x.make) { const r = await K.api(`/api/market/vehicles?type=${encodeURIComponent(x.type)}&make=${encodeURIComponent(x.make)}`); if (r.ok) ms.insertAdjacentHTML('beforeend', r.data.models.map((m) => `<option${m === x.model ? ' selected' : ''}>${esc(m)}</option>`).join('')); }
        $$('[data-k]', row).forEach((inp) => { inp.onchange = () => { const k = inp.dataset.k; x[k] = /year/.test(k) ? (Number(inp.value) || null) : (inp.value || null); if (k === 'type') { x.make = null; x.model = null; drawFit(); } if (k === 'make') { x.model = null; drawFit(); } }; });
      });
      $$('[data-rmfit]', root).forEach((b) => { b.onclick = () => { fit.splice(Number(b.dataset.rmfit), 1); drawFit(); }; });
    };
    drawFit();
    $('#lAddFit', root).onclick = () => { const v = myV.get(); fit.push({ type: (v && v.type) || 'car', make: null, model: null, yearFrom: null, yearTo: null }); drawFit(); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const g = (k) => f.elements[k].value.trim(); const n = (k) => Number(g(k)) || 0;
      const specs = {}; g('specs').split('\n').forEach((line) => { const i = line.indexOf(':'); if (i > 0) specs[line.slice(0, i).trim()] = line.slice(i + 1).trim(); });
      const body = { title: g('title'), brand: g('brand'), partNo: g('partNo'), sku: g('sku'), category: g('category'), sub: g('sub') || null, condition: g('condition'), price: n('price'), mrp: g('mrp') ? n('mrp') : n('price'), stock: n('stock'), gstRate: n('gstRate'),
        hsn: g('hsn') || undefined, warrantyMonths: n('warranty'), weightKg: Number(g('weight')) || 0.5, dims: { l: n('dl'), b: n('db'), h: n('dh') }, description: g('description'), highlights: g('highlights').split('\n').map((x) => x.trim()).filter(Boolean), specs,
        returnable: f.elements.returnable.checked, origin: g('origin'), universal: f.elements.universal.checked, fitment: fit, images: images.map((x) => x.id), submit: e.submitter && e.submitter.dataset.submit === '1',
        partType: g('partType'), oemNumbers: g('oemNumbers').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean),
        crossRefs: g('crossRefs').split('\n').map((line) => { const i2 = line.indexOf(':'); return i2 > 0 ? { brand: line.slice(0, i2).trim(), partNo: line.slice(i2 + 1).trim() } : null; }).filter(Boolean),
        positions: $$('[name="pos"]:checked', f).map((x) => x.value), conditionNote: g('conditionNote'),
        attrs: Object.fromEntries($$('[data-attr]', f).filter((x) => x.value.trim() !== '').map((x) => [x.dataset.attr, x.value.trim()])),
        compliance: { manufacturer: { name: g('mfgName'), address: g('mfgAddr') }, importer: g('impName') ? { name: g('impName'), address: g('impAddr') } : null, netQty: g('netQty'), mfgDate: g('mfgDate'), unitPrice: g('unitPrice'), consumerCare: g('consumerCare'), bisLicence: g('bisLicence'), hazmat: g('hazmat'), brandAuth: f.elements.brandAuth.checked, brandAuthDoc: authDoc } };
      if (id) delete body.stock; // stock is changed from the list (quick edit), so a form opened earlier never overwrites a sale
      const x = await busy(e.submitter, () => K.api(id ? '/api/market/seller/listings/' + id : '/api/market/seller/listings', body));
      const showErr = (r2) => { const er = $('#lErr', root); er.hidden = false; er.textContent = err(r2) + (r2.data && r2.data.missing ? ': ' + r2.data.missing.map((m) => (t('missingNames')[m.split(':')[1] || m] || m.split(':')[1] || m)).join(', ') : ''); er.scrollIntoView({ block: 'center' }); };
      if (!x.ok) return showErr(x);
      if (id && x.data.listing.status === 'draft' && body.submit) { const sx = await K.api('/api/market/seller/listings/' + id, { action: 'submit' }); if (!sx.ok) return showErr(sx); }
      K.toast(x.data.listing.status === 'pending' ? t('sentReview') : t('saved2'));
      location.hash = '#/sell/listings';
    };
  }

  async function renderSellOrders() {
    const c = await sellerCtx('#/sell/orders');
    if (!c) return;
    if (!c.seller) { location.hash = '#/sell'; return; }
    const r = await K.api('/api/market/seller/orders');
    if (!r.ok) return failed(t('orders2'), r, renderSellOrders);
    const root = K.page(`<div class="page-head"><h1>${esc(t('orders2'))}</h1></div>${subNav(SELL_NAV, '#/sell/orders')}
      ${r.data.items.map((o) => `<section class="card"><p><b>${esc(o.id)}</b> ${badge(o.status, 'status')} <small class="muted">${esc(when(o.createdAt))} · ${o.payMethod === 'cod' ? esc(t('payCod')) : 'Prepaid'}</small></p>
        ${o.items.map((i) => `<div class="mk-qline"><span>${esc(i.title)} × ${i.qty}${i.sku ? ` <small class="muted">${esc(i.sku)}</small>` : ''}</span><b>${rs(i.price * i.qty)}</b></div>`).join('')}
        <small class="muted">${esc([o.address.name, o.address.line1, o.address.city, o.address.state, o.address.pin].join(', '))} · ${o.weightKg} kg</small>
        ${o.awb ? `<p>${esc(o.courier || '')} <b>${esc(o.awb)}</b> ${o.labelUrl ? `<a href="${esc(o.labelUrl)}" target="_blank" rel="noopener">${esc(t('label'))}</a>` : ''}</p>` : ''}
        <p class="muted small">${esc(t('net'))}: <b>${rs(o.settlement.net)}</b> (${esc(t('commission'))} ${rs(o.settlement.commission)} + GST ${rs(o.settlement.commissionGst)}, TCS ${rs(o.settlement.tcs)}, TDS ${rs(o.settlement.tds)}, ${esc(t('shipCost'))} ${rs(o.settlement.shippingCost)})</p>
        <div class="btn-row">${o.status === 'placed' ? `<button class="btn small" data-o="${esc(o.id)}" data-a="accept" type="button">${esc(t('accept'))}</button><button class="btn small ghost" data-cancel="${esc(o.id)}" type="button">${esc(t('cancel'))}</button>` : ''}
        ${o.status === 'accepted' ? `<button class="btn small" data-o="${esc(o.id)}" data-a="ship" type="button">${esc(t('ship'))}</button>${o.payMethod === 'cod' ? '' : `<button class="btn small ghost" data-self="${esc(o.id)}" type="button">${esc(t('selfShip'))}</button>`}` : ''}
        ${o.status === 'shipped' ? `<button class="btn small ghost" data-o="${esc(o.id)}" data-a="delivered" type="button">${esc(t('markDelivered'))}</button>` : ''}
        ${o.status === 'rto' && o.rtoAt && !o.rtoClosed ? `<button class="btn small" data-rto="${esc(o.id)}" type="button">${esc(t('rtoBack'))}</button>` : ''}
        ${o.bookingPending ? `<small class="warn-line">${esc(t('awbPending'))}</small>` : ''}
        ${o.status === 'shipped' && o.needsBooking ? `<button class="btn small" data-o="${esc(o.id)}" data-a="finish-booking" type="button">${esc(t('finishBooking'))}</button>` : ''}
        ${o.invoiceNo ? `<a class="btn small ghost" href="#/market/invoice/${esc(o.id)}">${esc(t('invoice'))}</a>` : ''}</div></section>`).join('') || `<p class="card">${esc(t('noneHere'))}</p>`}`);
    $$('[data-a]', root).forEach((b) => { b.onclick = async () => { const x = await busy(b, () => K.api(`/api/market/seller/orders/${b.dataset.o}/${b.dataset.a}`, {})); if (!x.ok) K.toast(err(x)); renderSellOrders(); }; });
    $$('[data-rto]', root).forEach((b) => { b.onclick = async () => { const resellable = await confirmQ(t('resellable') + '?'); const x = await busy(b, () => K.api(`/api/market/seller/orders/${b.dataset.rto}/rto-received`, { resellable })); if (!x.ok) K.toast(err(x)); renderSellOrders(); }; });
    $$('[data-cancel]', root).forEach((b) => { b.onclick = async () => { if (!(await confirmQ(t('cancelQ')))) return; const x = await busy(b, () => K.api(`/api/market/orders/${b.dataset.cancel}/cancel`, {})); if (!x.ok) K.toast(err(x)); renderSellOrders(); }; });
    $$('[data-self]', root).forEach((b) => { b.onclick = () => {
      const form = document.createElement('form'); form.className = 'mk-form';
      form.innerHTML = `<div class="mk-frow"><label class="field">${esc(t('courier'))}<input name="courier" required></label><label class="field">${esc(t('awb'))}<input name="awb" required></label></div><button class="btn small" type="submit">${esc(t('ship'))}</button>`;
      b.closest('section').appendChild(form); b.remove();
      form.onsubmit = async (e) => { e.preventDefault(); const x = await busy(e.submitter, () => K.api(`/api/market/seller/orders/${b.dataset.self}/ship`, { selfShip: true, courier: form.elements.courier.value, awb: form.elements.awb.value })); if (!x.ok) K.toast(err(x)); renderSellOrders(); };
    }; });
  }

  async function renderReturns(staffView) {
    const here = staffView ? '#/madmin/returns' : '#/sell/returns';
    const u = await K.guard(staffView ? ['admin', 'accountant'] : null, here);
    if (!u) return;
    const r = await K.api('/api/market/returns');
    if (!r.ok) return failed(t('returns'), r, () => renderReturns(staffView));
    const mine = r.data.items.filter((x) => staffView || x.sellerId === u.id);
    const root = K.page(`<div class="page-head">${staffView ? K.backBtn() : ''}<h1>${esc(t('returns'))}</h1></div>${staffView ? '' : subNav(SELL_NAV, '#/sell/returns')}
      ${mine.map((x) => `<section class="card"><p><b>${esc(x.orderId)}</b> <span class="mk-badge">${esc(x.status)}</span> <small class="muted">${esc(when(x.createdAt))}</small></p><p>${esc(t('reasons')[x.reason] || x.reason)}${x.note ? ': ' + esc(x.note) : ''}</p>
        <small>${x.lines.map((l) => `${esc(l.title)} × ${l.qty}`).join(', ')} · ${rs(x.refund)}${x.fee ? ` (−${rs(x.fee)})` : ''}</small>
        <div class="btn-row">${x.status === 'requested' ? `<button class="btn small" data-r="${esc(x.id)}" data-a="approve" type="button">${esc(t('approve'))}</button><button class="btn small ghost" data-r="${esc(x.id)}" data-a="reject" type="button">${esc(t('reject'))}</button>` : ''}
        ${x.status === 'approved' && !(x.pickup && x.pickup.awb) ? `<p class="warn-line">${esc(t('pickupFailed'))}</p><button class="btn small ghost" data-r="${esc(x.id)}" data-a="book-pickup" type="button">${esc(t('bookPickup'))}</button>` : ''}
        ${x.status === 'approved' && x.pickup && x.pickup.awb ? `<p class="muted small">${esc(x.pickup.courier || '')} ${esc(x.pickup.awb)}</p>` : ''}
        ${x.status === 'approved' || x.status === 'receiving' ? `<label class="field row"><input type="checkbox" id="rs${esc(x.id)}" checked> ${esc(t('resellable'))}</label><button class="btn small" data-r="${esc(x.id)}" data-a="received" type="button">${esc(t('received'))}</button>` : ''}</div></section>`).join('') || `<p class="card">${esc(t('noneHere'))}</p>`}`);
    $$('[data-r]', root).forEach((b) => { b.onclick = async () => {
      const body = b.dataset.a === 'received' ? { resellable: $('#rs' + b.dataset.r, root).checked } : (b.dataset.a === 'reject' ? { why: window.prompt(t('why')) || '' } : {});
      if (b.dataset.a === 'reject' && !body.why) return;
      const x = await busy(b, () => K.api(`/api/market/returns/${b.dataset.r}/${b.dataset.a}`, body)); if (!x.ok) K.toast(err(x)); renderReturns(staffView);
    }; });
  }

  const breakdown = (d) => `<dl class="mk-specs"><dt>${esc(t('items'))}</dt><dd>${rs(d.itemsTotal)}</dd><dt>${esc(t('delivery'))}</dt><dd>${rs(d.shippingFee)}</dd><dt>${esc(t('shipCost'))}</dt><dd>−${rs(d.shippingCost)}</dd><dt>${esc(t('commission'))}</dt><dd>−${rs(d.commission)}</dd><dt>${esc(t('commissionGst'))}</dt><dd>−${rs(d.commissionGst)}</dd><dt>${esc(t('tcs'))}</dt><dd>−${rs(d.tcs)}</dd><dt>${esc(t('tds'))}</dt><dd>−${rs(d.tds)}</dd><dt><b>${esc(t('net'))}</b></dt><dd><b>${rs(d.net)}</b></dd></dl>`;
  async function renderPayouts() {
    const c = await sellerCtx('#/sell/payouts');
    if (!c) return;
    if (!c.seller) { location.hash = '#/sell'; return; }
    const r = await K.api('/api/market/seller/payouts');
    if (!r.ok) return failed(t('payouts'), r, renderPayouts);
    const d = r.data;
    K.page(`<div class="page-head"><h1>${esc(t('payouts'))}</h1></div>${subNav(SELL_NAV, '#/sell/payouts')}
      <section class="card"><h2>${esc(t('due'))} · ${d.due.orders || 0}</h2>${d.due.orders ? breakdown(d.due) : ''}</section>
      <section class="card"><h2>${esc(t('inWindow'))} · ${d.inReturnWindow.orders || 0}</h2>${d.inReturnWindow.orders ? breakdown(d.inReturnWindow) : ''}</section>
      ${d.payouts.map((p) => `<section class="card"><p><b>${esc(p.id)}</b> <span class="mk-badge mk-s-${esc(p.status)}">${esc(p.status)}</span> ${rs(p.amount)}</p><small class="muted">${esc(when(p.createdAt))}${p.ref ? ' · ' + esc(t('paidOn')) + ' ' + esc(when(p.paidAt)) + ' · ' + esc(p.ref) : ''} · ${p.orderIds.length} ${esc(t('orders2'))}</small></section>`).join('')}`);
  }

  // ================================================================ admin ====
  const payTo = (x) => (!x ? '' : x.upi ? 'UPI ' + esc(x.upi) : (x.bank ? esc(x.bank.name || '') + ' ' + esc(x.bank.account) + ' / ' + esc(x.bank.ifsc) : ''));
  const ADM_NAV = [['#/madmin', 'sellers'], ['#/madmin/listings', 'toReview'], ['#/madmin/orders', 'refundsDue'], ['#/madmin/returns', 'returns'], ['#/madmin/payouts', 'payoutsDue']];
  async function renderAdmin(tab) {
    const money = tab === 'payouts' || tab === 'orders' || tab === 'returns';
    const u = await K.guard(money ? ['admin', 'accountant'] : ['admin'], '#/madmin' + (tab ? '/' + tab : ''));
    if (!u) return;
    if (tab === 'returns') return renderReturns(true);
    await meta();
    const nav = subNav(u.role === 'accountant' ? ADM_NAV.slice(2) : ADM_NAV, '#/madmin' + (tab ? '/' + tab : ''));
    const head = `<div class="page-head"><h1>${esc(t('admin'))}</h1></div>${nav}`;
    if (!tab) {
      const r = await K.api('/api/market/admin/sellers');
      if (!r.ok) return failed(t('admin'), r, () => renderAdmin(tab));
      const root = K.page(head + (r.data.items.map((s) => `<section class="card"><p><b>${esc(s.displayName)}</b> ${badge(s.status, 'sStatus')} <small class="muted">KYC: ${esc(s.kycStatus)}</small></p>
        <small>${esc(s.business)} · ${esc((t('entities') || {})[s.entityType] || s.entityType || '')} · ${s.gstin ? 'GSTIN ' + esc(s.gstin) : 'PAN ' + esc(s.pan || '') + ' · ' + esc(t('enrolmentId')) + ' ' + esc(s.enrolmentId || '—')} · ${esc(s.phone || '')} · ${esc((s.pickup && [s.pickup.city, s.pickup.state, s.pickup.pin].join(', ')) || '')}</small>
        <div class="btn-row">${s.status !== 'approved' ? `<button class="btn small" data-s="${esc(s.id)}" data-rev="${s.rev || 0}" data-a="approve" type="button">${esc(t('approve'))}</button>` : ''}${s.status === 'pending' ? `<button class="btn small ghost" data-s="${esc(s.id)}" data-a="reject" type="button">${esc(t('reject'))}</button>` : ''}${s.status === 'approved' ? `<button class="btn small ghost" data-s="${esc(s.id)}" data-a="suspend" type="button">${esc(t('suspend'))}</button>` : ''}</div></section>`).join('') || `<p class="card">${esc(t('noneHere'))}</p>`));
      $$('[data-s]', root).forEach((b) => { b.onclick = async () => {
        const row = r.data.items.find((x) => x.id === b.dataset.s);
        if (b.dataset.a === 'approve' && row && !row.gstin) { if (!(await confirmQ(t('enrolCheck', row.enrolmentId || '', row.pan || '')))) return; b.dataset.verified = '1'; }
        const reason = b.dataset.a === 'approve' ? '' : (window.prompt(t('why')) || ''); const x = await busy(b, () => K.api('/api/market/admin/sellers/' + b.dataset.s, { action: b.dataset.a, reason, ...(b.dataset.rev !== undefined ? { rev: Number(b.dataset.rev) } : {}), ...(b.dataset.verified ? { enrolmentVerified: true } : {}) })); if (!x.ok) K.toast(err(x)); renderAdmin(tab); }; });
      return;
    }
    if (tab === 'listings') {
      const lst = sessionStorage.getItem('gm_mk_lst') || 'pending';
      const r = await K.api('/api/market/admin/listings?status=' + lst);
      if (!r.ok) return failed(t('admin'), r, () => renderAdmin(tab));
      const root = K.page(head + `<div class="mk-subnav">${['pending', 'live', 'paused', 'rejected'].map((x) => `<a href="#/madmin/listings" data-lst="${x}" class="${x === lst ? 'on' : ''}">${esc(t('lStatus')[x])}</a>`).join('')}</div>` + (r.data.items.map((l) => `<section class="card mk-line">${img(l.image, l.title, 'mk-thumb')}<div class="mk-line-b"><b>${esc(l.title)}</b><small class="muted">${esc(l.brand)} · ${esc(catName(l.category))} · ${rs(l.price)} / MRP ${rs(l.mrp)} · GST ${l.gstRate}%${l.usualGst !== undefined && l.gstRate !== l.usualGst ? ` <b class="warn-line">(${esc(t('usual'))} ${l.usualGst}%)</b>` : ''} · HSN ${esc(l.hsn)} · ${esc(l.seller ? l.seller.displayName : '')}</small>
        <small>${ptBadge(l.partType)}${l.partNo ? ' ' + esc(l.partNo) : ''}${l.oemNumbers && l.oemNumbers.length ? ' · OEM ' + esc(l.oemNumbers.join(', ')) : ''}</small>
        <small>${l.universal ? esc(t('universal')) : (l.fitment || []).map((f) => esc([f.type, f.make, f.model, f.variant, f.fuel, f.yearFrom, f.yearTo].filter(Boolean).join(' '))).join('; ')}</small>
        ${l.compliance ? `<small class="muted">${esc(t('dMaker'))}: ${esc(((l.compliance.manufacturer || l.compliance.importer) || {}).name || '—')} · ${esc(t('dNet'))}: ${esc(l.compliance.netQty || '—')} · ${esc(t('dMfg'))}: ${esc(l.compliance.mfgDate || '—')}${l.compliance.bisLicence ? ' · BIS ' + esc(l.compliance.bisLicence) : ''}${l.compliance.hazmat && l.compliance.hazmat !== 'none' ? ' · ' + esc(t('hazNames')[l.compliance.hazmat] || l.compliance.hazmat) : ''}</small>` : ''}
        ${l.compliance && l.compliance.brandAuthDoc ? `<a class="btn small ghost" href="/api/market/media/${esc(l.compliance.brandAuthDoc)}" target="_blank" rel="noopener">${esc(t('brandAuthDoc'))}</a>` : ''}${l.description ? `<p class="mk-desc">${esc(l.description.slice(0, 400))}</p>` : ''}
        <div class="mk-photos">${(l.images || []).map((src) => `<span class="mk-ph"><img src="${esc(src)}" alt=""></span>`).join('')}</div>
        <div class="btn-row">${l.status === 'pending' ? `<button class="btn small" data-l="${esc(l.id)}" data-a="approve" type="button">${esc(t('approve'))}</button><button class="btn small ghost" data-l="${esc(l.id)}" data-a="reject" type="button">${esc(t('reject'))}</button>` : ''}${['live', 'paused'].includes(l.status) ? `<button class="btn small ghost" data-l="${esc(l.id)}" data-a="takedown" type="button">${esc(t('takedown'))}</button>` : ''}<a class="btn small ghost" href="#/market/p/${esc(l.id)}">${esc(t('view'))}</a></div></div></section>`).join('') || `<p class="card">${esc(t('noneHere'))}</p>`));
      $$('[data-lst]', root).forEach((a) => { a.onclick = (e) => { e.preventDefault(); sessionStorage.setItem('gm_mk_lst', a.dataset.lst); renderAdmin(tab); }; });
      $$('[data-l]', root).forEach((b) => { b.onclick = async () => {
        const reason = b.dataset.a !== 'approve' ? window.prompt(t('why')) : ''; if (b.dataset.a !== 'approve' && !reason) return;
        let x = await busy(b, () => K.api('/api/market/admin/listings/' + b.dataset.l, { action: b.dataset.a, reason }));
        const extra = {};
        for (let k = 0; k < 3 && !x.ok && x.data; k++) {
          if (x.data.error === 'brand_auth_unchecked' && await confirmQ(t('brandCheck'))) extra.confirmBrand = true;
          else if (x.data.error === 'tax_rate_unusual' && await confirmQ(t('taxUnusual', x.data.rate, x.data.usual, x.data.hsn))) extra.confirmTax = true;
          else break;
          x = await busy(b, () => K.api('/api/market/admin/listings/' + b.dataset.l, { action: 'approve', ...extra }));
        }
        if (!x.ok) K.toast(err(x)); renderAdmin(tab);
      }; });
      return;
    }
    if (tab === 'orders') {
      const [rf, cod, sh, pr, stuck] = await Promise.all([K.api('/api/market/admin/orders?need=refund'), K.api('/api/market/admin/orders?need=cod'), K.api('/api/market/admin/orders?need=shipped'), K.api('/api/market/admin/payment-refunds'), K.api('/api/market/admin/orders?need=stuck')]);
      if (!rf.ok) return failed(t('admin'), rf, () => renderAdmin(tab));
      const refForm = (attr, id, label) => `<form class="mk-quick" ${attr}="${esc(id)}"><label>${esc(t('ref'))}<input name="ref" required></label><button class="btn small" type="submit">${esc(label)}</button></form>`;
      const who = (o) => `<small class="muted">${esc(o.address.name)}${o.address.phone ? ' · ' + esc(o.address.phone) : ''} · ${esc(o.sellerId)}</small>`;
      const root = K.page(head + `<h2>${esc(t('refundsDue'))}</h2>${rf.data.items.map((o) => `<section class="card"><p><b>${esc(o.id)}</b> ${badge(o.status, 'status')} · ${esc(o.payMethod)} · <b>${rs(o.refundDue)}</b></p>${who(o)}${refForm('data-rf', o.id, t('refundDone'))}</section>`).join('')}
        ${pr.ok ? pr.data.items.map((p) => `<section class="card"><p><b>${esc(p.id)}</b> · ${esc(p.why || '')} · <b>${rs(p.amount)}</b> · ${esc(p.razorpayPaymentId || '')}</p>${refForm('data-pr', p.id, t('refundDone'))}</section>`).join('') : ''}
        ${!rf.data.items.length && !(pr.ok && pr.data.items.length) ? `<p class="card">${esc(t('noneHere'))}</p>` : ''}
        <h2>${esc(t('codPending'))}</h2>${cod.ok && cod.data.items.length ? cod.data.items.map((o) => `<section class="card"><p><b>${esc(o.id)}</b> ${badge(o.status, 'status')} · <b>${rs(o.total)}</b> · ${esc(o.courier || '')} ${esc(o.awb || '')}</p>${refForm('data-cod', o.id, t('codRemitted'))}</section>`).join('') : `<p class="card">${esc(t('noneHere'))}</p>`}
        ${stuck.ok && stuck.data.items.length ? `<h2>${esc(t('stuck'))}</h2>${stuck.data.items.map((o) => `<section class="card"><p><b>${esc(o.id)}</b> ${badge(o.status, 'status')} · ${esc(o.todo.join(', '))}</p>${o.courierCancelled ? `<p class="warn-line">${esc(t('courierCancelled'))}</p><div class="btn-row"><button class="btn small" data-cc="${esc(o.id)}" data-restock="1" type="button">${esc(t('ccBack'))}</button><button class="btn small ghost" data-cc="${esc(o.id)}" type="button">${esc(t('ccLost'))}</button></div>` : ''}${(o.externals || []).map((x) => `<p class="warn-line">${esc(t('extRefund'))}: ${esc(x.candidate)} · ${rs(x.amount)}</p><button class="btn small" data-xr="${esc(o.id)}" data-rf="${esc(x.candidate)}" data-amt="${x.amount}" type="button">${esc(t('extConfirm'))}</button>`).join('')}${!o.courierCancelled && !o.externalRefund ? `<small class="muted">${esc(t('stuckS'))}</small>` : ''}</section>`).join('')}` : ''}
        <h2>${esc(t('inTransit'))}</h2>${sh.ok && sh.data.items.length ? sh.data.items.map((o) => `<section class="card"><p><b>${esc(o.id)}</b> · ${esc(o.courier || '')} ${esc(o.awb || '')} · ${esc(when(o.createdAt))}</p><button class="btn small ghost" data-dl="${esc(o.id)}" type="button">${esc(t('markDelivered'))}</button></section>`).join('') : `<p class="card">${esc(t('noneHere'))}</p>`}`);
      const send = (attr, url) => $$('[' + attr + ']', root).forEach((f) => { f.onsubmit = async (e) => { e.preventDefault(); const id = f.getAttribute(attr); const x = await busy(e.submitter, () => K.api(url(id), { ref: f.elements.ref.value })); if (!x.ok) K.toast(err(x)); renderAdmin(tab); }; });
      send('data-rf', (id) => `/api/market/admin/orders/${id}/refund-done`);
      send('data-pr', (id) => `/api/market/admin/payment-refunds/${id}`);
      send('data-cod', (id) => `/api/market/admin/orders/${id}/cod-remitted`);
      $$('[data-cc]', root).forEach((b) => { b.onclick = async () => { if (!(await confirmQ(b.textContent + '?'))) return; const x = await busy(b, () => K.api(`/api/market/admin/orders/${b.dataset.cc}/courier-cancelled`, { restock: !!b.dataset.restock })); if (!x.ok) K.toast(err(x)); renderAdmin(tab); }; });
      $$('[data-xr]', root).forEach((b) => { b.onclick = async () => { const x = await busy(b, () => K.api(`/api/market/admin/orders/${b.dataset.xr}/refund-confirmed`, { razorpayRefundId: b.dataset.rf, amount: Number(b.dataset.amt) })); if (!x.ok) K.toast(err(x)); renderAdmin(tab); }; });
      $$('[data-dl]', root).forEach((b) => { b.onclick = async () => { if (!(await confirmQ(t('markDelivered') + '?'))) return; const x = await busy(b, () => K.api(`/api/market/admin/orders/${b.dataset.dl}/delivered`, {})); if (!x.ok) K.toast(err(x)); renderAdmin(tab); }; });
      return;
    }
    if (tab === 'payouts') {
      const [due, all] = await Promise.all([K.api('/api/market/admin/payouts/due'), K.api('/api/market/admin/payouts')]);
      if (!due.ok || !all.ok) return failed(t('admin'), due.ok ? all : due, () => renderAdmin(tab));
      const root = K.page(head + `<div class="btn-row"><a class="btn small ghost" href="/api/market/admin/payouts.csv" download>${esc(t('csv'))}</a></div>
        <h2>${esc(t('payoutsDue'))}</h2>${due.data.items.map((d) => `<section class="card"><p><b>${esc(d.seller.displayName)}</b> · ${d.orders} ${esc(t('orders2'))} · ${payTo(d.seller.payoutTo)}</p>${breakdown(d)}<button class="btn small" data-mk="${esc(d.seller.id)}" type="button">${esc(t('createPayout'))}</button></section>`).join('') || `<p class="card">${esc(t('noneHere'))}</p>`}
        <h2>${esc(t('payouts'))}</h2>${all.data.items.map((p) => `<section class="card"><p><b>${esc(p.id)}</b> <span class="mk-badge mk-s-${esc(p.status)}">${esc(p.status)}</span> ${rs(p.amount)} · ${esc(p.sellerId)} · ${payTo(p.to)}${p.ref ? ' · ' + esc(p.ref) : ''}</p>${p.status === 'pending' ? `<form class="mk-quick" data-paid="${esc(p.id)}"><label>${esc(t('ref'))}<input name="ref" required></label><button class="btn small" type="submit">${esc(t('markPaid'))}</button></form>` : ''}</section>`).join('')}`);
      $$('[data-mk]', root).forEach((b) => { b.onclick = async () => { const x = await busy(b, () => K.api('/api/market/admin/payouts', { sellerId: b.dataset.mk })); if (!x.ok) K.toast(err(x)); renderAdmin(tab); }; });
      $$('[data-paid]', root).forEach((f) => { f.onsubmit = async (e) => { e.preventDefault(); const x = await busy(e.submitter, () => K.api(`/api/market/admin/payouts/${f.dataset.paid}/paid`, { ref: f.elements.ref.value })); if (!x.ok) K.toast(err(x)); renderAdmin(tab); }; });
      return;
    }
    location.hash = '#/madmin';
  }

  function handle(parts) {
    const [root, a, b] = parts;
    if (root === 'market') {
      if (!a) return renderShop();
      if (a === 'c' && b) return renderShop(b);
      if (a === 'p' && b) return renderProduct(b);
      if (a === 'seller' && b) return renderSellerShop(b);
      if (a === 'cart') return renderCart();
      if (a === 'checkout') return renderCheckout();
      if (a === 'orders') return renderOrders();
      if (a === 'order' && b) return renderOrder(b);
      if (a === 'invoice' && b) return renderInvoice(b);
      if (a === 'wishlist') return renderWishlist();
    }
    if (root === 'sell') {
      if (!a) return renderSellHome();
      if (a === 'listings') return renderListings();
      if (a === 'new') return renderEditor(null);
      if (a === 'edit' && b) return renderEditor(b);
      if (a === 'orders') return renderSellOrders();
      if (a === 'returns') return renderReturns(false);
      if (a === 'payouts') return renderPayouts();
    }
    if (root === 'madmin') return renderAdmin(a || '');
    location.hash = '#/market';
  }
  window.GMMarket = { handle };
})();
