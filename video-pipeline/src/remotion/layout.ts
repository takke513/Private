/**
 * 画面のゾーン（場所の割り当て）。要素どうしが重ならないように、置き場所をここで決める。
 * - 上：見出し（M-HEAD-01 の位置から、M-HEAD-02 の大きさ1行ぶん）
 * - 下：字幕（M-SUB-03 の下の余白と M-SUB-04 の帯の高さ）
 * - 中央：絵・スマホの画面（上と下のあいだ）
 * 位置と大きさの数値は、すべて K6 から読んだ style から計算する。ゾーンのあいだのすき間は、字幕の余白（M-SUB-09）を使う。
 */
import type { Style } from "../generator/style";
import { PROVISIONAL } from "../generator/provisional";

export const HEADING_LINE = 1.1; // 見出しの行の高さ（文字の大きさに対する倍率）。1行だけなので折り返さない

export type Zone = { top: number; bottom: number };

/** 赤い丸（M-MARK-01）で囲んだときに、見出しの行の上下にはみ出す分（線の太さ＋余白） */
export function circleExtra(style: Style) {
  return style.tap.stroke * PROVISIONAL.circleStrokeScale + style.heading.inkHeight * CIRCLE_PAD_EM;
}
export const CIRCLE_PAD_EM = 0.05; // 赤い丸の内側の上下の余白（文字の大きさに対する割合）

export function zones(style: Style) {
  const gap = style.subtitle.padding;
  const heading: Zone = {
    top: style.heading.top,
    bottom: style.heading.top + style.heading.inkHeight * HEADING_LINE + circleExtra(style),
  };
  const subtitle: Zone = {
    top: style.height - style.subtitle.bottomMargin - style.subtitle.bandHeight,
    bottom: style.height - style.subtitle.bottomMargin,
  };
  // 見出しがないシーンでも、中央の場所は同じにする（シーンが変わっても絵の位置がずれないように）
  const center: Zone = { top: heading.bottom + gap, bottom: subtitle.top - gap };
  return { heading, subtitle, center, gap };
}

export const height = (z: Zone) => z.bottom - z.top;

/** 2つのゾーンが重なっていないか */
export const overlaps = (a: Zone, b: Zone) => a.top < b.bottom && b.top < a.bottom;
