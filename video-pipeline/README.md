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
                ナレーション（tts.ts）、K6 の読み込み（style.ts）、仮の値（provisional.ts）
src/remotion/   画面の描画（S1〜S7、字幕）
src/channel.ts  チャンネルの設定
docs/style-guide.md  作風と数値の扱い
```
