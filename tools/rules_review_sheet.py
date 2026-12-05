#!/usr/bin/env python3
"""Builds the mechanic review workbook from the live diagnosis rules: node tools/export_rules_for_review.js | python3 tools/rules_review_sheet.py out.xlsx"""
import json, sys
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

rows = json.load(sys.stdin); out = sys.argv[1]
F = 'Arial'; H = Font(name=F, bold=True, color='FFFFFF'); HF = PatternFill('solid', fgColor='0A3D2B'); B = Font(name=F, size=10)
Y = PatternFill('solid', fgColor='FFFF00'); RED = PatternFill('solid', fgColor='FDE2E1'); thin = Side(style='thin', color='D0D7D3')
wb = openpyxl.Workbook()
s0 = wb.active; s0.title = 'How to review'
lines = [
    ('Gaadi Mitra: diagnosis rules for mechanic review', True),
    ('Each row on the "Rules" sheet is one likely cause for one problem, in the order the app shows them (1 = most likely).', False),
    ('Please fill the yellow columns: Correct? (Yes / No / Partly) and your correction (cause, order, parts, labour or price).', False),
    ('"Stop" rows (pink) tell the driver to stop the vehicle. Check these first: missing a danger is the worst mistake.', False),
    ('Estimates = parts + labour, in rupees, incl. GST. "list" = parts priced from the supplier list (15% off + GST); "sample" = placeholder price.', False),
    ('Labour min / max are for a light vehicle (Tata Ace). The app scales labour for bigger vehicles.', False),
    ('Reviewer name, garage and date:', True),
]
for i, (t, b) in enumerate(lines, 1):
    s0[f'A{i}'] = t; s0[f'A{i}'].font = Font(name=F, bold=b, size=14 if i == 1 else 11)
s0['B7'].fill = Y; s0.column_dimensions['A'].width = 110; s0.column_dimensions['B'].width = 40
s0['A9'] = 'Summary'; s0['A9'].font = Font(name=F, bold=True)
summary = [('Rules to review', '=COUNTA(Rules!A:A)-1'), ('Marked Yes', '=COUNTIF(Rules!R:R,"Yes")'), ('Marked No', '=COUNTIF(Rules!R:R,"No")'),
           ('Marked Partly', '=COUNTIF(Rules!R:R,"Partly")'), ('Not yet reviewed', '=B10-B11-B12-B13')]
for i, (lab, f) in enumerate(summary, 10):
    s0[f'A{i}'] = lab; s0[f'A{i}'].font = B; s0[f'B{i}'] = f; s0[f'B{i}'].font = B

ws = wb.create_sheet('Rules')
head = ['Group', 'Problem id', 'Problem (Hindi)', 'Problem (English)', 'When to stop', '#', 'Cause (Hindi)', 'Cause (English)', 'Words that put it first',
        'Parts', 'Labour min (Ace, ₹)', 'Labour max (Ace, ₹)', 'Tata Ace (₹)', 'Tata 407 (₹)', 'Truck (₹)', 'Parts price', 'Driver says (examples)', 'Correct?', 'Mechanic correction']
ws.append(head)
for c in ws[1]: c.font = H; c.fill = HF; c.alignment = Alignment(wrap_text=True, vertical='center')
for r in rows:
    ws.append([r['group'], r['id'], r['problemHi'], r['problemEn'], r['stop'], r['rank'], r['causeHi'], r['causeEn'], r['hints'], r['parts'],
               r['labourMin'], r['labourMax'], r['ace'], r['t407'], r['truck'], r['source'], r['says'], None, None])
widths = [12, 14, 30, 30, 26, 4, 40, 40, 22, 40, 11, 11, 12, 12, 12, 10, 36, 11, 40]
for i, w in enumerate(widths, 1): ws.column_dimensions[get_column_letter(i)].width = w
for row in ws.iter_rows(min_row=2):
    stop = bool(row[4].value)
    for c in row:
        c.font = B; c.alignment = Alignment(wrap_text=True, vertical='top'); c.border = Border(bottom=thin)
        if stop and c.column <= 17: c.fill = RED
    row[17].fill = Y; row[18].fill = Y
    for c in (row[10], row[11]): c.number_format = '#,##0'
dv = DataValidation(type='list', formula1='"Yes,No,Partly"', allow_blank=True); ws.add_data_validation(dv); dv.add(f'R2:R{len(rows) + 1}')
ws.freeze_panes = 'C2'; ws.auto_filter.ref = ws.dimensions
wb.save(out); print(out, len(rows), 'rules')
