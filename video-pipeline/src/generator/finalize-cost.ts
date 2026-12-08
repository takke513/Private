/**
 * 書き出し（render）のあとに実行し、Actions の時間を費用の記録に足して、最終の推定費用を plan.json に残す。
 * 使い方: npm run finalize-cost
 */
import fs from "node:fs";
import path from "node:path";
import { PRICES, warnIfOver, writeStepSummary } from "./cost.js";

const planFile = path.resolve("public/plan.json");
const plan = JSON.parse(fs.readFileSync(planFile, "utf8"));
const gen = plan.cost?.generate;
if (!gen) throw new Error("plan.json に費用の記録がありません（npm run generate を先に実行）");

const renderStarted = Number(process.env.JOB_STARTED_AT || 0) * 1000;
const renderMinutes = renderStarted ? (Date.now() - renderStarted) / 60000 : 0;
const minutes = Math.round((gen.actions.minutes + renderMinutes) * 10) / 10;
const actionsJpy = Math.round(minutes * PRICES.actionsUsdPerMin * PRICES.usdJpy * 10) / 10;
const total = Math.round((gen.elevenlabs.jpy + gen.anthropic.jpy + actionsJpy) * 10) / 10;

plan.cost.final = {
  elevenlabsJpy: gen.elevenlabs.jpy,
  anthropicJpy: gen.anthropic.jpy,
  actions: { generateMinutes: gen.actions.minutes, renderMinutes: Math.round(renderMinutes * 10) / 10, jpy: actionsJpy },
  totalJpy: total,
  budgetJpy: PRICES.budgetJpy,
  overBudget: total > PRICES.budgetJpy,
  videoSeconds: Math.round(plan.scenes.reduce((a: number, s: { durationInFrames: number }) => a + s.durationInFrames, 0) / plan.fps),
};
fs.writeFileSync(planFile, JSON.stringify(plan, null, 2));
fs.writeFileSync(path.resolve("public/cost.json"), JSON.stringify(plan.cost, null, 2));

writeStepSummary("費用（最終）", [
  ["動画の長さ", `${plan.cost.final.videoSeconds} 秒`],
  ["ElevenLabs", `約 ${gen.elevenlabs.jpy} 円`],
  ["Claude", `約 ${gen.anthropic.jpy} 円`],
  ["Actions", `${minutes} 分（書き出し ${plan.cost.final.actions.renderMinutes} 分）／${actionsJpy} 円`],
  ["合計", `約 ${total} 円（目安 ${PRICES.budgetJpy} 円）${total > PRICES.budgetJpy ? " ⚠️ 目安超え" : ""}`],
]);
console.log(`費用の合計（推定）: 約 ${total} 円（目安 ${PRICES.budgetJpy} 円）`);
warnIfOver("この動画の推定費用", total);
