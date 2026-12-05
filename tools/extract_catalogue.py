"""
Extract the CI parts catalogue PDF into lib/catalogue.json.

Each product card has: a part name (dark bold text), specs (dark text), the vehicles it fits
(pink text), a code like "CI - 33 - 1517" and a pack size. Each page has a header naming the
vehicle family. Usage:  python3 tools/extract_catalogue.py FULL_CATALOGUE_2025.pdf lib/catalogue.json
Needs: pip install pdfplumber
"""
import json, re, sys
import pdfplumber

PINK = (0.929, 0.153, 0.565)
CODE_RE = re.compile(r'^CI\s*-\s*(\d+)\s*-\s*(\d+)$')

def is_pink(c):
    try: return c and len(c) == 3 and all(abs(a - b) < 0.06 for a, b in zip(c, PINK))
    except TypeError: return False

def lines_of(words):
    """Group words into lines by their top position."""
    words = sorted(words, key=lambda w: (round(w['top']), w['x0']))
    out = []
    for w in words:
        if out and abs(out[-1][0] - w['top']) < 3: out[-1][1].append(w)
        else: out.append([w['top'], [w]])
    return [(t, ' '.join(x['text'] for x in sorted(ws, key=lambda z: z['x0']))) for t, ws in out]

def page_cards(page, pno):
    words = page.extract_words(extra_attrs=['non_stroking_color', 'size', 'fontname'], keep_blank_chars=False)
    header = ' '.join(w['text'] for w in words if 'HandelGothic' in w['fontname'] and w['top'] < 110)
    # codes: join consecutive words on a line that form "CI - nn - nnnn"
    codes = []
    for top, ws in [(t, ws) for t, ws in _line_groups(words)]:
        ws = sorted(ws, key=lambda z: z['x0'])
        i = 0
        while i < len(ws):
            if ws[i]['text'].upper().startswith('CI'):
                txt = ''; j = i
                while j < len(ws) and j < i + 6:
                    txt = (txt + ' ' + ws[j]['text']).strip()
                    m = CODE_RE.match(re.sub(r'\s+', ' ', txt.upper()).replace('CI-', 'CI -'))
                    m = m or CODE_RE.match(re.sub(r'\s*-\s*', ' - ', txt.upper()))
                    if m:
                        codes.append({'code': f'CI-{m.group(1)}-{m.group(2)}', 'x0': ws[i]['x0'], 'top': ws[i]['top']})
                        i = j; break
                    j += 1
            i += 1
    if not codes: return []
    # columns = distinct code x positions
    xs = sorted(set(round(c['x0'] / 20) * 20 for c in codes))
    def col_of(x):
        best = None
        for cx in xs:
            if x >= cx - 12 and (best is None or cx > best): best = cx
        return best
    for c in codes: c['col'] = col_of(c['x0'])
    cards = {id(c): {'c': c, 'dark': [], 'pink': [], 'pack': ''} for c in codes}
    for w in words:
        if 'HandelGothic' in w['fontname'] or w['size'] < 6.5: continue  # header, watermark
        if w['top'] < 72 and w['text'].upper() in ('AUTO', 'PARTS'): continue  # page label next to the logo
        t = w['text']
        if CODE_RE.match(t) or t in ('-',) or t.upper() == 'CI' or re.fullmatch(r'\d{2,6}', t) and False: pass
        col = col_of(w['x0'])
        if col is None: continue
        below = [c for c in codes if c['col'] == col and c['top'] >= w['top'] - 1]
        if not below: continue
        c = min(below, key=lambda z: z['top'])
        card = cards[id(c)]
        if abs(w['top'] - c['top']) < 3:  # the code line itself: code parts and pack size
            if re.search(r'pcs', t, re.I): card['pack'] = t
            continue
        (card['pink'] if is_pink(w['non_stroking_color']) else card['dark']).append(w)
    out = []
    for card in cards.values():
        dark = [l for _, l in lines_of(card['dark']) if l.strip() and l.strip() != 'R']
        pink = [l for _, l in lines_of(card['pink']) if l.strip()]
        dark = [re.sub(r'\s+R$', '', l).strip() for l in dark]
        if not dark and not pink: continue
        m = re.match(r'(\d+)', card['pack'])
        out.append({
            'code': card['c']['code'], 'page': pno,
            'name': dark[0] if dark else '', 'spec': ' '.join(dark[1:]),
            'fits': ' '.join(pink), 'pageHeader': header,
            'pack': int(m.group(1)) if m else None,
        })
    return out

def _line_groups(words):
    ws = sorted(words, key=lambda w: (round(w['top']), w['x0']))
    groups = []
    for w in ws:
        if groups and abs(groups[-1][0] - w['top']) < 3: groups[-1][1].append(w)
        else: groups.append([w['top'], [w]])
    return groups

def main(src, dst):
    items = []
    with pdfplumber.open(src) as pdf:
        for i, page in enumerate(pdf.pages, start=1):
            try: items.extend(page_cards(page, i))
            except Exception as e: print('page', i, 'failed:', e, file=sys.stderr)
    seen = {}
    for it in items:  # keep first occurrence of each code
        seen.setdefault(it['code'], it)
    data = sorted(seen.values(), key=lambda x: (x['page'], x['code']))
    headers = {}
    for x in data: headers[str(x['page'])] = x.pop('pageHeader')
    out = {'source': src.split('/')[-1], 'count': len(data), 'headers': headers,
           'items': [{'c': x['code'], 'n': x['name'], 's': x['spec'], 'f': x['fits'], 'p': x['page'], 'k': x['pack']} for x in data]}
    json.dump(out, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('extracted', len(data), 'parts from', len(items), 'cards')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
