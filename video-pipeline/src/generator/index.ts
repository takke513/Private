/**
 * 台本（Gist の URL）→ 動画の設計図（public/plan.json）と音声を作る。
 * 使い方: npm run generate -- <Gist の URL かファイル>
 * そのあと npm run render で MP4 にし、npm run finalize-cost で書き出しの時間を費用の記録に足す。
 *
 * 費用：実行の前に見積もり、目安（BUDGET_JPY、初期値600円）を超えそうなら警告する。
 * STOP_IF_OVER_BUDGET=true のときは、見積もりが目安を超えたら、お金がかかる処理の前に止める。
 * 使った量と推定費用は plan.json の cost と public/cost.json に記録する（失敗したときも記録する）。
 */
import fs from "node:fs";
import path from "node:path";
import { fetchScript, extractBody, splitSentences, chunkSubtitle } from "./script.js";
import { loadStyle } from "./style.js";
import { assignScenes, uncachedForAssign, CLAUDE_MODEL, BATCH } from "./assign.js";
import { narrate, uncachedForTts, TTS_MODEL } from "./tts.js";
import { PROVISIONAL } from "./provisional.js";
import { prepareOsamuAssets } from "./assets.js";
import {
  CostTracker,
  estimateBefore,
  priceNotes,
  summarize,
  warnIfOver,
  writeStepSummary,
} from "./cost.js";
import type { Plan } from "./types.js";

const publicDir = path.resolve("public");
const cost = new CostTracker();
let estimate: ReturnType<typeof estimateBefore> | null = null;

/** Actions の時間：ジョブの開始（JOB_STARTED_AT、秒）から今まで。なければこの処理の時間 */
function minutesSoFar() {
  const started = Number(process.env.JOB_STARTED_AT || 0) * 1000 || cost.startedAt;
  return (Date.now() - started) / 60000;
}

function writeCost(status: "ok" | "failed", extra: Record<string, unknown> = {}) {
  const actual = summarize(cost, minutesSoFar());
  const record = { status, prices: priceNotes(), estimate, generate: actual, ...extra };
  fs.mkdirSync(publicDir, { recursive: true });
  fs.writeFileSync(path.join(publicDir, "cost.json"), JSON.stringify(record, null, 2));
  writeStepSummary(`費用（台本→割り当て・音声）${status === "failed" ? "：失敗" : ""}`, [
    ["ElevenLabs", `${actual.elevenlabs.charsBilled} 文字を新しく作成（保存済みを使った文字 ${actual.elevenlabs.charsFromCache}）／${actual.elevenlabs.credits} クレジット／約 ${actual.elevenlabs.jpy} 円`],
    ["Claude", `${actual.anthropic.model ?? "使わず"}：${actual.anthropic.calls} 回、入力 ${actual.anthropic.inputTokens}＋キャッシュ書込 ${actual.anthropic.cacheWriteTokens}＋読込 ${actual.anthropic.cacheReadTokens}、出力 ${actual.anthropic.outputTokens} トークン／約 ${actual.anthropic.jpy} 円`],
    ["Actions（ここまで）", `${actual.actions.minutes} 分／${actual.actions.jpy} 円`],
    ["合計（ここまで）", `約 ${actual.totalJpy} 円（目安 ${actual.budgetJpy} 円）`],
  ]);
  return record;
}

async function main() {
  const source = process.argv[2] || process.env.GIST_URL;
  if (!source) throw new Error("Gist の URL を指定してください: npm run generate -- <URL>");
  const limit = Number(process.env.MAX_SENTENCES || 0);

  fs.rmSync(publicDir, { recursive: true, force: true });
  fs.mkdirSync(publicDir, { recursive: true });

  console.log("1) K6 の実測値と、水彩おさむの共通素材を読み込み");
  const style = loadStyle();
  // 素材が足りなければ、お金がかかる処理（Claude・ElevenLabs）の前に止める
  const character = prepareOsamuAssets(publicDir);
  console.log(`  ${character.name}: ${Object.keys(character.poses).join("・")}`);

  console.log("2) 台本を読み込み");
  const { title, text } = await fetchScript(source);
  let sentences = splitSentences(extractBody(text));
  if (limit > 0) sentences = sentences.slice(0, limit);
  if (sentences.length === 0) throw new Error("台本の本文が空です");
  const allChars = sentences.reduce((a, s) => a + [...s].length, 0);
  console.log(`  「${title}」 ${sentences.length} 文 / ${allChars} 文字`);

  console.log("3) 費用の見積もり（保存済みの分は数えない）");
  const tts = uncachedForTts(sentences);
  const asg = uncachedForAssign(sentences, style);
  const estSeconds = (allChars / PROVISIONAL.mockCharsPerMinute) * 60 + sentences.length * PROVISIONAL.gapSeconds;
  estimate = estimateBefore({
    ttsChars: tts.chars,
    ttsModel: TTS_MODEL,
    assignSentences: asg.count,
    assignChars: asg.chars,
    systemPromptChars: asg.systemChars,
    claudeModel: asg.count ? CLAUDE_MODEL : null,
    batchSize: BATCH,
    totalSeconds: estSeconds,
  });
  console.log(
    `  見積もり: ElevenLabs ${estimate.elevenlabs.jpy} 円（${tts.count} 文・${estimate.elevenlabs.credits} クレジット）` +
      ` / Claude ${estimate.anthropic.jpy} 円（${asg.count} 文・${CLAUDE_MODEL}）` +
      ` / Actions ${estimate.actions.jpy} 円（約 ${estimate.actions.minutes} 分）` +
      ` / 合計 ${estimate.totalJpy} 円（目安 ${estimate.budgetJpy} 円）`,
  );
  writeStepSummary("費用の見積もり（実行前）", [
    ["文の数・文字数", `${sentences.length} 文 / ${allChars} 文字（動画は約 ${Math.round(estSeconds / 60)} 分の見込み）`],
    ["ElevenLabs", `新しく作る ${tts.count} 文・${estimate.elevenlabs.credits} クレジット／約 ${estimate.elevenlabs.jpy} 円`],
    ["Claude", `送る ${asg.count} 文（${CLAUDE_MODEL}）／約 ${estimate.anthropic.jpy} 円`],
    ["Actions", `約 ${estimate.actions.minutes} 分／${estimate.actions.jpy} 円`],
    ["合計", `約 ${estimate.totalJpy} 円（目安 ${estimate.budgetJpy} 円）`],
  ]);
  if (warnIfOver("実行前の見積もり", estimate.totalJpy) && /^(1|true|yes)$/i.test(process.env.STOP_IF_OVER_BUDGET ?? "")) {
    throw new Error("見積もりが目安を超えたので、お金がかかる処理の前に止めました（STOP_IF_OVER_BUDGET）");
  }

  console.log("4) 1文ずつ画面を割り当て");
  const { scenes, by } = await assignScenes(sentences, style, cost);

  console.log("5) ナレーション");
  const { items } = await narrate(sentences, path.join(publicDir, "audio"), cost);

  console.log("6) BGM");
  let bgm: string | null = null;
  const bgmSrc = process.env.BGM_PATH || path.resolve("assets/bgm.mp3");
  if (fs.existsSync(bgmSrc)) {
    fs.copyFileSync(bgmSrc, path.join(publicDir, "bgm.mp3"));
    bgm = "bgm.mp3";
    console.log("  assets/bgm.mp3 を使います");
  } else {
    console.log("  BGM なし（assets/bgm.mp3 を置くと入ります）");
  }

  const fps = PROVISIONAL.fps;
  const plan: Plan = {
    title,
    fps,
    width: style.width,
    height: style.height,
    bgm,
    assignedBy: by,
    character,
    style,
    scenes: scenes.map((s, i) => ({
      ...s,
      text: sentences[i],
      subtitles: chunkSubtitle(sentences[i], style.subtitle.maxChars),
      audio: items[i].file,
      durationInFrames: Math.max(1, Math.round((items[i].seconds + PROVISIONAL.gapSeconds) * fps)),
    })),
  };
  plan.cost = writeCost("ok");
  warnIfOver("ここまでの費用", (plan.cost.generate as { totalJpy: number }).totalJpy);
  fs.writeFileSync(path.join(publicDir, "plan.json"), JSON.stringify(plan, null, 2));

  const total = plan.scenes.reduce((a, s) => a + s.durationInFrames, 0) / fps;
  const counts = plan.scenes.reduce<Record<string, number>>((a, s) => ((a[s.scene] = (a[s.scene] ?? 0) + 1), a), {});
  console.log(`完了: ${plan.scenes.length} シーン / 約 ${Math.round(total)} 秒 / 割り当て=${by}`);
  console.log(`  シーンの内訳: ${JSON.stringify(counts)}`);
}

main().catch((e) => {
  console.error(`エラー: ${e.message}`);
  try {
    writeCost("failed", { error: String(e.message) });
  } catch {
    /* 記録に失敗しても元のエラーを優先する */
  }
  process.exit(1);
});
