/**
 * 台本（Gist の URL）→ 動画の設計図（public/plan.json）と音声を作る。
 * 使い方: npm run generate -- <Gist の URL かファイル>
 * そのあと npm run render で MP4 にする。
 */
import fs from "node:fs";
import path from "node:path";
import { fetchScript, extractBody, splitSentences, chunkSubtitle } from "./script.js";
import { loadStyle } from "./style.js";
import { assignScenes } from "./assign.js";
import { narrate } from "./tts.js";
import { PROVISIONAL } from "./provisional.js";
import type { Plan } from "./types.js";

async function main() {
  const source = process.argv[2] || process.env.GIST_URL;
  if (!source) throw new Error("Gist の URL を指定してください: npm run generate -- <URL>");
  const limit = Number(process.env.MAX_SENTENCES || 0);

  const publicDir = path.resolve("public");
  fs.rmSync(publicDir, { recursive: true, force: true });
  fs.mkdirSync(publicDir, { recursive: true });

  console.log("1) K6 の実測値を読み込み");
  const style = loadStyle();

  console.log("2) 台本を読み込み");
  const { title, text } = await fetchScript(source);
  let sentences = splitSentences(extractBody(text));
  if (limit > 0) sentences = sentences.slice(0, limit);
  if (sentences.length === 0) throw new Error("台本の本文が空です");
  console.log(`  「${title}」 ${sentences.length} 文`);

  console.log("3) 1文ずつ画面を割り当て");
  const { scenes, by } = await assignScenes(sentences, style);

  console.log("4) ナレーション");
  const { items } = await narrate(sentences, path.join(publicDir, "audio"));

  console.log("5) BGM");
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
    style,
    scenes: scenes.map((s, i) => ({
      ...s,
      text: sentences[i],
      subtitles: chunkSubtitle(sentences[i], style.subtitle.maxChars),
      audio: items[i].file,
      durationInFrames: Math.max(1, Math.round((items[i].seconds + PROVISIONAL.gapSeconds) * fps)),
    })),
  };
  fs.writeFileSync(path.join(publicDir, "plan.json"), JSON.stringify(plan, null, 2));

  const total = plan.scenes.reduce((a, s) => a + s.durationInFrames, 0) / fps;
  const counts = plan.scenes.reduce<Record<string, number>>((a, s) => ((a[s.scene] = (a[s.scene] ?? 0) + 1), a), {});
  console.log(`完了: ${plan.scenes.length} シーン / 約 ${Math.round(total)} 秒 / 割り当て=${by}`);
  console.log(`  シーンの内訳: ${JSON.stringify(counts)}`);
}

main().catch((e) => {
  console.error(`エラー: ${e.message}`);
  process.exit(1);
});
