/**
 * K5 の7種類のシーン（S1〜S7）を描く。背景色・見出し・ラベル・赤い四角などは K6 の値（style）。
 */
import React from "react";
import { AbsoluteFill } from "remotion";
import type { PlanScene } from "../../generator/types";
import type { Style } from "../../generator/style";
import { PROVISIONAL } from "../../generator/provisional";
import { CHANNEL } from "../../channel";
import { Heading, Navigator, OsLabel, PhonePlaceholder, StickFigure, VisualNote } from "./parts";

export const SceneView: React.FC<{ scene: PlanScene; style: Style }> = ({ scene, style }) => {
  const H = style.height;
  const figure = H * PROVISIONAL.characterHeightRatio;
  const aboveSubtitle = style.subtitle.bottomMargin + style.subtitle.bandHeight;

  switch (scene.scene) {
    // S1 場面イラスト（明るい場面。M-LUMA-02 の明るさ）
    case "S1":
      return (
        <AbsoluteFill style={{ background: style.bg.brightScene }}>
          <StickFigure height={figure} x="35%" bottom={aboveSubtitle} worried />
          <VisualNote text={scene.visual} />
        </AbsoluteFill>
      );

    // S2 図解（白い背景 M-BG-01 ＋上に大きな見出し。赤い部分を丸で囲む M-MARK-01）
    case "S2":
      return (
        <AbsoluteFill style={{ background: style.bg.diagram }}>
          <Heading text={scene.heading} redWord={scene.redWord} style={style} circle />
          <StickFigure height={figure * 0.8} x="20%" bottom={aboveSubtitle} />
          <VisualNote text={scene.visual} top="35%" />
        </AbsoluteFill>
      );

    // S3 実際のスマホ画面（背景 M-BG-02、左上にラベル M-LBL、画面の幅 M-SCR-01、赤い四角 M-TAP）
    case "S3":
      return (
        <AbsoluteFill style={{ background: style.bg.screen }}>
          <PhonePlaceholder style={style} note={scene.visual} />
          {scene.os !== "none" ? <OsLabel os={scene.os} style={style} /> : null}
        </AbsoluteFill>
      );

    // S4 イラストのスマホ画面（白い背景に、簡単にした画面）
    case "S4":
      return (
        <AbsoluteFill style={{ background: style.bg.diagram }}>
          <PhonePlaceholder style={style} note={scene.visual} illustrated />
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
            top={(style.danger.bandHeight - style.danger.inkHeight * 1.1) / 2}
          />
          <StickFigure height={figure} x="30%" bottom={aboveSubtitle} color="#111111" worried />
          <VisualNote text={scene.visual} dark top="30%" />
        </AbsoluteFill>
      );

    // S6 ナビゲーター（背景 M-BG-03）
    case "S6":
      return (
        <AbsoluteFill style={{ background: style.bg.navigator }}>
          <Navigator height={H * 0.8} />
          <div
            style={{
              position: "absolute",
              left: "45%",
              top: "30%",
              fontSize: style.heading.inkHeight * 0.6,
              color: style.heading.black,
            }}
          >
            {CHANNEL.navigatorName}
          </div>
          <VisualNote text={scene.visual} top="50%" />
        </AbsoluteFill>
      );

    // S7 結論・設定名のカード（白い背景、見出しを大きく。赤は1か所 M-HEAD-08）
    case "S7":
    default:
      return (
        <AbsoluteFill style={{ background: style.bg.diagram }}>
          <Heading text={scene.heading} redWord={scene.redWord} style={style} top={H * 0.3} />
          <VisualNote text={scene.visual} top="60%" />
        </AbsoluteFill>
      );
  }
};
