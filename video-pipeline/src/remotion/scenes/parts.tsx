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

/** ナビゲーター（S6）。参考元の人物とは違う見た目（CHANNEL.navigator） */
export const Navigator: React.FC<{ height: number }> = ({ height }) => {
  const n = CHANNEL.navigator;
  return (
    <svg viewBox="0 0 200 260" style={{ position: "absolute", left: "8%", bottom: 0, height }}>
      <path d="M30 260 Q30 170 100 165 Q170 170 170 260 Z" fill={n.cardigan} />
      <circle cx={100} cy={95} r={55} fill="#F7D9C4" />
      <path d="M45 95 Q45 30 100 32 Q155 30 155 95 L155 120 L140 120 L140 80 Q100 70 60 80 L60 120 L45 120 Z" fill={n.hair} />
      {n.glasses ? (
        <g stroke="#333333" strokeWidth={3} fill="none">
          <circle cx={80} cy={100} r={13} />
          <circle cx={120} cy={100} r={13} />
          <line x1={93} y1={100} x2={107} y2={100} />
        </g>
      ) : null}
      <path d="M85 128 Q100 138 115 128" stroke="#A0522D" strokeWidth={3} fill="none" />
    </svg>
  );
};
