import { DAYS, ALL_WORDS } from "./data/bundle.js";

const STORAGE_KEY = "word-smart-15day-v1";
const LINE_PALETTE = [
  "#2563eb", "#0d9488", "#9333ea", "#d97706", "#db2777",
  "#0284c7", "#4f46e5", "#059669", "#c2410c", "#7c3aed"
];

const DEFAULT_PERSISTED = {
  currentDay: 1,
  currentHour: 1,
  theme: "paper",
  showBangla: true,
  mastered: [],
  bookmarked: [],
  completedHours: [],
  quizBest: {},
  quickQuizBest: {}
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PERSISTED };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PERSISTED, ...parsed };
  } catch {
    return { ...DEFAULT_PERSISTED };
  }
}

const persisted = loadState();

const app = {
  view: "day", // "day" | "search" | "bookmarks"
  searchQuery: "",
  filter: "all", // "all" | "unmastered" | "mastered" | "bookmarked"
  posFilter: "all", // "all" | "v" | "n" | "adj"
  mastered: new Set(persisted.mastered),
  bookmarked: new Set(persisted.bookmarked),
  completedHours: new Set(persisted.completedHours),
  quizBest: persisted.quizBest || {},
  quickQuizBest: persisted.quickQuizBest || {},
  currentDay: persisted.currentDay || 1,
  currentHour: persisted.currentHour || 1,
  theme: persisted.theme || "paper",
  showBangla: persisted.showBangla !== false,

  // Flashcards state
  fcIndex: 0,
  fcFlipped: false,
  fcFrontMode: "en", // "en" | "bn"
  fcFilter: "all",
  fcDeck: [],

  // Hour 4 Multiple Choice Quiz state
  quizMode: "en", // "en" | "bn" | "cloze"
  quizQuestions: [],
  quizIndex: 0,
  quizScore: 0,
  quizAnswered: null,
  quizMissed: [],

  // Timer state
  timerSeconds: 3600,
  timerPreset: 3600,
  timerRunning: false,
  timerInterval: null,

  // PWA install prompt
  deferredInstallPrompt: null,

  // Quick Quiz Drag-Line Modal state
  qq: {
    open: false,
    id: "",
    title: "",
    mode: "en", // "en" | "bn"
    items: [],
    rightDefs: [],
    connections: new Map(),
    selectedLeft: null,
    draggingFrom: null,
    hasMoved: false,
    checked: false,
    showAnswers: false,
    missedWords: [],
    correctWords: []
  }
};

function saveState() {
  const payload = {
    currentDay: app.currentDay,
    currentHour: app.currentHour,
    theme: app.theme,
    showBangla: app.showBangla,
    mastered: [...app.mastered],
    bookmarked: [...app.bookmarked],
    completedHours: [...app.completedHours],
    quizBest: app.quizBest,
    quickQuizBest: app.quickQuizBest
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

// ---------- Helpers ----------
function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getPosMeta(pos) {
  const clean = String(pos || "").trim().toLowerCase();
  if (clean === "v") return { label: "Verb", cls: "pos-v" };
  if (clean === "n") return { label: "Noun", cls: "pos-n" };
  if (clean === "adj") return { label: "Adjective", cls: "pos-adj" };
  if (clean === "adv") return { label: "Adverb", cls: "pos-adv" };
  return { label: clean.toUpperCase() || "Word", cls: "pos-other" };
}

function renderPosFlag(pos) {
  const meta = getPosMeta(pos);
  return `<span class="pos-flag ${meta.cls}" title="Part of Speech: ${meta.label}">${escapeHtml(meta.label)}</span>`;
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2400);
}

function speakWord(word) {
  if (!("speechSynthesis" in window)) {
    showToast("Audio pronunciation is not supported in this browser.");
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(word.toLowerCase());
  utter.lang = "en-US";
  utter.rate = 0.92;
  window.speechSynthesis.speak(utter);
}

function highlightWordInSentence(sentence, word) {
  const safeSentence = escapeHtml(sentence);
  const root = word.toLowerCase().slice(0, Math.max(4, word.length - 2));
  const regex = new RegExp(`\\b(${root}[a-z]*)\\b`, "gi");
  return safeSentence.replace(regex, "<mark>$1</mark>");
}

function makeClozeSentence(sentence, word) {
  const root = word.toLowerCase().slice(0, Math.max(4, word.length - 2));
  const regex = new RegExp(`\\b(${root}[a-z]*)\\b`, "i");
  if (regex.test(sentence)) {
    return escapeHtml(sentence).replace(regex, "________");
  }
  return `${escapeHtml(sentence)} (Word: ________)`;
}

function renderDualExamples(item) {
  const simpleBlock = `
    <div class="example-block">
      <div class="example-label-row">
        <span class="example-tag">Simple Example</span>
        <button class="sent-bn-toggle" type="button" data-toggle-sent-bn>👁 বাংলা অনুবাদ</button>
      </div>
      <div class="example-text">${highlightWordInSentence(item.example, item.word)}</div>
      <div class="sent-bn-reveal hidden">${escapeHtml(item.exampleBn)}</div>
    </div>
  `;

  const bookBlock = item.bookExample
    ? `
      <button class="see-more-example-btn" type="button" data-toggle-book-example aria-expanded="false">
        <span>See more · Book sentence</span>
        <span class="see-more-caret" aria-hidden="true">▾</span>
      </button>
      <div class="example-block book-example hidden">
        <div class="example-label-row">
          <span class="example-tag">From Word Smart Book</span>
          <button class="sent-bn-toggle" type="button" data-toggle-sent-bn>👁 বাংলা অনুবাদ</button>
        </div>
        <div class="example-text">${highlightWordInSentence(item.bookExample, item.word)}</div>
        <div class="sent-bn-reveal hidden">${escapeHtml(item.bookExampleBn)}</div>
      </div>
    `
    : "";

  return `<div class="examples-stack">${simpleBlock}${bookBlock}</div>`;
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getDayData(dayNum) {
  return DAYS.find((d) => d.day === dayNum) || DAYS[0];
}

function getHourWords(dayObj, hour) {
  const half = Math.ceil(dayObj.words.length / 2);
  if (hour === 1) return dayObj.words.slice(0, half);
  if (hour === 2) return dayObj.words.slice(half);
  return dayObj.words;
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function applyTheme(theme) {
  app.theme = theme;
  document.documentElement.setAttribute("data-theme", theme);
  document.querySelectorAll(".theme-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.themeChoice === theme);
  });
  saveState();
}

function syncStickyChromeHeight() {
  const stickyEl = document.getElementById("sticky-chrome");
  if (!stickyEl) return;
  const h = Math.ceil(stickyEl.getBoundingClientRect().height);
  document.documentElement.style.setProperty("--chrome-height", `${h}px`);
}

// ---------- Sticky Chrome, Timer Dock, Sidebar & Mobile Nav ----------
function renderTimerStrip() {
  const strip = document.getElementById("study-timer-strip");
  if (!strip) return;

  const hourKey = `${app.currentDay}-${app.currentHour}`;
  const isHourDone = app.completedHours.has(hourKey);

  strip.innerHTML = `
    <div class="timer-left">
      <span class="timer-status-dot ${app.timerRunning ? "is-running" : ""}" id="timer-status-dot" title="${app.timerRunning ? "Timer running" : "Timer paused"}"></span>
      <span class="timer-day-badge">Day ${app.currentDay} · H${app.currentHour}</span>
      <span class="timer-clock" id="timer-clock">${formatTime(app.timerSeconds)}</span>
      <button id="timer-toggle" class="btn btn-primary btn-xs timer-pill-btn" type="button">${app.timerRunning ? "Pause" : "Start"}</button>
      <button id="timer-reset" class="btn btn-soft btn-xs timer-pill-btn" type="button">Reset</button>
      <div class="seg-group timer-presets" role="group" aria-label="Timer duration preset">
        <button class="seg-btn ${app.timerPreset === 3600 ? "active" : ""}" data-preset="3600" type="button">60m</button>
        <button class="seg-btn ${app.timerPreset === 1500 ? "active" : ""}" data-preset="1500" type="button">25m</button>
      </div>
    </div>

    <span class="timer-divider" aria-hidden="true"></span>

    <label class="hour-complete-check ${isHourDone ? "checked" : ""}">
      <input type="checkbox" id="hour-done-checkbox" ${isHourDone ? "checked" : ""} />
      <span>${isHourDone ? "✓ Hour " + app.currentHour + " Done" : "Mark Hour " + app.currentHour + " Done"}</span>
    </label>
  `;
}

function renderChrome() {
  const totalWords = ALL_WORDS.length;
  const masteredCount = app.mastered.size;
  const hoursCount = app.completedHours.size;

  document.getElementById("overall-mastered").textContent = `${masteredCount} / ${totalWords}`;
  document.getElementById("overall-mastered-bar").style.width = `${(masteredCount / totalWords) * 100}%`;
  document.getElementById("overall-hours").textContent = `${hoursCount} / 60 hrs`;
  document.getElementById("overall-hours-bar").style.width = `${(hoursCount / 60) * 100}%`;
  document.getElementById("bookmark-count").textContent = app.bookmarked.size;
  document.getElementById("toggle-bangla-label").textContent = `বাংলা: ${app.showBangla ? "ON" : "OFF"}`;
  document.getElementById("toggle-bangla").classList.toggle("is-active", !app.showBangla);
  document.getElementById("open-bookmarks").classList.toggle("is-active", app.view === "bookmarks");

  renderTimerStrip();

  const dayList = document.getElementById("day-list");
  const mobileStrip = document.getElementById("mobile-day-strip");

  dayList.innerHTML = DAYS.map((d) => {
    const masteredInDay = d.words.filter((w) => app.mastered.has(w.word)).length;
    const active = app.view === "day" && app.currentDay === d.day;
    const dots = [1, 2, 3, 4]
      .map((h) => `<span class="hour-dot ${app.completedHours.has(`${d.day}-${h}`) ? "done" : ""}" title="Hour ${h}"></span>`)
      .join("");
    return `
      <button class="day-nav-item ${active ? "active" : ""}" data-select-day="${d.day}">
        <div class="day-nav-top">
          <span>Day ${d.day}</span>
          <span>${d.words.length} words</span>
        </div>
        <div class="day-nav-range">${escapeHtml(d.range)}</div>
        <div class="day-nav-bottom">
          <div class="hour-dots">${dots}</div>
          <span class="day-mastery-mini">${masteredInDay}/${d.words.length} mastered</span>
        </div>
      </button>
    `;
  }).join("");

  mobileStrip.innerHTML = DAYS.map((d) => {
    const active = app.view === "day" && app.currentDay === d.day;
    return `<button class="mobile-day-pill ${active ? "active" : ""}" data-select-day="${d.day}">Day ${d.day}</button>`;
  }).join("");

  // Mobile bottom nav active state
  document.querySelectorAll("[data-mobile-nav]").forEach((btn) => {
    const target = btn.dataset.mobileNav;
    const isActive =
      (target === "bookmarks" && app.view === "bookmarks") ||
      (app.view === "day" && target === `hour-${app.currentHour}`);
    btn.classList.toggle("active", isActive);
  });

  requestAnimationFrame(syncStickyChromeHeight);
}

// ---------- Word Card HTML ----------
function renderWordCard(item, displayNum) {
  const isMastered = app.mastered.has(item.word);
  const isBookmarked = app.bookmarked.has(item.word);

  const banglaHtml = app.showBangla
    ? `<div class="bangla-box">${escapeHtml(item.bangla)}</div>`
    : `<div class="bangla-box masked" data-reveal-bangla="${escapeHtml(item.word)}">👁 Click to reveal বাংলা অর্থ</div>`;

  return `
    <article class="word-card ${isMastered ? "is-mastered" : ""}" data-word-card="${escapeHtml(item.word)}">
      <div class="word-card-head">
        <div class="word-title-wrap">
          <span class="word-num">#${displayNum}</span>
          <span class="word-headword">${escapeHtml(item.word)}</span>
          <span class="word-pron">(${escapeHtml(item.pronunciation)})</span>
          ${renderPosFlag(item.pos)}
        </div>
        <div class="card-actions">
          <button class="card-action-btn" data-speak="${escapeHtml(item.word)}" title="Listen pronunciation">🔊</button>
          <button class="card-action-btn ${isBookmarked ? "bookmarked" : ""}" data-bookmark="${escapeHtml(item.word)}" title="Bookmark / Hard word">★</button>
          <button class="card-action-btn ${isMastered ? "mastered" : ""}" data-master="${escapeHtml(item.word)}" title="Mark mastered">✓</button>
        </div>
      </div>

      <div class="word-meaning">${escapeHtml(item.meaning)}</div>
      ${banglaHtml}
      ${renderDualExamples(item)}
      ${item.related ? `<div class="related-line"><strong>Related:</strong> ${escapeHtml(item.related)}</div>` : ""}
    </article>
  `;
}

// ---------- Main View Rendering ----------
function renderMain() {
  const main = document.getElementById("main-content");

  if (app.view === "search") {
    renderSearchView(main);
    return;
  }
  if (app.view === "bookmarks") {
    renderBookmarksView(main);
    return;
  }

  const dayObj = getDayData(app.currentDay);
  const masteredInDay = dayObj.words.filter((w) => app.mastered.has(w.word)).length;
  const pct = Math.round((masteredInDay / dayObj.words.length) * 100);

  const hourNames = {
    1: "New Words (Part 1)",
    2: "New Words (Part 2)",
    3: "Flashcards & Recall",
    4: "Daily Quiz & Review"
  };

  main.innerHTML = `
    <section class="day-hero">
      <div class="day-hero-top">
        <div>
          <div class="day-eyebrow">
            <span>Day ${dayObj.day} of 15</span>
            <span>•</span>
            <span>${escapeHtml(dayObj.pages)}</span>
          </div>
          <h1>${escapeHtml(dayObj.title)}</h1>
          <div class="day-meta">${dayObj.words.length} core words · 4 hours today (1 hr per tab) · Timer stays pinned above while you scroll</div>
        </div>
        <div class="day-progress-box">
          <div class="day-progress-label">
            <span>Day ${dayObj.day} Mastery</span>
            <span>${masteredInDay} / ${dayObj.words.length} (${pct}%)</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>
        </div>
      </div>
    </section>

    <nav class="hour-tabs" aria-label="4-Hour Daily Blocks">
      ${[1, 2, 3, 4].map((h) => {
        const done = app.completedHours.has(`${dayObj.day}-${h}`);
        const countLabel = h <= 2 ? `${getHourWords(dayObj, h).length} words` : "60 min";
        return `
          <button class="hour-tab ${app.currentHour === h ? "active" : ""}" data-hour="${h}">
            <div class="hour-tab-top">
              <span>HOUR ${h} · ${countLabel}</span>
              <span>${done ? "✓ Done" : "60 min"}</span>
            </div>
            <div class="hour-tab-title">${hourNames[h]}</div>
          </button>
        `;
      }).join("")}
    </nav>

    <div id="tab-view"></div>
  `;

  const tabView = document.getElementById("tab-view");
  if (app.currentHour === 1 || app.currentHour === 2) {
    renderWordListTab(tabView, dayObj, app.currentHour);
  } else if (app.currentHour === 3) {
    renderFlashcardsTab(tabView, dayObj.words, `Day ${dayObj.day}`);
  } else {
    renderQuizTab(tabView, dayObj);
  }
}

// ---------- Hours 1 & 2: Word List + POS Filter + Quick Quiz Checkpoints ----------
function renderWordListTab(container, dayObj, hour) {
  const hourWords = getHourWords(dayObj, hour);
  const filtered = hourWords.filter((w) => {
    if (app.filter === "unmastered" && app.mastered.has(w.word)) return false;
    if (app.filter === "mastered" && !app.mastered.has(w.word)) return false;
    if (app.filter === "bookmarked" && !app.bookmarked.has(w.word)) return false;
    if (app.posFilter !== "all" && w.pos.toLowerCase() !== app.posFilter) return false;
    return true;
  });

  const chunks = [];
  for (let i = 0; i < hourWords.length; i += 10) {
    chunks.push({
      batchIdx: Math.floor(i / 10) + 1,
      startNum: i + 1,
      endNum: Math.min(i + 10, hourWords.length),
      words: hourWords.slice(i, i + 10)
    });
  }

  let bodyHtml = "";
  if (filtered.length === 0) {
    bodyHtml = `<div class="empty-state">No words match your selected filter in Hour ${hour}.</div>`;
  } else if (app.filter === "all" && app.posFilter === "all") {
    bodyHtml = `<div class="word-grid">`;
    chunks.forEach((chunk) => {
      chunk.words.forEach((w, idx) => {
        bodyHtml += renderWordCard(w, chunk.startNum + idx);
      });
      const quizId = `day-${dayObj.day}-h${hour}-b${chunk.batchIdx}`;
      const best = app.quickQuizBest[quizId];
      const bestBadge = best
        ? `<span class="qq-score-badge">Best: ${best.score}/${best.total} (${Math.round((best.score / best.total) * 100)}%)</span>`
        : "";
      bodyHtml += `
        <div class="qq-banner">
          <div class="qq-banner-info">
            <div class="qq-banner-title">
              <span>⚡ Quick Quiz Checkpoint (Words ${chunk.startNum}–${chunk.endNum})</span>
              ${bestBadge}
            </div>
            <div class="qq-banner-sub">Test these ${chunk.words.length} words right now with interactive drag-line matching!</div>
          </div>
          <button
            class="btn btn-primary"
            data-open-qq="${quizId}"
            data-qq-title="Day ${dayObj.day} · Hour ${hour} · Quick Quiz (${chunk.words[0].word} – ${chunk.words[chunk.words.length - 1].word})"
            data-qq-words="${chunk.words.map((x) => x.word).join(",")}"
          >
            Start Drag-Line Quick Quiz
          </button>
        </div>
      `;
    });
    bodyHtml += `</div>`;
  } else {
    bodyHtml = `<div class="word-grid">${filtered.map((w, i) => renderWordCard(w, i + 1)).join("")}</div>`;
  }

  container.innerHTML = `
    <div class="toolbar-row">
      <div class="toolbar-left-filters">
        <div class="filter-pills">
          ${["all", "unmastered", "mastered", "bookmarked"].map((f) => `
            <button class="pill ${app.filter === f ? "active" : ""}" data-filter="${f}">
              ${f === "all" ? `All (${hourWords.length})` : f[0].toUpperCase() + f.slice(1)}
            </button>
          `).join("")}
        </div>
        <select id="pos-filter-select" class="pos-select" aria-label="Filter by part of speech">
          <option value="all" ${app.posFilter === "all" ? "selected" : ""}>All Types (POS)</option>
          <option value="v" ${app.posFilter === "v" ? "selected" : ""}>Verbs Only</option>
          <option value="n" ${app.posFilter === "n" ? "selected" : ""}>Nouns Only</option>
          <option value="adj" ${app.posFilter === "adj" ? "selected" : ""}>Adjectives Only</option>
        </select>
      </div>
      <div class="toolbar-actions">
        <button class="btn btn-soft btn-xs" id="mark-hour-words-mastered">✓ Mark Hour ${hour} Words Mastered</button>
      </div>
    </div>
    ${bodyHtml}
  `;
}

// ---------- Hour 3: Flashcards ----------
function buildFlashcardDeck(words) {
  let list = words;
  if (app.fcFilter === "unmastered") list = words.filter((w) => !app.mastered.has(w.word));
  if (app.fcFilter === "bookmarked") list = words.filter((w) => app.bookmarked.has(w.word));
  app.fcDeck = list;
  if (app.fcIndex >= app.fcDeck.length) app.fcIndex = 0;
}

function renderFlashcardsTab(container, words, labelPrefix) {
  buildFlashcardDeck(words);

  if (app.fcDeck.length === 0) {
    container.innerHTML = `
      <div class="fc-wrap">
        <div class="fc-controls">
          <div class="filter-pills">
            ${["all", "unmastered", "bookmarked"].map((f) => `
              <button class="pill ${app.fcFilter === f ? "active" : ""}" data-fc-filter="${f}">${f[0].toUpperCase() + f.slice(1)}</button>
            `).join("")}
          </div>
        </div>
        <div class="empty-state">No flashcards match this filter! Try switching to "All".</div>
      </div>
    `;
    return;
  }

  const card = app.fcDeck[app.fcIndex];
  const isMastered = app.mastered.has(card.word);
  const isBookmarked = app.bookmarked.has(card.word);

  const frontHtml = app.fcFrontMode === "en"
    ? `
      <div class="fc-word">${escapeHtml(card.word)}</div>
      <div style="display:flex;align-items:center;gap:8px;justify-content:center;flex-wrap:wrap">
        <span class="word-pron">(${escapeHtml(card.pronunciation)})</span>
        ${renderPosFlag(card.pos)}
      </div>
      <button class="btn btn-soft btn-xs" data-speak="${escapeHtml(card.word)}">🔊 Pronounce</button>
    `
    : `
      <div class="fc-bangla-big">${escapeHtml(card.bangla)}</div>
      <div class="word-meaning">${escapeHtml(card.meaning)}</div>
      ${renderPosFlag(card.pos)}
    `;

  const backHtml = `
    <div style="display:flex;align-items:center;gap:8px;justify-content:center;flex-wrap:wrap">
      <span class="fc-word" style="font-size:1.38rem">${escapeHtml(card.word)}</span>
      ${renderPosFlag(card.pos)}
    </div>
    <div class="fc-meaning-big">${escapeHtml(card.meaning)}</div>
    <div class="bangla-box" style="font-size:1.05rem">${escapeHtml(card.bangla)}</div>
    <div class="fc-examples-wrap">${renderDualExamples(card)}</div>
  `;

  container.innerHTML = `
    <div class="fc-wrap">
      <div class="fc-controls">
        <div class="filter-pills">
          ${["all", "unmastered", "bookmarked"].map((f) => `
            <button class="pill ${app.fcFilter === f ? "active" : ""}" data-fc-filter="${f}">
              ${f === "all" ? `All (${words.length})` : f[0].toUpperCase() + f.slice(1)}
            </button>
          `).join("")}
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <div class="seg-group">
            <button class="seg-btn ${app.fcFrontMode === "en" ? "active" : ""}" data-fc-front="en">Front: English</button>
            <button class="seg-btn ${app.fcFrontMode === "bn" ? "active" : ""}" data-fc-front="bn">Front: বাংলা</button>
          </div>
          <button class="btn btn-soft btn-xs" id="fc-shuffle">🔀 Shuffle</button>
        </div>
      </div>

      <div class="fc-stage">
        <div class="fc-card ${app.fcFlipped ? "flipped" : ""}" id="fc-card">
          <div class="fc-face fc-front">
            <div class="fc-face-top">
              <span>${escapeHtml(labelPrefix)} · Card ${app.fcIndex + 1} of ${app.fcDeck.length}</span>
              <span>${isMastered ? "✓ Mastered" : "Learning"}</span>
            </div>
            <div class="fc-center">${frontHtml}</div>
            <div class="fc-hint">Tap card or press Space to flip</div>
          </div>

          <div class="fc-face fc-back">
            <div class="fc-face-top">
              <span>Answer & Examples</span>
              <button class="btn btn-soft btn-xs" data-speak="${escapeHtml(card.word)}">🔊 Listen</button>
            </div>
            <div class="fc-center">${backHtml}</div>
            <div class="fc-hint">Tap card or press Space to flip back</div>
          </div>
        </div>
      </div>

      <div class="fc-nav">
        <button class="btn btn-soft" id="fc-prev">← Previous</button>
        <div style="display:flex;gap:8px">
          <button class="btn btn-soft ${isBookmarked ? "is-active" : ""}" data-bookmark="${escapeHtml(card.word)}">
            ${isBookmarked ? "★ Bookmarked" : "☆ Bookmark"}
          </button>
          <button class="btn ${isMastered ? "btn-primary" : "btn-soft"}" data-master="${escapeHtml(card.word)}">
            ${isMastered ? "✓ Mastered" : "Mark Mastered"}
          </button>
        </div>
        <button class="btn btn-primary" id="fc-next">Next →</button>
      </div>
    </div>
  `;
}

// ---------- Hour 4: Multiple Choice Quiz + Quick Quiz Launcher ----------
function startMcQuiz(words, mode = app.quizMode) {
  app.quizMode = mode;
  const pool = shuffleArray(words);
  const count = Math.min(15, pool.length);
  const selected = pool.slice(0, count);

  app.quizQuestions = selected.map((target) => {
    const distractors = shuffleArray(ALL_WORDS.filter((w) => w.word !== target.word)).slice(0, 3);
    const options = shuffleArray([target, ...distractors]).map((opt) => ({
      word: opt.word,
      label: mode === "en" ? opt.meaning : mode === "bn" ? opt.bangla : opt.word,
      isCorrect: opt.word === target.word
    }));
    return { target, options };
  });
  app.quizIndex = 0;
  app.quizScore = 0;
  app.quizAnswered = null;
  app.quizMissed = [];
}

function renderQuizTab(container, dayObj) {
  if (app.quizQuestions.length === 0) {
    startMcQuiz(dayObj.words, app.quizMode);
  }

  const batches = [];
  for (let i = 0; i < dayObj.words.length; i += 10) {
    const slice = dayObj.words.slice(i, i + 10);
    const idx = Math.floor(i / 10) + 1;
    batches.push({
      id: `day-${dayObj.day}-full-b${idx}`,
      label: `Batch #${idx} (${i + 1}–${Math.min(i + 10, dayObj.words.length)})`,
      range: `${slice[0].word} – ${slice[slice.length - 1].word}`,
      words: slice
    });
  }

  const random10 = shuffleArray(dayObj.words).slice(0, Math.min(10, dayObj.words.length));

  const qqPanel = `
    <div class="quiz-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div>
          <span class="qq-eyebrow">Book-Style Matching</span>
          <h3 style="margin:2px 0 4px">⚡ Drag-Line Quick Quiz</h3>
          <div class="day-meta">Open a popup matching board for any 10-word group of Day ${dayObj.day}.</div>
        </div>
        <button
          class="btn btn-primary"
          data-open-qq="day-${dayObj.day}-random"
          data-qq-title="Day ${dayObj.day} · Random 10 Quick Quiz"
          data-qq-words="${random10.map((x) => x.word).join(",")}"
        >
          ⚡ Random 10 Drag-Line Quiz
        </button>
      </div>
      <div class="qq-launcher-grid">
        ${batches.map((b) => {
          const best = app.quickQuizBest[b.id];
          return `
            <button
              class="qq-launch-tile"
              data-open-qq="${b.id}"
              data-qq-title="Day ${dayObj.day} · ${b.label}"
              data-qq-words="${b.words.map((x) => x.word).join(",")}"
            >
              <strong>${b.label}</strong>
              <span style="font-size:0.76rem;color:var(--text-muted)">${escapeHtml(b.range)}</span>
              ${best ? `<span style="font-size:0.74rem;color:var(--success);font-weight:700">Best: ${best.score}/${best.total}</span>` : ""}
            </button>
          `;
        }).join("")}
      </div>
    </div>
  `;

  if (app.quizIndex >= app.quizQuestions.length) {
    const total = app.quizQuestions.length;
    const pct = Math.round((app.quizScore / total) * 100);
    const prevBest = app.quizBest[dayObj.day] || 0;
    if (pct > prevBest) {
      app.quizBest[dayObj.day] = pct;
      saveState();
    }
    container.innerHTML = `
      <div class="quiz-shell">
        <div class="quiz-card" style="text-align:center">
          <span class="qq-eyebrow">Daily Challenge Complete</span>
          <h2 style="margin:6px 0">${app.quizScore} / ${total} (${pct}%)</h2>
          <p style="color:var(--text-muted)">Day ${dayObj.day} Best Score: ${Math.max(pct, prevBest)}%</p>
          <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:14px">
            <button class="btn btn-primary" id="mc-retry">↻ New 15-Word Quiz</button>
            ${app.quizMissed.length > 0 ? `<button class="btn btn-soft" id="mc-retry-missed">Retry ${app.quizMissed.length} Missed</button>` : ""}
          </div>
        </div>
        ${qqPanel}
      </div>
    `;
    return;
  }

  const q = app.quizQuestions[app.quizIndex];
  const promptText =
    app.quizMode === "en"
      ? `${q.target.word} (${q.target.pronunciation})`
      : app.quizMode === "bn"
      ? `${q.target.word} — এর বাংলা অর্থ কী?`
      : makeClozeSentence(q.target.example, q.target.word);

  container.innerHTML = `
    <div class="quiz-shell">
      <div class="quiz-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <span style="font-size:0.84rem;font-weight:700;color:var(--text-muted)">
            Question ${app.quizIndex + 1} of ${app.quizQuestions.length} · Score: ${app.quizScore}
          </span>
          <div class="seg-group">
            <button class="seg-btn ${app.quizMode === "en" ? "active" : ""}" data-mc-mode="en">Word → Meaning</button>
            <button class="seg-btn ${app.quizMode === "bn" ? "active" : ""}" data-mc-mode="bn">Word → বাংলা</button>
            <button class="seg-btn ${app.quizMode === "cloze" ? "active" : ""}" data-mc-mode="cloze">Fill Sentence</button>
          </div>
        </div>

        <div class="quiz-prompt ${app.quizMode === "bn" ? "bn" : ""}">${promptText}</div>

        <div class="quiz-options">
          ${q.options.map((opt, idx) => {
            let cls = "";
            if (app.quizAnswered !== null) {
              if (opt.isCorrect) cls = "correct";
              else if (idx === app.quizAnswered) cls = "wrong";
            }
            return `
              <button class="quiz-opt ${cls} ${app.quizMode === "bn" ? "bn" : ""}" data-mc-opt="${idx}" ${app.quizAnswered !== null ? "disabled" : ""}>
                <strong>${String.fromCharCode(65 + idx)}.</strong>
                <span>${escapeHtml(opt.label)}</span>
              </button>
            `;
          }).join("")}
        </div>

        ${app.quizAnswered !== null ? `
          <div class="quiz-feedback">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <strong>${q.target.word}</strong>
              ${renderPosFlag(q.target.pos)}
              <span>${escapeHtml(q.target.meaning)}</span>
            </div>
            <div class="bn" style="color:var(--bangla-text);font-weight:600">${escapeHtml(q.target.bangla)}</div>
            ${renderDualExamples(q.target)}
            <div style="margin-top:4px;display:flex;justify-content:space-between;align-items:center">
              <button class="btn btn-soft btn-xs" data-bookmark="${escapeHtml(q.target.word)}">★ Bookmark</button>
              <button class="btn btn-primary btn-xs" id="mc-next">${app.quizIndex + 1 === app.quizQuestions.length ? "Finish Quiz" : "Next Question →"}</button>
            </div>
          </div>
        ` : ""}
      </div>
      ${qqPanel}
    </div>
  `;
}

// ---------- Search & Bookmarks Views ----------
function renderSearchView(main) {
  const q = app.searchQuery.trim().toLowerCase();
  const matches = ALL_WORDS.filter(
    (w) =>
      w.word.toLowerCase().includes(q) ||
      w.meaning.toLowerCase().includes(q) ||
      w.bangla.toLowerCase().includes(q)
  );
  main.innerHTML = `
    <section class="day-hero">
      <div class="day-hero-top">
        <div>
          <div class="day-eyebrow">Global Search</div>
          <h1>Results for "${escapeHtml(app.searchQuery)}"</h1>
          <div class="day-meta">${matches.length} matching word(s) across all 15 days</div>
        </div>
        <button class="btn btn-soft" id="back-to-day">← Back to Day ${app.currentDay}</button>
      </div>
    </section>
    ${matches.length === 0
      ? `<div class="empty-state">No words found matching "${escapeHtml(app.searchQuery)}".</div>`
      : `<div class="word-grid">${matches.slice(0, 60).map((w, i) => renderWordCard(w, i + 1)).join("")}</div>`
    }
  `;
}

function renderBookmarksView(main) {
  const list = ALL_WORDS.filter((w) => app.bookmarked.has(w.word));
  const qqBatch = list.slice(0, 10);
  main.innerHTML = `
    <section class="day-hero">
      <div class="day-hero-top">
        <div>
          <div class="day-eyebrow">Personal Review Deck</div>
          <h1>★ Bookmarked / Hard Words</h1>
          <div class="day-meta">${list.length} saved word(s) from across the 15-day plan</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${qqBatch.length >= 2 ? `
            <button
              class="btn btn-primary"
              data-open-qq="bookmarks-top10"
              data-qq-title="Bookmarked Words · Drag-Line Quick Quiz"
              data-qq-words="${qqBatch.map((x) => x.word).join(",")}"
            >
              ⚡ Quick Quiz (${qqBatch.length})
            </button>
          ` : ""}
          <button class="btn btn-soft" id="back-to-day">← Back to Day ${app.currentDay}</button>
        </div>
      </div>
    </section>
    ${list.length === 0
      ? `<div class="empty-state">You haven't bookmarked any words yet. Click the ★ button on any word card to save difficult words here!</div>`
      : `<div class="word-grid">${list.map((w, i) => renderWordCard(w, i + 1)).join("")}</div>`
    }
  `;
}

// ---------- Quick Quiz Drag-Line Popup ----------
function openQuickQuiz(id, title, wordNames) {
  const items = wordNames
    .map((name) => ALL_WORDS.find((w) => w.word === name))
    .filter(Boolean);
  if (items.length < 2) {
    showToast("Need at least 2 words for Quick Quiz.");
    return;
  }

  app.qq.open = true;
  app.qq.id = id;
  app.qq.title = title;
  app.qq.items = items;
  resetQuickQuizBoard(true);
  document.getElementById("quick-quiz-modal").classList.remove("hidden");
  requestAnimationFrame(() => drawQuickQuizLines());
}

function resetQuickQuizBoard(reshuffle = true) {
  const items = app.qq.items;
  const defs = items.map((item, idx) => ({
    wordIdx: idx,
    text: app.qq.mode === "en" ? item.meaning : item.bangla
  }));
  app.qq.rightDefs = reshuffle ? shuffleArray(defs) : app.qq.rightDefs.map((d) => ({
    wordIdx: d.wordIdx,
    text: app.qq.mode === "en" ? items[d.wordIdx].meaning : items[d.wordIdx].bangla
  }));
  app.qq.connections = new Map();
  app.qq.selectedLeft = null;
  app.qq.draggingFrom = null;
  app.qq.hasMoved = false;
  app.qq.checked = false;
  app.qq.showAnswers = false;
  app.qq.missedWords = [];
  app.qq.correctWords = [];
  renderQuickQuizModal();
}

function closeQuickQuiz() {
  app.qq.open = false;
  document.getElementById("quick-quiz-modal").classList.add("hidden");
}

function renderQuickQuizModal() {
  const { title, mode, items, rightDefs, connections, selectedLeft, checked, showAnswers } = app.qq;
  document.getElementById("qq-title").textContent = title;
  document.getElementById("qq-mode-en").classList.toggle("active", mode === "en");
  document.getElementById("qq-mode-bn").classList.toggle("active", mode === "bn");
  document.getElementById("qq-progress-pill").textContent = `${connections.size} / ${items.length} connected`;

  const defToWord = new Map();
  connections.forEach((dIdx, wIdx) => defToWord.set(dIdx, wIdx));

  const correctDefIndexForWord = (wIdx) => rightDefs.findIndex((d) => d.wordIdx === wIdx);

  const leftCol = document.getElementById("qq-left-col");
  const rightCol = document.getElementById("qq-right-col");

  leftCol.innerHTML = items.map((item, wIdx) => {
    const connDefIdx = connections.get(wIdx);
    const isConn = connDefIdx !== undefined;
    const isSel = selectedLeft === wIdx;
    const color = LINE_PALETTE[wIdx % LINE_PALETTE.length];

    let stateCls = "";
    let badgeHtml = "";
    if (checked) {
      if (!isConn) {
        stateCls = "is-unmatched";
        const ansLetter = String.fromCharCode(97 + correctDefIndexForWord(wIdx));
        badgeHtml = showAnswers ? `<span class="qq-badge hint">→ ${ansLetter}</span>` : `<span class="qq-badge bad">?</span>`;
      } else if (rightDefs[connDefIdx].wordIdx === wIdx) {
        stateCls = "is-correct";
        badgeHtml = `<span class="qq-badge ok">✓</span>`;
      } else {
        stateCls = "is-wrong";
        const ansLetter = String.fromCharCode(97 + correctDefIndexForWord(wIdx));
        badgeHtml = showAnswers
          ? `<span class="qq-badge hint">→ ${ansLetter}</span>`
          : `<span class="qq-badge bad">✗</span>`;
      }
    }

    return `
      <div
        class="qq-item qq-item-left ${isConn ? "is-connected" : ""} ${isSel ? "is-selected" : ""} ${stateCls}"
        data-qq-left="${wIdx}"
        style="--conn-color:${color}"
      >
        <span class="qq-item-text">${wIdx + 1}. ${escapeHtml(item.word)}</span>
        ${badgeHtml}
        <span class="qq-dot qq-dot-right"></span>
      </div>
    `;
  }).join("");

  rightCol.innerHTML = rightDefs.map((def, dIdx) => {
    const letter = String.fromCharCode(97 + dIdx);
    const connWordIdx = defToWord.get(dIdx);
    const isConn = connWordIdx !== undefined;
    const color = isConn ? LINE_PALETTE[connWordIdx % LINE_PALETTE.length] : "var(--primary)";

    let stateCls = "";
    if (checked) {
      if (isConn && def.wordIdx === connWordIdx) stateCls = "is-correct";
      else if (isConn) stateCls = "is-wrong";
    }

    return `
      <div
        class="qq-item qq-item-right ${isConn ? "is-connected" : ""} ${stateCls}"
        data-qq-right="${dIdx}"
        style="--conn-color:${color}"
      >
        <span class="qq-dot qq-dot-left"></span>
        <span class="qq-item-text ${mode === "bn" ? "bn" : ""}"><strong>${letter}.</strong> ${escapeHtml(def.text)}</span>
      </div>
    `;
  }).join("");

  const banner = document.getElementById("qq-result-banner");
  const checkBtn = document.getElementById("qq-check");
  const showAnsBtn = document.getElementById("qq-show-answers");
  const bmBtn = document.getElementById("qq-bookmark-missed");
  const masterBtn = document.getElementById("qq-master-correct");

  if (checked) {
    const score = app.qq.correctWords.length;
    const total = items.length;
    const pct = Math.round((score / total) * 100);
    banner.className = `qq-result-banner ${pct >= 80 ? "great" : "needs-work"}`;
    banner.innerHTML = `
      <span>Score: ${score} / ${total} (${pct}%) ${pct === 100 ? "🎉 Perfect match!" : ""}</span>
      <span style="font-size:0.8rem;font-weight:600">Green = Correct · Red = Wrong · Yellow = Unmatched</span>
    `;
    checkBtn.classList.add("hidden");
    showAnsBtn.classList.toggle("hidden", score === total);
    showAnsBtn.textContent = showAnswers ? "Hide Correct Answers" : "Show Correct Answers";
    bmBtn.classList.toggle("hidden", app.qq.missedWords.length === 0);
    masterBtn.classList.toggle("hidden", app.qq.correctWords.length === 0);
  } else {
    banner.className = "qq-result-banner hidden";
    checkBtn.classList.remove("hidden");
    showAnsBtn.classList.add("hidden");
    bmBtn.classList.add("hidden");
    masterBtn.classList.add("hidden");
  }

  requestAnimationFrame(() => drawQuickQuizLines());
}

function getDotCenter(el, boardRect) {
  const r = el.getBoundingClientRect();
  return {
    x: r.left - boardRect.left + r.width / 2,
    y: r.top - boardRect.top + r.height / 2
  };
}

function makeBezier(x1, y1, x2, y2) {
  const dx = Math.max(32, Math.abs(x2 - x1) * 0.45);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

function drawQuickQuizLines(previewPoint = null) {
  const board = document.getElementById("qq-board");
  const svg = document.getElementById("qq-svg");
  if (!board || !svg || !app.qq.open) return;

  const boardRect = board.getBoundingClientRect();
  if (boardRect.width === 0) return;

  const paths = [];

  app.qq.connections.forEach((dIdx, wIdx) => {
    const leftDot = board.querySelector(`.qq-item-left[data-qq-left="${wIdx}"] .qq-dot-right`);
    const rightDot = board.querySelector(`.qq-item-right[data-qq-right="${dIdx}"] .qq-dot-left`);
    if (!leftDot || !rightDot) return;

    const p1 = getDotCenter(leftDot, boardRect);
    const p2 = getDotCenter(rightDot, boardRect);
    let color = LINE_PALETTE[wIdx % LINE_PALETTE.length];
    if (app.qq.checked) {
      color = app.qq.rightDefs[dIdx].wordIdx === wIdx ? "#16a34a" : "#dc2626";
    }
    paths.push(
      `<path class="qq-line" data-qq-line-word="${wIdx}" d="${makeBezier(p1.x, p1.y, p2.x, p2.y)}" stroke="${color}"><title>${app.qq.checked ? "" : "Click to remove connection"}</title></path>`
    );
  });

  if (app.qq.checked && app.qq.showAnswers) {
    app.qq.items.forEach((item, wIdx) => {
      const connDef = app.qq.connections.get(wIdx);
      const isRight = connDef !== undefined && app.qq.rightDefs[connDef].wordIdx === wIdx;
      if (isRight) return;
      const trueDefIdx = app.qq.rightDefs.findIndex((d) => d.wordIdx === wIdx);
      const leftDot = board.querySelector(`.qq-item-left[data-qq-left="${wIdx}"] .qq-dot-right`);
      const rightDot = board.querySelector(`.qq-item-right[data-qq-right="${trueDefIdx}"] .qq-dot-left`);
      if (!leftDot || !rightDot) return;
      const p1 = getDotCenter(leftDot, boardRect);
      const p2 = getDotCenter(rightDot, boardRect);
      paths.push(`<path class="qq-line-answer" d="${makeBezier(p1.x, p1.y, p2.x, p2.y)}"></path>`);
    });
  }

  if (previewPoint && app.qq.draggingFrom !== null) {
    const leftDot = board.querySelector(`.qq-item-left[data-qq-left="${app.qq.draggingFrom}"] .qq-dot-right`);
    if (leftDot) {
      const p1 = getDotCenter(leftDot, boardRect);
      paths.push(`<path class="qq-line-preview" d="${makeBezier(p1.x, p1.y, previewPoint.x - boardRect.left, previewPoint.y - boardRect.top)}"></path>`);
    }
  }

  svg.innerHTML = paths.join("");
}

function connectPair(wordIdx, defIdx) {
  if (app.qq.checked) return;
  for (const [existingWord, existingDef] of app.qq.connections.entries()) {
    if (existingDef === defIdx) {
      app.qq.connections.delete(existingWord);
    }
  }
  app.qq.connections.set(wordIdx, defIdx);
  app.qq.selectedLeft = null;
  renderQuickQuizModal();
}

function checkQuickQuizAnswers() {
  const { items, rightDefs, connections, id } = app.qq;
  const correctWords = [];
  const missedWords = [];

  items.forEach((item, wIdx) => {
    const dIdx = connections.get(wIdx);
    if (dIdx !== undefined && rightDefs[dIdx].wordIdx === wIdx) {
      correctWords.push(item.word);
    } else {
      missedWords.push(item.word);
    }
  });

  app.qq.checked = true;
  app.qq.correctWords = correctWords;
  app.qq.missedWords = missedWords;

  const prev = app.quickQuizBest[id];
  if (!prev || correctWords.length > prev.score) {
    app.quickQuizBest[id] = { score: correctWords.length, total: items.length };
    saveState();
  }

  renderQuickQuizModal();
  renderMain();
}

// ---------- Timer ----------
function startTimer() {
  if (app.timerRunning) return;
  app.timerRunning = true;
  app.timerInterval = setInterval(() => {
    if (app.timerSeconds > 0) {
      app.timerSeconds -= 1;
      const clock = document.getElementById("timer-clock");
      if (clock) clock.textContent = formatTime(app.timerSeconds);
    } else {
      pauseTimer();
      showToast("Study block timer finished! Great focus!");
    }
  }, 1000);
  const btn = document.getElementById("timer-toggle");
  if (btn) btn.textContent = "Pause";
  const dot = document.getElementById("timer-status-dot");
  if (dot) dot.classList.add("is-running");
}

function pauseTimer() {
  app.timerRunning = false;
  clearInterval(app.timerInterval);
  const btn = document.getElementById("timer-toggle");
  if (btn) btn.textContent = "Start";
  const dot = document.getElementById("timer-status-dot");
  if (dot) dot.classList.remove("is-running");
}

// ---------- Event Delegation ----------
function setupEvents() {
  document.addEventListener("click", (e) => {
    const target = e.target;

    // Toggle hidden Word Smart book sentence
    const seeMoreBtn = target.closest("[data-toggle-book-example]");
    if (seeMoreBtn) {
      e.stopPropagation();
      const stack = seeMoreBtn.closest(".examples-stack");
      const bookBox = stack?.querySelector(".example-block.book-example");
      if (bookBox) {
        const isHidden = bookBox.classList.toggle("hidden");
        const expanded = !isHidden;
        seeMoreBtn.setAttribute("aria-expanded", String(expanded));
        seeMoreBtn.classList.toggle("is-open", expanded);
        seeMoreBtn.innerHTML = expanded
          ? `<span>See less</span><span class="see-more-caret" aria-hidden="true">▴</span>`
          : `<span>See more · Book sentence</span><span class="see-more-caret" aria-hidden="true">▾</span>`;
      }
      return;
    }

    // Toggle hidden Bangla sentence translation
    const sentToggle = target.closest("[data-toggle-sent-bn]");
    if (sentToggle) {
      e.stopPropagation();
      const block = sentToggle.closest(".example-block");
      const box = block?.querySelector(".sent-bn-reveal");
      if (box) {
        const isHidden = box.classList.toggle("hidden");
        sentToggle.classList.toggle("is-open", !isHidden);
        sentToggle.textContent = isHidden ? "👁 বাংলা অনুবাদ" : "🙈 অনুবাদ লুকাও";
      }
      return;
    }

    // Theme switcher
    const themeBtn = target.closest("[data-theme-choice]");
    if (themeBtn) {
      applyTheme(themeBtn.dataset.themeChoice);
      return;
    }

    // Select day
    const dayBtn = target.closest("[data-select-day]");
    if (dayBtn) {
      app.view = "day";
      app.currentDay = Number(dayBtn.dataset.selectDay);
      app.fcIndex = 0;
      app.fcFlipped = false;
      app.quizQuestions = [];
      saveState();
      renderAll();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    // Mobile bottom nav
    const mbnBtn = target.closest("[data-mobile-nav]");
    if (mbnBtn) {
      const action = mbnBtn.dataset.mobileNav;
      if (action === "bookmarks") {
        app.view = "bookmarks";
      } else {
        app.view = "day";
        app.currentHour = Number(action.split("-")[1]);
        app.fcIndex = 0;
        app.fcFlipped = false;
      }
      saveState();
      renderAll();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    // Hour tab
    const hourBtn = target.closest("[data-hour]");
    if (hourBtn) {
      app.currentHour = Number(hourBtn.dataset.hour);
      app.fcIndex = 0;
      app.fcFlipped = false;
      saveState();
      renderAll();
      return;
    }

    // Filter pills
    const filterBtn = target.closest("[data-filter]");
    if (filterBtn) {
      app.filter = filterBtn.dataset.filter;
      renderMain();
      return;
    }

    // Speak
    const speakBtn = target.closest("[data-speak]");
    if (speakBtn) {
      e.stopPropagation();
      speakWord(speakBtn.dataset.speak);
      return;
    }

    // Master toggle
    const masterBtn = target.closest("[data-master]");
    if (masterBtn) {
      const w = masterBtn.dataset.master;
      if (app.mastered.has(w)) app.mastered.delete(w);
      else app.mastered.add(w);
      saveState();
      renderAll();
      return;
    }

    // Bookmark toggle
    const bmBtn = target.closest("[data-bookmark]");
    if (bmBtn) {
      const w = bmBtn.dataset.bookmark;
      if (app.bookmarked.has(w)) app.bookmarked.delete(w);
      else app.bookmarked.add(w);
      saveState();
      renderAll();
      return;
    }

    // Reveal masked Bangla
    const maskBox = target.closest("[data-reveal-bangla]");
    if (maskBox) {
      const wordObj = ALL_WORDS.find((x) => x.word === maskBox.dataset.revealBangla);
      if (wordObj) {
        maskBox.classList.remove("masked");
        maskBox.textContent = wordObj.bangla;
      }
      return;
    }

    // Mark all words in hour mastered
    if (target.id === "mark-hour-words-mastered") {
      const dayObj = getDayData(app.currentDay);
      getHourWords(dayObj, app.currentHour).forEach((w) => app.mastered.add(w.word));
      saveState();
      renderAll();
      showToast(`Marked all Hour ${app.currentHour} words as mastered!`);
      return;
    }

    // Timer controls
    if (target.id === "timer-toggle") {
      app.timerRunning ? pauseTimer() : startTimer();
      return;
    }
    if (target.id === "timer-reset") {
      pauseTimer();
      app.timerSeconds = app.timerPreset;
      const clock = document.getElementById("timer-clock");
      if (clock) clock.textContent = formatTime(app.timerSeconds);
      return;
    }
    const presetBtn = target.closest("[data-preset]");
    if (presetBtn) {
      pauseTimer();
      app.timerPreset = Number(presetBtn.dataset.preset);
      app.timerSeconds = app.timerPreset;
      renderTimerStrip();
      return;
    }

    // Flashcards
    if (target.closest("#fc-card") && !target.closest("button")) {
      app.fcFlipped = !app.fcFlipped;
      document.getElementById("fc-card")?.classList.toggle("flipped", app.fcFlipped);
      return;
    }
    if (target.id === "fc-prev") {
      app.fcIndex = (app.fcIndex - 1 + app.fcDeck.length) % app.fcDeck.length;
      app.fcFlipped = false;
      renderMain();
      return;
    }
    if (target.id === "fc-next") {
      app.fcIndex = (app.fcIndex + 1) % app.fcDeck.length;
      app.fcFlipped = false;
      renderMain();
      return;
    }
    if (target.id === "fc-shuffle") {
      app.fcDeck = shuffleArray(app.fcDeck);
      app.fcIndex = 0;
      app.fcFlipped = false;
      const tabView = document.getElementById("tab-view");
      if (tabView) renderFlashcardsTab(tabView, getDayData(app.currentDay).words, `Day ${app.currentDay}`);
      showToast("Flashcards shuffled!");
      return;
    }
    const fcFilterBtn = target.closest("[data-fc-filter]");
    if (fcFilterBtn) {
      app.fcFilter = fcFilterBtn.dataset.fcFilter;
      app.fcIndex = 0;
      app.fcFlipped = false;
      renderMain();
      return;
    }
    const fcFrontBtn = target.closest("[data-fc-front]");
    if (fcFrontBtn) {
      app.fcFrontMode = fcFrontBtn.dataset.fcFront;
      app.fcFlipped = false;
      renderMain();
      return;
    }

    // MC Quiz
    const mcModeBtn = target.closest("[data-mc-mode]");
    if (mcModeBtn) {
      startMcQuiz(getDayData(app.currentDay).words, mcModeBtn.dataset.mcMode);
      renderMain();
      return;
    }
    const mcOptBtn = target.closest("[data-mc-opt]");
    if (mcOptBtn && app.quizAnswered === null) {
      const idx = Number(mcOptBtn.dataset.mcOpt);
      app.quizAnswered = idx;
      const q = app.quizQuestions[app.quizIndex];
      if (q.options[idx].isCorrect) {
        app.quizScore += 1;
      } else {
        app.quizMissed.push(q.target);
      }
      renderMain();
      return;
    }
    if (target.id === "mc-next") {
      app.quizIndex += 1;
      app.quizAnswered = null;
      renderMain();
      return;
    }
    if (target.id === "mc-retry") {
      startMcQuiz(getDayData(app.currentDay).words, app.quizMode);
      renderMain();
      return;
    }
    if (target.id === "mc-retry-missed") {
      startMcQuiz(app.quizMissed, app.quizMode);
      renderMain();
      return;
    }

    // Back to day
    if (target.id === "back-to-day" || target.closest("#brand-home")) {
      app.view = "day";
      app.searchQuery = "";
      document.getElementById("global-search").value = "";
      document.getElementById("clear-search").classList.add("hidden");
      renderAll();
      return;
    }

    // Open Quick Quiz Popup
    const openQqBtn = target.closest("[data-open-qq]");
    if (openQqBtn) {
      openQuickQuiz(
        openQqBtn.dataset.openQq,
        openQqBtn.dataset.qqTitle,
        openQqBtn.dataset.qqWords.split(",")
      );
      return;
    }

    // Remove drawn line by clicking it
    const lineEl = target.closest("[data-qq-line-word]");
    if (lineEl && !app.qq.checked) {
      const wIdx = Number(lineEl.dataset.qqLineWord);
      app.qq.connections.delete(wIdx);
      renderQuickQuizModal();
      return;
    }
  });

  // Hour completion checkbox & POS filter select
  document.addEventListener("change", (e) => {
    if (e.target.id === "hour-done-checkbox") {
      const key = `${app.currentDay}-${app.currentHour}`;
      if (e.target.checked) app.completedHours.add(key);
      else app.completedHours.delete(key);
      saveState();
      renderAll();
      return;
    }
    if (e.target.id === "pos-filter-select") {
      app.posFilter = e.target.value;
      renderMain();
    }
  });

  // Topbar controls
  document.getElementById("toggle-bangla").addEventListener("click", () => {
    app.showBangla = !app.showBangla;
    saveState();
    renderAll();
  });

  document.getElementById("open-bookmarks").addEventListener("click", () => {
    app.view = app.view === "bookmarks" ? "day" : "bookmarks";
    renderAll();
  });

  const searchInput = document.getElementById("global-search");
  const clearSearchBtn = document.getElementById("clear-search");
  searchInput.addEventListener("input", () => {
    app.searchQuery = searchInput.value;
    clearSearchBtn.classList.toggle("hidden", !app.searchQuery);
    app.view = app.searchQuery.trim() ? "search" : "day";
    renderAll();
  });
  clearSearchBtn.addEventListener("click", () => {
    searchInput.value = "";
    app.searchQuery = "";
    clearSearchBtn.classList.add("hidden");
    app.view = "day";
    renderAll();
  });

  // Export / Import progress
  document.getElementById("export-progress").addEventListener("click", () => {
    const blob = new Blob([localStorage.getItem(STORAGE_KEY) || "{}"], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "word-smart-15day-progress.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  document.getElementById("import-progress").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      location.reload();
    } catch {
      showToast("Invalid progress JSON file.");
    }
  });

  // Quick Quiz Modal buttons
  document.getElementById("qq-close").addEventListener("click", closeQuickQuiz);
  document.getElementById("quick-quiz-modal").addEventListener("click", (e) => {
    if (e.target.id === "quick-quiz-modal") closeQuickQuiz();
  });
  document.getElementById("qq-mode-en").addEventListener("click", () => {
    if (app.qq.mode === "en") return;
    app.qq.mode = "en";
    resetQuickQuizBoard(false);
  });
  document.getElementById("qq-mode-bn").addEventListener("click", () => {
    if (app.qq.mode === "bn") return;
    app.qq.mode = "bn";
    resetQuickQuizBoard(false);
  });
  document.getElementById("qq-clear").addEventListener("click", () => {
    app.qq.connections.clear();
    app.qq.checked = false;
    app.qq.showAnswers = false;
    app.qq.selectedLeft = null;
    renderQuickQuizModal();
  });
  document.getElementById("qq-reshuffle").addEventListener("click", () => resetQuickQuizBoard(true));
  document.getElementById("qq-check").addEventListener("click", checkQuickQuizAnswers);
  document.getElementById("qq-show-answers").addEventListener("click", () => {
    app.qq.showAnswers = !app.qq.showAnswers;
    renderQuickQuizModal();
  });
  document.getElementById("qq-bookmark-missed").addEventListener("click", () => {
    app.qq.missedWords.forEach((w) => app.bookmarked.add(w));
    saveState();
    renderAll();
    showToast(`Added ${app.qq.missedWords.length} word(s) to Hard Words ★`);
  });
  document.getElementById("qq-master-correct").addEventListener("click", () => {
    app.qq.correctWords.forEach((w) => app.mastered.add(w));
    saveState();
    renderAll();
    showToast(`Marked ${app.qq.correctWords.length} word(s) as Mastered ✓`);
  });

  // Drag-line & Click-to-connect pointer mechanics inside #qq-board
  const qqBoard = document.getElementById("qq-board");
  let startX = 0;
  let startY = 0;

  qqBoard.addEventListener("pointerdown", (e) => {
    if (app.qq.checked) return;
    const leftItem = e.target.closest(".qq-item-left");
    if (leftItem) {
      const wIdx = Number(leftItem.dataset.qqLeft);
      app.qq.draggingFrom = wIdx;
      app.qq.hasMoved = false;
      startX = e.clientX;
      startY = e.clientY;
      e.preventDefault();
      return;
    }

    const rightItem = e.target.closest(".qq-item-right");
    if (rightItem && app.qq.selectedLeft !== null) {
      connectPair(app.qq.selectedLeft, Number(rightItem.dataset.qqRight));
    }
  });

  document.addEventListener("pointermove", (e) => {
    if (app.qq.draggingFrom === null) return;
    if (Math.hypot(e.clientX - startX, e.clientY - startY) > 6) {
      app.qq.hasMoved = true;
    }
    if (!app.qq.hasMoved) return;

    qqBoard.querySelectorAll(".qq-item-right.is-drop-target").forEach((el) => el.classList.remove("is-drop-target"));
    const elUnder = document.elementFromPoint(e.clientX, e.clientY);
    const rightHover = elUnder?.closest?.(".qq-item-right");
    if (rightHover) rightHover.classList.add("is-drop-target");

    drawQuickQuizLines({ x: e.clientX, y: e.clientY });
  });

  document.addEventListener("pointerup", (e) => {
    if (app.qq.draggingFrom === null) return;
    const fromIdx = app.qq.draggingFrom;
    const moved = app.qq.hasMoved;
    app.qq.draggingFrom = null;
    app.qq.hasMoved = false;

    qqBoard.querySelectorAll(".qq-item-right.is-drop-target").forEach((el) => el.classList.remove("is-drop-target"));

    if (moved) {
      const elUnder = document.elementFromPoint(e.clientX, e.clientY);
      const rightTarget = elUnder?.closest?.(".qq-item-right");
      if (rightTarget) {
        connectPair(fromIdx, Number(rightTarget.dataset.qqRight));
      } else {
        drawQuickQuizLines();
      }
    } else {
      app.qq.selectedLeft = app.qq.selectedLeft === fromIdx ? null : fromIdx;
      renderQuickQuizModal();
    }
  });

  window.addEventListener("resize", () => {
    syncStickyChromeHeight();
    if (app.qq.open) drawQuickQuizLines();
  });

  const stickyEl = document.getElementById("sticky-chrome");
  if (stickyEl && typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(syncStickyChromeHeight);
    ro.observe(stickyEl);
  }
  document.fonts?.ready?.then(syncStickyChromeHeight);
  window.addEventListener("load", syncStickyChromeHeight);

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (app.qq.open) {
        closeQuickQuiz();
        return;
      }
      const installModal = document.getElementById("install-guide-modal");
      if (installModal && !installModal.classList.contains("hidden")) {
        installModal.classList.add("hidden");
        return;
      }
    }
    if (document.activeElement?.tagName === "INPUT") return;
    if (e.key === "/") {
      e.preventDefault();
      searchInput.focus();
      return;
    }
    if (app.view === "day" && app.currentHour === 3 && app.fcDeck.length > 0 && !app.qq.open) {
      if (e.code === "Space") {
        e.preventDefault();
        app.fcFlipped = !app.fcFlipped;
        document.getElementById("fc-card")?.classList.toggle("flipped", app.fcFlipped);
      } else if (e.key === "ArrowRight") {
        app.fcIndex = (app.fcIndex + 1) % app.fcDeck.length;
        app.fcFlipped = false;
        renderMain();
      } else if (e.key === "ArrowLeft") {
        app.fcIndex = (app.fcIndex - 1 + app.fcDeck.length) % app.fcDeck.length;
        app.fcFlipped = false;
        renderMain();
      } else if (e.key.toLowerCase() === "m") {
        const w = app.fcDeck[app.fcIndex].word;
        app.mastered.has(w) ? app.mastered.delete(w) : app.mastered.add(w);
        saveState();
        renderAll();
      } else if (e.key.toLowerCase() === "b") {
        const w = app.fcDeck[app.fcIndex].word;
        app.bookmarked.has(w) ? app.bookmarked.delete(w) : app.bookmarked.add(w);
        saveState();
        renderAll();
      }
    }
  });
}

// ---------- PWA Service Worker & Install Prompt ----------
function setupPwa() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
  }

  const installBtn = document.getElementById("install-pwa-btn");
  const installBanner = document.getElementById("pwa-install-banner");
  const bannerInstallBtn = document.getElementById("pwa-banner-install-btn");
  const bannerDismissBtn = document.getElementById("pwa-banner-dismiss-btn");
  const bannerSub = document.getElementById("pwa-banner-sub");
  const installModal = document.getElementById("install-guide-modal");
  const installClose = document.getElementById("install-guide-close");
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  if (!isStandalone) {
    installBtn?.classList.remove("hidden");
    if (sessionStorage.getItem("ws_install_banner_dismissed") !== "1") {
      if (isIos && bannerSub) {
        bannerSub.textContent = "Add to iPhone Home Screen for offline study";
      }
      installBanner?.classList.remove("hidden");
    }
    requestAnimationFrame(syncStickyChromeHeight);
  }

  const openInstallGuide = () => {
    document.getElementById("install-guide-ios")?.classList.toggle("is-highlighted", isIos);
    document.getElementById("install-guide-android")?.classList.toggle("is-highlighted", !isIos);
    installModal?.classList.remove("hidden");
  };

  const triggerPwaInstall = async () => {
    if (app.deferredInstallPrompt) {
      app.deferredInstallPrompt.prompt();
      await app.deferredInstallPrompt.userChoice;
      app.deferredInstallPrompt = null;
      return;
    }
    openInstallGuide();
  };

  installClose?.addEventListener("click", () => installModal?.classList.add("hidden"));
  installModal?.addEventListener("click", (e) => {
    if (e.target === installModal) installModal.classList.add("hidden");
  });

  bannerDismissBtn?.addEventListener("click", () => {
    installBanner?.classList.add("hidden");
    sessionStorage.setItem("ws_install_banner_dismissed", "1");
  });

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    app.deferredInstallPrompt = e;
    installBtn?.classList.remove("hidden");
    if (sessionStorage.getItem("ws_install_banner_dismissed") !== "1") {
      installBanner?.classList.remove("hidden");
    }
    requestAnimationFrame(syncStickyChromeHeight);
  });

  window.addEventListener("appinstalled", () => {
    app.deferredInstallPrompt = null;
    installBtn?.classList.add("hidden");
    installBanner?.classList.add("hidden");
    installModal?.classList.add("hidden");
    requestAnimationFrame(syncStickyChromeHeight);
  });

  installBtn?.addEventListener("click", triggerPwaInstall);
  bannerInstallBtn?.addEventListener("click", triggerPwaInstall);
}

function renderAll() {
  renderChrome();
  renderMain();
}

// Init
applyTheme(app.theme);
setupEvents();
setupPwa();
renderAll();
