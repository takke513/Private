/**
 * 描画に渡すデータ。plan.json から「画面に出してよいもの」だけを選んで作る。
 *
 * - 映像指示（visual：「絵：…」「画面：…」の作り手向けメモ）と、台本の文そのもの（text）は、ここで取り除く。
 *   描画のコードはこの型（RenderScene）しか受け取らないので、映像指示を画面に出すことはできない。
 * - 画面に出る文字は、見出し（heading）・字幕（subtitles）・スマホの種類のラベルだけ。
 * - 念のため、画面に出る文字に「絵：」「画面：」で始まるものがあれば、エラーで止める。
 * - 見出しがナレーションの切り抜き（字幕とほぼ同じ文言）なら、見出しを出さない（見出し＝キーフレーズ、字幕＝全文）。
 *   見出しがなくなった設定名カード（S7）は、白い背景の図解（S2）として描く。
 * - 字幕は、台本の文から、句の切れ目で分け直す（古い plan.json でも、今の分け方になる）。
 */
import type { Plan, PlanScene } from "../generator/types";
import type { Style } from "../generator/style";
import type { Character } from "../generator/assets";
import { chunkSubtitle } from "../generator/subtitles";
import { isNarrationClip } from "../generator/heading";

export type RenderScene = {
  index: number;
  scene: PlanScene["scene"];
  heading: string;
  redWord: string;
  os: PlanScene["os"];
  subtitles: string[];
  audio: string | null;
  durationInFrames: number;
};

export type RenderPlan = {
  fps: number;
  width: number;
  height: number;
  bgm: string | null;
  style: Style;
  /** 水彩おさむ（共通素材）。棒人間は使わない */
  character: Character;
  scenes: RenderScene[];
};

const NOTE_PREFIX = /^\s*(絵|画面)\s*[：:]/;

export function toRenderPlan(plan: Plan): RenderPlan {
  const scenes = plan.scenes.map((s): RenderScene => {
    const sentence = s.text ?? s.subtitles.join("");
    let heading = s.heading ?? "";
    const visual = (s.visual ?? "").trim();
    if (heading && (isNarrationClip(heading, sentence) || heading.trim() === visual)) heading = "";
    // 見出しの先頭の丸数字（①②③…）は、その文が「1つ目」「2つ目」などの区切りを言うときだけ残す（「①3つの確認」のような誤りを防ぐ）
    const circled = heading.match(/^([①-⑨])\s*/);
    if (circled && !/(\d|[一二三四五六七八九])つ目/.test(sentence)) heading = heading.slice(circled[0].length);
    const redWord = heading && s.redWord && heading.includes(s.redWord) ? s.redWord : "";
    const scene = s.scene === "S7" && !heading ? "S2" : s.scene;
    const r: RenderScene = {
      index: s.index,
      scene,
      heading,
      redWord,
      os: s.os,
      subtitles: chunkSubtitle(sentence, plan.style.subtitle.maxChars),
      audio: s.audio,
      durationInFrames: s.durationInFrames,
    };
    for (const t of [r.heading, r.redWord, ...r.subtitles]) {
      if (NOTE_PREFIX.test(t)) throw new Error(`文 ${s.index}: 映像指示のような文字が画面に出ようとしています: ${t}`);
    }
    return r;
  });
  if (!plan.character?.poses) throw new Error("plan.json に水彩おさむの素材（character）がありません。npm run generate で作り直してください");
  return { fps: plan.fps, width: plan.width, height: plan.height, bgm: plan.bgm, style: plan.style, character: plan.character, scenes };
}
