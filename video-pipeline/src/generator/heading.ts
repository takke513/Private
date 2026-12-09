/**
 * 見出しと字幕の役割分担：見出し＝キーフレーズだけ、字幕＝ナレーションの全文。
 * 見出しがナレーションの切り抜き（ほぼ同じ文言）になっているときは、見出しを出さない。
 */
const norm = (s: string) => s.replace(/[\s、。，．！？!?「」『』（）()【】・…ー〜~]/g, "");

export function isNarrationClip(heading: string, sentence: string): boolean {
  const h = norm(heading);
  const s = norm(sentence);
  if (!h) return false;
  if (h === s) return true;
  if (!s.includes(h)) return false;
  const len = [...h].length;
  // 文の頭をそのまま切り取ったもの（例：「ある日灰色の画面に」）
  if (s.startsWith(h) && len >= 6) return true;
  // 文の半分以上をそのまま使っているもの
  if (len >= [...s].length * 0.5) return true;
  // 長い文言をそのまま切り取ったもの（キーフレーズではない）
  if (len >= 9) return true;
  return false;
}
