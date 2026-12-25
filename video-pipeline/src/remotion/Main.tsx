import React, { useMemo } from "react";
import { AbsoluteFill, Html5Audio, Series, staticFile } from "remotion";
import type { Plan } from "../generator/types";
import { PROVISIONAL } from "../generator/provisional";
import { SceneView } from "./scenes/SceneView";
import { Subtitle } from "./Subtitle";
import { toRenderPlan } from "./render-data";

export const Main: React.FC<Plan> = (plan) => {
  // 画面に出してよいものだけにしてから描く（映像指示はここで取り除かれる）
  const r = useMemo(() => toRenderPlan(plan), [plan]);
  const { style } = r;
  return (
    <AbsoluteFill style={{ fontFamily: PROVISIONAL.fontFamily, fontWeight: PROVISIONAL.fontWeight }}>
      <Series>
        {r.scenes.map((scene) => (
          <Series.Sequence key={scene.index} durationInFrames={scene.durationInFrames}>
            <SceneView scene={scene} style={style} character={r.character} />
            <Subtitle chunks={scene.subtitles} durationInFrames={scene.durationInFrames} style={style} />
            {scene.audio ? <Html5Audio src={staticFile(scene.audio)} /> : null}
          </Series.Sequence>
        ))}
      </Series>
      {r.bgm ? <Html5Audio src={staticFile(r.bgm)} loop volume={PROVISIONAL.bgmVolume} /> : null}
    </AbsoluteFill>
  );
};
