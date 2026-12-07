"""参考フレームの実測スクリプト（字幕帯・見出し・背景色・ラベル・赤枠）。
使い方: python3 -I measure_frames.py <framesフォルダ>
"""
import sys, json, glob, os
from statistics import median
import numpy as np
from PIL import Image

d = sys.argv[1]
frames = sorted(glob.glob(os.path.join(d, '*.jpg')))

def load(n):
    return np.asarray(Image.open(os.path.join(d, n + '.jpg')).convert('RGB')).astype(int)

def hexc(c):
    return '#%02X%02X%02X' % tuple(int(round(v)) for v in c)

def med(px):
    return [float(np.median(px[:, i])) for i in range(3)]

out = {}

# 1) フレームサイズ
sizes = {os.path.basename(f)[:-4]: Image.open(f).size for f in frames}
out['frame_sizes'] = sorted(set(sizes.values()))

# 2) 字幕帯（クリーム色: R,G>=246 かつ 220<=B<=246 かつ B<=G-8）
subs = {}
for f in frames:
    n = os.path.basename(f)[:-4]
    a = load(n)
    H, W, _ = a.shape
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    cream = (r >= 246) & (g >= 246) & (b >= 220) & (b <= 246) & (b <= g - 8)
    dark = a.max(axis=2) < 90
    y0 = int(H * 0.7)
    rows = [y for y in range(y0, H) if (cream[y] | dark[y]).sum() > 0 and cream[y].sum() >= 60]
    if not rows:
        subs[n] = None
        continue
    # 最長の連続区間
    best, cur = [], [rows[0]]
    for y in rows[1:]:
        if y - cur[-1] <= 2:
            cur.append(y)
        else:
            best = max(best, cur, key=len); cur = [y]
    best = max(best, cur, key=len)
    top, bot = best[0], best[-1]
    colfrac = cream[top:bot + 1].mean(axis=0) + dark[top:bot + 1].mean(axis=0)
    cols = np.where(cream[top:bot + 1].mean(axis=0) > 0.3)[0]
    left, right = int(cols.min()), int(cols.max())
    box = a[top:bot + 1, left:right + 1]
    bm = cream[top:bot + 1, left:right + 1]
    tm = dark[top:bot + 1, left:right + 1]
    ty = np.where(tm.any(axis=1))[0]
    tx = np.where(tm.any(axis=0))[0]
    subs[n] = dict(
        band_top=top, band_bottom=bot, band_h=bot - top + 1,
        band_left=left, band_right=right, band_w=right - left + 1,
        band_center_x=(left + right) / 2,
        band_color=hexc(med(box[bm])),
        text_color=hexc(med(box[tm])) if tm.any() else None,
        text_h=int(ty.max() - ty.min() + 1) if len(ty) else None,
        pad_top=int(ty.min()) if len(ty) else None,
        pad_bottom=int(bot - top - ty.max()) if len(ty) else None,
        pad_left=int(tx.min()) if len(tx) else None,
        pad_right=int(right - left - tx.max()) if len(tx) else None,
        bottom_margin=H - 1 - bot,
    )
out['subtitle'] = subs

# 3) 見出し（白背景の図解・設定名カード）: 上部の黒文字・赤文字の帯
head_frames = ['A_02', 'A_03', 'A_06', 'B_01', 'B_02', 'B_06', 'B_07', 'B_08', 'B_09', 'B_10']
heads = {}
for n in head_frames:
    a = load(n)
    H, W, _ = a.shape
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    dark = a.max(axis=2) < 90
    red = (r > 150) & (g < 80) & (b < 80)
    ink = dark | red
    rows = [y for y in range(0, int(H * 0.35)) if ink[y].sum() >= 4]
    if not rows:
        heads[n] = None; continue
    lines, cur = [], [rows[0]]
    for y in rows[1:]:
        if y - cur[-1] <= 3: cur.append(y)
        else: lines.append(cur); cur = [y]
    lines.append(cur)
    lines = [l for l in lines if len(l) >= 15]
    if not lines:
        heads[n] = None; continue
    first = lines[0]
    t, bt = first[0], first[-1]
    cols = np.where(ink[t:bt + 1].any(axis=0))[0]
    redpx = a[t:bt + 1][red[t:bt + 1]]
    heads[n] = dict(
        line1_top=t, line1_bottom=bt, line1_h=bt - t + 1,
        left=int(cols.min()), right=int(cols.max()),
        center_x=(int(cols.min()) + int(cols.max())) / 2,
        n_lines_in_top35pct=len(lines),
        red_color=hexc(med(redpx)) if len(redpx) > 50 else None,
        black_color=hexc(med(a[t:bt + 1][dark[t:bt + 1]])),
    )
out['heading'] = heads

# 4) 背景色（四隅 8x8 の中央値）
def corners(n):
    a = load(n); H, W, _ = a.shape
    ps = [a[2:10, 2:10], a[2:10, W - 10:W - 2], a[H // 2 - 4:H // 2 + 4, W - 10:W - 2]]
    return hexc(med(np.concatenate([p.reshape(-1, 3) for p in ps])))
bg = {}
for n in ['A_02', 'A_03', 'A_06', 'B_01', 'B_02', 'B_06', 'B_09', 'B_10', 'A_07', 'A_08', 'A_10', 'B_04', 'A_04', 'B_03', 'B_05']:
    bg[n] = corners(n)
out['background_corners'] = bg

# 5) スマホ種類ラベル（左上）: 背景と違う色の帯
labels = {}
for n in ['A_07', 'A_08', 'A_10', 'B_04']:
    a = load(n); H, W, _ = a.shape
    region = a[0:60, 0:420]
    bgc = np.array([int(bg[n][i:i + 2], 16) for i in (1, 3, 5)])
    diff = np.abs(region - bgc).sum(axis=2) > 30
    notdark = region.max(axis=2) > 150
    m = diff & notdark
    if m.sum() < 200:
        labels[n] = None; continue
    ys, xs = np.where(m)
    labels[n] = dict(top=int(ys.min()), bottom=int(ys.max()), left=int(xs.min()), right=int(xs.max()),
                     h=int(ys.max() - ys.min() + 1), w=int(xs.max() - xs.min() + 1),
                     color=hexc(med(region[m])))
out['os_label'] = labels

# 6) 押す場所の赤枠（実画面）: 太さと色
boxes = {}
for n in ['A_07', 'A_08', 'A_10', 'B_04']:
    a = load(n); H, W, _ = a.shape
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    red = (r > 170) & (g < 60) & (b < 60)
    ys, xs = np.where(red[60:int(H * 0.86)])
    if len(ys) < 100:
        boxes[n] = None; continue
    ys = ys + 60
    # 水平方向の連続した赤の長さ（縦線の太さ）を各行で測り、中央値を取る
    runs = []
    for y in range(ys.min(), ys.max() + 1):
        row = red[y]
        x = 0
        while x < W:
            if row[x]:
                s = x
                while x < W and row[x]: x += 1
                L = x - s
                if 2 <= L <= 12: runs.append(L)
            x += 1
    boxes[n] = dict(color=hexc(med(a[red])), stroke_px_median=float(median(runs)) if runs else None,
                    red_bbox=[int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())])
out['tap_box'] = boxes

# 7) 暗い場面の明るさ（全体の輝度の中央値, 0-255）
lum = {}
for f in frames:
    n = os.path.basename(f)[:-4]
    a = load(n)
    Y = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
    lum[n] = round(float(np.median(Y)), 1)
out['median_luma'] = lum

# 8) ラベルの帯（色相で検出）: Android=薄い桃色, iPhone=薄い緑
lbl2 = {}
for n in ['A_07', 'A_08', 'A_10']:
    a = load(n); reg = a[:100, :460]
    r, g, b = reg[..., 0], reg[..., 1], reg[..., 2]
    pink = (r > 235) & (g > 140) & (g < 215) & (b > 150) & (b < 225) & (r - g > 30)
    mint = (g > 235) & (r > 150) & (r < 225) & (b > 190) & (b < 240) & (g - r > 25)
    for nm, m in [('android_pink', pink), ('iphone_mint', mint)]:
        rows = [y for y in range(m.shape[0]) if m[y].sum() > 90]
        if len(rows) < 10:
            continue
        top, bot = rows[0], rows[0]
        for y in rows[1:]:
            if y - bot <= 2: bot = y
            else: break
        cols = np.where(m[top:bot + 1].sum(axis=0) > 5)[0]
        lbl2[n] = dict(kind=nm, x0=int(cols.min()), x1=int(cols.max()), y0=top, y1=bot,
                       w=int(cols.max() - cols.min() + 1), h=bot - top + 1,
                       color=hexc(med(reg[top:bot + 1][m[top:bot + 1]])))
out['os_label_by_hue'] = lbl2

# 9) 実際の画面（スクリーンショット）の左右の位置: 背景(M-BG-02)と違う列
scr = {}
for n in ['A_07', 'A_08', 'A_10', 'B_04']:
    a = load(n); H, W, _ = a.shape
    bgc = np.array([int(bg[n][i:i + 2], 16) for i in (1, 3, 5)])
    m = np.abs(a - bgc).sum(axis=2) > 40
    m[:45, :] = False; m[415:, :] = False
    cols = np.where(m.mean(axis=0) > 0.5)[0]
    groups = []; s = p_ = int(cols[0])
    for c in cols[1:]:
        c = int(c)
        if c - p_ > 3: groups.append((s, p_)); s = c
        p_ = c
    groups.append((s, p_))
    groups = [g_ for g_ in groups if g_[1] - g_[0] > 40]
    m2 = np.abs(a - bgc).sum(axis=2) > 40
    g0 = groups[0]
    rows = np.where(m2[:, g0[0] + 10:g0[1] - 10].mean(axis=1) > 0.6)[0]
    scr[n] = dict(screens=[dict(x0=g_[0], x1=g_[1], w=g_[1] - g_[0] + 1) for g_ in groups],
                  y_top=int(rows.min()), y_bottom=int(rows.max()))
out['screen_recording'] = scr

# 10) 怖い場面の白い帯（B_03）: 明るい画素が9割以上の行
a = load('B_03'); Y = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
bright_rows = [y for y in range(0, 120) if (Y[y] > 225).mean() > 0.9]
out['danger_banner_B_03'] = dict(rows_over_90pct_bright=[bright_rows[0], bright_rows[-1]] if bright_rows else None,
                                 color=hexc(med(a[2:8].reshape(-1, 3))))

# 11) 見出しの赤い文字の行（上30%）
hred = {}
for n in ['A_02', 'B_02', 'B_05']:
    a = load(n); H = a.shape[0]
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    red = ((r > 150) & (g < 80) & (b < 80))[:int(H * 0.3)]
    rows = [y for y in range(red.shape[0]) if red[y].sum() >= 3]
    hred[n] = dict(red_rows=[rows[0], rows[-1]], red_glyph_h=rows[-1] - rows[0] + 1) if rows else None
out['heading_red_glyph'] = hred

print(json.dumps(out, ensure_ascii=False, indent=1))
