/**
 * 費用の見積もりと記録。
 *
 * - 単価はここにまとめる（作風の数値ではないので K6 には書かない）。どれも環境変数で上書きできる。
 * - 実行の前に「この台本ならいくらかかるか」を見積もり、目安（BUDGET_JPY、初期値600円）を超えそうなら警告する。
 * - 実行中は、実際に使った量（ElevenLabs の文字数、Claude のトークン数、Actions の時間）を数えて plan.json に残す。
 *
 * 単価の根拠（2026-12-08 時点で確認）
 * - 為替：1ドル＝160円（2026-12-07〜08 の相場 約160.2〜160.5円）。USD_JPY で変える。
 * - ElevenLabs：Creator プラン 月22ドルで121,000クレジット。Multilingual v2 は1文字＝1クレジット、
 *   Flash・Turbo は1文字＝0.5クレジット（公式の料金ページの説明）。契約しているプランが違うときは
 *   ELEVENLABS_USD_PER_1K_CREDITS（1,000クレジットあたりのドル）を、そのプランの値にする。
 * - Anthropic：claude-sonnet-5-5 は入力2ドル／出力10ドル（100万トークンあたり）、キャッシュ読み込み0.10ドル。
 *   claude-opus-5-5 は入力4ドル／出力20ドル、キャッシュ読み込み0.20ドル。キャッシュ書き込みは入力の1.25倍。
 * - GitHub Actions：公開リポジトリの標準ランナーは無料。非公開にした場合は ACTIONS_USD_PER_MIN を設定する。
 */
import fs from "node:fs";

const envNum = (name: string, fallback: number) => {
  const v = process.env[name];
  const n = v === undefined || v === "" ? NaN : Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export const PRICES = {
  checkedOn: "2026-12-08",
  usdJpy: envNum("USD_JPY", 160),
  budgetJpy: envNum("BUDGET_JPY", 600),
  elevenUsdPer1kCredits: envNum("ELEVENLABS_USD_PER_1K_CREDITS", 22 / 121),
  elevenCreditsPerChar: (model: string) => (/flash|turbo/i.test(model) ? 0.5 : 1),
  anthropic: {
    "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
    "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
    "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01 },
  } as Record<string, { input: number; output: number; cacheRead: number }>,
  cacheWriteFactor: 1.25,
  actionsUsdPerMin: envNum("ACTIONS_USD_PER_MIN", 0),
};

function anthropicPrice(model: string) {
  const p = PRICES.anthropic[model];
  if (!p) {
    console.warn(`::warning::${model} の単価が cost.ts にありません。claude-opus-5-5 の単価で見積もります`);
    return PRICES.anthropic["claude-opus-5-5"];
  }
  return p;
}

export type AnthropicUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};

const yen = (usd: number) => Math.round(usd * PRICES.usdJpy * 10) / 10;

/** 実行中に使った量を数える */
export class CostTracker {
  readonly startedAt = Date.now();
  eleven = { model: "", charsBilled: 0, charsFromCache: 0, creditsReported: 0, requests: 0 };
  anthropic = {
    model: "",
    calls: 0,
    input: 0,
    output: 0,
    cacheWrite: 0,
    cacheRead: 0,
    sentencesFromCache: 0,
    sentencesSent: 0,
    fallbackUsed: false,
  };

  addAnthropic(model: string, u: AnthropicUsage, fallbackUsed = false) {
    this.anthropic.model = model;
    this.anthropic.calls++;
    this.anthropic.input += u.input_tokens;
    this.anthropic.output += u.output_tokens;
    this.anthropic.cacheWrite += u.cache_creation_input_tokens ?? 0;
    this.anthropic.cacheRead += u.cache_read_input_tokens ?? 0;
    if (fallbackUsed) this.anthropic.fallbackUsed = true;
  }

  anthropicUsd() {
    const a = this.anthropic;
    if (!a.model) return 0;
    const p = anthropicPrice(a.model);
    return (
      (a.input * p.input +
        a.cacheWrite * p.input * PRICES.cacheWriteFactor +
        a.cacheRead * p.cacheRead +
        a.output * p.output) /
      1e6
    );
  }

  elevenCredits() {
    // ElevenLabs が返した消費量があればそれを、なければ文字数×モデルの倍率を使う
    const e = this.eleven;
    return e.creditsReported > 0 ? e.creditsReported : e.charsBilled * PRICES.elevenCreditsPerChar(e.model);
  }

  elevenUsd() {
    return (this.elevenCredits() / 1000) * PRICES.elevenUsdPer1kCredits;
  }
}

/** 実行前の見積もり（キャッシュにない分だけを数える） */
export function estimateBefore(opts: {
  ttsChars: number;
  ttsModel: string;
  assignSentences: number;
  assignChars: number;
  systemPromptChars: number;
  claudeModel: string | null;
  batchSize: number;
  totalSeconds: number;
}) {
  const credits = opts.ttsChars * PRICES.elevenCreditsPerChar(opts.ttsModel);
  const elevenUsd = (credits / 1000) * PRICES.elevenUsdPer1kCredits;

  let claudeUsd = 0;
  if (opts.claudeModel && opts.assignSentences > 0) {
    const p = anthropicPrice(opts.claudeModel);
    const calls = Math.ceil(opts.assignSentences / opts.batchSize);
    // 日本語は1文字≒1トークンとして多めに見積もる。出力は1文あたり約120トークン（考える分を含む目安）
    const sys = opts.systemPromptChars;
    const input = opts.assignChars * 1.3;
    const output = opts.assignSentences * 120;
    claudeUsd =
      (sys * p.input * PRICES.cacheWriteFactor + sys * (calls - 1) * p.cacheRead + input * p.input + output * p.output) /
      1e6;
  }

  // Actions：実行#4 の実測（1,445コマを51秒で書き出し）から、1秒の動画＝約1.06秒の書き出し＋準備3分
  const actionsMin = (opts.totalSeconds * 1.06) / 60 + 3;
  const actionsUsd = actionsMin * PRICES.actionsUsdPerMin;

  const total = yen(elevenUsd + claudeUsd + actionsUsd);
  return {
    elevenlabs: { credits: Math.round(credits), jpy: yen(elevenUsd) },
    anthropic: { model: opts.claudeModel, jpy: yen(claudeUsd) },
    actions: { minutes: Math.round(actionsMin), jpy: yen(actionsUsd) },
    totalJpy: total,
    budgetJpy: PRICES.budgetJpy,
    overBudget: total > PRICES.budgetJpy,
  };
}

/** 実績をまとめる（plan.json に入れる形） */
export function summarize(t: CostTracker, actionsMinutes: number) {
  const elevenJpy = yen(t.elevenUsd());
  const anthropicJpy = yen(t.anthropicUsd());
  const actionsJpy = yen(actionsMinutes * PRICES.actionsUsdPerMin);
  const total = Math.round((elevenJpy + anthropicJpy + actionsJpy) * 10) / 10;
  return {
    elevenlabs: {
      model: t.eleven.model,
      requests: t.eleven.requests,
      charsBilled: t.eleven.charsBilled,
      charsFromCache: t.eleven.charsFromCache,
      credits: Math.round(t.elevenCredits()),
      jpy: elevenJpy,
    },
    anthropic: {
      model: t.anthropic.model || null,
      calls: t.anthropic.calls,
      sentencesSent: t.anthropic.sentencesSent,
      sentencesFromCache: t.anthropic.sentencesFromCache,
      inputTokens: t.anthropic.input,
      cacheWriteTokens: t.anthropic.cacheWrite,
      cacheReadTokens: t.anthropic.cacheRead,
      outputTokens: t.anthropic.output,
      fallbackUsed: t.anthropic.fallbackUsed,
      jpy: anthropicJpy,
    },
    actions: { minutes: Math.round(actionsMinutes * 10) / 10, jpy: actionsJpy },
    totalJpy: total,
    budgetJpy: PRICES.budgetJpy,
    overBudget: total > PRICES.budgetJpy,
  };
}

export type CostSummary = ReturnType<typeof summarize>;

export const priceNotes = () => ({
  checkedOn: PRICES.checkedOn,
  usdJpy: PRICES.usdJpy,
  elevenUsdPer1kCredits: Math.round(PRICES.elevenUsdPer1kCredits * 10000) / 10000,
  actionsUsdPerMin: PRICES.actionsUsdPerMin,
});

/** GitHub Actions の画面（実行結果のまとめ）に表を書く */
export function writeStepSummary(title: string, rows: [string, string][]) {
  const file = process.env.GITHUB_STEP_SUMMARY;
  const md = `### ${title}\n\n| 項目 | 値 |\n|---|---|\n${rows.map(([a, b]) => `| ${a} | ${b} |`).join("\n")}\n\n`;
  if (file) fs.appendFileSync(file, md);
}

/** 目安を超えそうなときの警告（Actions では黄色い注意として表示される） */
export function warnIfOver(label: string, totalJpy: number) {
  if (totalJpy > PRICES.budgetJpy) {
    console.warn(
      `::warning::${label}が ${totalJpy} 円で、目安の ${PRICES.budgetJpy} 円を超えています。台本の長さ・再生成の回数・モデルを見直してください`,
    );
    return true;
  }
  if (totalJpy > PRICES.budgetJpy * 0.8) {
    console.warn(`::warning::${label}が ${totalJpy} 円で、目安の ${PRICES.budgetJpy} 円の8割を超えています`);
  }
  return false;
}
