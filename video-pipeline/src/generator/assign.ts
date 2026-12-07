/**
 * 1文ごとに、どの画面（K5 のシーン S1〜S7）を出すかを決める。
 * - ANTHROPIC_API_KEY があれば Claude に決めさせる（K5 の第2・5・7・8章をそのまま渡す）。
 * - キーがない・失敗したときは、簡単なルールで決める（まず通すため）。
 * - どちらの場合も、見出しの字数・赤くする部分などは K6 の値で最後に検査して直す。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { SCENE_TYPES, type SceneAssignment, type SceneType } from "./types.js";
import type { Style } from "./style.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const K5_PATH = path.resolve(here, "../../../youtube_script_system/knowledge/K5_映像スタイルガイド.md");

const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const BATCH = 60; // 1回で割り当てる文の数

/** K5 から、シーンの種類・見出し・並び方・決め方の章だけを取り出す（数値は含まない） */
function k5Rules(): string {
  const text = fs.readFileSync(K5_PATH, "utf8");
  const s = text.indexOf("## 第2章");
  const e = text.indexOf("## 第9章");
  return s >= 0 && e > s ? text.slice(s, e) : text;
}

const Item = z.object({
  index: z.number().int(),
  scene: z.enum(SCENE_TYPES),
  heading: z.string(),
  red_word: z.string(),
  visual: z.string(),
  os: z.enum(["android", "iphone", "none"]),
});
const Result = z.object({ scenes: z.array(Item) });

function systemPrompt(style: Style): string {
  return `あなたは、シニア向けスマホ解説動画の映像編集者です。
台本の1文ごとに、画面に出すシーンを1つ割り当てます。下の「映像スタイルガイド（K5）」に必ず従ってください。

守ること
- scene は S1〜S7 のどれか1つ。K5 第8章「台本の段落 → シーンの決め方」の表に従う。
- 同じシーンが長く続きすぎないようにし、K5 第7章の並び方に従う。
- heading（画面の上の見出し）は S2・S5・S7 のときだけ書く。それ以外は空文字。
- heading は ${style.heading.maxChars} 字以内（記号も1字）。本文の言葉を使い、本文より強い言い切りにしない。
- red_word は heading の中の一部分をそのまま抜き出す（赤くする1か所）。なければ空文字。
- visual は、その画面に何を描くか・何を映すかを日本語で短く書く（あとで絵を作る人への指示）。参考元チャンネルのキャラクターや人物は描かない。
- os は S3・S4 で、どのスマホの画面か（android / iphone）。それ以外は none。
- 数値（大きさ・色・秒数）は書かない。数値は別の実測値ファイルで決まっている。
- index は入力の番号をそのまま返す。入力のすべての文に1つずつ返す。

# 映像スタイルガイド（K5）の抜粋
${k5Rules()}`;
}

async function assignWithClaude(sentences: string[], style: Style): Promise<SceneAssignment[]> {
  const client = new Anthropic();
  const system = systemPrompt(style);
  const all: SceneAssignment[] = [];
  for (let start = 0; start < sentences.length; start += BATCH) {
    const part = sentences.slice(start, start + BATCH);
    const context = sentences
      .slice(Math.max(0, start - 3), start)
      .map((t, i) => `（前の文 ${start - 3 + i}）${t}`)
      .join("\n");
    const list = part.map((t, i) => `${start + i}: ${t}`).join("\n");
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: "low", format: zodOutputFormat(Result) },
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: `${context ? `参考（すでに割り当て済み）:\n${context}\n\n` : ""}次の文に、1文ずつシーンを割り当ててください。\n${list}`,
        },
      ],
    });
    if (response.stop_reason === "refusal") throw new Error("Claude が割り当てを断りました");
    if (response.stop_reason === "max_tokens") throw new Error("割り当ての出力が長すぎて途中で切れました");
    const parsed = response.parsed_output;
    if (!parsed) throw new Error("Claude の出力を読めませんでした");
    const byIndex = new Map(parsed.scenes.map((s) => [s.index, s]));
    part.forEach((_, i) => {
      const idx = start + i;
      const s = byIndex.get(idx);
      all.push(
        s
          ? { index: idx, scene: s.scene, heading: s.heading, redWord: s.red_word, visual: s.visual, os: s.os }
          : ruleFor(sentences[idx], idx, sentences.length),
      );
    });
    console.log(`  Claude で割り当て: ${Math.min(start + BATCH, sentences.length)}/${sentences.length} 文`);
  }
  return all;
}

/** キーがないときの簡単なルール（キーワードで決める） */
function ruleFor(text: string, index: number, total: number): SceneAssignment {
  const base = { index, heading: "", redWord: "", visual: text, os: "none" as const };
  const pick = (scene: SceneType, extra: Partial<SceneAssignment> = {}): SceneAssignment => ({
    ...base,
    scene,
    ...extra,
  });
  if (index === 0) return pick("S1");
  if (index >= total - 2 || /チャンネル登録|高評価|コメント|次の動画/.test(text)) return pick("S6");
  if (/詐欺|乗っ取|犯罪|盗|悪用|危険|怖い|高額請求/.test(text)) {
    return pick("S5", { heading: headingFrom(text) });
  }
  if (/タップ|押し|開き|選び|画面|設定|ボタン|オン|オフ|スクロール/.test(text)) {
    const os = /iPhone|アイフォン/.test(text) ? "iphone" : /Android|アンドロイド/.test(text) ? "android" : "android";
    return pick("S3", { os });
  }
  if (/結論|まとめ|大事なのは|ポイント|必ず/.test(text)) return pick("S7", { heading: headingFrom(text) });
  if (/なぜ|理由|仕組み|つまり|例えば|たとえ/.test(text)) return pick("S2", { heading: headingFrom(text) });
  return pick(index % 3 === 0 ? "S6" : "S1");
}

function headingFrom(text: string): string {
  return text.replace(/[。！？、\s]/g, ""); // 字数は enforce() で K6 (M-HEAD-07) に合わせて切る
}

/** K6 の値に合わせて、見出しの字数などを最後に直す（AI が守らなかった場合の保険） */
function enforce(a: SceneAssignment, style: Style): SceneAssignment {
  const usesHeading = a.scene === "S2" || a.scene === "S5" || a.scene === "S7";
  let heading = usesHeading ? a.heading.trim() : "";
  if ([...heading].length > style.heading.maxChars) {
    heading = [...heading].slice(0, style.heading.maxChars).join("");
  }
  const redWord = heading && a.redWord && heading.includes(a.redWord) ? a.redWord : "";
  const os = a.scene === "S3" || a.scene === "S4" ? (a.os === "none" ? "android" : a.os) : "none";
  return { ...a, heading, redWord, os };
}

export async function assignScenes(
  sentences: string[],
  style: Style,
): Promise<{ scenes: SceneAssignment[]; by: "claude" | "rules" }> {
  let scenes: SceneAssignment[] | null = null;
  let by: "claude" | "rules" = "rules";
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      scenes = await assignWithClaude(sentences, style);
      by = "claude";
    } catch (e) {
      console.warn(`! Claude での割り当てに失敗したので、簡易ルールで続けます: ${(e as Error).message}`);
    }
  } else {
    console.log("  ANTHROPIC_API_KEY がないので、簡易ルールで割り当てます");
  }
  scenes ??= sentences.map((t, i) => ruleFor(t, i, sentences.length));
  return { scenes: scenes.map((s) => enforce(s, style)), by };
}
