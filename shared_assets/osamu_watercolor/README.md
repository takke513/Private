# 水彩おさむ 共通素材（shared_assets/osamu_watercolor）

「今更聞けないおさむのスマホ教室」の語り手 **おさむ** の水彩イラストを、ここに1か所だけ置きます。
動画（`video-pipeline/`）もサムネイルも、**このフォルダの絵だけ**を使います。別の場所に複製を置かないでください（見た目がずれるもとになります）。

## 置くもの（`manifest.json` が正）
| 表情（pose） | ファイル名 | 使う場面 |
|---|---|---|
| smile | `osamu_smile.png` | S6 ナビゲーター（挨拶・締め・ねぎらい） |
| point | `osamu_point.png` | S2 図解（画面の右側を指す） |
| think | `osamu_think.png` | S1 場面（「こんなこと、ありませんか」と問いかける） |
| serious | `osamu_serious.png` | S5 怖い場面（真剣な顔で注意する） |

- 形式：**背景を透過した PNG**（アルファあり）、高さ **1,200px 以上**。上半身〜腰まで。
- 見た目：K4 の設定どおり（白髪まじりの短い髪、目尻の下がった笑顔、丸い眼鏡、水色のシャツ、キャメル色のカーディガン、**水彩画風**）。
- 4枚は同じ絵から描き起こした表情違いにして、タッチ・色・服装をそろえる。
- **切り抜き画像・クリップアート・フリー素材は使わない**。参考元チャンネルの人物も使わない。
- 表情がまだ1枚しかないときは、`manifest.json` の `file` を同じファイル名にしてもよい（あとで差し替える）。

## いまの絵の作り方（2026-12-24）
- リポジトリにも、既存の動画の素材置き場（Actions の Artifacts・Releases）にも水彩おさむの絵がなかったため、**有料サービス・新規契約を使わずに自作**しました。
- `build/build.mjs`：SVG で形を描き、SVG フィルターで水彩の質感（にじんだ輪郭・ふちにたまる色・紙の粒）を付けて、作業環境に入っている Chromium（Playwright）で透過 PNG（1480×1600）に書き出します。
- 作り直し：`cd shared_assets/osamu_watercolor && node build/build.mjs`（4枚の PNG と見本 `preview.jpg` を上書き）
- `preview.jpg`：白・明るい場面・暗い場面・灰色の背景に4つの表情を並べた見本。

![見本](preview.jpg)

## 動画での使われ方
- `npm run generate` の最初に、`video-pipeline/src/generator/assets.ts` がこのフォルダを検査します（ファイルがある・PNG・透過・高さ）。
  足りなければ、**お金がかかる処理（Claude・ElevenLabs）の前に止まります**。
- 合格した絵は `video-pipeline/public/characters/osamu/` に写され、`plan.json` の `character` に記録されます。
- 画面の置き場所は中央の区画（見出し＝上、絵＝中央、字幕＝下）。字幕・見出しとは重なりません。
- 表示検査（`npm run check`）は、S1・S2・S5・S6 で水彩おさむが描かれていること、棒人間の描画コードが残っていないことも調べます。

## 絵を差し替えるとき
1. `build/build.mjs` を直して作り直すか、同じファイル名・同じ条件の絵で上書きする（表情を増やすときは `manifest.json` に足し、`video-pipeline/src/remotion/scenes/SceneView.tsx` で使う場面を決める）。
2. `cd video-pipeline && npm run check:assets` で検査する。
3. 過去の動画も新しい絵で作り直すときは、Actions を同じ台本で実行する（音声と割り当ては保存済みを使うので、追加の費用はほぼかからない）。
