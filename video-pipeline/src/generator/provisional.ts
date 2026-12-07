/**
 * 【仮の値】K6 で「未測定」になっている項目だけを、動画を作るために仮に決めた値。
 *
 * - ここにある値は実測値ではありません。K6 の値と混ぜないために、このファイルに分けています。
 * - 参考動画を測ったら、K6 に ID をつけて追加し（変更履歴つき）、style.ts から読むように移してください。
 *   移したものは、このファイルから消します。
 * - 実測値（K6 にあるもの）は、このファイルに書いてはいけません。
 */
export const PROVISIONAL = {
  /** 動画の1秒あたりのコマ数（K6 未測定） */
  fps: 30,
  /** 文と文のあいだの無音（秒）（K6 未測定「切り替えの間隔」） */
  gapSeconds: 0.25,
  /** シーンの切り替え方（K6 未測定「アニメーションの種類」）。まずは切り替えなし（カット） */
  transition: "cut" as const,
  /** 書体（K6 未測定「書体の名前」）。見た目が極太のゴシック体なので、手に入る極太ゴシック */
  fontFamily: '"Noto Sans CJK JP", "Noto Sans JP", "IPAGothic", sans-serif',
  fontWeight: 900,
  /** 字幕の帯の角の丸み（K6 未測定） */
  subtitleRadius: 0,
  /** 赤い丸（楕円）の線の太さ（K6 未測定）。押す場所の赤い四角の太さ（M-TAP-02）の何倍か */
  circleStrokeScale: 1.5,
  /** 棒人間の大きさ（画面の高さに対する割合）（K6 未測定） */
  characterHeightRatio: 0.55,
  /** 音声がないとき（ElevenLabs のキーがないとき）に、1分あたり何文字読む想定で無音を作るか（K4 の初期値と同じ） */
  mockCharsPerMinute: 350,
  /** ElevenLabs のモデル */
  elevenModel: "eleven_multilingual_v2",
  /** BGM の音量（0〜1）（K6 未測定） */
  bgmVolume: 0.08,
} as const;
