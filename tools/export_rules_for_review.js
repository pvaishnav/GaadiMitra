#!/usr/bin/env node
// Writes the diagnosis rules as JSON rows for tools/rules_review_sheet.py (mechanic review workbook).
const KB = require('../lib/kb');
const E = require('../lib/engine');
const parts = Object.fromEntries(KB.PARTS.map((p) => [p.id, p]));
const V = [['ace', 'light'], ['t407', 'medium'], ['leyland', 'heavy']];
const rows = [];
KB.SYMPTOMS.forEach((s) => s.causes.forEach((c, i) => {
  const costs = V.map(([vid, cls]) => E._causeCost(c, cls, vid));
  rows.push({
    group: s.group, id: s.id, problemHi: s.hi, problemEn: s.en, stop: s.alwaysDanger ? 'Always stop' : (s.danger || []).length ? 'Stop if: ' + s.danger.join(', ').replace(/ ~ /g, ' … ') : '',
    rank: i + 1, causeHi: c.hi, causeEn: c.en, hints: (c.hints || []).join(', '),
    parts: (c.parts || []).map(([id, q]) => `${parts[id].en} × ${q}${parts[id].cat ? '' : ' (sample price)'}`).join('; '),
    labourMin: c.labour ? c.labour[0] : null, labourMax: c.labour ? c.labour[1] : null,
    ace: costs[0] ? `${costs[0].min}–${costs[0].max}` : '', t407: costs[1] ? `${costs[1].min}–${costs[1].max}` : '', truck: costs[2] ? `${costs[2].min}–${costs[2].max}` : '',
    source: costs[0] ? costs[0].priceSource : '',
    says: s.keywords.map(([k]) => k.replace(/ ~ /g, ' … ')).slice(0, 6).join(', '),
  });
}));
process.stdout.write(JSON.stringify(rows));
