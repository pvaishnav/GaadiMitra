#!/usr/bin/env python3
"""
Imports the supplier price list (FINAL_LIST_OCT_2026.xlsx) into lib/prices.json, and writes a match report.

Matching: a catalogue code's last block is the price-list part number (CI-28-5415 -> 5415).
  - "TBC ..." or "PRICE ON REQUEST" -> no price (those parts still collect store quotes)
  - a part number listed twice with different prices -> the higher price is used (never undersell), flagged
Usage: python3 tools/import_price_list.py <price_list.xlsx> [report.xlsx]
"""
import json, re, sys, collections, datetime
from pathlib import Path
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

ROOT = Path(__file__).resolve().parent.parent
src = Path(sys.argv[1]); report = Path(sys.argv[2]) if len(sys.argv) > 2 else None

wb = openpyxl.load_workbook(src, read_only=True, data_only=True)
ws = wb.worksheets[0]
head = [str(h or '').strip().upper() for h in next(ws.iter_rows(max_row=1, values_only=True))]
col = {name: i for i, name in enumerate(head)}
price_col = next(i for i, h in enumerate(head) if h.startswith('F.LIST') or 'PRICE' in h)
m = re.search(r'(\d{1,2})\.(\d{1,2})\.(\d{2,4})', head[price_col])
effective = None
if m:
    d, mo, y = map(int, m.groups()); y = y + 2000 if y < 100 else y
    effective = datetime.date(y, mo, d).isoformat()

rows = collections.defaultdict(list)
for r in ws.iter_rows(min_row=2, values_only=True):
    if r[col['PART NO']] is None: continue
    no = str(r[col['PART NO']]).strip()
    raw = r[price_col]
    price = int(round(raw)) if isinstance(raw, (int, float)) and raw > 0 else None
    rows[no].append({'price': price, 'raw': raw, 'desc': ' '.join(str(r[col['PARTICULARS']] or '').split()),
                     'unit': str(r[col['UNIT']] or 'Pcs').strip().capitalize(), 'hsn': r[col['HSN']], 'gst': float(r[col['GST RATE']] or 0.18)})

items = {}
dups = []
for no, rs in rows.items():
    priced = [x['price'] for x in rs if x['price']]
    flag = ''
    if len({x['price'] for x in rs}) > 1: flag = 'dup'; dups.append((no, rs))
    best = max(priced) if priced else None
    if best is None: flag = 'por'
    x = rs[0]
    items[no] = [best, x['unit'], x['hsn'], x['gst'], x['desc'], flag]

out = {'source': src.name, 'effective': effective, 'count': len(items), 'note': 'list price before GST; [price, unit, hsn, gstRate, description, flag]', 'items': items}
(ROOT / 'lib' / 'prices.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print(f'lib/prices.json: {len(items)} part numbers, effective {effective}, {sum(1 for v in items.values() if v[0])} priced, {len(dups)} conflicting duplicates')

if not report: sys.exit(0)

# ----------------------------------------------------------------- report ----
cat = json.loads((ROOT / 'lib' / 'catalogue.json').read_text())['items']
STOP = {'WITH', 'AND', 'FOR', 'TYPE', 'THE', 'ASSY', 'SET', 'PCS', 'N', 'M', 'W'}
def toks(s): return {t for t in re.findall(r'[A-Z0-9]+', str(s or '').upper()) if len(t) > 1 and t not in STOP}
def sim(a, b):
    A, B = toks(a), toks(b)
    return len(A & B) / max(1, min(len(A), len(B)))

used = set()
cat_rows = []
for p in cat:
    no = p['c'].split('-')[-1].lstrip('0')
    name = ' '.join(f"{p['n']} {p['s']}".split())
    if no in items:
        used.add(no)
        v = items[no]
        s = sim(f"{p['n']} {p['s']} {p.get('f', '')}", v[4])
        status = 'No price (TBC / on request)' if v[5] == 'por' else 'Check: two prices in list' if v[5] == 'dup' else 'Check wording' if s < 0.25 else 'Matched'
        cat_rows.append([p['c'], name, v[4], v[0], v[3], v[1], status])
    else:
        cat_rows.append([p['c'], name, None, None, None, None, 'Not in price list'])
only = [[no, v[4], v[0], v[3], v[1], 'No price (TBC / on request)' if v[5] == 'por' else 'Priced'] for no, v in items.items() if no not in used]

FONT = 'Arial'
H = Font(name=FONT, bold=True, color='FFFFFF'); HF = PatternFill('solid', fgColor='0A3D2B'); B = Font(name=FONT); BB = Font(name=FONT, bold=True)
INPUT = Font(name=FONT, color='0000FF')
rep = openpyxl.Workbook()
s0 = rep.active; s0.title = 'Summary'
s1 = rep.create_sheet('Catalogue prices'); s2 = rep.create_sheet('Price list only'); s3 = rep.create_sheet('Duplicates')

def table(ws, header, data, widths, money_cols=(), pct_cols=(), formula_col=None):
    ws.append(header)
    for c in ws[1]: c.font = H; c.fill = HF; c.alignment = Alignment(vertical='center', wrap_text=True)
    for r in data: ws.append(r)
    for i, w in enumerate(widths, 1): ws.column_dimensions[get_column_letter(i)].width = w
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.font = B
            if c.column in money_cols: c.number_format = '₹#,##0;-₹#,##0;-'
            if c.column in pct_cols: c.number_format = '0%'
    ws.freeze_panes = 'A2'; ws.auto_filter.ref = ws.dimensions

table(s1, ['Catalogue code', 'Catalogue name', 'Price-list description', 'List price (₹, before GST)', 'GST rate', 'Unit', 'Status', 'Customer pays incl. GST (₹)'],
      [r + [None] for r in cat_rows], [16, 48, 48, 14, 9, 8, 26, 14], money_cols=(4, 8), pct_cols=(5,))
for i in range(2, len(cat_rows) + 2):
    s1[f'H{i}'] = f'=IF(D{i}="","",ROUND(ROUND(D{i}*(1-Summary!$B$4),0)*(1+E{i}),0))'; s1[f'H{i}'].number_format = '₹#,##0'; s1[f'H{i}'].font = B
    s1[f'D{i}'].font = INPUT
table(s2, ['Part no', 'Price-list description', 'List price (₹, before GST)', 'GST rate', 'Unit', 'Status', 'Customer pays incl. GST (₹)'],
      [r + [None] for r in only], [10, 56, 14, 9, 8, 26, 14], money_cols=(3, 7), pct_cols=(4,))
for i in range(2, len(only) + 2):
    s2[f'G{i}'] = f'=IF(C{i}="","",ROUND(ROUND(C{i}*(1-Summary!$B$4),0)*(1+D{i}),0))'; s2[f'G{i}'].number_format = '₹#,##0'; s2[f'G{i}'].font = B
    s2[f'C{i}'].font = INPUT
dup_rows = [[no, x['desc'], x['price'] if x['price'] else str(x['raw']), max(p['price'] or 0 for p in rs) or None] for no, rs in dups for x in rs]
table(s3, ['Part no', 'Description', 'Price in list (₹)', 'Price the app uses (₹)'], dup_rows, [10, 56, 16, 20], money_cols=(3, 4))

s0['A1'] = 'Price list import: match report'; s0['A1'].font = Font(name=FONT, bold=True, size=14)
s0['A2'] = f'Source: {src.name} (supplier price list, effective {effective}), provided by the user. Catalogue: FULL_CATALOGUE_2025.pdf.'; s0['A2'].font = B
s0['A3'] = 'Rule: CI-xx-NNNN is matched to part no NNNN. The app shows the list price struck through, then list - discount, + GST (extra).'; s0['A3'].font = B
s0['A4'] = 'Discount on list price (edit; must match PRICE_DISCOUNT_PCT on the server)'; s0['A4'].font = B
s0['B4'] = 0.15; s0['B4'].font = INPUT; s0['B4'].number_format = '0%'; s0['B4'].fill = PatternFill('solid', fgColor='FFFF00')
s0['A6'], s0['B6'] = 'Catalogue parts', 'Count'
for c in (s0['A6'], s0['B6']): c.font = H; c.fill = HF
labels = ['Matched', 'Check wording', 'Check: two prices in list', 'No price (TBC / on request)', 'Not in price list']
for i, lab in enumerate(labels, 7):
    s0[f'A{i}'] = lab; s0[f'A{i}'].font = B
    s0[f'B{i}'] = f"=COUNTIF('Catalogue prices'!G:G,A{i})"; s0[f'B{i}'].font = B; s0[f'B{i}'].number_format = '#,##0'
t = 7 + len(labels)
s0[f'A{t}'] = 'Total catalogue parts'; s0[f'A{t}'].font = BB
s0[f'B{t}'] = f'=SUM(B7:B{t-1})'; s0[f'B{t}'].font = BB; s0[f'B{t}'].number_format = '#,##0'
s0[f'A{t+1}'] = 'Share of catalogue with a price'; s0[f'A{t+1}'].font = BB
s0[f'B{t+1}'] = f'=IF(B{t}=0,0,(B7+B8+B9)/B{t})'; s0[f'B{t+1}'].font = BB; s0[f'B{t+1}'].number_format = '0.0%'
s0[f'A{t+3}'], s0[f'B{t+3}'] = 'Price-list parts not in the catalogue', 'Count'
for c in (s0[f'A{t+3}'], s0[f'B{t+3}']): c.font = H; c.fill = HF
s0[f'A{t+4}'] = 'Priced'; s0[f'B{t+4}'] = f"=COUNTIF('Price list only'!F:F,A{t+4})"
s0[f'A{t+5}'] = 'No price (TBC / on request)'; s0[f'B{t+5}'] = f"=COUNTIF('Price list only'!F:F,A{t+5})"
for r in (t + 4, t + 5):
    s0[f'A{r}'].font = B; s0[f'B{r}'].font = B; s0[f'B{r}'].number_format = '#,##0'
notes = ['What to check:', '"Check wording": same part number, different wording in the two files (often abbreviations such as ORVM / side view mirror). Glance at these.',
         '"Check: two prices in list": the part number appears twice with different prices; the app uses the higher one. See the Duplicates sheet.',
         'Blue list prices are inputs: correct one here, then send the corrected list to re-import.']
for i, n in enumerate(notes, t + 7):
    s0[f'A{i}'] = n; s0[f'A{i}'].font = BB if i == t + 7 else B
s0.column_dimensions['A'].width = 70; s0.column_dimensions['B'].width = 12
rep.save(report)
print('report:', report, '| catalogue rows', len(cat_rows), '| price-list only', len(only))
