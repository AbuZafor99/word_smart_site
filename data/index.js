import { day01 } from "./day01.js";
import { day02 } from "./day02.js";
import { day03 } from "./day03.js";
import { day04 } from "./day04.js";
import { day05 } from "./day05.js";
import { day06 } from "./day06.js";
import { day07 } from "./day07.js";
import { day08 } from "./day08.js";
import { day09 } from "./day09.js";
import { day10 } from "./day10.js";
import { day11 } from "./day11.js";
import { day12 } from "./day12.js";
import { day13 } from "./day13.js";
import { day14 } from "./day14.js";
import { day15 } from "./day15.js";

import { extra01 } from "./extra/day01.js";
import { extra02 } from "./extra/day02.js";
import { extra03 } from "./extra/day03.js";
import { extra04 } from "./extra/day04.js";
import { extra05 } from "./extra/day05.js";
import { extra06 } from "./extra/day06.js";
import { extra07 } from "./extra/day07.js";
import { extra08 } from "./extra/day08.js";
import { extra09 } from "./extra/day09.js";
import { extra10 } from "./extra/day10.js";
import { extra11 } from "./extra/day11.js";
import { extra12 } from "./extra/day12.js";
import { extra13 } from "./extra/day13.js";
import { extra14 } from "./extra/day14.js";
import { extra15 } from "./extra/day15.js";

const RAW_DAYS = [
  { day: 1, title: "A — Abash to Amiable", pages: "PDF 21–26 (Book pp. 28–39)", words: day01, extra: extra01 },
  { day: 2, title: "A — Amnesty to Axiom", pages: "PDF 27–32 (Book pp. 40–51)", words: day02, extra: extra02 },
  { day: 3, title: "B–C — Banal to Chronicle", pages: "PDF 33–38 (Book pp. 52–63)", words: day03, extra: extra03 },
  { day: 4, title: "C — Circuitous to Corollary", pages: "PDF 39–44 (Book pp. 64–75)", words: day04, extra: extra04 },
  { day: 5, title: "C–D — Corroborate to Discreet", pages: "PDF 45–50 (Book pp. 76–87)", words: day05, extra: extra05 },
  { day: 6, title: "D–E — Discrete to Erudite", pages: "PDF 51–56 (Book pp. 88–99)", words: day06, extra: extra06 },
  { day: 7, title: "E–G — Esoteric to Garrulous", pages: "PDF 57–62 (Book pp. 100–111)", words: day07, extra: extra07 },
  { day: 8, title: "G–I — Genre to Inept", pages: "PDF 63–68 (Book pp. 112–123)", words: day08, extra: extra08 },
  { day: 9, title: "I–L — Inert to Luminous", pages: "PDF 69–76* (Book pp. 124–135)", words: day09, extra: extra09 },
  { day: 10, title: "M–O — Machination to Oblivion", pages: "PDF 77–82 (Book pp. 136–147)", words: day10, extra: extra10 },
  { day: 11, title: "O–P — Obscure to Poignant", pages: "PDF 83–88 (Book pp. 148–159)", words: day11, extra: extra11 },
  { day: 12, title: "P–Q — Polarize to Quixotic", pages: "PDF 89–94 (Book pp. 160–171)", words: day12, extra: extra12 },
  { day: 13, title: "R–S — Ramification to Scrupulous", pages: "PDF 95–100 (Book pp. 172–183)", words: day13, extra: extra13 },
  { day: 14, title: "S–T — Scrutinize to Tenacious", pages: "PDF 101–106 (Book pp. 184–195)", words: day14, extra: extra14 },
  { day: 15, title: "T–Z — Tenet to Zealous", pages: "PDF 107–112 (Book pp. 196–206)", words: day15, extra: extra15 }
];

export const DAYS = RAW_DAYS.map((d) => {
  const first = d.words[0]?.word ?? "";
  const last = d.words[d.words.length - 1]?.word ?? "";
  const enriched = d.words.map((entry, idx) => {
    const ext = d.extra?.[entry.word] || {};
    return {
      ...entry,
      exampleBn: ext.exampleBn || "",
      bookExample: ext.bookExample || "",
      bookExampleBn: ext.bookExampleBn || "",
      day: d.day,
      indexInDay: idx
    };
  });
  return {
    day: d.day,
    title: d.title,
    range: `${first} – ${last}`,
    pages: d.pages,
    words: enriched
  };
});

export const ALL_WORDS = DAYS.flatMap((d) => d.words);
