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

/**
 * 1文ずつに分ける（。！？ で区切る。かっこの中では区切らない）。
 * 改行は、文の終わり（。！？や閉じかっこ）のあと、または空行のときだけ区切りにする。
 * 文の途中の改行（Gist で行が折り返されている場合など）は、前後をつなげて1文のままにする。
 */
export function splitSentences(body: string): string[] {
  const out: string[] = [];
  let cur = "";
  let depth = 0;
  const lines = body.replace(/\r/g, "").split("\n");
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (!line.trim()) {
      // 空行：段落の区切り
      if (cur.trim()) out.push(cur.trim());
      cur = "";
      depth = 0;
      continue;
    }
    for (const ch of line.trim()) {
      cur += ch;
      if ("「『（(".includes(ch)) depth++;
      if ("」』）)".includes(ch)) depth = Math.max(0, depth - 1);
      if (depth === 0 && "。！？!?".includes(ch)) {
        out.push(cur.trim());
        cur = "";
      }
    }
    // 行の終わり：文の終わりなら区切る。そうでなければ次の行とつなげる
    if (cur.trim() && /[。！？!?」』）)]$/.test(cur.trim()) && depth === 0) {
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

/** 字幕の分け方は subtitles.ts（句の切れ目で分ける） */
export { chunkSubtitle } from "./subtitles.js";
