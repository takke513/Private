/**
 * チャンネルの設定（K4 チャンネル設定シートの内容を、動画づくりに使う形にしたもの）。
 * 参考元のキャラクター・名前は使わない。自分だけの特徴をここで決める。
 * 色など、K6 にある実測値はここに書かない（K6 から読む）。
 */
export const CHANNEL = {
  /** チャンネル名（K4 の 1. 基本設定） */
  name: "今更聞けないおさむのスマホ教室",
  /** ナビゲーターの名前 */
  navigatorName: "おさむ",
  /**
   * 人物は、語り手おさむの水彩イラスト（共通素材）だけを使う。
   * 素材の置き場所と表情の一覧：リポジトリ直下の shared_assets/osamu_watercolor（manifest.json が正）。
   * 見た目は K4 の設定（60代前半の穏やかで優しい男性。白髪まじりの短い髪、丸い眼鏡、水色のシャツにキャメル色のカーディガン。水彩画風）。
   * 棒人間・コードで描いた仮の人物は 2026-12-24 に廃止した。
   */
  characterAssets: "shared_assets/osamu_watercolor",
  /** 投稿ペース：週2本、火曜日と土曜日の 19:00（日本時間）。予定表は company/schedule/youtube_posting.md */
  postingSchedule: { timeZone: "Asia/Tokyo", days: ["tue", "sat"], time: "19:00" },
} as const;
