# video-pipeline（台本 → MP4）

Gist に置いた台本の URL を渡すと、1文ずつ画面を割り当て、ElevenLabs でナレーションを作り、MP4 に書き出します。
作風の数値は K6 だけから読みます（`docs/style-guide.md`）。

## GitHub でボタン1つで動かす
1. リポジトリの **Settings → Secrets and variables → Actions** に、次の3つを登録する。
   - `ANTHROPIC_API_KEY`（画面の割り当て。ないときは簡単なルールで割り当てる）
   - `ELEVENLABS_API_KEY`、`ELEVENLABS_VOICE_ID`（ナレーション。ないときは無音の仮音声）
2. 台本を Gist に置く（STEP2 の出力をそのまま貼ってよい。「＝＝＝ここから＝＝＝」〜「＝＝＝ここまで＝＝＝」のあいだだけを使う）。
3. **Actions → 台本から動画を作る → Run workflow** に Gist の URL を貼って実行。
   - 最初は「試しに先頭の何文だけ」に 10 などを入れると、早く・安く確かめられる。
4. 終わったら、実行結果の下の **Artifacts → video** から `video.mp4` と `plan.json`（どの文にどの画面を割り当てたか）をダウンロード。

BGM を入れたいときは `assets/bgm.mp3` を置く（使ってよい音源だけ）。

## 人物の絵（水彩おさむの共通素材）
- 画面に出る人物は、リポジトリ直下の **`shared_assets/osamu_watercolor/`** の水彩おさむだけ（S1＝think、S2＝point、S5＝serious、S6＝smile）。棒人間は 2026-12-24 に廃止。
- `npm run generate` の最初に素材を検査し（`npm run check:assets` でも可）、足りなければお金がかかる処理の前に止まる。
- 書き出しのあと、音量を YouTube の基準（約 -14 LUFS）に揃える（`npm run normalize-audio`）。そのあと Actions のログに「音声と長さを確かめる」（ラウドネス・音割れ・無音・字幕の表示時間）と、フル尺では「代表のコマ」（16枚）が出る。

## 費用（目安：20分程度の動画1本あたり600円）
- 実行のたびに、**実行前の見積もり**と**実際に使った量・推定費用**が、実行結果の画面の Summary と、`plan.json` の `cost`／`cost.json` に残ります。
- 見積もりや実績が目安を超えそうなときは、黄色い警告（目安の8割で注意、超えたら警告）が出ます。
  「見積もりが目安を超えたら止める」にチェックすると、お金がかかる処理の前に止まります。
- 費用を抑えるしくみ
  - 作った音声・画面の割り当ては保存され、次の実行に引き継がれます。**同じ文は二度とお金をかけて作りません**（台本を一部直したときは、直した文だけ）。
  - 途中で失敗しても、作れた分は保存されます。もう一度実行すると、残りだけを作ります。
  - 書き出し（MP4）で失敗したときは、実行結果の画面の **Re-run failed jobs** で書き出しだけをやり直せます。
  - 画面の割り当ては60文ずつまとめて1回で頼み、共通の指示文はキャッシュで安く読みます。モデルの初期値は claude-sonnet-5-5（実行時に claude-opus-5-5 も選べます）。
- 単価は `src/generator/cost.ts` にまとめています（根拠と確認した日つき）。プランや為替が変わったら、リポジトリの
  **Settings → Secrets and variables → Actions → Variables** に `USD_JPY`、`ELEVENLABS_USD_PER_1K_CREDITS`（1,000クレジットあたりのドル）、
  `ACTIONS_USD_PER_MIN`（非公開リポジトリにした場合）を入れると、それが使われます。

## 手元で動かす
```bash
npm ci
npm run generate -- sample/sample_script.txt   # Gist の URL でもよい
npm run render                                 # out/video.mp4
```
- 先頭だけ試す：`MAX_SENTENCES=10 npm run generate -- <URL>`
- 画面を見ながら直す：`npm run studio`

## 中身
```
src/generator/  台本の読み込み・文の分割（script.ts）、画面の割り当て（assign.ts）、
                ナレーション（tts.ts）、K6 の読み込み（style.ts）、仮の値（provisional.ts）、
                水彩おさむの共通素材の検査と取り込み（assets.ts）
src/remotion/   画面の描画（S1〜S7、字幕）
src/channel.ts  チャンネルの設定
docs/style-guide.md  作風と数値の扱い
```
