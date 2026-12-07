import React from "react";
import { Composition } from "remotion";
import { Main } from "./Main";
import type { Plan } from "../generator/types";

// plan.json（npm run generate で作る）を --props で受け取り、長さと大きさを決める
export const Root: React.FC = () => (
  <Composition
    id="Main"
    component={Main as unknown as React.FC<Record<string, unknown>>}
    durationInFrames={1}
    fps={30}
    width={1920}
    height={1080}
    defaultProps={{} as Record<string, unknown>}
    calculateMetadata={({ props }) => {
      const plan = props as unknown as Plan;
      if (!plan.scenes?.length) {
        throw new Error("plan.json がありません。先に npm run generate を実行してください");
      }
      return {
        durationInFrames: plan.scenes.reduce((a, s) => a + s.durationInFrames, 0),
        fps: plan.fps,
        width: plan.width,
        height: plan.height,
      };
    }}
  />
);
