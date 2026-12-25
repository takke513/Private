export const SCENE_TYPES = ["S1", "S2", "S3", "S4", "S5", "S6", "S7"] as const;
export type SceneType = (typeof SCENE_TYPES)[number];

/** AI（または簡易ルール）が1文ごとに決める、画面の割り当て */
export type SceneAssignment = {
  index: number;
  scene: SceneType;
  /** 画面の上の見出し（S2・S5・S7 で使う。なければ空） */
  heading: string;
  /** 見出しの中で赤くする部分（見出しの一部。なければ空） */
  redWord: string;
  /** 絵の説明（あとで絵を作るときの指示にもなる） */
  visual: string;
  /** S3・S4 でのスマホの種類 */
  os: "android" | "iphone" | "none";
};

export type PlanScene = SceneAssignment & {
  text: string;
  /** 字幕（M-SUB-11 の字数以内に分けたもの） */
  subtitles: string[];
  audio: string | null;
  durationInFrames: number;
};

export type Plan = {
  title: string;
  fps: number;
  width: number;
  height: number;
  bgm: string | null;
  assignedBy: "claude" | "rules" | "mixed";
  /** 水彩おさむの共通素材（shared_assets/osamu_watercolor から写したもの） */
  character: import("./assets.js").Character;
  /** 費用の見積もりと実績（npm run generate と finalize-cost が書き込む） */
  cost?: Record<string, unknown>;
  style: import("./style.js").Style;
  scenes: PlanScene[];
};
