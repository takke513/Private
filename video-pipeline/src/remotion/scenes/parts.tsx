/**
 * シーンの部品。色・大きさのうち K6 にあるものは、すべて style（K6 から読んだ値）を使う。
 * 絵の位置など、K6 で未測定のレイアウトは「仮の配置」（画面に対する割合）で、作風の数値ではない。
 * 絵は今は簡単な図形で代わりに描いている（あとで AI の絵・実機の録画に差し替える前提）。
 */
import React from "react";
import type { Style } from "../../generator/style";
import { PROVISIONAL } from "../../generator/provisional";
import { CHANNEL } from "../../channel";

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
              padding: "0.05em 0.25em",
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
        lineHeight: 1.1,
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

/** 絵の説明（あとで差し替えるための目印）。CHANNEL.showVisualNotes が true のときだけ */
export const VisualNote: React.FC<{ text: string; dark?: boolean; top?: string }> = ({ text, dark, top }) =>
  CHANNEL.showVisualNotes ? (
    <div
      style={{
        position: "absolute",
        top: top ?? "8%",
        right: "3%",
        width: "34%",
        fontSize: 30,
        fontWeight: 400,
        lineHeight: 1.4,
        color: dark ? "#DDDDDD" : "#555555",
        border: `2px dashed ${dark ? "#888888" : "#AAAAAA"}`,
        padding: 16,
        background: dark ? "rgba(0,0,0,0.25)" : "rgba(255,255,255,0.6)",
      }}
    >
      絵：{text}
    </div>
  ) : null;

/** 解説キャラクター（棒人間）。自分だけの特徴（CHANNEL.characterFeature）をつける */
export const StickFigure: React.FC<{ height: number; x: string; bottom: number; worried?: boolean; color?: string }> = ({
  height,
  x,
  bottom,
  worried,
  color = "#222222",
}) => {
  const f = CHANNEL.characterFeature;
  return (
    <svg
      viewBox="0 0 100 200"
      style={{ position: "absolute", left: x, bottom, height, transform: "translateX(-50%)" }}
    >
      <g stroke={color} strokeWidth={4} strokeLinecap="round" fill="none">
        <circle cx={50} cy={35} r={25} fill="#FFFFFF" />
        <line x1={50} y1={60} x2={50} y2={130} />
        <line x1={50} y1={80} x2={20} y2={worried ? 60 : 110} />
        <line x1={50} y1={80} x2={80} y2={worried ? 60 : 110} />
        <line x1={50} y1={130} x2={28} y2={190} />
        <line x1={50} y1={130} x2={72} y2={190} />
        <circle cx={41} cy={32} r={2.5} fill={color} />
        <circle cx={59} cy={32} r={2.5} fill={color} />
        {worried ? <path d="M40 48 Q50 42 60 48" /> : <path d="M40 44 Q50 52 60 44" />}
      </g>
      {f.kind === "scarf" ? (
        <g fill={f.color}>
          <rect x={32} y={58} width={36} height={9} rx={4} />
          <rect x={56} y={62} width={9} height={26} rx={3} />
        </g>
      ) : null}
    </svg>
  );
};

/** スマホの画面の代わり（実機の録画に差し替える前提）。押す場所の赤い四角は M-TAP */
export const PhonePlaceholder: React.FC<{ style: Style; note: string; illustrated?: boolean }> = ({
  style,
  note,
  illustrated,
}) => (
  <div
    style={{
      position: "absolute",
      top: 0,
      bottom: 0,
      left: "50%",
      transform: "translateX(-50%)",
      width: style.screen.width,
      background: illustrated ? "#FFFFFF" : "#F4F4F4",
      border: illustrated ? "6px solid #333333" : "none",
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      paddingTop: "12%",
      gap: 28,
    }}
  >
    {Array.from({ length: 5 }, (_, i) => (
      <div
        key={i}
        style={{
          width: "80%",
          height: 70,
          background: "#E2E2E2",
          outline: i === 2 ? `${style.tap.stroke}px solid ${style.tap.color}` : "none",
          outlineOffset: 6,
        }}
      />
    ))}
    {CHANNEL.showVisualNotes ? (
      <div style={{ width: "80%", fontSize: 30, fontWeight: 400, color: "#666666", lineHeight: 1.4 }}>
        画面：{note}
      </div>
    ) : null}
  </div>
);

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

/** ナビゲーター（S6）。K4 の設定（穏やかで優しい男性）に合わせた見た目。参考元の人物とは違う（CHANNEL.navigator） */
export const Navigator: React.FC<{ height: number }> = ({ height }) => {
  const n = CHANNEL.navigator;
  return (
    <svg viewBox="0 0 200 260" style={{ position: "absolute", left: "8%", bottom: 0, height }}>
      {/* 体：キャメル色のカーディガンと、水色のシャツの襟 */}
      <path d="M22 260 Q24 172 100 166 Q176 172 178 260 Z" fill={n.cardigan} />
      <path d="M78 168 L100 230 L122 168 Z" fill={n.shirt} />
      <path d="M78 168 L92 190 L100 172 Z M122 168 L108 190 L100 172 Z" fill="#FFFFFF" opacity={0.6} />
      <circle cx={100} cy={212} r={3} fill="#7A5535" />
      <circle cx={100} cy={240} r={3} fill="#7A5535" />
      {/* 首と顔・耳 */}
      <rect x={86} y={140} width={28} height={30} fill="#F2D2B8" />
      <circle cx={45} cy={100} r={10} fill="#F2D2B8" />
      <circle cx={155} cy={100} r={10} fill="#F2D2B8" />
      <ellipse cx={100} cy={98} rx={55} ry={58} fill="#F2D2B8" />
      {/* 白髪まじりの短い髪 */}
      <path d="M46 92 Q44 38 100 36 Q156 38 154 92 Q150 66 130 60 Q100 52 70 60 Q50 66 46 92 Z" fill={n.hair} />
      <path d="M70 50 Q90 44 110 46 M84 56 Q104 50 128 54" stroke={n.hairHighlight} strokeWidth={3} fill="none" strokeLinecap="round" />
      {/* やさしい眉と、目尻の下がった笑顔の目 */}
      <g stroke="#6E6E6E" strokeWidth={4} strokeLinecap="round" fill="none">
        <path d="M66 78 Q78 72 90 78" />
        <path d="M110 78 Q122 72 134 78" />
      </g>
      <g stroke="#333333" strokeWidth={3} strokeLinecap="round" fill="none">
        <path d="M72 100 Q80 94 88 100" />
        <path d="M112 100 Q120 94 128 100" />
      </g>
      {n.glasses ? (
        <g stroke="#5A4632" strokeWidth={3} fill="none">
          <circle cx={80} cy={100} r={15} />
          <circle cx={120} cy={100} r={15} />
          <line x1={95} y1={100} x2={105} y2={100} />
          <line x1={65} y1={98} x2={52} y2={95} />
          <line x1={135} y1={98} x2={148} y2={95} />
        </g>
      ) : null}
      {/* にっこりした口 */}
      <path d="M82 128 Q100 142 118 128" stroke="#A0522D" strokeWidth={3} fill="none" strokeLinecap="round" />
    </svg>
  );
};
