/** 水彩おさむの共通素材を検査する: npm run check:assets */
import { checkOsamuAssets, OSAMU_DIR } from "./assets.js";

const { problems } = checkOsamuAssets();
if (problems.length) {
  for (const p of problems) console.log(`::error::${p}`);
  console.log(`水彩おさむの共通素材: 不合格（${OSAMU_DIR}）`);
  process.exit(1);
}
console.log(`水彩おさむの共通素材: 合格（${OSAMU_DIR}）`);
