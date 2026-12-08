/** Gist から台本を読み、本文だけを取り出して1文ずつに分ける */

const START = "＝＝＝ここから＝＝＝";
const END = "＝＝＝ここまで＝＝＝";

function gistId(url: string): string | null {
  const m = url.match(/gist\.github(?:usercontent)?\.com\/(?:[^/]+\/)?([0-9a-f]{20,})/i);
  return m ? m[1] : /^[0-9a-f]{20,}$/i.test(url) ? url : null;
}

/** Gist の URL（ページ・raw どちらでも）か、ふつうの URL・ファイルパスから本文を読む */
export async function fetchScript(source: string): Promise<{ title: string; text: string }> {
  if (!/^https?:\/\//.test(source) && !/^[0-9a-f]{20,}$/i.test(source)) {
    const fs = await import("node:fs");
    return { title: source.split("/").pop() ?? "script", text: fs.readFileSync(source, "utf8") };
  }
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "video-pipeline",
  };
  const token = process.env.GIST_TOKEN || process.env.GITHUB_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;

  // raw の URL はそのまま読む
  if (/gist\.githubusercontent\.com/.test(source)) {
    const res = await fetch(source, { headers: { "User-Agent": "video-pipeline" } });
    if (!res.ok) throw new Error(`Gist を読めません (${res.status}): ${source}`);
    return { title: decodeURIComponent(source.split("/").pop() ?? "script"), text: await res.text() };
  }
  const id = gistId(source);
  if (!id) {
    const res = await fetch(source);
    if (!res.ok) throw new Error(`台本を読めません (${res.status}): ${source}`);
    return { title: "script", text: await res.text() };
  }
  const res = await fetch(`https://api.github.com/gists/${id}`, { headers });
  if (!res.ok) throw new Error(`Gist を読めません (${res.status}): ${source}`);
  const gist = (await res.json()) as {
    description?: string;
    files: Record<string, { filename: string; content?: string; raw_url: string; truncated?: boolean }>;
  };
  const files = Object.values(gist.files);
  if (files.length === 0) throw new Error("Gist にファイルがありません");
  // 本文の目印があるファイルを優先。なければ最初のファイル
  const file = files.find((f) => f.content?.includes(START)) ?? files[0];
  let text = file.content ?? "";
  if (file.truncated || !text) {
    const raw = await fetch(file.raw_url);
    text = await raw.text();
  }
  return { title: gist.description || file.filename, text };
}

/** 「＝＝＝ここから＝＝＝」〜「＝＝＝ここまで＝＝＝」のあいだだけを取り出す。目印がなければ全文 */
export function extractBody(text: string): string {
  const s = text.indexOf(START);
  const e = text.indexOf(END);
  if (s >= 0 && e > s) return text.slice(s + START.length, e).trim();
  if (s >= 0) return text.slice(s + START.length).trim();
  return text.trim();
}

/** 1文ずつに分ける（。！？ と改行で区切る。かっこの中では区切らない） */
export function splitSentences(body: string): string[] {
  const out: string[] = [];
  let cur = "";
  let depth = 0;
  for (const ch of body.replace(/\r/g, "")) {
    if (ch === "\n") {
      if (depth === 0 && cur.trim()) {
        out.push(cur.trim());
        cur = "";
      }
      continue;
    }
    cur += ch;
    if ("「『（(".includes(ch)) depth++;
    if ("」』）)".includes(ch)) depth = Math.max(0, depth - 1);
    if (depth === 0 && "。！？!?".includes(ch)) {
      out.push(cur.trim());
      cur = "";
    }
  }
  if (cur.trim()) out.push(cur.trim());
  // 閉じかっこだけが次の文に残った場合などを前の文にくっつける
  const merged: string[] = [];
  for (const s of out) {
    if (merged.length && /^[」』）)]+$/.test(s)) merged[merged.length - 1] += s;
    else merged.push(s);
  }
  return merged.filter((s) => s.replace(/[\s。、！？]/g, "").length > 0);
}

/** 字幕を、1枚あたり maxChars 字以内に分ける（読点 > 助詞のあと > それ以外 の順で切れ目を選ぶ） */
export function chunkSubtitle(text: string, maxChars: number): string[] {
  const chars = [...text.trim()];
  if (chars.length <= maxChars) return [chars.join("")];
  const isKana = (c: string) => /[\u3041-\u309F]/.test(c);
  const score = (i: number) => {
    const prev = chars[i - 1];
    const next = chars[i] ?? "";
    if ("、。！？」』".includes(prev)) return 100;
    // 助詞のあと（次がひらがなでない、または次が漢字・カタカナ）
    if ("はがをにでともへや".includes(prev) && !isKana(next)) return 60;
    if ("はがをにでともへや".includes(prev)) return 25;
    // ひらがな → 漢字・カタカナ の切れ目
    if (isKana(prev) && !isKana(next)) return 20;
    return 0;
  };
  const chunks: string[] = [];
  let start = 0;
  while (chars.length - start > maxChars) {
    const rest = chars.length - start;
    const target = start + Math.ceil(rest / Math.ceil(rest / maxChars));
    let best = start + maxChars;
    let bestScore = -Infinity;
    for (let i = start + 4; i <= start + maxChars; i++) {
      if (chars.length - i < 3) continue; // 最後に短すぎる切れ端を残さない
      const sc = score(i) - Math.abs(i - target) * 4;
      if (sc > bestScore) {
        bestScore = sc;
        best = i;
      }
    }
    chunks.push(chars.slice(start, best).join(""));
    start = best;
  }
  chunks.push(chars.slice(start).join(""));
  return chunks;
}
