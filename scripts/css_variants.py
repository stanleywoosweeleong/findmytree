"""Generate the CSS variants at the end of static/style.css from the rules above them.

1. Daylight (phones): larger small text and darker low-contrast text colours.
2. Dark mode (html[data-theme=dark]): every colour with its lightness inverted,
   keeping its hue, so the whole app follows without hand-written overrides.
3. Text size (html[data-size=large|xl]): every font size scaled up.

Run after changing static/style.css:  python3 scripts/css_variants.py
Edit this script, not the generated blocks.
"""
import colorsys, pathlib, re

P = pathlib.Path(__file__).resolve().parent.parent / 'static' / 'style.css'
BEGIN = '/* BEGIN generated: {} */'
END = '/* END generated: {} */'


def strip_generated(css):
    old = css.find('/* Daylight reading on phones')  # block from an earlier version of this script
    if old >= 0:
        css = css[:old]
    for name in ('daylight', 'themes'):
        b, e = BEGIN.format(name), END.format(name)
        while b in css:
            i, j = css.index(b), css.index(e) + len(e)
            css = css[:i] + css[j:]
    return css.rstrip() + '\n'


def rules(text):
    """(media or None, selector, body) for every plain rule, in source order."""
    out = []

    def parse(t, media):
        i = 0
        while i < len(t):
            j = t.find('{', i)
            if j < 0:
                break
            depth, k = 1, j + 1
            while depth:
                depth += {'{': 1, '}': -1}.get(t[k], 0)
                k += 1
            head = re.sub(r'/\*.*?\*/', '', t[i:j], flags=re.S).strip()
            body = t[j + 1:k - 1]
            if head.startswith('@media'):
                parse(body, head)
            elif not head.startswith('@'):
                out.append((media, head, body))
            i = k
    parse(text, None)
    return out


def split_selectors(sel):
    parts, depth, cur = [], 0, ''
    for ch in sel:
        if ch == '(':
            depth += 1
        elif ch == ')':
            depth -= 1
        if ch == ',' and depth == 0:
            parts.append(cur.strip())
            cur = ''
        else:
            cur += ch
    parts.append(cur.strip())
    return [p for p in parts if p]


def scoped(sel, attr):
    out = []
    for s in split_selectors(sel):
        if s.startswith(':root'):
            out.append('html' + attr + s[5:])
        elif re.match(r'html\b', s):
            out.append('html' + attr + s[4:])
        else:
            out.append(f'html{attr} {s}')
    return ','.join(out)


def wrap(media, text):
    return f'{media}{{{text}}}' if media else text


# ---- colour helpers -------------------------------------------------------
def parse_hex(h):
    h = h.lstrip('#')
    if len(h) in (3, 4):
        h = ''.join(c * 2 for c in h)
    rgb = tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
    alpha = h[6:8] if len(h) == 8 else ''
    return rgb, alpha


def lum(rgb):
    def ch(c):
        c /= 255
        return c / 12.92 if c <= .03928 else ((c + .055) / 1.055) ** 2.4
    r, g, b = (ch(c) for c in rgb)
    return .2126 * r + .7152 * g + .0722 * b


def contrast_on_white(rgb):
    return 1.05 / (lum(rgb) + .05)


def darken(h, target=7.0):
    rgb, _ = parse_hex(h)
    dark = (0x1d, 0x33, 0x28)
    for t in range(0, 101, 2):
        c = tuple(round(a + (b - a) * t / 100) for a, b in zip(rgb, dark))
        if contrast_on_white(c) >= target:
            return '#%02x%02x%02x' % c
    return '#1d3328'


def to_dark(rgb):
    r, g, b = (c / 255 for c in rgb)
    hue, light, sat = colorsys.rgb_to_hls(r, g, b)
    if (max(rgb) - min(rgb)) / 255 < .08:   # greys, white, near-white: a faint green tint
        hue, sat = 145 / 360, .10
    light = .09 + (1 - light) * .83
    sat = min(sat, .55)
    r, g, b = colorsys.hls_to_rgb(hue, light, sat)
    return tuple(round(c * 255) for c in (r, g, b))


COLOR_PROPS = {'color', 'background', 'background-color', 'background-image', 'border', 'border-color',
               'border-top', 'border-right', 'border-bottom', 'border-left', 'border-top-color',
               'border-bottom-color', 'border-left-color', 'border-right-color', 'outline', 'outline-color',
               'fill', 'stroke', 'caret-color', 'text-decoration-color', 'accent-color'}
NAMED = {'white': '#ffffff', 'black': '#000000'}
COLOR_RE = re.compile(r'#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3,4}\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b')


def dark_value(v):
    def sub(m):
        c = m.group(0)
        if c in NAMED:
            c = NAMED[c]
        if c.startswith('rgb'):
            nums = [x.strip() for x in c[c.index('(') + 1:-1].split(',')]
            rgb = tuple(int(float(x)) for x in nums[:3])
            r = to_dark(rgb)
            return f'rgba({r[0]},{r[1]},{r[2]},{nums[3]})' if len(nums) > 3 else '#%02x%02x%02x' % r
        rgb, alpha = parse_hex(c)
        return '#%02x%02x%02x' % to_dark(rgb) + alpha
    return COLOR_RE.sub(sub, v)


def declarations(body):
    for d in body.split(';'):
        if ':' in d:
            k, v = d.split(':', 1)
            yield k.strip(), v.strip()


# ---- 1. daylight ----------------------------------------------------------
SIZE = {8: 12, 9: 12, 10: 12, 11: 13, 12: 14, 13: 15, 14: 15}
DAYLIGHT_EXTRA = '''
:root{font-weight:500;-webkit-text-size-adjust:100%}
input,select,textarea,.filters input,.filters select{font-size:16px}
::placeholder{color:#5f7064;opacity:1}
.stats article>span,.growth-year,.eyebrow{font-weight:800;letter-spacing:.8px}
label,.detail-grid small,.record p,.history small,.growth-item small,.badge{font-weight:600}
.hint{color:#3f5446;line-height:1.55}
.record h3{font-size:17px}
.sidebar .nav{font-size:12px;font-weight:700;color:#3f5446}
.sidebar .nav.active{color:#174a31}
.nav span[id]:not(:empty){font-size:11px}
.sync-bar strong{font-size:14px;font-weight:700}
.header-actions button{font-size:14px;font-weight:700}
.stats strong{font-weight:700}
h1{font-weight:800}
.account-box .staff{font-size:14px}
.account-box.signed-in .staff{font-size:13px}
.header-actions{grid-auto-columns:minmax(0,1fr)}
.header-actions button{text-align:center;padding-inline:6px}
.stats article>span{letter-spacing:.4px}
'''


def daylight(base):
    out = []
    for media, sel, body in rules(base):
        if media and not any(w in media for w in ('700px', '1150px')):
            continue
        if 'printing' in sel or '::backdrop' in sel or 'leaflet' in sel:
            continue
        decl = []
        m = re.search(r'(?:^|;)\s*font-size:\s*(\d+)px', body)
        if m and int(m.group(1)) in SIZE:
            decl.append(f'font-size:{SIZE[int(m.group(1))]}px')
        m = re.search(r'(?:^|;)\s*color:\s*(#[0-9a-fA-F]{3,6})\b', body)
        if m:
            c = contrast_on_white(parse_hex(m.group(1))[0])
            if 1.8 < c < 7:
                decl.append(f'color:{darken(m.group(1))}')
        if decl:
            out.append(f'{sel}{{{";".join(decl)}}}')
    return '@media(max-width:700px){\n' + '\n'.join(out) + DAYLIGHT_EXTRA + '}'


# ---- 2 and 3. dark mode and text size --------------------------------------
DARK = '[data-theme="dark"]'
DARK_EXTRA = '''
html[data-theme="dark"]{color-scheme:dark;background:#0d1310}
html[data-theme="dark"] .leaflet-tile-pane{filter:brightness(.78) contrast(1.08)}
html[data-theme="dark"] img.detail-photo,html[data-theme="dark"] .growth-photos img{filter:brightness(.92)}
'''
SIZES = {'large': 1.15, 'xl': 1.3}


def themes(base):
    out = []
    for media, sel, body in rules(base):
        if media and ('print' in media):
            continue
        if 'printing' in sel or 'cert' in sel:
            continue
        # Every colour declaration is repeated (changed or not), so a later rule
        # such as a phone 'background:none' still wins over an earlier colour.
        decl = [(k, v) for k, v in declarations(body) if k in COLOR_PROPS]
        dark = [f'{k}:{dark_value(v)}' for k, v in decl]
        if dark and any(dark_value(v) != v for k, v in decl) or (dark and any(re.search(r'\b(none|transparent|0|inherit|currentColor)\b', v) for k, v in decl)):
            out.append(wrap(media, f'{scoped(sel, DARK)}{{{";".join(dark)}}}'))
    for name, factor in SIZES.items():
        attr = f'[data-size="{name}"]'
        out.append(f'html{attr} body{{font-size:{round(16 * factor * 2) / 2}px}}')
        for media, sel, body in rules(base):
            if media and 'print' in media:
                continue
            if 'printing' in sel or 'cert' in sel:
                continue
            m = re.search(r'(?:^|;)\s*font-size:\s*(\d+(?:\.\d+)?)px', body)
            if m:
                out.append(wrap(media, f'{scoped(sel, attr)}{{font-size:{round(float(m.group(1)) * factor * 2) / 2}px}}'))
        out.append(f'html{attr} .header-actions button{{white-space:normal}}')
        # The phone tab bar and top bar have fixed room: their labels stay compact.
        out.append(f'@media(max-width:700px){{html{attr} .sidebar .nav{{font-size:12.5px}}html{attr} .sidebar .nav span[id]:not(:empty){{font-size:11px}}html{attr} .account-box .staff{{font-size:14px}}html{attr} .brand span{{font-size:20px}}}}')
    return '\n'.join(out) + DARK_EXTRA


def main():
    base = strip_generated(P.read_text())
    day = BEGIN.format('daylight') + '\n' + daylight(base) + '\n' + END.format('daylight') + '\n'
    with_day = base + day
    th = BEGIN.format('themes') + '\n' + themes(with_day) + END.format('themes') + '\n'
    P.write_text(with_day + th)
    print('daylight and themes regenerated')


if __name__ == '__main__':
    main()
