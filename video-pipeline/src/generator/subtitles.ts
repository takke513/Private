/**
 * 字幕を、1枚あたり maxChars 字（M-SUB-11）以内に分ける。
 *
 * ルール
 * 1. まず句（「、」「。」「！」「？」で終わるまとまり）に分け、句の切れ目でだけ字幕を分ける。
 *    1枚に入るだけ句をつなげる。
 * 2. 1つの句が maxChars より長いときだけ、句の中の「意味の切れ目」（「から」「ので」などのあと、
 *    助詞のあと、ひらがなから漢字・カタカナに変わるところ）で分ける。
 *    漢字・カタカナ・英数字が続いている途中では切らない。
 * 3. 句読点・閉じかっこ・小さい「っ」「ゃ」・長音「ー」から始まる字幕は作らない。
 * 4. 最後に短すぎる切れ端が残るときは、前の字幕に入るなら、つなげる。
 */

const END_PUNCT = "、。！？!?";
const CLOSERS = "」』）)】";
/** 字幕の先頭に来てはいけない文字 */
const NO_START = "、。，．！？!?」』）)】ーっゃゅょぁぃぅぇぉッャュョァィゥェォ…・";

const isHiragana = (c: string) => /[ぁ-ゟ]/.test(c);
const isKatakana = (c: string) => /[゠-ヿ]/.test(c) && c !== "・";
const isKanji = (c: string) => /[一-鿿々]/.test(c);
const isAlnum = (c: string) => /[A-Za-z0-9Ａ-Ｚａ-ｚ０-９]/.test(c);

/** 句に分ける（句読点と、そのすぐあとの閉じかっこまでを1つの句に含める） */
export function phrases(text: string): string[] {
  const chars = [...text.trim()];
  const out: string[] = [];
  let cur = "";
  for (let i = 0; i < chars.length; i++) {
    cur += chars[i];
    if (END_PUNCT.includes(chars[i])) {
      while (i + 1 < chars.length && (CLOSERS.includes(chars[i + 1]) || END_PUNCT.includes(chars[i + 1]))) {
        cur += chars[++i];
      }
      out.push(cur);
      cur = "";
    }
  }
  if (cur) out.push(cur);
  return out;
}

const MULTI = ["から", "まで", "より", "けど", "ので", "のに", "ため", "とき", "ながら", "ように", "として", "について"];
const SINGLE = "はがをにでもへ"; // 「や」「と」は「写真や動画」「AとB」のように並べる言葉をつなぐので、ここでは切りにくくする

/** 句の中で、i 文字目の前で切るときの点数（高いほど自然な切れ目）。切ってはいけない所は -Infinity */
function cutScore(chars: string[], i: number): number {
  const prev = chars[i - 1];
  const next = chars[i];
  if (NO_START.includes(next)) return -Infinity;
  if (isAlnum(prev) && isAlnum(next)) return -Infinity;
  if (isKatakana(prev) && isKatakana(next)) return -Infinity;
  if (isKanji(prev) && isKanji(next)) return -Infinity;
  const left = chars.slice(0, i).join("");
  const nextIsWordStart = !isHiragana(next);
  if (MULTI.some((m) => left.endsWith(m))) return nextIsWordStart ? 90 : 60;
  if (SINGLE.includes(prev)) return nextIsWordStart ? 70 : 10;
  if ((prev === "て" || prev === "で") && nextIsWordStart) return 40;
  if ((prev === "と" || prev === "や") && nextIsWordStart) return 8;
  // 「大切な書類」「スマホの番号」のように、飾る言葉と名詞のあいだは切りにくくする
  if (prev === "な" || prev === "の") return 3;
  if (isHiragana(prev) && (isKanji(next) || isKatakana(next))) return 25;
  if ((isKanji(prev) || isKatakana(prev)) && isHiragana(next)) return 5;
  return 0;
}

/**
 * 1文を、字幕の切れ目の点数がいちばん良くなるように分ける（動的計画法）。
 * - 句の切れ目（句読点のあと）は 100 点。句の中で切ってよいのは、その句が1枚に入りきらないときだけ（cutScore の点数）。
 * - 字幕が1枚増えるごとに 120 点を引く（切れ目の良さと、枚数の少なさのつり合い）。
 * - 4字以下の短い字幕は 60 点を引く（読む前に消えてしまうため）。
 * - 切ってはいけない所（漢字・カタカナ・英数字の途中、句読点の前など）では切らない。
 */
export function chunkSubtitle(text: string, maxChars: number): string[] {
  const chars = [...text.trim()];
  const n = chars.length;
  if (n === 0) return [];
  if (n <= maxChars) return [chars.join("")];

  // 句の切れ目の位置と、1枚に入りきらない長い句の範囲（句の中で切ってよいのは、長い句の中だけ）
  const phraseEnd = new Set<number>();
  const longPhrase: [number, number][] = [];
  let pos = 0;
  for (const p of phrases(chars.join(""))) {
    const len = [...p].length;
    if (len > maxChars) longPhrase.push([pos, pos + len]);
    pos += len;
    phraseEnd.add(pos);
  }
  const insideLong = (i: number) => longPhrase.some(([a, b]) => i > a && i < b);
  const score = (i: number) =>
    i === n || phraseEnd.has(i) ? 100 : insideLong(i) ? cutScore(chars, i) : -Infinity;

  const PER_CHUNK = 120;
  const SHORT = 60;
  const best: number[] = new Array(n + 1).fill(Infinity);
  const from: number[] = new Array(n + 1).fill(-1);
  best[0] = 0;
  for (let j = 1; j <= n; j++) {
    const sj = score(j);
    if (sj === -Infinity) continue;
    for (let i = Math.max(0, j - maxChars); i < j; i++) {
      if (best[i] === Infinity) continue;
      const len = j - i;
      const cost = best[i] + PER_CHUNK - sj + (len <= 4 ? SHORT : 0);
      if (cost < best[j]) {
        best[j] = cost;
        from[j] = i;
      }
    }
  }
  if (best[n] === Infinity) {
    // 自然な切れ目が見つからないとき（とても長い英数字など）：先頭に来てはいけない文字だけ避けて切る
    const out: string[] = [];
    let i = 0;
    while (i < n) {
      let j = Math.min(n, i + maxChars);
      while (j < n && j > i + 1 && NO_START.includes(chars[j])) j--;
      out.push(chars.slice(i, j).join(""));
      i = j;
    }
    return out;
  }
  const cuts: number[] = [];
  for (let j = n; j > 0; j = from[j]) cuts.unshift(j);
  const out: string[] = [];
  let start = 0;
  for (const c of cuts) {
    out.push(chars.slice(start, c).join(""));
    start = c;
  }
  return out;
}

/** 字幕の検査（テスト用）：字数オーバー・先頭が句読点などの字幕を返す */
export function badChunks(chunks: string[], maxChars: number): string[] {
  return chunks.filter((c) => [...c].length > maxChars || NO_START.includes([...c][0] ?? ""));
}
