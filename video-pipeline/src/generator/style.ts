/**
 * K6（映像の実測値）を、実行するたびにそのまま読み込んで、動画で使う形に直す。
 *
 * ルール（K6 と同じ）
 * - このファイルには、実測値を1つも書き写さない。値はすべて K6 の表から ID で読む。
 * - K6 に必要な ID がない・読めないときは、推測で埋めずにエラーで止める。
 * - K6 の値を変えたいときは、K6 を実測で直す（変更履歴つき）。このファイルは直さない。
 *
 * 読み方
 * - 「中央値 X」と書いてあれば X を使う。
 * - 「≒ X」と書いてあれば X を使う（M-HEAD-06 など、K6 自身がまとめた値）。
 * - 「A〜B」だけなら A と B の真ん中を使う。
 * - 長さ（px）は K6 のフレーム（M-FR-01）に対する値なので、出力する動画の高さに合わせて拡大する。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const K6_PATH = path.resolve(
  here,
  "../../../youtube_script_system/knowledge/K6_映像実測値.md",
);

type Row = { id: string; cells: string[] };

function loadRows(file: string): Map<string, Row> {
  if (!fs.existsSync(file)) {
    throw new Error(`K6 が見つかりません: ${file}`);
  }
  const rows = new Map<string, Row>();
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\|\s*(M-[A-Z]+-\d+)\s*\|(.*)\|\s*$/);
    if (!m) continue;
    rows.set(m[1], { id: m[1], cells: m[2].split("|").map((c) => c.trim()) });
  }
  return rows;
}

class K6 {
  private rows: Map<string, Row>;
  constructor(file = K6_PATH) {
    this.rows = loadRows(file);
  }
  /** 実測値の列（項目名の次の列）を返す */
  value(id: string): string {
    const row = this.rows.get(id);
    if (!row) throw new Error(`K6 に ${id} がありません（推測で埋めずに止めます）`);
    return row.cells[1];
  }
  /** 「1920×1080 換算」などのすべての列 */
  cells(id: string): string[] {
    const row = this.rows.get(id);
    if (!row) throw new Error(`K6 に ${id} がありません（推測で埋めずに止めます）`);
    return row.cells;
  }
  /** 数値を1つ読む（中央値 > ≒ > 範囲の真ん中 > 最初の数） */
  num(id: string, cell = this.value(id)): number {
    const med = cell.match(/中央値\s*([\d.]+)/);
    if (med) return Number(med[1]);
    const approx = cell.match(/≒\s*([\d.]+)/);
    if (approx) return Number(approx[1]);
    const range = cell.match(/([\d.]+)\s*〜\s*([\d.]+)/);
    if (range) return (Number(range[1]) + Number(range[2])) / 2;
    const first = cell.match(/([\d.]+)/);
    if (first) return Number(first[1]);
    throw new Error(`K6 の ${id} から数値を読めません: ${cell}`);
  }
  /** 範囲の最大（「13〜21字」→ 21） */
  max(id: string): number {
    const cell = this.value(id);
    const range = cell.match(/([\d.]+)\s*〜\s*([\d.]+)/);
    if (range) return Number(range[2]);
    return this.num(id, cell);
  }
  /** 色を読む。「≒ #xxxxxx」があればそれ、なければ最初の色 */
  color(id: string): string {
    const cell = this.value(id);
    const approx = cell.match(/≒\s*(#[0-9A-Fa-f]{6})/);
    if (approx) return approx[1];
    const first = cell.match(/#[0-9A-Fa-f]{6}/);
    if (!first) throw new Error(`K6 の ${id} から色を読めません: ${cell}`);
    return first[0];
  }
  /** 「幅 337 × 高さ 42」の最初の組 */
  box(id: string): { w: number; h: number } {
    const cell = this.value(id);
    const m = cell.match(/幅\s*([\d.]+)\s*×\s*高さ\s*([\d.]+)/);
    if (!m) throw new Error(`K6 の ${id} から幅・高さを読めません: ${cell}`);
    return { w: Number(m[1]), h: Number(m[2]) };
  }
  /** 「（幅 446、…）」「高さ 76」のような名前つきの数 */
  named(id: string, name: string): number {
    const cell = this.value(id);
    const m = cell.match(new RegExp(`${name}\\s*([\\d.]+)`));
    if (!m) throw new Error(`K6 の ${id} から「${name}」を読めません: ${cell}`);
    return Number(m[1]);
  }
  /** 「854×480」のような大きさ（列を指定） */
  size(id: string, cellIndex: number): { w: number; h: number } {
    const cell = this.cells(id)[cellIndex];
    const m = cell?.match(/(\d+)\s*×\s*(\d+)/);
    if (!m) throw new Error(`K6 の ${id} から大きさを読めません: ${cell}`);
    return { w: Number(m[1]), h: Number(m[2]) };
  }
}

/** 明るさ（0〜255）を灰色に直す（M-LUMA の値をそのまま背景の明るさに使う） */
function grayFromLuma(luma: number): string {
  const v = Math.max(0, Math.min(255, Math.round(luma)))
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
  return `#${v}${v}${v}`;
}

export type Style = ReturnType<typeof loadStyle>;

/**
 * K6 から、動画で使う値をまとめて作る。
 * 返す値の px は、すべて出力する動画（M-FR-01 の換算列）の大きさに合わせたもの。
 */
export function loadStyle(file = K6_PATH) {
  const k = new K6(file);

  // M-FR-01: 測ったフレームの大きさ（実測値の列）と、出力の大きさ（1920×1080 換算の列）
  const frame = k.size("M-FR-01", 1);
  const output = k.size("M-FR-01", 3);
  const s = output.h / frame.h; // 測ったフレーム → 出力 への倍率
  const px = (v: number) => Math.round(v * s * 10) / 10;

  const lblAndroid = k.box("M-LBL-02");
  const lblIphone = k.box("M-LBL-04");

  return {
    source: path.relative(process.cwd(), file),
    width: output.w,
    height: output.h,
    subtitle: {
      bottomMargin: px(k.num("M-SUB-03")),
      bandHeight: px(k.num("M-SUB-04")),
      bandColor: k.color("M-SUB-06"),
      textColor: k.color("M-SUB-07"),
      inkHeight: px(k.num("M-SUB-08")),
      padding: px(k.num("M-SUB-09")),
      charWidth: px(k.num("M-SUB-10")),
      maxChars: k.max("M-SUB-11"),
      maxWidth: px(k.num("M-SUB-12")),
      lines: k.num("M-SUB-13"),
    },
    heading: {
      top: px(k.num("M-HEAD-01")),
      inkHeight: px(k.num("M-HEAD-02")),
      maxWidth: px(k.max("M-HEAD-03")),
      black: k.color("M-HEAD-05"),
      red: k.color("M-HEAD-06"),
      maxChars: k.max("M-HEAD-07"),
    },
    bg: {
      diagram: k.color("M-BG-01"),
      screen: k.color("M-BG-02"),
      navigator: k.color("M-BG-03"),
      brightScene: grayFromLuma(k.num("M-LUMA-02")),
      nightScene: grayFromLuma(k.num("M-LUMA-03")),
      dangerScene: grayFromLuma(k.num("M-LUMA-04")),
    },
    label: {
      androidColor: k.color("M-LBL-01"),
      android: { w: px(lblAndroid.w), h: px(lblAndroid.h) },
      iphoneColor: k.color("M-LBL-03"),
      iphone: { w: px(lblIphone.w), h: px(lblIphone.h) },
    },
    tap: {
      color: k.color("M-TAP-01"),
      stroke: px(k.num("M-TAP-02")),
      maxPerScreen: k.max("M-MARK-02"),
    },
    screen: {
      width: px(k.named("M-SCR-01", "幅")),
    },
    mark: {
      maxCircles: k.max("M-MARK-01"),
    },
    danger: {
      bandHeight: px(k.named("M-DNG-01", "高さ")),
      bandColor: k.color("M-DNG-02"),
      inkHeight: px(k.num("M-DNG-03")),
    },
  };
}
