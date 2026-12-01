import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DAYS, ALL_WORDS } from "../data/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.resolve(__dirname, "../data/bundle.js");

const content = `// Auto-generated single-file bundle of all 15 days (${ALL_WORDS.length} words) for fast, zero-congestion browser loading.
// Source of truth: data/day01.js .. data/day15.js & data/index.js

export const DAYS = ${JSON.stringify(DAYS, null, 2)};

export const ALL_WORDS = DAYS.flatMap((d) => d.words);
`;

fs.writeFileSync(outPath, content, "utf8");
console.log(`Generated ${outPath} with ${DAYS.length} days and ${ALL_WORDS.length} words.`);
