// K6 から読んだ値を表示する（確認用）: npm run style
import { loadStyle } from "./style.js";
console.log(JSON.stringify(loadStyle(), null, 2));
