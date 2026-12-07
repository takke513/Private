import React from "react";
import { useCurrentFrame } from "remotion";
import type { Style } from "../generator/style";
import { PROVISIONAL } from "../generator/provisional";

/**
 * 画面下の字幕。帯の位置・高さ・色、文字の色・大きさ・余白はすべて K6（M-SUB）から。
 * 1文が長いときは、M-SUB-11 の字数以内に分けたものを、字数の割合で順に出す。
 */
export const Subtitle: React.FC<{ chunks: string[]; durationInFrames: number; style: Style }> = ({
  chunks,
  durationInFrames,
  style,
}) => {
  const frame = useCurrentFrame();
  const s = style.subtitle;
  const lengths = chunks.map((c) => [...c].length);
  const total = lengths.reduce((a, b) => a + b, 0);
  let acc = 0;
  let current = chunks[chunks.length - 1];
  for (let i = 0; i < chunks.length; i++) {
    acc += lengths[i];
    if (frame < (acc / total) * durationInFrames) {
      current = chunks[i];
      break;
    }
  }
  // 1文字ぶんの幅（M-SUB-10）＝全角の文字の大きさ。帯からはみ出すときだけ縮める
  const inner = s.maxWidth - s.padding * 2;
  const fontSize = Math.min(s.charWidth, inner / Math.max(1, [...current].length));
  return (
    <div
      style={{
        position: "absolute",
        left: "50%",
        transform: "translateX(-50%)",
        bottom: s.bottomMargin,
        height: s.bandHeight,
        maxWidth: s.maxWidth,
        padding: `0 ${s.padding}px`,
        background: s.bandColor,
        color: s.textColor,
        borderRadius: PROVISIONAL.subtitleRadius,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        whiteSpace: "nowrap",
        fontSize,
        lineHeight: 1,
      }}
    >
      {current}
    </div>
  );
};
