/**
 * 水彩おさむの共通素材（リポジトリ直下の shared_assets/osamu_watercolor）を検査して、動画用に写す。
 *
 * - manifest.json に書かれた表情（pose）ごとの PNG が、すべてそろっていること
 * - PNG であること・背景が透過できる形式（アルファあり）であること・高さが requirements.minHeight 以上であること
 * 足りなければエラーで止める（npm run generate では、お金がかかる処理の前に呼ぶ）。
 * 棒人間やコードで描いた仮の絵には戻さない（2026-12-24 に廃止）。
 */
import fs from "node:fs";
import path from "node:path";

export const OSAMU_DIR = path.resolve(process.env.OSAMU_ASSETS_DIR || "../shared_assets/osamu_watercolor");
export const OSAMU_PUBLIC = "characters/osamu";
export const OSAMU_POSES = ["smile", "point", "think", "serious"] as const;
export type OsamuPose = (typeof OSAMU_POSES)[number];

export type Character = {
  name: string;
  /** 表情ごとの、public/ からの相対パス */
  poses: Record<OsamuPose, string>;
  /** 表情ごとの縦横比（幅 ÷ 高さ） */
  aspect: Record<OsamuPose, number>;
};

type Manifest = {
  name: string;
  requirements: { format: string; alpha: boolean; minHeight: number };
  poses: Record<string, { file: string; use?: string }>;
};

/** PNG の IHDR から、幅・高さ・色の種類を読む */
export function readPngHeader(file: string): { width: number; height: number; colorType: number } {
  const buf = fs.readFileSync(file);
  const sig = "89504e470d0a1a0a";
  if (buf.subarray(0, 8).toString("hex") !== sig) throw new Error("PNG ではありません");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), colorType: buf[25] };
}

/** 素材を検査する。問題の一覧を返す（空なら合格） */
export function checkOsamuAssets(dir = OSAMU_DIR): { problems: string[]; manifest: Manifest | null } {
  const problems: string[] = [];
  const mf = path.join(dir, "manifest.json");
  if (!fs.existsSync(mf)) return { problems: [`manifest.json がありません: ${mf}`], manifest: null };
  const manifest = JSON.parse(fs.readFileSync(mf, "utf8")) as Manifest;
  for (const pose of OSAMU_POSES) {
    const entry = manifest.poses[pose];
    if (!entry) {
      problems.push(`表情「${pose}」が manifest.json にありません`);
      continue;
    }
    const file = path.join(dir, entry.file);
    if (!fs.existsSync(file)) {
      problems.push(`表情「${pose}」の絵がありません: ${path.relative(process.cwd(), file)}`);
      continue;
    }
    try {
      const h = readPngHeader(file);
      // 色の種類 4（グレー＋アルファ）か 6（RGBA）なら透過できる
      if (manifest.requirements.alpha && h.colorType !== 4 && h.colorType !== 6)
        problems.push(`表情「${pose}」の絵が透過 PNG ではありません（背景を透過してください）: ${entry.file}`);
      if (h.height < manifest.requirements.minHeight)
        problems.push(`表情「${pose}」の絵の高さが ${h.height}px です（${manifest.requirements.minHeight}px 以上にしてください）: ${entry.file}`);
    } catch (e) {
      problems.push(`表情「${pose}」の絵を読めません（${(e as Error).message}）: ${entry.file}`);
    }
  }
  return { problems, manifest };
}

/** 検査して public/characters/osamu/ に写し、plan.json に入れる情報を返す。足りなければ止める */
export function prepareOsamuAssets(publicDir: string, dir = OSAMU_DIR): Character {
  const { problems, manifest } = checkOsamuAssets(dir);
  if (problems.length || !manifest) {
    throw new Error(
      `水彩おさむの共通素材が足りません（${path.relative(process.cwd(), dir)}）。お金がかかる処理の前に止めました。\n- ` +
        problems.join("\n- "),
    );
  }
  const out = path.join(publicDir, OSAMU_PUBLIC);
  fs.mkdirSync(out, { recursive: true });
  const poses = {} as Record<OsamuPose, string>;
  const aspect = {} as Record<OsamuPose, number>;
  for (const pose of OSAMU_POSES) {
    const file = manifest.poses[pose].file;
    fs.copyFileSync(path.join(dir, file), path.join(out, file));
    const h = readPngHeader(path.join(dir, file));
    poses[pose] = `${OSAMU_PUBLIC}/${file}`;
    aspect[pose] = h.width / h.height;
  }
  return { name: manifest.name, poses, aspect };
}
