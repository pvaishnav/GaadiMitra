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
    ho: ['हो'], kar: ['कर'], jal: ['जल'], jalne: ['जलने', 'जलता'], liner: ['लाइनर'], fluid: ['फ्लूइड'], fuel: ['फ्यूल'],
    air: ['एयर'], hose: ['होज', 'होज़'], pipe: ['पाइप'], coolant: ['कूलेंट'], water: ['वाटर'],
    pump: ['पंप'], thermostat: ['थर्मोस्टैट'], tempo: ['टेम्पो'], lorry: ['लॉरी'],
    trailer: ['ट्रेलर', 'ट्राला'], rickshaw: ['रिक्शा'], motor: ['मोटर'],
  };
  const DEVA_PHRASES = { 'छोटा हाथी': 'tata ace', 'भारत बेंज': 'bharatbenz' };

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
    { id: 'ace', name: 'Tata Ace', hi: 'टाटा एस', cls: 'light', aliases: ['tata ace', 'ace', 'chhota hathi'] },
    { id: 't407', name: 'Tata 407', hi: 'टाटा 407', cls: 'medium', aliases: ['tata 407', '407'] },
    { id: 'leyland', name: 'Ashok Leyland', hi: 'अशोक लेलैंड', cls: 'heavy', aliases: ['ashok leyland', 'leyland'] },
    { id: 'eicher', name: 'Eicher', hi: 'आयशर', cls: 'medium', aliases: ['eicher'] },
    { id: 'bharatbenz', name: 'BharatBenz', hi: 'भारतबेंज', cls: 'heavy', aliases: ['bharatbenz', 'bharat benz'] },
    { id: 'bolero', name: 'Mahindra Bolero Pickup', hi: 'बोलेरो पिकअप', cls: 'light', aliases: ['bolero pickup', 'bolero', 'pickup'] },
    { id: 'jeeto', name: 'Mahindra Jeeto', hi: 'महिंद्रा जीतो', cls: 'light', aliases: ['mahindra jeeto', 'jeeto'] },
    { id: 'eeco', name: 'Maruti Eeco', hi: 'मारुति ईको', cls: 'light', aliases: ['maruti eeco', 'eeco'] },
    { id: 'tempo', name: 'Tempo', hi: 'टेम्पो', cls: 'light', aliases: ['tempo'] },
    { id: 'ape', name: 'Piaggio Ape', hi: 'पियाजियो एप', cls: 'three', aliases: ['piaggio ape', 'ape', 'piaggio'] },
    { id: 'bajaj', name: 'Bajaj Auto', hi: 'बजाज ऑटो', cls: 'three', aliases: ['bajaj auto', 'bajaj', 'auto', 'rickshaw'] },
    { id: 'truck', name: 'Truck', hi: 'ट्रक', cls: 'heavy', aliases: ['truck', 'lorry', 'trailer'] },
  ];

  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /** Finds a known vehicle in free text. Returns {id,name,cls,alias} or null. */
  function detectVehicle(text) {
    const n = ' ' + normalize(text) + ' ';
    let best = null;
    VEHICLES.forEach((v) => v.aliases.forEach((a) => {
      if (n.indexOf(' ' + a + ' ') >= 0 && (!best || a.length > best.alias.length)) {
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

  return { normalize, yesNo, parseWhen, detectLang, VEHICLES, detectVehicle, stripVehicle, parseAmount, parsePhone };
});
