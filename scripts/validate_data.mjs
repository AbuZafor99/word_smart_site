import { DAYS, ALL_WORDS } from "../data/index.js";

const BENGALI_RE = /[\u0980-\u09FF]/;
const errors = [];
const seenWords = new Map();

if (DAYS.length !== 15) {
  errors.push(`Expected 15 days, found ${DAYS.length}`);
}

for (const d of DAYS) {
  if (!Array.isArray(d.words) || d.words.length === 0) {
    errors.push(`Day ${d.day} has no words`);
    continue;
  }

  for (let i = 0; i < d.words.length; i++) {
    const item = d.words[i];
    const loc = `Day ${d.day} #${i + 1} (${item.word ?? "MISSING"})`;

    for (const field of ["word", "pronunciation", "pos", "meaning", "bangla", "example", "exampleBn", "bookExample", "bookExampleBn"]) {
      if (typeof item[field] !== "string" || item[field].trim().length === 0) {
        errors.push(`${loc}: missing or empty "${field}"`);
      }
    }

    if (item.word && item.word !== item.word.toUpperCase()) {
      errors.push(`${loc}: word should be uppercase`);
    }

    for (const bnField of ["bangla", "exampleBn", "bookExampleBn"]) {
      if (item[bnField] && !BENGALI_RE.test(item[bnField])) {
        errors.push(`${loc}: ${bnField} field has no Bengali Unicode characters`);
      }
    }

    if (item.word) {
      if (seenWords.has(item.word)) {
        errors.push(`${loc}: duplicate word (first seen on Day ${seenWords.get(item.word)})`);
      } else {
        seenWords.set(item.word, d.day);
      }
    }
  }
}

const firstWord = ALL_WORDS[0]?.word;
const lastWord = ALL_WORDS[ALL_WORDS.length - 1]?.word;
if (firstWord !== "ABASH") {
  errors.push(`Expected first word ABASH, got ${firstWord}`);
}
if (lastWord !== "ZEALOUS") {
  errors.push(`Expected last word ZEALOUS, got ${lastWord}`);
}

// Check alphabetical ordering across ALL_WORDS (allowing known book print quirk: AGRARIAN before AGGREGATE on pp. 35-36)
const KNOWN_BOOK_ORDER_QUIRKS = new Set(["AGRARIAN->AGGREGATE"]);
for (let i = 1; i < ALL_WORDS.length; i++) {
  const prevWord = ALL_WORDS[i - 1].word;
  const currWord = ALL_WORDS[i].word;
  const prev = prevWord.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const curr = currWord.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (prev.localeCompare(curr) > 0 && !KNOWN_BOOK_ORDER_QUIRKS.has(`${prevWord}->${currWord}`)) {
    errors.push(`Alphabetical order warning: ${prevWord} (Day ${ALL_WORDS[i - 1].day}) comes before ${currWord} (Day ${ALL_WORDS[i].day})`);
  }
}

console.log(`Total days: ${DAYS.length}`);
console.log(`Total unique words: ${ALL_WORDS.length}`);
for (const d of DAYS) {
  console.log(`  Day ${String(d.day).padStart(2, "0")}: ${String(d.words.length).padStart(2, " ")} words (${d.range})`);
}

if (errors.length > 0) {
  console.error("\nValidation FAILED:");
  for (const e of errors) console.error("  -", e);
  process.exit(1);
}

console.log("\nValidation PASSED with 0 errors!");
