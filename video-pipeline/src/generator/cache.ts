/**
 * 生成済みの結果を、中身から作った鍵（ハッシュ）で保存しておく。
 * 同じ文・同じ設定なら、もう一度お金をかけて作らずに、保存したものを使う。
 * GitHub Actions では actions/cache でこのフォルダを次の実行に引き継ぐ。
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const CACHE_DIR = path.resolve(process.env.CACHE_DIR || ".cache");

export function hashKey(...parts: (string | number | null | undefined)[]): string {
  return crypto
    .createHash("sha256")
    .update(parts.map((p) => String(p ?? "")).join("␞"))
    .digest("hex")
    .slice(0, 32);
}

export function cachePath(kind: string, key: string, ext: string): string {
  const dir = path.join(CACHE_DIR, kind);
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, `${key}${ext}`);
}

export function readJson<T>(kind: string, key: string): T | null {
  const file = cachePath(kind, key, ".json");
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

export function writeJson(kind: string, key: string, value: unknown) {
  fs.writeFileSync(cachePath(kind, key, ".json"), JSON.stringify(value));
}
