import React from "react";
import { AbsoluteFill, Html5Audio, Series, staticFile } from "remotion";
import type { Plan } from "../generator/types";
import { PROVISIONAL } from "../generator/provisional";
import { SceneView } from "./scenes/SceneView";
import { Subtitle } from "./Subtitle";

export const Main: React.FC<Plan> = (plan) => {
  const { style } = plan;
  return (
    <AbsoluteFill style={{ fontFamily: PROVISIONAL.fontFamily, fontWeight: PROVISIONAL.fontWeight }}>
      <Series>
        {plan.scenes.map((scene) => (
          <Series.Sequence key={scene.index} durationInFrames={scene.durationInFrames}>
            <SceneView scene={scene} style={style} />
            <Subtitle chunks={scene.subtitles} durationInFrames={scene.durationInFrames} style={style} />
            {scene.audio ? <Html5Audio src={staticFile(scene.audio)} /> : null}
          </Series.Sequence>
        ))}
      </Series>
      {plan.bgm ? <Html5Audio src={staticFile(plan.bgm)} loop volume={PROVISIONAL.bgmVolume} /> : null}
    </AbsoluteFill>
  );
};
