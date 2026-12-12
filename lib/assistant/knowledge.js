'use strict';
/*
 * The repair guide library: knowledge/*.md, one file per system, split into sections at "## " headings. A small BM25
 * index (no vector store, no network) finds the sections for a query; each section has a citation id
 * "guide:<file id>#<section slug>". Hinglish and Hindi fault words are mapped to the English words the guides use.
 *
 * File head (front matter): id, title, systems, vehicles, status ("draft — needs mechanic review" until reviewed).
 */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', '..', 'knowledge');

/** Hinglish / Hindi words people use, and the English words the guides are written in. */
const SYNONYMS = {
  dhuan: 'smoke', dhua: 'smoke', dhuaa: 'smoke', 'धुआं': 'smoke', 'धुआँ': 'smoke', safed: 'white', kala: 'black', kaala: 'black', neela: 'blue',
  garam: 'overheating hot', 'गरम': 'overheating hot', ubal: 'boiling overheating', bhaap: 'steam', paani: 'coolant water', coolant: 'coolant',
  awaaz: 'noise sound', awaz: 'noise sound', 'आवाज़': 'noise', khatkhat: 'knock knocking', 'khat-khat': 'knock knocking', khat: 'knock', thak: 'knock', khadkhad: 'rattle',
  seeti: 'whistle whine', ghurr: 'whine growl', cheen: 'squeal', chee: 'squeal', kirr: 'squeal grinding',
  pickup: 'power acceleration pickup', 'पिकअप': 'power pickup', dum: 'power', chadhai: 'climb gradient load', 'चढ़ाई': 'climb gradient',
  start: 'start starting crank', 'स्टार्ट': 'start', band: 'stall stops', 'बंद': 'stall stops',
  tapak: 'leak drip', 'टपक': 'leak', leak: 'leak', rissa: 'leak',
  kamani: 'leaf spring', 'कमानी': 'leaf spring', patta: 'leaf spring', shocker: 'shock absorber',
  jhatka: 'jerk judder', 'झटका': 'jerk', kampan: 'vibration', hil: 'vibration loose', 'हिल': 'vibration',
  gear: 'gear gearbox shifting', 'गियर': 'gear', clutch: 'clutch', 'क्लच': 'clutch', slip: 'slip slipping',
  brake: 'brake brakes', 'ब्रेक': 'brake', pedal: 'pedal', 'पैडल': 'pedal', steering: 'steering', 'स्टीयरिंग': 'steering',
  battery: 'battery', 'बैटरी': 'battery', light: 'light lamp', batti: 'light lamp', horn: 'horn', wiper: 'wiper',
  tayar: 'tyre tire', tyre: 'tyre tire', 'टायर': 'tyre', puncture: 'puncture tyre',
  adblue: 'adblue def urea scr', urea: 'adblue def urea', dpf: 'dpf particulate filter regeneration', cng: 'cng gas', 'सीएनजी': 'cng',
  tel: 'oil', 'तेल': 'oil', diesel: 'diesel fuel', 'डीज़ल': 'diesel fuel', petrol: 'petrol', mobil: 'engine oil',
  service: 'service maintenance interval', 'सर्विस': 'service maintenance',
};
const STOP = new Set(['the', 'a', 'an', 'is', 'are', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'it', 'this', 'that', 'be', 'at', 'by', 'as', 'from', 'if', 'when', 'not', 'no',
  'hai', 'ho', 'raha', 'rahi', 'rahe', 'ki', 'ka', 'ke', 'ko', 'se', 'me', 'mein', 'aur', 'ya', 'nahi', 'kya', 'gaadi', 'gadi', 'mera', 'meri', 'bhai', 'है', 'में', 'की', 'का', 'के', 'और']);

/** A light stemmer, the same for the guides and the query: brakes → brake, leaking → leak, slipping → slip. */
const stem = (w) => {
  if (/[^a-z]/.test(w) || w.length < 4) return w;
  if (w.endsWith('ing') && w.length > 5) { const r = w.slice(0, -3); return /([bdgmnprt])\1$/.test(r) ? r.slice(0, -1) : r; }
  if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
  return w;
};
const tokens = (s) => String(s || '').toLowerCase().normalize('NFC').split(/[^\p{L}\p{M}\p{N}-]+/u).filter(Boolean)
  .flatMap((w) => (SYNONYMS[w] ? [w, ...SYNONYMS[w].split(' ')] : [w])).filter((w) => !STOP.has(w) && w.length > 1)
  .map(stem);

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

function parse(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const fm = raw.match(/^---\n([\s\S]*?)\n---\n/);
  const meta = {};
  if (fm) fm[1].split('\n').forEach((l) => { const k = l.indexOf(':'); if (k > 0) meta[l.slice(0, k).trim()] = l.slice(k + 1).trim(); });
  const body = fm ? raw.slice(fm[0].length) : raw;
  const id = meta.id || path.basename(file, '.md');
  const sections = [];
  let cur = { heading: 'Overview', lines: [] };
  for (const line of body.split('\n')) {
    if (/^## /.test(line)) { if (cur.lines.join('').trim()) sections.push(cur); cur = { heading: line.slice(3).trim(), lines: [] }; } else if (!/^# /.test(line)) cur.lines.push(line);
  }
  if (cur.lines.join('').trim()) sections.push(cur);
  return { id, title: meta.title || id, systems: meta.systems || '', vehicles: meta.vehicles || '', status: meta.status || 'draft — needs mechanic review',
    sections: sections.map((s) => ({ slug: slug(s.heading), heading: s.heading, text: s.lines.join('\n').trim() })) };
}

let INDEX = null;
function index() {
  if (INDEX) return INDEX;
  const docs = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => f.endsWith('.md') && f !== 'README.md').sort().map((f) => parse(path.join(DIR, f))) : [];
  const units = [];
  for (const d of docs) for (const s of d.sections) {
    const head = tokens(`${d.title} ${d.systems} ${s.heading}`);
    const toks = [...tokens(s.text), ...head, ...head]; // the title and heading count double
    const tf = new Map(); toks.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));
    units.push({ id: `guide:${d.id}#${s.slug}`, doc: d, sec: s, tf, len: toks.length });
  }
  const df = new Map(); units.forEach((u) => u.tf.forEach((n, t) => df.set(t, (df.get(t) || 0) + 1)));
  const avg = units.reduce((a, u) => a + u.len, 0) / Math.max(1, units.length);
  INDEX = { docs, units, df, avg };
  return INDEX;
}

/** The best sections for a query: [{ id, title, section, text, status, score }]. */
function search(query, { limit = 4, maxChars = 1400 } = {}) {
  const ix = index(); const q = [...new Set(tokens(query))];
  if (!q.length || !ix.units.length) return [];
  const N = ix.units.length; const k1 = 1.2; const b = 0.75;
  const scored = ix.units.map((u) => {
    let s = 0;
    for (const t of q) {
      const f = u.tf.get(t); if (!f) continue;
      const idf = Math.log(1 + (N - ix.df.get(t) + 0.5) / (ix.df.get(t) + 0.5));
      s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * u.len) / ix.avg)));
    }
    return { u, s };
  }).filter((x) => x.s > 0).sort((a, b2) => b2.s - a.s).slice(0, limit);
  return scored.map(({ u, s }) => ({ id: u.id, title: u.doc.title, section: u.sec.heading, status: u.doc.status, score: Math.round(s * 100) / 100,
    text: u.sec.text.length > maxChars ? u.sec.text.slice(0, maxChars).replace(/\s+\S*$/, '') + ' …' : u.sec.text }));
}

/** One section by its citation id, for the source sheet. */
function get(id) {
  const u = index().units.find((x) => x.id === id);
  return u ? { id: u.id, title: u.doc.title, section: u.sec.heading, status: u.doc.status, text: u.sec.text } : null;
}

const list = () => index().docs.map((d) => ({ id: d.id, title: d.title, systems: d.systems, sections: d.sections.length }));

module.exports = { search, get, list, tokens, _reset: () => { INDEX = null; } };
