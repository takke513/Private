/**
 * ナレーション（ElevenLabs）。1文ごとに mp3 を作り、長さを ffprobe で測る。
 * ELEVENLABS_API_KEY / ELEVENLABS_VOICE_ID がないときは、読み上げの速さの目安から無音を作る（まず通すため）。
 *
 * 費用を抑える工夫
 * - 作った音声は .cache/tts に保存する。同じ文・同じ声・同じモデルなら、ElevenLabs を呼ばずに保存したものを使う
 *   （台本の一部を直したときは、直した文だけが作り直しになる）。
 * - 1文ずつ保存するので、途中で失敗しても、もう一度実行すれば残りの文だけを作る。
 * - previous_text / next_text（前後の文）は、つながりを自然にするための参考で、保存の鍵には入れない。
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PROVISIONAL } from "./provisional.js";
import { cachePath, hashKey } from "./cache.js";
import type { CostTracker } from "./cost.js";

export const TTS_MODEL = process.env.ELEVENLABS_MODEL_ID || PROVISIONAL.elevenModel;
const useEleven = () => !!(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_VOICE_ID);

export function probeSeconds(file: string): number {
  const out = execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file,
  ]).toString().trim();
  const sec = Number(out);
  if (!Number.isFinite(sec) || sec <= 0) throw new Error(`音声の長さを測れません: ${file}`);
  return sec;
}

function silence(file: string, seconds: number) {
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono",
    "-t", seconds.toFixed(2), "-q:a", "9", file,
  ]);
}

function ttsKey(text: string) {
  return hashKey("tts-v1", process.env.ELEVENLABS_VOICE_ID ?? "", TTS_MODEL, "ja", text);
}

/** 実行前の見積もり用：まだ作っていない（保存されていない）文の文字数 */
export function uncachedForTts(sentences: string[]) {
  if (!useEleven()) return { count: 0, chars: 0 };
  let count = 0;
  let chars = 0;
  for (const t of sentences) {
    if (!fs.existsSync(cachePath("tts", ttsKey(t), ".mp3"))) {
      count++;
      chars += [...t].length;
    }
  }
  return { count, chars };
}

async function eleven(text: string, prev: string, next: string, file: string, cost: CostTracker) {
  const voice = process.env.ELEVENLABS_VOICE_ID!;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(
      `${process.env.ELEVENLABS_BASE_URL || "https://api.elevenlabs.io"}/v1/text-to-speech/${voice}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": process.env.ELEVENLABS_API_KEY!,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: TTS_MODEL,
          language_code: "ja",
          previous_text: prev || undefined,
          next_text: next || undefined,
        }),
      },
    );
    if (res.ok) {
      const tmp = `${file}.part`;
      fs.writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
      fs.renameSync(tmp, file); // 書き終わってから保存（途中で落ちても壊れたファイルを残さない）
      cost.eleven.requests++;
      cost.eleven.charsBilled += [...text].length;
      // ElevenLabs が消費量を返したときは、その値を記録する
      const reported = Number(res.headers.get("x-character-count") ?? res.headers.get("character-cost") ?? NaN);
      if (Number.isFinite(reported)) cost.eleven.creditsReported += reported;
      return;
    }
    const body = await res.text();
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }
    throw new Error(`ElevenLabs のエラー (${res.status}): ${body.slice(0, 300)}`);
  }
}

export type Narration = { file: string | null; seconds: number }[];

export async function narrate(
  sentences: string[],
  outDir: string,
  cost: CostTracker,
): Promise<{ items: Narration; mock: boolean }> {
  fs.mkdirSync(outDir, { recursive: true });
  const real = useEleven();
  cost.eleven.model = real ? TTS_MODEL : "（なし：無音の仮音声）";
  if (!real) console.log("  ElevenLabs のキーがないので、無音の仮音声で作ります");
  const items: Narration = new Array(sentences.length);
  let done = 0;
  let fromCache = 0;
  const work = async (i: number) => {
    const name = `${String(i + 1).padStart(3, "0")}.mp3`;
    const file = path.join(outDir, name);
    if (real) {
      const cached = cachePath("tts", ttsKey(sentences[i]), ".mp3");
      if (fs.existsSync(cached)) {
        fromCache++;
        cost.eleven.charsFromCache += [...sentences[i]].length;
      } else {
        await eleven(sentences[i], sentences[i - 1] ?? "", sentences[i + 1] ?? "", cached, cost);
      }
      fs.copyFileSync(cached, file);
    } else {
      const chars = [...sentences[i]].length;
      silence(file, Math.max(1, (chars / PROVISIONAL.mockCharsPerMinute) * 60));
    }
    items[i] = { file: `audio/${name}`, seconds: probeSeconds(file) };
    done++;
    if (done % 25 === 0 || done === sentences.length) console.log(`  音声: ${done}/${sentences.length}`);
  };
  // 同時に3つまで。1つでも失敗したら、ほかの作業が終わるのを待ってから止める（作れた分は保存済み）
  const queue = sentences.map((_, i) => i);
  const errors: Error[] = [];
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (queue.length && errors.length === 0) {
        const i = queue.shift()!;
        try {
          await work(i);
        } catch (e) {
          errors.push(e as Error);
        }
      }
    }),
  );
  if (fromCache) console.log(`  保存済みの音声を使用: ${fromCache} 文（ElevenLabs は呼ばない）`);
  if (errors.length) {
    throw new Error(`${errors[0].message}（作れた ${done} 文の音声は保存済み。もう一度実行すると残りだけを作ります）`);
  }
  return { items, mock: !real };
}
