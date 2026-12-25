/**
 * K5 の7種類のシーン（S1〜S7）を描く。背景色・見出し・ラベル・赤い四角などは K6 の値（style）。
 *
 * 画面に出す文字は「見出し」「字幕（Subtitle.tsx）」「スマホの種類のラベル」「ナビゲーターの名前」だけ。
 * 受け取るのは RenderScene（映像指示を含まない型）なので、映像指示は描けない。
 * 置き場所は layout.ts のゾーン：上＝見出し、中央＝絵・画面、下＝字幕。
 */
import React from "react";
import { AbsoluteFill } from "remotion";
import type { Style } from "../../generator/style";
import { CHANNEL } from "../../channel";
import type { RenderScene } from "../render-data";
import { HEADING_LINE, zones } from "../layout";
import type { Character } from "../../generator/assets";
import { Heading, OsLabel, Osamu, PhonePlaceholder } from "./parts";

export const SceneView: React.FC<{ scene: RenderScene; style: Style; character: Character }> = ({ scene, style, character }) => {
  const z = zones(style);
  const H = style.height;
  const W = style.width;
  const centerH = z.center.bottom - z.center.top;
  const figureBottom = H - z.center.bottom; // 絵の足もと＝中央のゾーンの下の端（字幕と重ならない）
  const osamu = (pose: "smile" | "point" | "think" | "serious", centerX: number, maxWidth: number, height = centerH) => (
    <Osamu character={character} pose={pose} centerX={centerX} bottom={figureBottom} height={height} maxWidth={maxWidth} width={W} />
  );

  switch (scene.scene) {
    // S1 場面イラスト（明るい場面。M-LUMA-02 の明るさ）
    case "S1":
      return (
        <AbsoluteFill style={{ background: style.bg.brightScene }}>
          {osamu("think", 0.5, W * 0.6)}
        </AbsoluteFill>
      );

    // S2 図解（白い背景 M-BG-01 ＋上のゾーンに見出し。赤い部分を丸で囲む M-MARK-01）
    case "S2":
      return (
        <AbsoluteFill style={{ background: style.bg.diagram }}>
          <Heading text={scene.heading} redWord={scene.redWord} style={style} circle top={z.heading.top} />
          {osamu("point", 0.25, W * 0.45)}
        </AbsoluteFill>
      );

    // S3 実際のスマホ画面（背景 M-BG-02、左上にラベル M-LBL、画面の幅 M-SCR-01、赤い四角 M-TAP）
    case "S3":
      return (
        <AbsoluteFill style={{ background: style.bg.screen }}>
          <PhonePlaceholder style={style} />
          {scene.os !== "none" ? <OsLabel os={scene.os} style={style} /> : null}
        </AbsoluteFill>
      );

    // S4 イラストのスマホ画面（白い背景に、簡単にした画面）
    case "S4":
      return (
        <AbsoluteFill style={{ background: style.bg.diagram }}>
          <PhonePlaceholder style={style} illustrated />
        </AbsoluteFill>
      );

    // S5 怖い場面（暗い画面 M-LUMA-04、上に白い帯 M-DNG-01/02、赤い見出し M-DNG-03）
    case "S5":
      return (
        <AbsoluteFill style={{ background: style.bg.dangerScene }}>
          {scene.heading ? (
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: style.danger.bandHeight,
                background: style.danger.bandColor,
              }}
            />
          ) : null}
          <Heading
            text={scene.heading}
            redWord=""
            style={style}
            color={style.heading.red}
            inkHeight={style.danger.inkHeight}
            top={(style.danger.bandHeight - style.danger.inkHeight * HEADING_LINE) / 2}
          />
          {osamu("serious", 0.5, W * 0.6, H - figureBottom - Math.max(z.center.top, style.danger.bandHeight + z.gap))}
        </AbsoluteFill>
      );

    // S6 ナビゲーター（背景 M-BG-03）。人物は中央のゾーンの中（字幕と重ねない）。名前は中央のゾーンの右側
    case "S6":
      return (
        <AbsoluteFill style={{ background: style.bg.navigator }}>
          {osamu("smile", 0.3, W * 0.5)}
          <div
            style={{
              position: "absolute",
              left: "58%",
              top: z.center.top + centerH / 2 - style.heading.inkHeight * 0.3,
              fontSize: style.heading.inkHeight * 0.6,
              lineHeight: 1,
              color: style.heading.black,
            }}
          >
            {CHANNEL.navigatorName}
          </div>
        </AbsoluteFill>
      );

    // S7 結論・設定名のカード（白い背景。見出しを中央のゾーンの真ん中に大きく。赤は1か所 M-HEAD-08）
    case "S7":
    default:
      return (
        <AbsoluteFill style={{ background: style.bg.diagram }}>
          <Heading
            text={scene.heading}
            redWord={scene.redWord}
            style={style}
            top={z.center.top + centerH / 2 - (style.heading.inkHeight * HEADING_LINE) / 2}
          />
        </AbsoluteFill>
      );
  }
};
