/**
 * ナレーション（ElevenLabs）。1文ごとに mp3 を作り、長さを ffprobe で測る。
 * ELEVENLABS_API_KEY / ELEVENLABS_VOICE_ID がないときは、読み上げの速さの目安から無音を作る（まず通すため）。
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PROVISIONAL } from "./provisional.js";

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

async function eleven(text: string, prev: string, next: string, file: string) {
  const voice = process.env.ELEVENLABS_VOICE_ID!;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": process.env.ELEVENLABS_API_KEY!,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text,
          model_id: process.env.ELEVENLABS_MODEL_ID || PROVISIONAL.elevenModel,
          language_code: "ja",
          previous_text: prev || undefined,
          next_text: next || undefined,
        }),
      },
    );
    if (res.ok) {
      fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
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

export async function narrate(sentences: string[], outDir: string): Promise<{ items: Narration; mock: boolean }> {
  fs.mkdirSync(outDir, { recursive: true });
  const useEleven = !!(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_VOICE_ID);
  if (!useEleven) console.log("  ElevenLabs のキーがないので、無音の仮音声で作ります");
  const items: Narration = new Array(sentences.length);
  let done = 0;
  const work = async (i: number) => {
    const name = `${String(i + 1).padStart(3, "0")}.mp3`;
    const file = path.join(outDir, name);
    if (useEleven) {
      await eleven(sentences[i], sentences[i - 1] ?? "", sentences[i + 1] ?? "", file);
    } else {
      const chars = [...sentences[i]].length;
      silence(file, Math.max(1, (chars / PROVISIONAL.mockCharsPerMinute) * 60));
    }
    items[i] = { file: `audio/${name}`, seconds: probeSeconds(file) };
    done++;
    if (done % 10 === 0 || done === sentences.length) console.log(`  音声: ${done}/${sentences.length}`);
  };
  // 同時に3つまで
  const queue = sentences.map((_, i) => i);
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (queue.length) await work(queue.shift()!);
    }),
  );
  return { items, mock: !useEleven };
}
