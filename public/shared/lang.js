/*
 * Shared language helpers (runs in Node and in the browser).
 *
 * Voice input from drivers arrives as messy text: Devanagari, romanised Hindi
 * ("Hinglish"), English technical words and phonetic spellings such as
 * "kalach" for clutch. Everything is first normalised into one lowercase
 * romanised form so the rest of the app only deals with one vocabulary.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GM = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---- Devanagari -> canonical romanised token -----------------------------
  const DEVA = {
    clutch: ['क्लच'], plate: ['प्लेट'], brake: ['ब्रेक'], pad: ['पैड'],
    engine: ['इंजन', 'इंजिन'], oil: ['ऑयल', 'ऑइल', 'आयल', 'तेल'],
    silencer: ['साइलेंसर'], radiator: ['रेडिएटर'], battery: ['बैटरी'],
    tyre: ['टायर'], bearing: ['बेयरिंग', 'बियरिंग'], filter: ['फिल्टर', 'फ़िल्टर'],
    fail: ['फेल', 'फ़ेल'], dhuan: ['धुआं', 'धुआँ', 'धुँआ', 'धुवां'], aag: ['आग'],
    fire: ['फायर'], garam: ['गरम', 'गर्म'], thanda: ['ठंडा', 'ठण्डा'],
    hamesha: ['हमेशा'], awaaz: ['आवाज़', 'आवाज'], 'khat-khat': ['खट-खट', 'खटखट', 'खट'],
    gaadi: ['गाड़ी', 'गाडी'], start: ['स्टार्ट'], nahi: ['नहीं', 'नही', 'नइ', 'ना'],
    haan: ['हाँ', 'हां', 'हा', 'जी', 'ओके'], theek: ['ठीक'], sahi: ['सही'],
    galat: ['गलत', 'ग़लत'], ki: ['की'], ka: ['का'], ke: ['के'], ko: ['को'],
    se: ['से'], mein: ['में'], hai: ['है', 'हावय', 'हे'], aa: ['आ'], rahi: ['रही'], raha: ['रहा'],
    lag: ['लग'], hil: ['हिल', 'हिलती', 'हिलता', 'हिलने'], jhatka: ['झटका', 'झटके'], steering: ['स्टीयरिंग'],
    overheat: ['ओवरहीट'], paani: ['पानी'], leak: ['लीक'], mileage: ['माइलेज'],
    kam: ['कम'], badli: ['बदली'], badla: ['बदला', 'बदल'], lagaya: ['लगाया', 'लगाई'],
    kal: ['कल'], aaj: ['आज'], parso: ['परसों'], tak: ['तक'],
    chahiye: ['चाहिए', 'चाहिये'], liye: ['लिए'], self: ['सेल्फ'], spring: ['स्प्रिंग'],
    shock: ['शॉक'], absorber: ['एब्जॉर्बर'], pickup: ['पिकअप', 'पिकप'], bolero: ['बोलेरो'],
    truck: ['ट्रक'], auto: ['ऑटो'], eicher: ['आयशर', 'आइशर'], jeeto: ['जीतो'], bajaj: ['बजाज'],
    ape: ['एप'], tata: ['टाटा'], ace: ['एस', 'ऐस'], ashok: ['अशोक'],
    leyland: ['लेलैंड', 'लीलैंड'], mahindra: ['महिंद्रा'], maruti: ['मारुति'],
    eeco: ['ईको'], rupaye: ['रुपये', 'रुपए', 'रूपये'],
    ek: ['एक'], do: ['दो'], teen: ['तीन'], char: ['चार'], paanch: ['पांच', 'पाँच'],
    chhe: ['छह', 'छः', 'छे'], saat: ['सात'], aath: ['आठ'], nau: ['नौ'], das: ['दस'],
    gyarah: ['ग्यारह'], barah: ['बारह'], pandrah: ['पंद्रह'], bees: ['बीस'],
    tees: ['तीस'], chalis: ['चालीस'], pachas: ['पचास'], saath: ['साठ'],
    sattar: ['सत्तर'], assi: ['अस्सी'], nabbe: ['नब्बे'], sau: ['सौ'],
    hazaar: ['हज़ार', 'हजार'], dedh: ['डेढ़', 'डेढ'], dhai: ['ढाई'], lakh: ['लाख'],
    zero: ['शून्य', 'ज़ीरो', 'जीरो'],
    'thak-thak': ['ठक', 'ठकठक'], 'tak-tak': ['टक', 'टकटक'], heat: ['हीट'],
    temperature: ['तापमान', 'टेम्परेचर'], ubal: ['उबल', 'उबलने'], bhaap: ['भाप'], chalu: ['चालू'],
    dhakka: ['धक्का'], kaanp: ['कांप', 'कंपन'], khadkhad: ['खड़खड़', 'खड़खड'], patta: ['पत्ता'],
    phat: ['फट', 'फटफट'], dhamaka: ['धमाका'], exhaust: ['एग्जॉस्ट', 'एक्सहॉस्ट'], average: ['एवरेज'],
    diesel: ['डीजल', 'डीज़ल'], zyada: ['ज्यादा', 'ज़्यादा'], pedal: ['पेडल'], kaam: ['काम'],
    ho: ['हो'], kar: ['कर'], jal: ['जल'],
    dost: ['दोस्त'], supro: ['सुप्रो'], maxximo: ['मैक्सिमो'], magic: ['मैजिक'],
    cap: ['ढक्कन', 'कैप'], tank: ['टंकी', 'टैंक'], handle: ['हैंडल', 'हत्था'], mirror: ['शीशा', 'मिरर', 'आईना'],
    door: ['दरवाज़ा', 'दरवाजा', 'डोर', 'गेट'], lock: ['ताला', 'लॉक'], cable: ['केबल', 'तार'], accelerator: ['एक्सीलेटर', 'एक्सलरेटर'],
    window: ['खिड़की', 'विंडो'], glass: ['कांच', 'काँच', 'ग्लास'], wiper: ['वाइपर'], key: ['चाबी'], bonnet: ['बोनट'],
    switch: ['स्विच', 'बटन'], horn: ['हॉर्न', 'होर्न'], seat: ['सीट'], belt: ['बेल्ट'], regulator: ['रेगुलेटर'],
    absorber: ['एब्जॉर्बर', 'एब्ज़ॉर्बर', 'एब्सॉर्बर'], shocker: ['शॉकर'], lever: ['लीवर'], knob: ['नॉब'], fuel: ['फ्यूल'], diesel: ['डीजल', 'डीज़ल'], jalne: ['जलने', 'जलता'], liner: ['लाइनर'], fluid: ['फ्लूइड'], fuel: ['फ्यूल'],
    air: ['एयर'], hose: ['होज', 'होज़'], pipe: ['पाइप'], coolant: ['कूलेंट'], water: ['वाटर'],
    pump: ['पंप'], thermostat: ['थर्मोस्टैट'], tempo: ['टेम्पो'], lorry: ['लॉरी'],
    trailer: ['ट्रेलर', 'ट्राला'], rickshaw: ['रिक्शा'], motor: ['मोटर'],
    // problems added with the expanded diagnosis
    headlight: ['हेडलाइट', 'हेडलैंप'], light: ['लाइट', 'लाईट'], batti: ['बत्ती', 'बत्तियां'], indicator: ['इंडिकेटर'], blinker: ['ब्लिंकर'],
    dipper: ['डिपर'], bulb: ['बल्ब'], relay: ['रिले'], fuse: ['फ्यूज', 'फ्यूज़'], upar: ['ऊपर'], neeche: ['नीचे'],
    khul: ['खुल', 'खुलता', 'खुलती', 'खुलना', 'खुला'], band: ['बंद'], toot: ['टूट', 'टूटा', 'टूटी', 'टूटे'], ghoom: ['घूम', 'घूमता', 'घूमती', 'घुमा', 'घुमाने'],
    bhari: ['भारी'], dheela: ['ढीला', 'ढीली', 'ढीले'], tight: ['टाइट'], gear: ['गियर', 'गेयर', 'गेर'], phas: ['फंस', 'फँस', 'फस', 'फंसा', 'फंसी'],
    nikal: ['निकल', 'निकलता', 'निकलती', 'निकल रहा'], puncture: ['पंचर', 'पंक्चर'], hawa: ['हवा'], tube: ['ट्यूब'], tapak: ['टपक', 'टपकता', 'टपकती', 'टपक रहा'],
    gir: ['गिर', 'गिरता', 'गिरती', 'गिर रहा'], beh: ['बह', 'बहता'], charge: ['चार्ज'], baith: ['बैठ', 'बैठती', 'बैठ जाती'], khatam: ['खत्म', 'ख़त्म', 'खतम'],
    dynamo: ['डायनमो', 'डायनेमो'], alternator: ['अल्टरनेटर'], seeti: ['सीटी'], chee: ['चीं', 'चूं', 'चीं-चीं', 'चींचीं'],
    kala: ['काला', 'काले', 'काली'], safed: ['सफेद', 'सफ़ेद'], neela: ['नीला', 'नीले', 'नीली'], bujh: ['बुझ', 'बुझ जाती'],
    adblue: ['एडब्लू', 'एडब्ल्यू', 'ऐडब्लू'], urea: ['यूरिया'], gas: ['गैस'], gandh: ['गंध', 'बदबू', 'महक'], cabin: ['केबिन'],
    meter: ['मीटर'], speedometer: ['स्पीडोमीटर', 'स्पीडो'], sui: ['सुई'], missing: ['मिसिंग'], plug: ['प्लग'], cng: ['सीएनजी'],
    power: ['पावर', 'पॉवर'], dum: ['दम'], chadhai: ['चढ़ाई', 'चढाई'], jaam: ['जाम'], atak: ['अटक', 'अटका', 'अटकी'], hand: ['हैंड'],
    parking: ['पार्किंग'], ghur: ['घुर', 'घुर्र', 'घर्र'], reverse: ['रिवर्स'], stop: ['स्टॉप'], kheench: ['खींच', 'खिंच', 'खींचती', 'खींचता'],
    taraf: ['तरफ', 'तरफ़'], dikh: ['दिख', 'दिखता', 'दिखती'], saaf: ['साफ', 'साफ़'], naram: ['नरम'], ek: ['एक'], dono: ['दोनों', 'दोनो'],
    thanda: ['ठंडा', 'ठण्डा', 'ठंड'], subah: ['सुबह'], kho: ['खो', 'खोया', 'खोई'], chori: ['चोरी'], bonnet: ['बोनट'], uchhal: ['उछल', 'उछलती'],
    dheema: ['धीमा', 'धीमी', 'धीमे'], tez: ['तेज़', 'तेज'], baj: ['बज', 'बजता', 'बजती'], chal: ['चल', 'चलता', 'चलती'], jati: ['जाती'], jata: ['जाता'],
    compressor: ['कंप्रेसर', 'कम्प्रेसर'], pressure: ['प्रेशर'], steam: ['स्टीम'], flat: ['फ्लैट'], burst: ['बर्स्ट'], wire: ['वायर'],
    slip: ['फिसल', 'फिसलता', 'फिसलती', 'फिसला', 'फिसली', 'स्लिप'],
  };
  const DEVA_PHRASES = { 'छोटा हाथी': 'tata ace', 'भारत बेंज': 'bharatbenz', 'हेड लाइट': 'headlight', 'सीट बेल्ट': 'seat belt', 'हैंड ब्रेक': 'hand brake' };

  // ---- Phonetic / spelling variants of Latin-script words ------------------
  const LATIN = {
    clutch: ['kalach', 'clach', 'klach', 'clatch', 'clutchh'],
    brake: ['brek', 'breik', 'braek', 'break'],
    silencer: ['silensar', 'silancer'],
    radiator: ['radietar', 'radeator', 'radiater'],
    engine: ['ingine', 'enjin', 'injan', 'ingin'],
    bearing: ['bairing', 'beyaring', 'bearin'],
    battery: ['bettery', 'batri', 'battri'],
    tyre: ['tyar', 'tayar', 'tire', 'tyer'],
    plate: ['plait', 'pleit', 'plet'],
    dhuan: ['dhua', 'dhuaan', 'dhuwan', 'dhuaa', 'dhuvan'],
    nahi: ['nahin', 'nhi', 'nai', 'nahee', 'nhin'],
    haan: ['ha', 'haa', 'han', 'haanji'],
    hazaar: ['hajar', 'hazar', 'hajaar'],
    paanch: ['panch', 'paach'],
    chhe: ['che', 'chah', 'chhah', 'chhai'],
    jhatka: ['jatka', 'jhatke'],
    awaaz: ['awaz', 'aawaz', 'avaz', 'awaj', 'awaaj', 'aavaz'],
    garam: ['gram', 'garm'],
    hamesha: ['hamesa', 'hamesh'],
    gaadi: ['gadi', 'gaari', 'gari'],
    rupaye: ['rupay', 'rupaiye', 'rupees', 'rupee', 'rs', 'rupaya'],
    lakh: ['lac'],
    cap: ['dhakkan', 'dhakan', 'dhakkhan'], tank: ['tanki', 'tanky'], mirror: ['shisha', 'sheesha', 'aaina', 'aina'],
    door: ['darwaza', 'darwaja', 'darvaza'], lock: ['tala', 'taala'], cable: ['taar', 'tar', 'kebal'], key: ['chabi', 'chaabi'],
    window: ['khidki', 'khirki'], glass: ['kaanch', 'kanch'], accelerator: ['accelerater', 'exilator', 'eksilator', 'race', 'excelator', 'accelator'],
    headlight: ['headlite', 'hedlight', 'headlamp', 'headlights'], indicator: ['indicater', 'indikator', 'indiketar'], puncture: ['panchar', 'pancher', 'puncher', 'panchur'],
    steering: ['stearing', 'stering', 'istering', 'steerin'], dheela: ['dhila', 'dheel', 'dheeli', 'dhili', 'loose'], bhari: ['bhaari', 'heavy'],
    tapak: ['tapakta', 'tapakti', 'tapka', 'dripping', 'drip'], toot: ['tuta', 'tuti', 'toota', 'tooti', 'tute', 'broken', 'broke'],
    khul: ['khulta', 'khulti', 'khulna', 'khula', 'open'], ghoom: ['ghum', 'ghumta', 'ghoomta', 'ghoomti', 'ghumti', 'ghuma'],
    phas: ['phans', 'fas', 'fans', 'phasa', 'phansa', 'stuck'], baith: ['beth', 'baitha', 'baithi', 'baith gayi'], khatam: ['khatm', 'khtm'],
    kala: ['kaala', 'kale', 'kaale', 'kali'], safed: ['safaid', 'safad', 'safed'], neela: ['nila', 'neele', 'nile', 'neeli'],
    seeti: ['siti', 'seti', 'whistle', 'whistling'], chee: ['chi', 'chee-chee', 'chu', 'chun', 'cheen'], gear: ['geer', 'giyar'],
    batti: ['bati', 'battiyan'], gandh: ['badbu', 'smell', 'bas'], adblue: ['edblue', 'adblu'], urea: ['yuria', 'yuriya'],
    bonnet: ['bonut', 'bonat'], cabin: ['kebin', 'cabine'], wiper: ['vaipar', 'waiper', 'vipar'], horn: ['horan', 'haarn'],
    charge: ['charj', 'charging'], dynamo: ['dynmo', 'dainamo'], missing: ['misssing'], tight: ['tite', 'tyt'], jaam: ['jam', 'jammed'],
    kheench: ['kheench', 'khinch', 'kheechti', 'kheenchti', 'kheech', 'pull', 'pulls', 'pulling'], taraf: ['tarf', 'side'],
    neeche: ['niche', 'neche', 'down'], upar: ['uppar', 'up'], dheema: ['dheemi', 'dhima', 'dhimi', 'weak'], tez: ['tej', 'fast'],
    thanda: ['thand', 'thandi', 'cold'], dono: ['donon', 'both'], baj: ['bajta', 'bajti', 'baja'], chal: ['chalta', 'chalti'],
    atak: ['atka', 'atki', 'atakta'], bujh: ['bujhti', 'bujhta'], naram: ['narm', 'soft', 'spongy'], uchhal: ['uchhalti', 'bouncing', 'bounce'],
    slip: ['fisal', 'phisal', 'fisalta', 'fisalti', 'phisalta', 'phisalti', 'fisla', 'phisla', 'fisli', 'phisli', 'slipping', 'slips'],
  };

  const nfc = (s) => s.normalize('NFC').replace(/[\u200c\u200d]/g, '');
  const TOKEN_MAP = {};
  Object.keys(DEVA).forEach((canon) => DEVA[canon].forEach((v) => { TOKEN_MAP[nfc(v)] = canon; }));
  Object.keys(LATIN).forEach((canon) => LATIN[canon].forEach((v) => { TOKEN_MAP[v] = canon; }));
  const PHRASE_LIST = Object.keys(DEVA_PHRASES).map((k) => [nfc(k), DEVA_PHRASES[k]])
    .sort((a, b) => b[0].length - a[0].length);

  function mapToken(tok) {
    if (TOKEN_MAP[tok]) return TOKEN_MAP[tok];
    if (tok.indexOf('-') > 0) return tok.split('-').map(mapToken).join('-');
    return tok;
  }

  /** Lowercase, romanise, strip punctuation. "Kalach plait" -> "clutch plate". */
  function normalize(input) {
    let t = nfc(String(input == null ? '' : input)).toLowerCase();
    t = t.replace(/[०-९]/g, (d) => '०१२३४५६७८९'.indexOf(d));
    PHRASE_LIST.forEach(([k, v]) => { t = t.split(k).join(' ' + v + ' '); });
    t = t.replace(/(\d)[,](?=\d{3}\b)/g, '$1');
    t = t.replace(/[^\p{L}\p{N}\p{M}\s.\-]/gu, ' ');
    return t.split(/\s+/).filter(Boolean)
      .map((w) => mapToken(w.replace(/^[.\-]+|[.\-]+$/g, '')))
      .filter(Boolean).join(' ');
  }

  // ---- Intent helpers -------------------------------------------------------
  const YES = new Set(['haan', 'yes', 'yeah', 'yep', 'sahi', 'theek', 'thik', 'ok', 'okay', 'correct', 'right', 'kar', 'karo', 'bilkul', 'sure']);
  const NO = new Set(['nahi', 'no', 'nope', 'galat', 'mat', 'cancel', 'wrong']);

  /** Returns 'yes', 'no' or null. "No" wins when both appear ("theek nahi"). */
  function yesNo(text) {
    const toks = normalize(text).split(' ');
    if (toks.some((t) => NO.has(t))) return 'no';
    if (toks.some((t) => YES.has(t))) return 'yes';
    return null;
  }

  /** When does a noise happen? 'hot' | 'always' | 'cold' | null */
  function parseWhen(text) {
    const n = ' ' + normalize(text) + ' ';
    if (/ (garam|hot|warm|heat)/.test(n)) return 'hot';
    if (/ (thanda|cold|subah)/.test(n)) return 'cold';
    if (/ (hamesha|always|roz|lagatar|every|sab)/.test(n)) return 'always';
    return null;
  }

  const EN_WORDS = new Set(['the', 'is', 'my', 'there', 'noise', 'problem', 'please', 'what', 'how', 'not', 'working', 'sound', 'from', 'are', 'it', 'and', 'with', 'has', 'have', 'when', 'engine', 'vehicle', 'truck', 'order', 'need']);
  const HI_WORDS = new Set(['se', 'ki', 'ka', 'ke', 'hai', 'aa', 'rahi', 'raha', 'mein', 'ko', 'nahi', 'kar', 'gaadi', 'awaaz', 'hamesha', 'garam', 'chahiye', 'liye', 'kal', 'aaj', 'ho', 'par', 'bhi', 'toh']);

  /** Which language is this utterance mostly in? 'en' | 'hi' | null (unsure) */
  function detectLang(text) {
    const raw = String(text || '');
    if (/[\u0900-\u097F]/.test(raw)) return 'hi';
    const toks = raw.toLowerCase().split(/[^a-z]+/).filter(Boolean);
    let en = 0, hi = 0;
    toks.forEach((w) => { if (EN_WORDS.has(w)) en++; if (HI_WORDS.has(w)) hi++; });
    if (en >= 2 && en > hi) return 'en';
    if (hi >= 1) return 'hi';
    return null;
  }

  // ---- Vehicles -------------------------------------------------------------
  const VEHICLES = [
    { id: 'ace', name: 'Tata Ace', hi: 'टाटा एस', cls: 'light', aliases: ['tata ace', 'ace', 'chhota hathi', 'ace gold', 'tata ace gold', 'super ace', 'ace mega', 'ace zip', 'ace ht', 'ace ev'] },
    { id: 't407', name: 'Tata 407', hi: 'टाटा 407', cls: 'medium', aliases: ['tata 407', '407'] },
    { id: 'leyland', name: 'Ashok Leyland', hi: 'अशोक लेलैंड', cls: 'heavy', aliases: ['ashok leyland', 'leyland'] },
    { id: 'dost', name: 'Ashok Leyland Dost', hi: 'अशोक लेलैंड दोस्त', cls: 'light', aliases: ['ashok leyland dost', 'ashok leyland bada dost', 'leyland bada dost', 'leyland dost', 'al dost', 'bada dost', 'dost'] },
    { id: 't709', name: 'Tata 709', hi: 'टाटा 709', cls: 'medium', aliases: ['tata 709', '709'] },
    { id: 'supro', name: 'Mahindra Supro / Maxximo', hi: 'महिंद्रा सुप्रो / मैक्सिमो', cls: 'light', aliases: ['mahindra supro', 'supro', 'maxximo'] },
    { id: 'magic', name: 'Tata Magic', hi: 'टाटा मैजिक', cls: 'light', aliases: ['tata magic', 'magic'] },
    { id: 'eicher', name: 'Eicher', hi: 'आयशर', cls: 'medium', aliases: ['eicher', 'eicher pro'] },
    { id: 'bharatbenz', name: 'BharatBenz', hi: 'भारतबेंज', cls: 'heavy', aliases: ['bharatbenz', 'bharat benz'] },
    { id: 'bolero', name: 'Mahindra Bolero Pickup', hi: 'बोलेरो पिकअप', cls: 'light', aliases: ['bolero pickup', 'bolero', 'pickup', 'bolero pik up', 'pik up', 'bolero maxx', 'maxx pickup'] },
    { id: 'jeeto', name: 'Mahindra Jeeto', hi: 'महिंद्रा जीतो', cls: 'light', aliases: ['mahindra jeeto', 'jeeto'] },
    { id: 'eeco', name: 'Maruti Eeco', hi: 'मारुति ईको', cls: 'light', aliases: ['maruti eeco', 'eeco'] },
    { id: 'tempo', name: 'Tempo', hi: 'टेम्पो', cls: 'light', aliases: ['tempo', 'force traveller', 'traveller'] },
    { id: 'ape', name: 'Piaggio Ape', hi: 'पियाजियो एप', cls: 'three', aliases: ['piaggio ape', 'ape', 'piaggio'] },
    { id: 'bajaj', name: 'Bajaj Auto', hi: 'बजाज ऑटो', cls: 'three', aliases: ['bajaj auto', 'bajaj', 'auto', 'rickshaw', 'bajaj maxima', 'maxima'] },
    { id: 'truck', name: 'Truck', hi: 'ट्रक', cls: 'heavy', aliases: ['truck', 'lorry', 'trailer'] },
    // more commercial models people name (no catalogue fit yet: parts for them go through a store quote)
    { id: 'intra', name: 'Tata Intra', hi: 'टाटा इंट्रा', cls: 'light', aliases: ['tata intra', 'intra', 'intra v30', 'intra v50', 'intra v10'] },
    { id: 'yodha', name: 'Tata Yodha', hi: 'टाटा योद्धा', cls: 'light', aliases: ['tata yodha', 'yodha'] },
    { id: 'tata_ultra', name: 'Tata Ultra', hi: 'टाटा अल्ट्रा', cls: 'medium', aliases: ['tata ultra'] },
    { id: 'tata_hcv', name: 'Tata Signa / Prima / LPT', hi: 'टाटा सिग्ना / प्राइमा / LPT', cls: 'heavy', aliases: ['tata signa', 'signa', 'tata prima', 'prima', 'tata lpt', 'lpt'] },
    { id: 'trax', name: 'Force Trax', hi: 'फ़ोर्स ट्रैक्स', cls: 'light', aliases: ['force trax', 'trax'] },
    { id: 'sml', name: 'SML Isuzu', hi: 'SML इसुज़ु', cls: 'medium', aliases: ['sml isuzu', 'sml'] },
    { id: 'blazo', name: 'Mahindra Blazo', hi: 'महिंद्रा ब्लाज़ो', cls: 'heavy', aliases: ['mahindra blazo', 'blazo'] },
    { id: 'furio', name: 'Mahindra Furio', hi: 'महिंद्रा फ्यूरियो', cls: 'medium', aliases: ['mahindra furio', 'furio'] },
    { id: 'al_partner', name: 'Ashok Leyland Partner', hi: 'अशोक लेलैंड पार्टनर', cls: 'medium', aliases: ['ashok leyland partner', 'leyland partner'] },
    { id: 'ecomet', name: 'Ashok Leyland Ecomet', hi: 'अशोक लेलैंड इकोमेट', cls: 'medium', aliases: ['ashok leyland ecomet', 'ecomet'] },
    { id: 'atul', name: 'Atul Gem', hi: 'अतुल जेम', cls: 'three', aliases: ['atul gem', 'atul'] },
    // the longer, more specific name wins: "Maruti Super Carry CNG mini truck" is a Super Carry, "TVS King auto" a TVS King
    { id: 'supercarry', name: 'Maruti Super Carry', hi: 'मारुति सुपर कैरी', cls: 'light', aliases: ['maruti super carry', 'super carry', 'supercarry'] },
    { id: 'tvs_king', name: 'TVS King', hi: 'TVS किंग', cls: 'three', aliases: ['tvs king', 'king auto'] },
    { id: 'imperio', name: 'Mahindra Imperio', hi: 'महिंद्रा इम्पेरियो', cls: 'light', aliases: ['mahindra imperio', 'imperio'] },
    { id: 'camper', name: 'Mahindra Camper', hi: 'महिंद्रा कैंपर', cls: 'light', aliases: ['mahindra camper', 'bolero camper', 'camper'] },
    { id: 'winger', name: 'Tata Winger', hi: 'टाटा विंगर', cls: 'light', aliases: ['tata winger', 'winger'] },
  ];

  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /** Finds a known vehicle in free text. Returns {id,name,cls,alias} or null. */
  // a make alone ("Ashok Leyland", "truck") loses to a model named in the same words ("Ashok Leyland Bada Dost" is a Dost)
  const MAKE_ONLY = new Set(['leyland', 'truck']);
  // "pickup" is also the word for an engine's pull: "pickup kam / nahi / low", "low pickup" is a symptom, not a Bolero Pickup
  const SYMPTOM_ALIAS = new Set(['pickup', 'pik up']);
  const WEAK = new Set(['kam', 'nahi', 'no', 'not', 'low', 'dheema', 'poor', 'less', 'khatam', 'down', 'neeche', 'gayab', 'kamzor', 'kamjor']);
  const aliasAt = (n, a) => {
    const at = [];
    for (let i = n.indexOf(' ' + a + ' '); i >= 0; i = n.indexOf(' ' + a + ' ', i + 1)) at.push(i);
    if (!SYMPTOM_ALIAS.has(a)) return at.length > 0;
    return at.some((i) => {
      const before = n.slice(0, i).trim().split(' ').pop();
      const after = n.slice(i + a.length + 2).split(' ')[0];
      return !WEAK.has(before) && !WEAK.has(after);
    });
  };
  function detectVehicle(text) {
    const n = ' ' + normalize(text) + ' ';
    let best = null;
    const rank = (id, a) => (MAKE_ONLY.has(id) ? 0 : 1000) + a.length;
    VEHICLES.forEach((v) => v.aliases.forEach((a) => {
      if (aliasAt(n, a) && (!best || rank(v.id, a) > rank(best.id, best.alias))) {
        best = { id: v.id, name: v.name, hi: v.hi, cls: v.cls, alias: a };
      }
    }));
    return best;
  }

  /** Removes a vehicle alias from normalised text (so "407" is not read as money). */
  function stripVehicle(normText, v) {
    if (!v) return normText;
    return (' ' + normText + ' ').replace(' ' + v.alias + ' ', ' ').trim();
  }

  // ---- Numbers --------------------------------------------------------------
  const UNITS = {
    ek: 1, do: 2, teen: 3, char: 4, paanch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10,
    gyarah: 11, barah: 12, pandrah: 15, bees: 20, tees: 30, chalis: 40, pachas: 50,
    saath: 60, sattar: 70, assi: 80, nabbe: 90, dedh: 1.5, dhai: 2.5,
  };

  /**
   * Reads an amount in rupees from speech: "do hazaar" -> 2000,
   * "dhai sau" -> 250, "2000" -> 2000, "ek hazaar paanch sau" -> 1500.
   * Returns null when no number is found.
   */
  function parseAmount(text) {
    const toks = normalize(text).split(' ');
    const runs = [];
    let cur = null;
    const flush = () => { if (cur) { cur.value = cur.total + cur.part; runs.push(cur); cur = null; } };
    toks.forEach((tok) => {
      const isNum = /^\d+(\.\d+)?$/.test(tok);
      if (isNum || UNITS[tok] !== undefined) {
        if (!cur) cur = { total: 0, part: 0, big: false };
        cur.part += isNum ? parseFloat(tok) : UNITS[tok];
      } else if (tok === 'sau') {
        if (!cur) cur = { total: 0, part: 0, big: false };
        cur.part = (cur.part || 1) * 100; cur.big = true;
      } else if (tok === 'hazaar') {
        if (!cur) cur = { total: 0, part: 0, big: false };
        cur.total += (cur.part || 1) * 1000; cur.part = 0; cur.big = true;
      } else if (tok === 'lakh') {
        if (!cur) cur = { total: 0, part: 0, big: false };
        cur.total += (cur.part || 1) * 100000; cur.part = 0; cur.big = true;
      } else if (tok === 'rupaye') {
        if (cur) cur.big = true;
      } else flush();
    });
    flush();
    if (!runs.length) return null;
    const pick = runs.filter((r) => r.big).pop() || runs[runs.length - 1];
    const v = Math.round(pick.value);
    return v > 0 ? v : null;
  }

  const DIGIT_WORDS = { zero: 0, ek: 1, do: 2, teen: 3, char: 4, paanch: 5, chhe: 6, saat: 7, aath: 8, nau: 9 };

  /** Reads a 10-digit Indian mobile number spoken digit by digit. */
  function parsePhone(text) {
    let digits = '';
    normalize(text).split(' ').forEach((tok) => {
      if (/^\d+$/.test(tok)) digits += tok;
      else if (DIGIT_WORDS[tok] !== undefined) digits += DIGIT_WORDS[tok];
    });
    if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
    return /^[6-9]\d{9}$/.test(digits) ? digits : null;
  }

  /**
   * The app's own first-person Hindi lines are written as a man speaks ("देख रहा हूँ", "बोलूँगा"); a woman's voice must
   * say "देख रही हूँ", "बोलूँगी". Only first-person forms change (… हूँ and the future …ूँगा / …ऊँगा): a third person
   * ("मैकेनिक आ रहा है") stays as it is.
   */
  function feminine(text) {
    return String(text == null ? '' : text)
      .replace(/ा(\s+)(हूँ|हूं)/g, 'ी$1$2')
      .replace(/([ूऊ][ँं])गा(?![\u0900-\u0963\u0971-\u097F])/g, '$1गी');
  }

  return { normalize, yesNo, parseWhen, detectLang, VEHICLES, detectVehicle, stripVehicle, parseAmount, parsePhone, feminine };
});
