/**
 * 水彩おさむ（共通素材）を作り直すスクリプト。お金のかかるサービスは使わない。
 * SVG で形を描き、水彩の質感（にじんだ輪郭・顔料のたまり・紙の粒）を SVG フィルターで付けて、
 * 入っている Chromium（Playwright）で背景透過の PNG に書き出す。
 *
 *   cd shared_assets/osamu_watercolor && node build/build.mjs
 *
 * 出力：osamu_smile.png / osamu_point.png / osamu_think.png / osamu_serious.png（1400×1600、透過）と preview.jpg
 * 見た目は K4 の設定：60代前半の穏やかで優しい男性。白髪まじりの短い髪、目尻の下がったやわらかい笑顔、
 * 丸い眼鏡、水色のシャツに、キャメル色のカーディガン。
 */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright"); // 入っている Playwright を使う（追加のインストールはしない）
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const W = 740;
const H = 800;

const C = {
  skin: "#F3D2B5",
  skinShade: "#D9A784",
  cheek: "#EE9C8C",
  hair: "#CFCBC6",
  hairShade: "#8F8A85",
  hairLight: "#F4F2EF",
  brow: "#8A847E",
  cardigan: "#C8955A",
  cardiganShade: "#9A6935",
  shirt: "#A9D3EC",
  shirtShade: "#6FA6C8",
  glasses: "#6B4F36",
  line: "#5E4734",
  mouth: "#B5584A",
  eye: "#3A2C22",
};

/** 水彩のフィルター：輪郭をにじませ、ふちに顔料をため、紙の粒を出す */
const defs = `
<defs>
  <filter id="wc" filterUnits="userSpaceOnUse" x="-100" y="-100" width="900" height="1000" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="3" seed="4" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="9" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feGaussianBlur in="d" stdDeviation="0.9" result="b"/>
    <feMorphology in="b" operator="erode" radius="3.5" result="er"/>
    <feComposite in="b" in2="er" operator="out" result="edge"/>
    <feColorMatrix in="edge" type="matrix" values="0.62 0 0 0 0  0 0.58 0 0 0  0 0 0.56 0 0  0 0 0 0.7 0" result="edgeDark"/>
    <feGaussianBlur in="edgeDark" stdDeviation="1.4" result="edgeSoft"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="11" result="g"/>
    <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -0.35 0 0 0 1.12" result="gA"/>
    <feComposite in="b" in2="gA" operator="in" result="grain"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="2" result="w"/>
    <feColorMatrix in="w" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -0.3 0 0 0 1.1" result="wA"/>
    <feComposite in="grain" in2="wA" operator="in" result="wash"/>
    <feMerge><feMergeNode in="wash"/><feMergeNode in="edgeSoft"/></feMerge>
  </filter>
  <filter id="soft" filterUnits="userSpaceOnUse" x="-100" y="-100" width="900" height="1000">
    <feGaussianBlur stdDeviation="9"/>
  </filter>
  <filter id="pencil" filterUnits="userSpaceOnUse" x="-100" y="-100" width="900" height="1000">
    <feTurbulence type="fractalNoise" baseFrequency="0.08" numOctaves="2" seed="9" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <radialGradient id="gSkin" cx="45%" cy="40%" r="65%"><stop offset="0" stop-color="#F8E0CA"/><stop offset="1" stop-color="${C.skin}"/></radialGradient>
  <radialGradient id="gCard" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#D8AA72"/><stop offset="1" stop-color="${C.cardigan}"/></radialGradient>
  <linearGradient id="gShirt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C3E2F4"/><stop offset="1" stop-color="${C.shirt}"/></linearGradient>
  <radialGradient id="gHair" cx="45%" cy="30%" r="70%"><stop offset="0" stop-color="#E6E3DF"/><stop offset="1" stop-color="${C.hair}"/></radialGradient>
</defs>`;

/** 水彩で塗る形（塗り＋ふち） */
const wash = (d, fill, opacity = 1) =>
  `<path d="${d}" fill="${fill}" fill-opacity="${opacity}" filter="url(#wc)"/>`;
/** 鉛筆の線 */
const pencil = (d, w = 2.4, color = C.line, op = 0.75) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="${op}" filter="url(#pencil)"/>`;
/** 太い筆（袖など） */
const brush = (d, w, color) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="1" filter="url(#wc)"/>`;
const blob = (cx, cy, rx, ry, fill, op) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" fill-opacity="${op}" filter="url(#soft)"/>`;

/** 体（カーディガンとシャツ）。腕はポーズごとに描く */
function torso() {
  return [
    wash("M108 800 L112 540 Q118 452 205 428 L300 414 L395 428 Q482 452 488 540 L492 800 Z", "url(#gCard)"),
    // シャツ（開いたカーディガンの間）
    wash("M252 424 L300 474 L348 424 L338 800 L262 800 Z", "url(#gShirt)"),
    // 襟
    wash("M252 422 L300 474 L268 492 L238 440 Z", "#DCEEF8", 0.95),
    wash("M348 422 L300 474 L332 492 L362 440 Z", "#DCEEF8", 0.95),
    // カーディガンの前立てと影
    pencil("M262 470 L266 800"),
    pencil("M338 470 L334 800"),
    blob(160, 640, 40, 120, C.cardiganShade, 0.35),
    blob(440, 640, 40, 120, C.cardiganShade, 0.35),
    `<g fill="#6E4A2A" fill-opacity="0.85">${[600, 680, 760].map((y) => `<circle cx="256" cy="${y}" r="7" filter="url(#pencil)"/>`).join("")}</g>`,
    // 肩の線
    pencil("M112 560 Q118 452 205 428 L252 422"),
    pencil("M488 560 Q482 452 395 428 L348 422"),
    // 胸ポケット
    pencil("M380 560 L440 556 L442 610 Q412 616 382 612 Z", 2, C.cardiganShade, 0.8),
  ].join("\n");
}

/** 頭（髪・耳・顔の輪郭）。表情は face() */
function head() {
  return [
    // 首
    wash("M266 340 L334 340 L338 430 Q300 450 262 430 Z", C.skin),
    blob(300, 400, 40, 18, C.skinShade, 0.5),
    // 耳
    wash("M196 252 Q172 250 174 280 Q178 312 204 312 Z", "url(#gSkin)"),
    wash("M404 252 Q428 250 426 280 Q422 312 396 312 Z", "url(#gSkin)"),
    // 顔
    wash("M300 136 Q402 136 408 258 Q410 330 362 372 Q332 396 300 396 Q268 396 238 372 Q190 330 192 258 Q198 136 300 136 Z", "url(#gSkin)"),
    // 白髪まじりの短い髪（横分け）
    wash(
      "M190 262 Q178 150 268 124 Q330 110 380 132 Q420 156 412 262 Q404 214 384 196 Q352 176 318 188 Q300 168 262 180 Q216 196 206 236 Z",
      "url(#gHair)",
    ),
    wash("M192 238 Q186 270 198 300 L208 300 Q204 268 210 240 Z", C.hair),
    wash("M408 238 Q414 270 402 300 L392 300 Q396 268 390 240 Z", C.hair),
    pencil("M232 170 Q270 150 316 160", 2.4, C.hairShade, 0.7),
    pencil("M330 150 Q372 152 398 182", 2.4, C.hairShade, 0.7),
    pencil("M246 140 Q300 126 350 136", 3, C.hairLight, 0.9),
    pencil("M300 136 Q402 136 408 258 Q410 330 362 372 Q332 396 300 396 Q268 396 238 372 Q190 330 192 258", 2.2, C.line, 0.55),
  ].join("\n");
}

/** 表情 */
function face(kind) {
  const brows = {
    smile: ["M226 220 Q250 208 276 218", "M324 218 Q350 208 374 220"],
    point: ["M226 214 Q250 202 276 212", "M324 212 Q350 202 374 214"],
    think: ["M226 216 Q250 206 276 216", "M324 200 Q350 186 376 202"],
    serious: ["M228 214 Q254 218 278 230", "M322 230 Q346 218 372 214"],
  }[kind];
  const eyes = {
    smile: [pencil("M236 266 Q252 252 268 266", 3.6, C.eye, 0.9), pencil("M332 266 Q348 252 364 266", 3.6, C.eye, 0.9)],
    point: [
      `<ellipse cx="252" cy="264" rx="7" ry="9" fill="${C.eye}" filter="url(#pencil)"/>`,
      `<ellipse cx="348" cy="264" rx="7" ry="9" fill="${C.eye}" filter="url(#pencil)"/>`,
      pencil("M238 256 Q252 246 266 256", 2, C.eye, 0.6),
      pencil("M334 256 Q348 246 362 256", 2, C.eye, 0.6),
    ],
    think: [
      `<ellipse cx="246" cy="260" rx="7" ry="9" fill="${C.eye}" filter="url(#pencil)"/>`,
      `<ellipse cx="342" cy="258" rx="7" ry="9" fill="${C.eye}" filter="url(#pencil)"/>`,
    ],
    serious: [
      `<ellipse cx="252" cy="266" rx="7" ry="8" fill="${C.eye}" filter="url(#pencil)"/>`,
      `<ellipse cx="348" cy="266" rx="7" ry="8" fill="${C.eye}" filter="url(#pencil)"/>`,
      pencil("M238 258 L266 260", 2.2, C.eye, 0.7),
      pencil("M334 260 L362 258", 2.2, C.eye, 0.7),
    ],
  }[kind];
  const mouth = {
    smile: pencil("M268 336 Q300 360 332 336", 3.4, C.mouth, 0.9),
    point: wash("M266 330 Q300 334 334 330 Q326 366 300 368 Q274 366 266 330 Z", "#C9665A", 0.95),
    think: pencil("M290 344 Q304 338 318 346", 3, C.mouth, 0.85),
    serious: pencil("M274 344 Q300 340 326 346", 3.4, C.mouth, 0.9),
  }[kind];
  const cheekOp = kind === "serious" ? 0.18 : 0.45;
  return [
    blob(234, 310, 26, 16, C.cheek, cheekOp),
    blob(366, 310, 26, 16, C.cheek, cheekOp),
    ...brows.map((d) => pencil(d, 7, C.brow, 0.85)),
    ...eyes,
    // 目尻のしわ（60代のやさしさ）
    kind !== "serious" ? pencil("M214 262 L206 258 M214 270 L206 274", 1.6, C.line, 0.45) : "",
    kind !== "serious" ? pencil("M386 262 L394 258 M386 270 L394 274", 1.6, C.line, 0.45) : "",
    // 鼻
    pencil("M300 282 Q292 306 300 314 Q308 316 312 310", 2.4, C.skinShade, 0.95),
    // ほうれい線（うすく）
    pencil("M262 322 Q256 340 266 356", 1.6, C.skinShade, 0.6),
    pencil("M338 322 Q344 340 334 356", 1.6, C.skinShade, 0.6),
    mouth,
    // 丸い眼鏡
    `<g fill="#FFFFFF" fill-opacity="0.16"><circle cx="252" cy="264" r="34"/><circle cx="348" cy="264" r="34"/></g>`,
    pencil("M218 264 A34 34 0 1 1 286 264 A34 34 0 1 1 218 264 Z", 3.4, C.glasses, 0.95),
    pencil("M314 264 A34 34 0 1 1 382 264 A34 34 0 1 1 314 264 Z", 3.4, C.glasses, 0.95),
    pencil("M286 260 Q300 252 314 260", 3, C.glasses, 0.95),
    pencil("M218 258 L196 254", 3, C.glasses, 0.9),
    pencil("M382 258 L404 254", 3, C.glasses, 0.9),
    pencil("M232 246 Q240 238 250 236", 2.4, "#FFFFFF", 0.7),
    pencil("M328 246 Q336 238 346 236", 2.4, "#FFFFFF", 0.7),
  ].join("\n");
}

/** 手（にぎった手・開いた手） */
const fist = (x, y, r = 30) =>
  [wash(`M${x - r} ${y} a${r} ${r * 0.9} 0 1 0 ${2 * r} 0 a${r} ${r * 0.9} 0 1 0 ${-2 * r} 0 Z`, "url(#gSkin)"),
    pencil(`M${x - r * 0.5} ${y - r * 0.3} Q${x} ${y - r * 0.5} ${x + r * 0.5} ${y - r * 0.3}`, 1.8, C.skinShade, 0.9)].join("\n");

function arms(kind) {
  const sleeve = (d) => brush(d, 66, C.cardigan) + "\n" + pencil(d, 2, C.cardiganShade, 0.35);
  const hang = (side) =>
    side === "L"
      ? [sleeve("M146 500 Q132 640 150 740"), fist(152, 768, 30)].join("\n")
      : [sleeve("M454 500 Q468 640 450 740"), fist(448, 768, 30)].join("\n");
  switch (kind) {
    case "smile":
      // 両手をおなかの前で軽く重ねる
      return [
        sleeve("M146 500 Q140 660 210 720 Q250 740 276 732"),
        sleeve("M454 500 Q460 660 390 720 Q350 740 324 732"),
        wash("M262 704 Q300 690 338 704 Q346 744 300 756 Q254 744 262 704 Z", "url(#gSkin)"),
        pencil("M276 716 Q300 708 324 716 M272 732 Q300 724 328 732", 1.8, C.skinShade, 0.9),
      ].join("\n");
    case "point":
      // 右手（向かって右）で画面の右側を指す
      return [
        hang("L"),
        sleeve("M454 500 Q520 560 560 500 Q580 470 600 450"),
        wash("M584 424 Q614 418 622 442 L668 436 Q682 440 668 452 L622 462 Q610 482 588 476 Q568 452 584 424 Z", "url(#gSkin)"),
        pencil("M622 452 L666 446", 1.8, C.skinShade, 0.9),
      ].join("\n");
    case "think":
      // 右手（向かって左）をあごに当てて考える
      return [
        sleeve("M146 500 Q120 690 196 704 Q236 700 246 456"),
        wash("M214 404 Q242 388 266 404 Q276 434 256 454 Q228 464 214 442 Q204 422 214 404 Z", "url(#gSkin)"),
        pencil("M222 420 Q242 412 262 420 M222 434 Q242 426 260 434", 1.8, C.skinShade, 0.9),
        hang("R"),
      ].join("\n");
    case "serious":
    default:
      // 左手（向かって右）を開いて「待って」の手
      return [
        hang("L"),
        sleeve("M454 500 Q548 600 540 520 Q536 480 530 470"),
        wash(
          "M500 470 Q496 420 508 400 Q514 392 522 400 L524 372 Q530 360 540 370 L542 360 Q550 350 558 362 L560 372 Q568 364 576 374 L574 430 Q590 420 596 430 Q586 466 566 486 Q540 500 512 490 Q500 484 500 470 Z",
          "url(#gSkin)",
        ),
        pencil("M524 400 L526 440 M542 372 L544 436 M560 374 L560 436", 1.6, C.skinShade, 0.8),
      ].join("\n");
  }
}

function svg(kind) {
  const tilt = kind === "think" ? -6 : kind === "point" ? 3 : 0;
  const armsFirst = kind === "think"; // あごの手は頭より前に
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
${defs}
<g transform="translate(50 0)">
  <g fill="#FBF6F0" filter="url(#pencil)">
    <path d="M112 800 L116 540 Q122 456 205 432 L300 418 L395 432 Q478 456 484 540 L488 800 Z"/>
  </g>
  ${torso()}
  ${armsFirst ? "" : arms(kind)}
  <g transform="rotate(${tilt} 300 420)">
    <g fill="#FBF6F0" filter="url(#pencil)">
      <path d="M270 344 L330 344 L334 426 L266 426 Z"/>
      <path d="M300 140 Q398 140 404 258 Q406 328 360 368 Q330 392 300 392 Q270 392 240 368 Q194 328 196 258 Q202 140 300 140 Z"/>
    </g>
    ${head()}
    ${face(kind)}
  </g>
  ${armsFirst ? arms(kind) : ""}
</g>
</svg>`;
}

const POSES = ["smile", "point", "think", "serious"];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
for (const p of POSES) {
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg(p)}</body></html>`);
  await page.locator("svg").screenshot({ path: path.join(OUT, `osamu_${p}.png`), omitBackground: true });
  console.log(`osamu_${p}.png`);
}
// 見本（白・明るい場面・暗い場面の背景に並べる）
const imgs = POSES.map((p) => `data:image/png;base64,${fs.readFileSync(path.join(OUT, `osamu_${p}.png`)).toString("base64")}`);
const bgs = ["#FFFFFF", "#F6EEE8", "#3C3C3C", "#EAEAEA"];
await page.setViewportSize({ width: 1400, height: 420 });
await page.setContent(
  `<html><body style="margin:0;display:flex">${imgs
    .map((src, i) => `<div style="width:350px;height:420px;background:${bgs[i]};display:flex;align-items:flex-end;justify-content:center"><img src="${src}" style="height:400px"></div>`)
    .join("")}</body></html>`,
);
await page.screenshot({ path: path.join(OUT, "preview.jpg"), type: "jpeg", quality: 85 });
await browser.close();
console.log("preview.jpg");
