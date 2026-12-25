/**
 * シーンの部品。色・大きさのうち K6 にあるものは、すべて style（K6 から読んだ値）を使う。
 * 置き場所は layout.ts のゾーン（上＝見出し、中央＝絵・画面、下＝字幕）に従い、要素どうしを重ねない。
 * 人物は水彩おさむの共通素材（Osamu）だけを使う。スマホの画面は、実機の録画に差し替えるまで簡単な図形で描く。
 * 映像指示（作り手向けのメモ）は、ここでは一切受け取らない・描かない（render-data.ts で取り除いている）。
 */
import React from "react";
import type { Style } from "../../generator/style";
import { PROVISIONAL } from "../../generator/provisional";
import { Img, staticFile } from "remotion";
import type { Character, OsamuPose } from "../../generator/assets";
import { CIRCLE_PAD_EM, HEADING_LINE, zones } from "../layout";

/** 見出し。1か所だけ赤（M-HEAD-08）。大きさは M-HEAD-02、幅が M-HEAD-03 を超えるときだけ縮める */
export const Heading: React.FC<{
  text: string;
  redWord: string;
  style: Style;
  color?: string;
  inkHeight?: number;
  circle?: boolean;
  top?: number;
}> = ({ text, redWord, style, color, inkHeight, circle, top }) => {
  if (!text) return null;
  const h = style.heading;
  const size = Math.min(inkHeight ?? h.inkHeight, h.maxWidth / Math.max(1, [...text].length));
  const i = redWord ? text.indexOf(redWord) : -1;
  const red = (
    <span
      style={{
        color: h.red,
        ...(circle
          ? {
              border: `${style.tap.stroke * PROVISIONAL.circleStrokeScale}px solid ${h.red}`,
              borderRadius: "50%",
              padding: `${CIRCLE_PAD_EM}em 0.25em`,
            }
          : {}),
      }}
    >
      {redWord}
    </span>
  );
  return (
    <div
      style={{
        position: "absolute",
        top: top ?? h.top,
        left: 0,
        right: 0,
        textAlign: "center",
        fontSize: size,
        lineHeight: HEADING_LINE,
        color: color ?? h.black,
        whiteSpace: "nowrap",
      }}
    >
      {i >= 0 ? (
        <>
          {text.slice(0, i)}
          {red}
          {text.slice(i + redWord.length)}
        </>
      ) : (
        text
      )}
    </div>
  );
};

/** 絵を描く部品。動画では Remotion の Img（読み込みを待ってから撮る）。表示検査（npm run check）では普通の img に差し替える */
export const ImageComponent = React.createContext<React.ElementType>(Img);

/**
 * 水彩おさむ（共通素材 shared_assets/osamu_watercolor の絵）。中央のゾーンの中に、足もとをそろえて置く。
 * 棒人間やコードで描いた仮の人物は使わない（2026-12-24 に廃止）。
 */
export const Osamu: React.FC<{
  character: Character;
  pose: OsamuPose;
  /** 絵の中心の横位置（画面の幅に対する割合） */
  centerX: number;
  bottom: number;
  height: number;
  maxWidth: number;
  width: number;
}> = ({ character, pose, centerX, bottom, height, maxWidth, width }) => {
  const aspect = character.aspect[pose] || 0.75;
  // 高さいっぱいにすると幅がはみ出すときは、幅に合わせて小さくする（縦横比は変えない）
  const h = Math.min(height, maxWidth / aspect);
  const w = h * aspect;
  const left = Math.min(Math.max(centerX * width - w / 2, 0), width - w);
  const I = React.useContext(ImageComponent);
  return (
    <I
      src={staticFile(character.poses[pose])}
      data-osamu={pose}
      style={{ position: "absolute", left, bottom, height: h, width: w, objectFit: "contain" }}
    />
  );
};

/**
 * スマホの画面の代わり（実機の録画に差し替える前提）。中央のゾーンの中だけに描く。
 * 中身は図・枠・ボタンだけ（説明の文字は出さない）。押す場所の赤い四角は M-TAP、画面の幅は M-SCR-01。
 */
export const PhonePlaceholder: React.FC<{ style: Style; illustrated?: boolean }> = ({ style, illustrated }) => {
  const c = zones(style).center;
  const h = c.bottom - c.top;
  const rows = 5;
  const rowH = h / (rows * 2 + 1); // 行とすき間を同じ高さにして、ゾーンの中に収める
  return (
    <div
      style={{
        position: "absolute",
        top: c.top,
        height: h,
        left: "50%",
        transform: "translateX(-50%)",
        width: style.screen.width,
        background: illustrated ? "#FFFFFF" : "#F4F4F4",
        border: illustrated ? "6px solid #333333" : "none",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "space-evenly",
      }}
    >
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          style={{
            width: "80%",
            height: rowH,
            background: "#E2E2E2",
            outline: i === 2 ? `${style.tap.stroke}px solid ${style.tap.color}` : "none",
            outlineOffset: style.tap.stroke,
          }}
        />
      ))}
    </div>
  );
};

/** スマホの種類のラベル（左上の角から。M-LBL） */
export const OsLabel: React.FC<{ os: "android" | "iphone"; style: Style }> = ({ os, style }) => {
  const l = style.label;
  const box = os === "android" ? l.android : l.iphone;
  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: box.w,
        height: box.h,
        background: os === "android" ? l.androidColor : l.iphoneColor,
        color: style.heading.black,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: box.h * 0.6,
        whiteSpace: "nowrap",
      }}
    >
      {os === "android" ? "Android ※機種で異なる" : "iPhone"}
    </div>
  );
};
