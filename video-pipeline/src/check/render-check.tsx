/**
 * 描画の検査（npm run check -- [plan.json]）。どれか1つでも見つかったら失敗（終了コード1）。
 * 1. 映像指示（visual）や「絵：」「画面：」の文字が、どのシーンの画面にも出ていないこと
 *    （シーンを実際に HTML に描いて、その中の文字を調べる）
 * 2. 字幕が M-SUB-11 の字数以内で、句読点・小さい文字から始まらないこと
 * 3. 見出しがナレーションの切り抜きでなく、M-HEAD-07 の字数以内であること
 * 4. 上（見出し）・中央（絵・画面）・下（字幕）のゾーンが重なっていないこと、見出しが上のゾーンに収まること
 * 5. 人物は水彩おさむの共通素材だけ：S1・S2・S5・S6 に水彩おさむの絵があり、その絵のファイルが public/ にあること。
 *    コードで描いた絵（svg）や、棒人間の描画コードが残っていないこと
 */
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Plan } from "../generator/types";
import { toRenderPlan } from "../remotion/render-data";
import { SceneView } from "../remotion/scenes/SceneView";
import { ImageComponent } from "../remotion/scenes/parts";
import { zones, overlaps, HEADING_LINE, circleExtra } from "../remotion/layout";
import { badChunks } from "../generator/subtitles";
import { isNarrationClip } from "../generator/heading";

const file = process.argv[2] || "public/plan.json";
const plan = JSON.parse(fs.readFileSync(file, "utf8")) as Plan;
const r = toRenderPlan(plan);
const style = r.style;
const problems: string[] = [];

// 4. ゾーン
const z = zones(style);
if (overlaps(z.heading, z.center)) problems.push("見出しのゾーンと中央のゾーンが重なっています");
if (overlaps(z.center, z.subtitle)) problems.push("中央のゾーンと字幕のゾーンが重なっています");
if (overlaps(z.heading, z.subtitle)) problems.push("見出しのゾーンと字幕のゾーンが重なっています");
if (style.danger.bandHeight > z.center.top) problems.push("怖い場面の白い帯が中央のゾーンにかかっています");

// 5. 棒人間の描画コードが残っていないこと（src/ の中を調べる）
const STICK = /StickFigure|characterFeature|scarf/;
const walk = (d: string): string[] =>
  fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
for (const f of walk(path.resolve("src"))) {
  if (f.endsWith("render-check.tsx")) continue;
  if (STICK.test(fs.readFileSync(f, "utf8"))) problems.push(`棒人間の描画コードが残っています: ${path.relative(process.cwd(), f)}`);
}
const publicDir = path.dirname(path.resolve(file));
for (const [pose, rel] of Object.entries(r.character.poses)) {
  if (!fs.existsSync(path.join(publicDir, rel))) problems.push(`水彩おさむの絵（${pose}）が ${path.join(publicDir, rel)} にありません`);
}
const WITH_OSAMU: Record<string, string> = { S1: "think", S2: "point", S5: "serious", S6: "smile" };

const textOf = (html: string) => html.replace(/<[^>]+>/g, "\n").replace(/&amp;/g, "&");
const counts: Record<string, number> = {};

r.scenes.forEach((rs, i) => {
  const src = plan.scenes[i];
  counts[rs.scene] = (counts[rs.scene] ?? 0) + 1;
  // 1. 画面に出る文字
  const html = renderToStaticMarkup(
    <ImageComponent.Provider value="img">
      <SceneView scene={rs} style={style} character={r.character} />
    </ImageComponent.Provider>,
  );
  // 5. 人物
  if (/<svg/i.test(html)) problems.push(`文 ${i}（${rs.scene}）: コードで描いた絵（svg）が残っています`);
  const pose = WITH_OSAMU[rs.scene];
  if (pose && !html.includes(`data-osamu="${pose}"`)) problems.push(`文 ${i}（${rs.scene}）: 水彩おさむ（${pose}）が描かれていません`);
  const shown = textOf(html);
  if (/(絵|画面)\s*[：:]/.test(shown)) problems.push(`文 ${i}（${rs.scene}）: 「絵：」「画面：」が画面に出ています`);
  const visual = (src.visual ?? "").trim();
  if (visual.length >= 4 && shown.includes(visual)) problems.push(`文 ${i}（${rs.scene}）: 映像指示「${visual}」が画面に出ています`);
  if ("visual" in rs || "text" in rs) problems.push(`文 ${i}: 描画データに映像指示・台本の文が残っています`);
  // 2. 字幕
  for (const c of badChunks(rs.subtitles, style.subtitle.maxChars)) problems.push(`文 ${i}: 字幕の分け方がおかしい「${c}」`);
  if (rs.subtitles.join("") !== (src.text ?? "").trim()) problems.push(`文 ${i}: 字幕をつなげてもナレーションの文と一致しません`);
  // 3. 見出し
  if (rs.heading) {
    if (isNarrationClip(rs.heading, src.text ?? "")) problems.push(`文 ${i}: 見出しがナレーションの切り抜きです「${rs.heading}」`);
    if ([...rs.heading].length > style.heading.maxChars) problems.push(`文 ${i}: 見出しが長すぎます「${rs.heading}」`);
    const size = Math.min(style.heading.inkHeight, style.heading.maxWidth / [...rs.heading].length);
    if (rs.scene === "S2" && style.heading.top + size * HEADING_LINE + circleExtra(style) > z.heading.bottom + 0.5) {
      problems.push(`文 ${i}: 見出しが上のゾーンからはみ出しています`);
    }
  }
});

console.log(`検査したシーン: ${r.scenes.length}（${JSON.stringify(counts)}）`);
console.log(`ゾーン: 見出し ${Math.round(z.heading.top)}〜${Math.round(z.heading.bottom)} / 中央 ${Math.round(z.center.top)}〜${Math.round(z.center.bottom)} / 字幕 ${Math.round(z.subtitle.top)}〜${Math.round(z.subtitle.bottom)} px`);
const headings = r.scenes.filter((s) => s.heading).length;
const dropped = plan.scenes.filter((s, i) => s.heading && !r.scenes[i].heading).length;
console.log(`見出し: ${headings} 枚に表示（ナレーションの切り抜きのため出さなかったもの ${dropped}）`);
if (problems.length) {
  console.error(`::error::描画の検査で ${problems.length} 件の問題が見つかりました`);
  for (const p of problems.slice(0, 50)) console.error(`  - ${p}`);
  process.exit(1);
}
console.log("描画の検査: 問題なし（映像指示の文字なし・字幕の分け方OK・見出しの重複なし・ゾーンの重なりなし・人物は水彩おさむのみ）");
