/**
 * 1文ごとに、どの画面（K5 のシーン S1〜S7）を出すかを決める。
 * - ANTHROPIC_API_KEY があれば Claude に決めさせる（K5 の第2・5・7・8章をそのまま渡す）。
 * - キーがない・失敗したときは、簡単なルールで決める（まず通すため）。
 * - どちらの場合も、見出しの字数・赤くする部分などは K6 の値で最後に検査して直す。
 *
 * 費用を抑える工夫
 * - 複数の文をまとめて1回で割り当てる（BATCH 文ずつ）。共通の指示文はプロンプトキャッシュで2回目から安く読む。
 * - 割り当て済みの文は .cache に保存し、同じ文・同じ前の文・同じモデル・同じ指示文なら Claude を呼ばない。
 * - 失敗したまとまりだけを簡易ルールにし、全体をやり直さない（簡易ルールの結果は保存しないので、次の実行で Claude に再挑戦する）。
 * - モデルの初期値は claude-sonnet-5-5（割り当ては「7種類から選ぶ＋短い見出し」の作業なので）。CLAUDE_MODEL で変えられる。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { SCENE_TYPES, type SceneAssignment, type SceneType } from "./types.js";
import type { Style } from "./style.js";
import { hashKey, readJson, writeJson } from "./cache.js";
import type { CostTracker } from "./cost.js";
import { isNarrationClip } from "./heading.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const K5_PATH = path.resolve(here, "../../../youtube_script_system/knowledge/K5_映像スタイルガイド.md");

export const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
export const BATCH = Number(process.env.ASSIGN_BATCH || 60); // 1回で割り当てる文の数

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

export function systemPrompt(style: Style): string {
  return `あなたは、シニア向けスマホ解説動画の映像編集者です。
台本の1文ごとに、画面に出すシーンを1つ割り当てます。下の「映像スタイルガイド（K5）」に必ず従ってください。

守ること
- scene は S1〜S7 のどれか1つ。K5 第8章「台本の段落 → シーンの決め方」の表に従う。
- 同じシーンが長く続きすぎないようにし、K5 第7章の並び方に従う。
- heading（画面の上の見出し）は S2・S5・S7 のときだけ書く。それ以外は空文字。
- heading は ${style.heading.maxChars} 字以内（記号も1字）の短いキーフレーズ（例：設定の名前、守ること、大事な言葉）。字幕にナレーションの全文が出るので、文の一部をそのまま切り取った見出しにしない（文の頭をそのまま使わない）。本文より強い言い切りにしない。
- red_word は heading の中の一部分をそのまま抜き出す（赤くする1か所）。なければ空文字。
- visual は、その画面に何を描くか・何を映すかを、日本語で30字以内で短く書く（あとで絵を作る人への指示）。参考元チャンネルのキャラクターや人物は描かない。
- os は S3・S4 で、どのスマホの画面か（android / iphone）。それ以外は none。
- 数値（大きさ・色・秒数）は書かない。数値は別の実測値ファイルで決まっている。
- index は入力の番号をそのまま返す。入力のすべての文に1つずつ返す。

# 映像スタイルガイド（K5）の抜粋
${k5Rules()}`;
}

type Cached = Omit<SceneAssignment, "index">;

/** 割り当ての保存の鍵：モデル・指示文・前の文・その文が同じなら、同じ結果を使う */
function assignKey(system: string, sentences: string[], i: number) {
  return hashKey("assign-v1", CLAUDE_MODEL, hashKey(system), sentences[i - 1] ?? "", sentences[i]);
}

async function callClaude(
  client: Anthropic,
  system: string,
  sentences: string[],
  indices: number[],
  cost: CostTracker,
): Promise<Map<number, Cached>> {
  const first = indices[0];
  const context = sentences
    .slice(Math.max(0, first - 3), first)
    .map((t, k) => `（前の文 ${Math.max(0, first - 3) + k}）${t}`)
    .join("\n");
  const list = indices.map((i) => `${i}: ${sentences[i]}`).join("\n");
  const request = {
    model: CLAUDE_MODEL,
    max_tokens: 16000, // ストリーミングなしで使える上限。60文の出力（1文およそ100トークン）なら十分
    output_config: { effort: "low" as const, format: betaZodOutputFormat(Result) },
    system: [{ type: "text" as const, text: system, cache_control: { type: "ephemeral" as const } }],
    messages: [
      {
        role: "user" as const,
        content: `${context ? `参考（前の文）:\n${context}\n\n` : ""}次の文に、1文ずつシーンを割り当ててください。\n${list}`,
      },
    ],
  };
  let response;
  try {
    // 断られたときに、別のモデルで続けてもらう（サーバー側の代替）
    response = await client.beta.messages.parse({
      ...request,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
  } catch (e) {
    if (!(e instanceof Anthropic.BadRequestError) || !/fallback/i.test(e.message)) throw e;
    console.warn(`::warning::代替モデルの設定が受け付けられなかったので、なしで続けます: ${e.message.slice(0, 200)}`);
    response = await client.beta.messages.parse(request);
  }
  const iterations = (response.usage as unknown as { iterations?: { type: string }[] }).iterations ?? [];
  const fallbackUsed = iterations.some((it) => it.type === "fallback_message");
  cost.addAnthropic(CLAUDE_MODEL, response.usage, fallbackUsed);
  if (fallbackUsed) console.warn(`::warning::割り当ての一部を、${response.model} が代わりに行いました（費用はそのモデルの単価になります）`);
  if (response.stop_reason === "refusal") throw new Error("Claude が割り当てを断りました");
  if (response.stop_reason === "max_tokens") throw new Error("割り当ての出力が長すぎて途中で切れました");
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("Claude の出力を読めませんでした");
  const out = new Map<number, Cached>();
  for (const s of parsed.scenes) {
    if (!indices.includes(s.index)) continue;
    out.set(s.index, { scene: s.scene, heading: s.heading, redWord: s.red_word, visual: s.visual, os: s.os });
  }
  return out;
}

async function assignWithClaude(
  sentences: string[],
  style: Style,
  cost: CostTracker,
): Promise<{ scenes: SceneAssignment[]; claudeCount: number }> {
  const system = systemPrompt(style);
  const result: (SceneAssignment | null)[] = sentences.map((_, i) => {
    const hit = readJson<Cached>("assign", assignKey(system, sentences, i));
    return hit ? { index: i, ...hit } : null;
  });
  const todo = result.flatMap((r, i) => (r ? [] : [i]));
  cost.anthropic.sentencesFromCache = sentences.length - todo.length;
  if (todo.length < sentences.length) {
    console.log(`  保存済みの割り当てを使用: ${sentences.length - todo.length} 文（Claude は呼ばない）`);
  }
  const client = new Anthropic();
  let claudeCount = sentences.length - todo.length;
  for (let b = 0; b < todo.length; b += BATCH) {
    const indices = todo.slice(b, b + BATCH);
    cost.anthropic.sentencesSent += indices.length;
    try {
      const got = await callClaude(client, system, sentences, indices, cost);
      for (const i of indices) {
        const s = got.get(i);
        if (s) {
          writeJson("assign", assignKey(system, sentences, i), s);
          result[i] = { index: i, ...s };
          claudeCount++;
        }
      }
    } catch (e) {
      // このまとまりだけ簡易ルールにする（全体はやり直さない）
      console.warn(`::warning::割り当ての ${indices[0]}〜${indices[indices.length - 1]} 文目は簡易ルールで続けます: ${(e as Error).message}`);
    }
    console.log(`  Claude で割り当て: ${Math.min(b + BATCH, todo.length)}/${todo.length} 文`);
  }
  return {
    scenes: result.map((r, i) => r ?? ruleFor(sentences[i], i, sentences.length)),
    claudeCount,
  };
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
  if (/詐欺|乗っ取|犯罪|盗|悪用|危険|怖い|高額請求/.test(text)) return pick("S5");
  if (/タップ|押し|開き|選び|画面|設定|ボタン|オン|オフ|スクロール/.test(text)) {
    const os = /iPhone|アイフォン/.test(text) ? "iphone" : /Android|アンドロイド/.test(text) ? "android" : "android";
    return pick("S3", { os });
  }
  // 簡易ルールではキーフレーズを作れないので、見出しは付けない（ナレーションの切り抜きになるため）
  if (/なぜ|理由|仕組み|つまり|例えば|たとえ|結論|まとめ|大事なのは|ポイント|必ず/.test(text)) return pick("S2");
  return pick(index % 3 === 0 ? "S6" : "S1");
}

/** K6 の値に合わせて、見出しの字数などを最後に直す（AI が守らなかった場合の保険） */
function enforce(a: SceneAssignment, style: Style, sentence: string): SceneAssignment {
  const usesHeading = a.scene === "S2" || a.scene === "S5" || a.scene === "S7";
  let heading = usesHeading ? a.heading.trim() : "";
  // 見出しがナレーションの切り抜きなら出さない（字幕と同じ文言が上下に並ぶのを防ぐ）
  if (heading && isNarrationClip(heading, sentence)) heading = "";
  if ([...heading].length > style.heading.maxChars) {
    heading = [...heading].slice(0, style.heading.maxChars).join("");
  }
  const redWord = heading && a.redWord && heading.includes(a.redWord) ? a.redWord : "";
  const os = a.scene === "S3" || a.scene === "S4" ? (a.os === "none" ? "android" : a.os) : "none";
  // 見出しがなくなった設定名カードは、図解にする（空のカードを出さない）
  const scene = a.scene === "S7" && !heading ? "S2" : a.scene;
  return { ...a, scene, heading, redWord, os };
}

export async function assignScenes(
  sentences: string[],
  style: Style,
  cost: CostTracker,
): Promise<{ scenes: SceneAssignment[]; by: "claude" | "rules" | "mixed" }> {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.log("  ANTHROPIC_API_KEY がないので、簡易ルールで割り当てます");
    return { scenes: sentences.map((t, i) => enforce(ruleFor(t, i, sentences.length), style, t)), by: "rules" };
  }
  const { scenes, claudeCount } = await assignWithClaude(sentences, style, cost);
  const by = claudeCount === sentences.length ? "claude" : claudeCount === 0 ? "rules" : "mixed";
  return { scenes: scenes.map((s, i) => enforce(s, style, sentences[i])), by };
}

/** 実行前の見積もり用：Claude に送る必要がある（保存されていない）文の数と文字数 */
export function uncachedForAssign(sentences: string[], style: Style) {
  if (!process.env.ANTHROPIC_API_KEY) return { count: 0, chars: 0, systemChars: 0 };
  const system = systemPrompt(style);
  let count = 0;
  let chars = 0;
  sentences.forEach((t, i) => {
    if (!readJson("assign", assignKey(system, sentences, i))) {
      count++;
      chars += [...t].length;
    }
  });
  return { count, chars, systemChars: system.length };
}
