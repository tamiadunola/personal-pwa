/* Study — a tiny lesson app. No build step, no libraries.
 *
 * Content lives in courses/*.json (listed in courses/index.json).
 * Progress is saved in localStorage per course, keyed by level id,
 * so reordering or adding levels never loses what you've done.
 */
(function () {
  "use strict";

  const app = document.getElementById("app");
  const PROGRESS_PREFIX = "study.progress.v1.";
  const THEME_KEY = "study.theme";
  const ACCENT_KEY = "study.accent";

  // Colour themes. Swatch colours here; the full light/dark palettes live in styles.css.
  const ACCENTS = [
    { id: "pink", name: "Pink", swatch: "#e0517f" },
    { id: "lavender", name: "Lavender", swatch: "#8a63d2" },
    { id: "blue", name: "Blue", swatch: "#3d7be0" },
    { id: "teal", name: "Teal", swatch: "#24909a" },
    { id: "coral", name: "Coral", swatch: "#dc6338" },
    { id: "graphite", name: "Graphite", swatch: "#4a4a55" },
  ];

  let courses = [];          // loaded course objects, in index order
  let loadError = null;
  let levelState = null;     // state of the level currently open

  /* ---------- Small helpers ---------- */

  const esc = (s) =>
    String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  // Escape text, then turn `backticks` into inline code.
  const fmt = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");

  const icon = {
    pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    cross: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M7 7l10 10M17 7L7 17"/></svg>',
    music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  };

  // Lines that line things up with runs of spaces (tables, columns) must not
  // wrap, or the columns break. Those scroll sideways instead.
  const lineClass = (ln) => (/\S {2,}\S/.test(ln) ? "line aligned" : "line");

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* ---------- Course covers and app icon (Appearance) ---------- */
  const COVERS_KEY = "study.covers.v1";
  const ICON_KEY = "study.icon";
  function getCovers() {
    try { return JSON.parse(localStorage.getItem(COVERS_KEY)) || {}; } catch (e) { return {}; }
  }
  function setCover(id, patch) {
    const all = getCovers();
    all[id] = { ...(all[id] || {}), ...patch };
    localStorage.setItem(COVERS_KEY, JSON.stringify(all));
  }

  /* ---------- Theme ---------- */

  function applyTheme() {
    const root = document.documentElement;
    const t = localStorage.getItem(THEME_KEY) || "auto";
    if (t === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", t);
    const a = localStorage.getItem(ACCENT_KEY) || "pink";
    if (a === "pink") root.removeAttribute("data-accent");
    else root.setAttribute("data-accent", a);
    // Home-screen icon used when you next "Add to Home Screen" (iPhone reads this link then).
    const ic = localStorage.getItem(ICON_KEY) || "photo";
    const link = document.querySelector('link[rel="apple-touch-icon"]');
    if (link) link.href = ic === "minimal" ? `icons/minimal-${a}.png` : "icons/apple-touch-icon.png";
  }

  /* ---------- Progress (localStorage) ---------- */

  function getProgress(courseId) {
    try {
      const p = JSON.parse(localStorage.getItem(PROGRESS_PREFIX + courseId));
      if (p && typeof p === "object") return { done: p.done || {}, current: p.current || null };
    } catch (e) { /* ignore broken data */ }
    return { done: {}, current: null };
  }
  function saveProgress(courseId, p) {
    localStorage.setItem(PROGRESS_PREFIX + courseId, JSON.stringify(p));
  }
  function doneCount(course, p) {
    return course.levels.filter((l) => p.done[l.id]).length;
  }
  // The outlined "current" level: the one you last opened / are up to.
  function currentLevelId(course, p) {
    if (p.current && course.levels.some((l) => l.id === p.current)) return p.current;
    const next = course.levels.find((l) => !p.done[l.id]);
    return next ? next.id : null;
  }

  /* ---------- Loading content ---------- */

  async function loadCourses() {
    try {
      const res = await fetch("courses/index.json", { cache: "no-cache" });
      if (!res.ok) throw new Error("Could not load courses/index.json");
      const index = await res.json();
      const files = Array.isArray(index) ? index : index.courses || [];
      const loaded = await Promise.all(
        files.map(async (file) => {
          try {
            const r = await fetch("courses/" + file, { cache: "no-cache" });
            if (!r.ok) throw new Error(r.status);
            return normaliseCourse(await r.json(), file);
          } catch (e) {
            console.warn("Skipping course file", file, e);
            return null;
          }
        })
      );
      courses = loaded.filter(Boolean);
    } catch (e) {
      loadError = e;
    }
  }

  function normaliseCourse(c, file) {
    const id = String(c.id || file.replace(/\.json$/, ""));
    const levels = (c.levels || []).map((l, i) => ({
      id: String(l.id || id + "-" + (i + 1)),
      topic: l.topic || "Levels",
      name: l.name || "Level " + (i + 1),
      description: l.description || "",
      // "Before you start": situation, problem, why. Shown before step 1, not a step itself,
      // so adding it never shifts step numbers (notes and review are keyed by them).
      context: l.context && typeof l.context === "object" ? l.context : null,
      steps: (l.steps || []).filter((s) => s && ["show", "cue", "ask", "tap", "sim"].includes(s.type)),
    }));
    return { id, title: c.title || id, description: c.description || "", levels };
  }

  const findCourse = (id) => courses.find((c) => c.id === id);

  /* ---------- Routing ---------- */
  // #/                     home
  // #/c/<course>           course
  // #/c/<course>/<level>   level

  function route() {
    const parts = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
    if (parts[0] === "settings") return { settings: true };
    if (parts[0] === "review") return { review: true };
    if (parts[0] === "make") return { make: true };
    if (parts[0] === "plan") return { plan: true };
    if (parts[0] === "c" && parts[1]) return { course: parts[1], level: parts[2] || null };
    return {};
  }
  const go = (hash) => { location.hash = hash; };
  const courseHash = (cid) => "#/c/" + encodeURIComponent(cid);
  const levelHash = (cid, lid) => courseHash(cid) + "/" + encodeURIComponent(lid);

  // Gentle slide-in when the screen (or step) changes, not on every tap.
  let lastScreen = "";
  function render() {
    stepRef = null;
    renderRoute();
    const key = location.hash + "|" + (levelState ? levelState.i + (levelState.finished ? "done" : "") + (levelState.checkin === "ask" ? "ci" : "") + (levelState.intro ? "in" : "") : "") + "|" + (reviewState ? reviewState.idx : "");
    app.classList.remove("enter");
    if (key !== lastScreen) {
      lastScreen = key;
      void app.offsetWidth;
      app.classList.add("enter");
    }
  }

  function renderRoute() {
    app.classList.remove("fit");
    const r = route();
    if (r.settings) return renderSettings();
    if (r.review) return renderReview();
    reviewState = null;
    if (!r.plan) planDraft = null;
    if (r.make) return renderMake();
    if (r.plan) return renderPlan();
    if (!r.course) return renderHome();
    const course = findCourse(r.course);
    if (!course) return renderHome();
    if (!r.level) return renderCourse(course);
    if (r.level === "_remember") return renderRemember(course);
    if (r.level === "_notes") return renderNotes(course);
    const level = course.levels.find((l) => l.id === r.level);
    if (!level) return renderCourse(course);
    return renderLevel(course, level);
  }

  /* ---------- Activity: streaks, time, weekly recap ----------
   * Everything is saved on this phone in localStorage, per day:
   *   study.activity.v1 = { days: { "2026-12-17": { secs, levels } }, best }
   * - A streak day = at least one level finished that day.
   * - Time = seconds the app is open, visible and in use (pauses after
   *   2 minutes without a tap, and whenever the app is in the background).
   * - Weeks run Monday to Sunday.
   */
  const ACTIVITY_KEY = "study.activity.v1";
  const RECAP_KEY = "study.recapSeen";
  const LAST_KEY = "study.last";
  const NAME_KEY = "study.name";
  const IDLE_MS = 2 * 60 * 1000;
  const TICK_MS = 5000;

  const dayKey = (d) =>
    d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const weekStart = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -((x.getDay() + 6) % 7)); };

  function getActivity() {
    try {
      const a = JSON.parse(localStorage.getItem(ACTIVITY_KEY));
      if (a && a.days) return a;
    } catch (e) { /* ignore */ }
    return { days: {}, best: 0 };
  }
  function saveActivity(a) { localStorage.setItem(ACTIVITY_KEY, JSON.stringify(a)); }
  function today(a) {
    const k = dayKey(new Date());
    return a.days[k] || (a.days[k] = { secs: 0, levels: 0 });
  }

  function recordLevelDone() {
    const a = getActivity();
    today(a).levels += 1;
    a.best = Math.max(a.best || 0, streakInfo(a).current);
    saveActivity(a);
  }

  // Streak, with one automatic "freeze" per week (Mon-Sun): a single missed
  // day is covered as long as you studied the day before it.
  function streakInfo(a) {
    const studied = (d) => (a.days[dayKey(d)] || {}).levels > 0;
    const now = new Date();
    const doneToday = studied(now);
    const frozen = new Set(), usedWeeks = new Set();
    let d = doneToday ? now : addDays(now, -1), n = 0;
    for (let guard = 0; guard < 3660; guard++) {
      if (studied(d)) { n++; d = addDays(d, -1); continue; }
      // A missed day: use this week's freeze if the day before it was studied.
      const wk = dayKey(weekStart(d));
      if (!usedWeeks.has(wk) && studied(addDays(d, -1))) {
        usedWeeks.add(wk); frozen.add(dayKey(d)); d = addDays(d, -1); continue;
      }
      break;
    }
    const thisWeek = dayKey(weekStart(now));
    return {
      current: n, doneToday, best: Math.max(a.best || 0, n), frozen,
      freezeLeft: !usedWeeks.has(thisWeek),
      yesterdayFrozen: frozen.has(dayKey(addDays(now, -1))),
    };
  }

  function weekStats(a, start) {
    let secs = 0, levels = 0, days = 0, dread = 0;
    for (let i = 0; i < 7; i++) {
      const r = a.days[dayKey(addDays(start, i))];
      if (!r) continue;
      secs += r.secs || 0;
      levels += r.levels || 0;
      dread += r.dread || 0;
      if ((r.levels || 0) > 0 || (r.secs || 0) >= 120) days++;
    }
    return { mins: Math.round(secs / 60), levels, days, dread };
  }

  const fmtMins = (m) => (m < 60 ? m + " min" : Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : ""));

  // Time tracking: count only while the app is visible and recently touched.
  let lastInput = Date.now();
  ["pointerdown", "keydown", "touchstart", "scroll"].forEach((ev) =>
    window.addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true })
  );
  document.addEventListener("visibilitychange", () => { if (!document.hidden) lastInput = Date.now(); });
  setInterval(() => {
    if (document.hidden || Date.now() - lastInput > IDLE_MS) return;
    const a = getActivity();
    today(a).secs += TICK_MS / 1000;
    saveActivity(a);
  }, TICK_MS);

  // A kind weekly message: celebrate, or nudge gently.
  function recapText(cur, prev) {
    let title, body;
    if (cur.days >= 5) {
      title = "What a week.";
      body = `You showed up ${cur.days} days out of 7. That's how hard courses start to feel easy.`;
    } else if (cur.days >= 3) {
      title = "Solid week.";
      body = `${cur.days} study days adds up fast. Keep that rhythm going.`;
    } else if (cur.days >= 1) {
      title = "You showed up, and that counts.";
      body = `Next week, try for ${cur.days + 1} days. Small and steady wins.`;
    } else {
      title = "A quiet week, and that's okay.";
      body = "Next week, start with one level. Just one. It only takes a few minutes.";
    }
    let compare = "";
    if (prev && (prev.mins > 0 || cur.mins > 0)) {
      const diff = cur.mins - prev.mins;
      if (diff >= 5) compare = `That's ${fmtMins(diff)} more than the week before. Proud of you.`;
      else if (diff <= -5) compare = "A bit less than the week before. A fresh week is a fresh start.";
      else compare = "Right in line with the week before. Consistency is the whole trick.";
    }
    if (cur.dread) compare += `${compare ? " " : ""}You started ${cur.dread === 1 ? "once" : cur.dread + " times"} while dreading it. That's the hardest part, and you did it.`;
    return { title, body, compare };
  }

  // Which recap to show on the home screen, if any.
  function pendingRecap(a) {
    const now = new Date();
    const thisWeek = weekStart(now), lastWeek = addDays(thisWeek, -7);
    const seen = localStorage.getItem(RECAP_KEY) || "";
    // On Sunday: this week's recap.
    if (now.getDay() === 0 && seen < dayKey(thisWeek))
      return { key: dayKey(thisWeek), label: "Your week", cur: weekStats(a, thisWeek), prev: weekStats(a, lastWeek) };
    // Missed Sunday: last week's recap waits until you've seen it.
    const hadHistory = Object.keys(a.days).some((k) => k < dayKey(thisWeek));
    if (hadHistory && seen < dayKey(lastWeek))
      return { key: dayKey(lastWeek), label: "Last week", cur: weekStats(a, lastWeek), prev: weekStats(a, addDays(lastWeek, -7)) };
    return null;
  }

  // Where "Continue" goes: the last level you opened, or the next one to do.
  function continueTarget() {
    const ordered = courses.slice().reverse();
    let last = null;
    try { last = JSON.parse(localStorage.getItem(LAST_KEY)); } catch (e) { /* ignore */ }
    const lastCourse = last && findCourse(last.course);
    const tryCourse = (c, preferLevel) => {
      const p = getProgress(c.id);
      const pref = preferLevel && c.levels.find((l) => l.id === preferLevel && !p.done[l.id]);
      const lvl = pref || c.levels.find((l) => l.id === currentLevelId(c, p) && !p.done[l.id]) || c.levels.find((l) => !p.done[l.id]);
      return lvl ? { course: c, level: lvl, resume: !!pref, n: c.levels.indexOf(lvl) + 1 } : null;
    };
    if (lastCourse) { const t = tryCourse(lastCourse, last.level); if (t) return t; }
    for (const c of ordered) { const t = tryCourse(c); if (t) return t; }
    return null;
  }

  /* ---------- Research-based nudges ----------
   * Plan: an "if-then" plan ("When I finish dinner, I'll do one level").
   * Check-in: one tap, once a day, before the first level ("emotion first").
   * Playlist: music you only play while studying (temptation bundling). */
  const PLAN_KEY = "study.plan";
  const PLAYLIST_KEY = "study.playlist";
  const CHECKIN_KEY = "study.checkin";
  const CHECKIN_ON_KEY = "study.checkinOn";
  function getPlan() {
    try { const p = JSON.parse(localStorage.getItem(PLAN_KEY)); return p && p.when && p.what ? p : null; } catch (e) { return null; }
  }
  const checkinOn = () => localStorage.getItem(CHECKIN_ON_KEY) !== "0";
  const checkedInToday = () => localStorage.getItem(CHECKIN_KEY) === dayKey(new Date());
  // About 30 seconds per step, rounded to whole minutes.
  const levelMins = (level) => Math.max(1, Math.round((level.steps.length * 30) / 60));

  /* ---------- Notes on steps ---------- */
  const NOTES_KEY = "study.notes.v1";
  const stepKey = (c, l, i) => c + "|" + l + "|" + i;
  function getNotes() {
    try { return JSON.parse(localStorage.getItem(NOTES_KEY)) || {}; } catch (e) { return {}; }
  }
  function setNote(key, text) {
    const n = getNotes();
    if (text && text.trim()) n[key] = { text: text.trim(), at: Date.now() };
    else delete n[key];
    localStorage.setItem(NOTES_KEY, JSON.stringify(n));
  }
  let noteEdit = null; // key of the note being edited, if any

  /* ---------- Review: questions you missed ----------
   * A question goes on the list when you pick a wrong option or tap "Show me".
   * It comes off when you get it right on the first try (in review or in the level). */
  const REVIEW_KEY = "study.review.v1";
  function getReview() {
    try { return JSON.parse(localStorage.getItem(REVIEW_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveReview(r) { localStorage.setItem(REVIEW_KEY, JSON.stringify(r)); }

  // One-time fix-ups for notes and review after steps were added at the start of
  // some levels. Notes and review are keyed by step number, so move them along by
  // the number of steps added. Each fix-up runs once per phone.
  const SHIFTS = [
    { flag: "study.shift.stats-plan", c: "stats2244", levels: [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map((n) => "stats2244-" + String(n).padStart(2, "0")), by: 1 },
  ];
  SHIFTS.forEach((sh) => {
    if (localStorage.getItem(sh.flag)) return;
    const move = (obj, fix) => {
      const out = {};
      Object.entries(obj).forEach(([k, v]) => {
        const [c, l, i] = k.split("|");
        if (c === sh.c && sh.levels.includes(l)) {
          const ni = Number(i) + sh.by;
          out[stepKey(c, l, ni)] = fix ? fix(v, ni) : v;
        } else out[k] = v;
      });
      return out;
    };
    localStorage.setItem(NOTES_KEY, JSON.stringify(move(getNotes())));
    saveReview(move(getReview(), (v, ni) => ({ ...v, i: ni })));
    localStorage.setItem(sh.flag, "1");
  });
  let stepRef = null; // { c, l, i } of the question on screen
  function noteMiss() {
    if (!stepRef) return;
    const r = getReview(), k = stepKey(stepRef.c, stepRef.l, stepRef.i);
    r[k] = { c: stepRef.c, l: stepRef.l, i: stepRef.i, at: (r[k] && r[k].at) || Date.now(), misses: ((r[k] && r[k].misses) || 0) + 1 };
    saveReview(r);
  }
  function clearMiss() {
    if (!stepRef) return;
    const r = getReview(), k = stepKey(stepRef.c, stepRef.l, stepRef.i);
    if (r[k]) { delete r[k]; saveReview(r); }
  }
  // Review items that still match real questions (content can change).
  function reviewItems() {
    const r = getReview();
    return Object.values(r)
      .map((it) => {
        const c = findCourse(it.c), l = c && c.levels.find((x) => x.id === it.l), st = l && l.steps[it.i];
        return st && (st.type === "ask" || st.type === "tap") ? { ...it, course: c, level: l, step: st } : null;
      })
      .filter(Boolean)
      .sort((x, y) => x.at - y.at);
  }

  /* ---------- Haptics ----------
   * Android: vibrate. iPhone (iOS 18+): toggling a hidden switch gives a light tap. */
  let hapticEl = null;
  function haptic() {
    try {
      if (navigator.vibrate) { navigator.vibrate(12); return; }
      if (!hapticEl) {
        hapticEl = document.createElement("label");
        hapticEl.className = "haptic";
        hapticEl.setAttribute("aria-hidden", "true");
        hapticEl.innerHTML = '<input type="checkbox" switch tabindex="-1">';
        document.body.appendChild(hapticEl);
      }
      hapticEl.click();
    } catch (e) { /* no haptics, no problem */ }
  }

  /* ---------- Milestones ---------- */
  function totalDone() {
    return courses.reduce((n, c) => n + doneCount(c, getProgress(c.id)), 0);
  }
  function milestoneFor(course, level) {
    const p = getProgress(course.id);
    if (course.levels.every((l) => p.done[l.id])) return `You finished all of ${course.title}. Incredible.`;
    const topic = course.levels.filter((l) => l.topic === level.topic);
    if (topic.length > 1 && topic.every((l) => p.done[l.id])) return `Every ${level.topic} level, done.`;
    const a = getActivity(), sk = streakInfo(a);
    if ((today(a).levels === 1) && [3, 7, 14, 30, 50, 100].includes(sk.current)) return `${sk.current}-day streak. Look at you go.`;
    const t = totalDone();
    const totals = { 1: "Your first level. The hardest one is done.", 10: "10 levels done. That's real progress.", 25: "25 levels done. You're building something.", 50: "50 levels. Seriously impressive.", 100: "100 levels. Legendary." };
    return totals[t] || "";
  }

  /* ---------- Home ---------- */

  function renderHome() {
    levelState = null;
    const now = new Date();
    const hr = now.getHours();
    const hello = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    const name = (localStorage.getItem(NAME_KEY) ?? "Tami").trim();
    const dateLine = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

    const a = getActivity();
    const streak = streakInfo(a);
    const week = weekStats(a, weekStart(now));
    const recap = pendingRecap(a);
    const next = courses.length ? continueTarget() : null;

    // Self-forgiveness: a broken streak reads as a fresh start, not a zero.
    const freshStart = !streak.current && !streak.doneToday && Object.keys(a.days).some((k) => (a.days[k].levels || 0) > 0);

    // Stats row: label + value, quiet.
    const stats = `
      <div class="stats">
        ${freshStart
          ? `<div class="stat"><p class="stat-value">Fresh</p><p class="stat-label">start today</p></div>`
          : `<div class="stat"><p class="stat-value">${streak.current}</p><p class="stat-label">day streak</p></div>`}
        <div class="stat"><p class="stat-value">${fmtMins(week.mins)}</p><p class="stat-label">this week</p></div>
        <div class="stat"><p class="stat-value">${week.levels}</p><p class="stat-label">levels this week</p></div>
      </div>
      <p class="streak-note">${
        streak.doneToday
          ? "Today counts. Nice."
          : streak.yesterdayFrozen
            ? "Yesterday was covered, no stress. One level today keeps it going."
            : streak.current
              ? "One level today keeps your streak going."
              : freshStart
                ? "Missed days happen. Pick one level, that's all."
                : "Finish one level to start a streak."
      }</p>`;

    let recapHtml = "";
    if (recap) {
      const t = recapText(recap.cur, recap.prev);
      recapHtml = `
        <section class="recap">
          <p class="recap-label">${recap.label}</p>
          <h2 class="recap-title">${esc(t.title)}</h2>
          <p class="recap-nums">${fmtMins(recap.cur.mins)} · ${recap.cur.levels} level${recap.cur.levels === 1 ? "" : "s"} · ${recap.cur.days} day${recap.cur.days === 1 ? "" : "s"}</p>
          <p class="recap-body">${esc(t.body)}${t.compare ? " " + esc(t.compare) : ""}</p>
          <button class="btn secondary recap-ok" data-act="recap-ok">Thanks</button>
        </section>`;
    }

    let nextHtml = "";
    if (next) {
      nextHtml = `
        <button class="continue" data-act="continue">
          <span class="continue-label">${next.resume ? "Pick up where you left off" : "Just one level"}</span>
          <span class="continue-name">${esc(next.level.name)}</span>
          <span class="continue-meta">${esc(next.course.title)} · about ${levelMins(next.level)} min</span>
          <span class="continue-arrow">${icon.arrow}</span>
        </button>`;
    } else if (courses.length) {
      nextHtml = `<p class="all-done">Every level is done. Replay anything below.</p>`;
    }

    const plan = getPlan();
    const planHtml = plan
      ? `<button class="plan-line" data-act="plan"><span>Your plan</span>When ${esc(plan.when)}, I'll ${esc(plan.what)}.</button>`
      : `<button class="plan-line empty" data-act="plan">+ Make a plan: when will you study?</button>`;
    const playlist = localStorage.getItem(PLAYLIST_KEY) || "";

    const toReview = courses.length ? reviewItems().length : 0;
    const reviewHtml = toReview
      ? `<button class="review-card" data-act="review">
          <span><span class="review-title">Quick review</span>
          <span class="review-meta">${toReview} question${toReview === 1 ? "" : "s"} to revisit · ${Math.min(toReview, REVIEW_SIZE)} at a time</span></span>
          <span class="continue-arrow">${icon.arrow}</span>
        </button>`
      : "";

    let list;
    if (loadError) list = '<p class="empty">Couldn\'t load courses. Check your connection and reopen the app.</p>';
    else if (!courses.length) list = '<p class="empty">No courses yet. Add a file to the courses folder.</p>';
    else
      // Newest course first: the last file in courses/index.json shows on top.
      list = courses
        .slice()
        .reverse()
        .map((c, i) => {
          const p = getProgress(c.id);
          const dots = c.levels.map((l) => `<i class="${p.done[l.id] ? "on" : ""}"></i>`).join("");
          const cv = getCovers()[c.id] || {};
          const shade = cv.shade != null && cv.shade !== "" ? cv.shade : [1, 3, 2, 0][i % 4];
          const mark = (cv.mark || c.title.trim().charAt(0)).slice(0, 2);
          return `<a class="cover v${shade}" href="${courseHash(c.id)}">
            <span class="cover-mark${mark.length > 1 ? " two" : ""}" aria-hidden="true">${esc(mark)}</span>
            <h2 class="cover-title">${esc(c.title)}</h2>
            <p class="cover-desc">${esc(c.description)}</p>
            <div class="cover-foot">
              <div class="cover-dots" aria-hidden="true">${dots}</div>
              <p class="cover-count">${doneCount(c, p)} of ${c.levels.length} levels done</p>
            </div>
          </a>`;
        })
        .join("");

    app.innerHTML = `
      <div class="glow" aria-hidden="true"></div>
      <div class="home-top">
        <p class="date-line">${esc(dateLine)}</p>
        <button class="icon-btn settings-btn" data-act="settings" aria-label="Appearance">${icon.gear}</button>
      </div>
      <h1 class="hello">${hello}${name ? `,<br><span>${esc(name)}</span>` : ""}</h1>
      ${planHtml}
      ${stats}
      ${recapHtml}
      ${nextHtml}
      ${playlist && next ? `<a class="playlist-link" href="${esc(playlist)}" target="_blank" rel="noopener">${icon.music}Play your study playlist</a>` : ""}
      ${reviewHtml}
      <h3 class="section-label">Your courses</h3>
      <div class="covers">${list}</div>
      <div class="home-foot"><button class="text-btn" data-act="make">Make a new course</button></div>`;

    app.querySelector('[data-act="settings"]').onclick = () => go("#/settings");
    const c = app.querySelector('[data-act="continue"]');
    if (c) c.onclick = () => go(levelHash(next.course.id, next.level.id));
    const rv = app.querySelector('[data-act="review"]');
    if (rv) rv.onclick = () => { reviewState = null; go("#/review"); };
    app.querySelector('[data-act="make"]').onclick = () => go("#/make");
    app.querySelector('[data-act="plan"]').onclick = () => go("#/plan");
    const ok = app.querySelector('[data-act="recap-ok"]');
    if (ok) ok.onclick = () => { localStorage.setItem(RECAP_KEY, recap.key); render(); };
    window.scrollTo(0, 0);
  }

  /* ---------- Appearance ---------- */

  function renderSettings() {
    levelState = null;
    const accent = localStorage.getItem(ACCENT_KEY) || "pink";
    const mode = localStorage.getItem(THEME_KEY) || "auto";
    const swatches = ACCENTS.map(
      (a) => `<button class="swatch${a.id === accent ? " on" : ""}" data-accent="${a.id}" aria-pressed="${a.id === accent}">
        <span class="dot" style="background:${a.swatch}">${a.id === accent ? icon.check : ""}</span>
        <span class="swatch-name">${a.name}</span>
      </button>`
    ).join("");
    const iconChoice = localStorage.getItem(ICON_KEY) || "photo";
    const covers = getCovers();
    const coversHtml = courses.filter((c) => !c.id.startsWith("preview-")).reverse().map((c, i) => {
      const cv = covers[c.id] || {};
      const cur = cv.shade != null && cv.shade !== "" ? Number(cv.shade) : null;
      const shades = [0, 1, 2, 3].map((v) =>
        `<button class="shade v${v}${cur === v ? " on" : ""}" data-cover="${esc(c.id)}" data-shade="${v}" aria-label="Shade ${v + 1}"></button>`).join("");
      return `<div class="cover-set">
        <p class="cover-set-name">${esc(c.title)}</p>
        <div class="cover-set-row">
          <button class="shade-auto${cur === null ? " on" : ""}" data-cover="${esc(c.id)}" data-shade="">Auto</button>
          ${shades}
          <input class="mark-input" data-mark="${esc(c.id)}" maxlength="2" placeholder="${esc(c.title.trim().charAt(0))}" value="${esc(cv.mark || "")}" aria-label="Cover letter for ${esc(c.title)}">
        </div>
      </div>`;
    }).join("");
    const modes = ["auto", "light", "dark"]
      .map((m) => `<button class="seg${m === mode ? " on" : ""}" data-mode="${m}" aria-pressed="${m === mode}">${m[0].toUpperCase() + m.slice(1)}</button>`)
      .join("");

    app.innerHTML = `
      <div class="topbar">
        <button class="icon-btn" data-act="home" aria-label="Back">${icon.back}</button>
      </div>
      <h1 class="course-title">Appearance</h1>
      <h3 class="setting-label">Your name</h3>
      <input class="name-input" data-act="name" type="text" maxlength="24" autocomplete="given-name"
        placeholder="For the greeting" value="${esc(localStorage.getItem(NAME_KEY) ?? "Tami")}">
      <h3 class="setting-label">Study playlist</h3>
      <input class="name-input" data-act="playlist" type="url" inputmode="url" placeholder="Paste a Spotify or Apple Music link" value="${esc(localStorage.getItem(PLAYLIST_KEY) || "")}">
      <p class="setting-note">Music you only play while studying. It shows up when you start.</p>
      <h3 class="setting-label">Feeling check-in</h3>
      <div class="segs">
        <button class="seg${checkinOn() ? " on" : ""}" data-checkin="1">On</button>
        <button class="seg${checkinOn() ? "" : " on"}" data-checkin="0">Off</button>
      </div>
      <p class="setting-note">One tap before your first level of the day.</p>
      <h3 class="setting-label">Colour</h3>
      <div class="swatches">${swatches}</div>
      <h3 class="setting-label">Mode</h3>
      <div class="segs">${modes}</div>
      <p class="setting-note">Auto follows your phone's light or dark setting.</p>
      <h3 class="setting-label">Course covers</h3>
      ${coversHtml || '<p class="setting-note">No courses yet.</p>'}
      <h3 class="setting-label">App icon</h3>
      <div class="icon-picks">
        <button class="icon-pick${iconChoice === "photo" ? " on" : ""}" data-icon="photo"><img src="icons/apple-touch-icon.png" alt=""><span>Photo</span></button>
        <button class="icon-pick${iconChoice === "minimal" ? " on" : ""}" data-icon="minimal"><img src="icons/minimal-${accent}.png" alt=""><span>Minimal</span></button>
      </div>
      <p class="setting-note">Minimal uses your colour. To apply a new icon on iPhone, delete the app from your home screen, open the site in Safari and add it again. Your progress stays.</p>`;

    app.querySelector('[data-act="home"]').onclick = () => go("#/");
    app.querySelector('[data-act="name"]').oninput = (e) => localStorage.setItem(NAME_KEY, e.target.value);
    app.querySelector('[data-act="playlist"]').oninput = (e) => {
      const v = e.target.value.trim();
      if (!v) localStorage.removeItem(PLAYLIST_KEY);
      else if (/^https?:\/\//i.test(v)) localStorage.setItem(PLAYLIST_KEY, v);
    };
    app.querySelectorAll("[data-checkin]").forEach((b) => { b.onclick = () => { localStorage.setItem(CHECKIN_ON_KEY, b.dataset.checkin); render(); }; });
    app.querySelectorAll("[data-accent]").forEach((b) => {
      b.onclick = () => { localStorage.setItem(ACCENT_KEY, b.dataset.accent); applyTheme(); render(); };
    });
    app.querySelectorAll("[data-mode]").forEach((b) => {
      b.onclick = () => { localStorage.setItem(THEME_KEY, b.dataset.mode); applyTheme(); render(); };
    });
    app.querySelectorAll("[data-shade]").forEach((b) => {
      b.onclick = () => { setCover(b.dataset.cover, { shade: b.dataset.shade === "" ? "" : Number(b.dataset.shade) }); render(); };
    });
    app.querySelectorAll("[data-mark]").forEach((inp) => {
      inp.oninput = () => setCover(inp.dataset.mark, { mark: inp.value.trim() });
    });
    app.querySelectorAll("[data-icon]").forEach((b) => {
      b.onclick = () => { localStorage.setItem(ICON_KEY, b.dataset.icon); applyTheme(); render(); };
    });
  }

  /* ---------- Course ---------- */

  function renderCourse(course) {
    levelState = null;
    const p = getProgress(course.id);
    const cur = currentLevelId(course, p);
    const noteCount = Object.keys(getNotes()).filter((k) => k.startsWith(course.id + "|")).length;

    const chips = course.levels
      .map((l, i) => {
        const cls = ["chip", p.done[l.id] ? "done" : "", l.id === cur ? "current" : ""].join(" ");
        const label = p.done[l.id] ? icon.check : i + 1;
        return `<button class="${cls}" data-level="${esc(l.id)}" aria-label="Level ${i + 1}: ${esc(l.name)}${p.done[l.id] ? " (done)" : ""}">${label}</button>`;
      })
      .join("");

    // Group by topic, keeping first-appearance order.
    const groups = [];
    course.levels.forEach((l, i) => {
      let g = groups.find((x) => x.topic === l.topic);
      if (!g) groups.push((g = { topic: l.topic, items: [] }));
      g.items.push({ l, n: i + 1 });
    });
    const topics = groups
      .map(
        (g) => `<section class="topic"><h3>${esc(g.topic)}</h3>
          ${g.items
            .map(({ l, n }) => {
              const cls = ["level-row", p.done[l.id] ? "done" : "", l.id === cur ? "current" : ""].join(" ");
              return `<button class="${cls}" data-level="${esc(l.id)}">
                <span class="num">${p.done[l.id] ? icon.check : n}</span>
                <span><span class="name">${esc(l.name)}</span>
                ${l.description ? `<span class="desc" style="display:block">${fmt(l.description)}</span>` : ""}</span>
              </button>`;
            })
            .join("")}
        </section>`
      )
      .join("");

    app.innerHTML = `
      <div class="topbar">
        <button class="icon-btn" data-act="home" aria-label="All courses">${icon.back}</button>
      </div>
      <h1 class="course-title">${esc(course.title)}</h1>
      <p class="course-count"><strong>${doneCount(course, p)} of ${course.levels.length}</strong> levels done</p>
      <div class="chips">${chips}</div>
      <div class="pills">
        <button class="pill" data-act="remember">Remember cards</button>
        <button class="pill" data-act="notes">Your notes${noteCount ? ` · ${noteCount}` : ""}</button>
      </div>
      ${topics}
      <div class="course-foot"><button class="text-btn" data-act="reset">Reset progress</button></div>`;

    app.querySelector('[data-act="home"]').onclick = () => go("#/");
    app.querySelector('[data-act="remember"]').onclick = () => go(courseHash(course.id) + "/_remember");
    app.querySelector('[data-act="notes"]').onclick = () => go(courseHash(course.id) + "/_notes");
    app.querySelectorAll("[data-level]").forEach((b) => {
      b.onclick = () => go(levelHash(course.id, b.dataset.level));
    });
    app.querySelector('[data-act="reset"]').onclick = () => {
      if (confirm("Clear your progress for " + course.title + "?")) {
        localStorage.removeItem(PROGRESS_PREFIX + course.id);
        render();
      }
    };
    window.scrollTo(0, 0);
  }

  /* ---------- Make a course: prompt helper + checker ---------- */

  const COURSE_TYPES = [
    {
      id: "math", name: "Math & proofs", desc: "Counting, algebra, calculus, logic, proofs",
      rules: [
        "Worked examples: every algebra or arithmetic move on its own line. Line up the = signs with spaces. Put the rule used at the end of a line when it helps (e.g. \"distributive\").",
        "Your-turn steps: one move per step: \"What's the first move?\", \"What's the next line?\", then the final answer.",
        "Wrong options are real slips: sign errors, off-by-one, the wrong formula, forgetting a case.",
        "Proofs: separate steps for choosing the method, writing the setup line, each next line, and the conclusion sentence.",
      ],
    },
    {
      id: "stats", name: "Statistics & data", desc: "Tests, models, R or software output",
      rules: [
        "Worked examples can show software output (R, Python) line by line, with columns lined up using spaces.",
        "Use \"tap\" steps to practise reading output: the learner taps the right number in the output.",
        "When a question is about checking conditions, you may add \"plot\" to an ask step (values below).",
        "Interpretation questions use the course's exact wording conventions from the materials.",
        "Wrong options are the classic traps: SE vs estimate, P-value misreadings, wrong df, paired vs independent.",
      ],
      extras: true,
    },
    {
      id: "code", name: "Coding & algorithms", desc: "Programming, data structures, tracing code",
      rules: [
        "Worked examples: show the code exactly, one line per line with its indentation, then a trace like \"i | total\" one row per line.",
        "Your-turn steps: predict the output, the next value of a variable, which line has the bug, or the running time.",
        "Put code inside questions and options in `backticks`.",
        "Use the programming language the course uses.",
        "Wrong options are common bugs: off-by-one, wrong loop bound, = vs ==, forgetting the base case.",
      ],
    },
    {
      id: "concepts", name: "Concepts & theory", desc: "Definitions, theories, biology, psych, business",
      rules: [
        "Worked examples start with a concrete scenario, then label it: \"→ this is X, because ...\".",
        "Cue cards follow the pattern \"See [clue]? Think [concept].\"",
        "Your-turn steps: classify a new scenario, pick the example that fits, or tell apart two terms that are easy to mix up.",
        "Wrong options are the terms students commonly confuse with the right one.",
      ],
    },
    {
      id: "calc", name: "Formulas & calculations", desc: "Physics, chemistry, economics, finance",
      rules: [
        "Worked examples: list what's known (with units), pick the formula, substitute, compute, check the units. Each on its own line.",
        "Your-turn steps: which formula, what to plug in, one calculation step, the unit, the final answer.",
        "Wrong options are unit mistakes, a missed conversion, the wrong formula, or a rounding slip.",
      ],
    },
  ];

  function buildPrompt(type, courseName) {
    const name = courseName.trim() || "<COURSE CODE AND NAME>";
    const idHint = (courseName.trim() || "course").toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 14) || "course";
    const extras = type.extras ? `
Extra step types you may use in this course:
- Tap: { "type": "tap", "question": "Tap the slope.", "output": "            Estimate\\n(Intercept)   [[1.24]]\\nx             [[0.18]]", "answer": "0.18", "reason": "<one short sentence>" }
  Wrap each tappable value in [[double brackets]]. "answer" must exactly match one of them. Use \\n for new lines.
- Plot on an ask step: add "plot": "qqgood" | "qqheavy" | "fan" | "curve" | "strip" (good QQ plot, heavy-tailed QQ plot, fan-shaped residuals, curved residuals, stripchart where one group is more spread out).
` : "";
    return `Make a course file for my study app from the course materials I'm attaching / pasting below.

Course: ${name}
Course type: ${type.name}

How I learn: I'm a bottom-up learner and newer to this than I might seem. I need context before content (what situation we're in, what problem we're solving, why it matters), then a worked example before any rule, every step written out, every term defined the first time it appears, one idea at a time, short concrete text, and instant feedback.

Output ONE JSON code block in exactly this format and nothing else (except the list of figure files, if you used any):

{
  "id": "${idHint}",
  "title": "${name.replace(/"/g, "'")}",
  "description": "<one line about the course>",
  "levels": [
    {
      "id": "${idHint}-01",
      "topic": "<topic group>",
      "name": "<short level name>",
      "description": "<one line>",
      "context": { "situation": "<where we are, plain English>", "problem": "<what we're trying to work out>", "why": "<why it matters>" },
      "steps": [
        { "type": "show", "title": "<worked example title>", "lines": ["<line 1>", "<line 2>"] },
        { "type": "cue", "text": "<one sentence: See X? Do Y.>" },
        { "type": "ask", "lines": ["<the new problem, optional>"], "question": "<one small step>",
          "options": [ { "text": "<right>", "correct": true }, { "text": "<wrong>" }, { "text": "<wrong>" } ],
          "reason": "<one short sentence why>" }
      ]
    }
  ]
}
${extras}
Rules for every level:
- Every level has "context": the situation, the problem and why it matters, in plain English, before any rule, code or numbers. Never skip it to save space.
- Order: one "show" step, then one "cue" step, then 3 to 6 "ask" steps on a NEW problem of the same kind. A level may have a second "show" step before more asks.
- When a level switches to a new idea partway through, add "lead": "New part: <what and why>" to the first step of that part.
- Define every term the first time it appears, in plain words, before using it.
- Break multi-step working into lines labelled "Step 1:", "Step 2:", … and write out every bit of arithmetic. Two short screens beat one crammed one.
- Concrete wording: say what you'd actually see or do, not abstract descriptions.
- "ask" steps: 2 to 4 options, exactly one with "correct": true. Wrong options must be believable mistakes.
- "reason" is one short sentence.
- Short text everywhere. One idea per level.
- Level ids are "${idHint}-01", "${idHint}-02", ... and must be unique. Group levels into topics in the order the course teaches them.
- Valid JSON only: no comments, no trailing commas.
- Figures (optional): any step can add "figure": "<file name>.png" (or .svg) and "caption": "<one short line>" to show an image above the step's text, e.g. a graph or diagram from my materials. Images live in my app's courses/figures folder, so use simple lowercase file names like "${idHint}-03-boxplot.png". Only add a figure when the step really needs to show an image, and at the end list every figure file name with what image to save under it.

How to teach this type of course:
${type.rules.map((r) => "- " + r).join("\n")}

Aim for 10 to 25 levels covering everything in the materials. If you run out of space, stop after a whole level, tell me the last level id, and I'll ask you to continue from there.`;
  }

  // Plain-words problems in a course file.
  function checkCourse(text) {
    const errors = [], warnings = [];
    let c;
    try {
      c = JSON.parse(text);
    } catch (e) {
      // Browsers word JSON errors differently, so look for the usual mistakes ourselves.
      const lineAt = (pos) => text.slice(0, pos).split("\n").length;
      const hints = [];
      const trailing = /,(\s*[\]}])/.exec(text);
      if (trailing) hints.push(`There's an extra comma before a closing bracket on line ${lineAt(trailing.index)}.`);
      const smart = /[“”]/.exec(text);
      if (smart) hints.push(`Curly quotes “ ” on line ${lineAt(smart.index)} need to be straight quotes ".`);
      const pos = /position (\d+)/.exec(e.message) || /column (\d+)/.exec(e.message);
      const lineMsg = /line (\d+)/.exec(e.message);
      const where = lineMsg ? ` near line ${lineMsg[1]}` : pos && !/column/.test(pos[0]) ? ` near line ${lineAt(Number(pos[1]))}` : "";
      const base = `This isn't valid JSON${where}. Usually a missing or extra comma, quote or bracket.`;
      return { errors: hints.length ? hints.concat([base]) : [base], warnings };
    }
    if (!c || typeof c !== "object" || Array.isArray(c)) return { errors: ["The file should start with { and be one course object."], warnings };
    if (!c.id) errors.push('Missing "id" for the course.');
    else if (!/^[a-z0-9-]+$/.test(c.id)) warnings.push(`The course id "${c.id}" should be lowercase letters, numbers and dashes only.`);
    if (c.id && findCourse(String(c.id)) ) warnings.push(`You already have a course with id "${c.id}". Give the new one a different id, unless it's meant to replace that course.`);
    if (!c.title) errors.push('Missing "title" for the course.');
    if (!Array.isArray(c.levels) || !c.levels.length) { errors.push('"levels" should be a list with at least one level.'); return { errors, warnings }; }
    const ids = new Set();
    const plots = ["qqgood", "qqheavy", "fan", "curve", "strip"];
    let steps = 0;
    c.levels.forEach((l, li) => {
      const where = `Level ${li + 1}${l && l.name ? ` (${l.name})` : ""}`;
      if (!l || typeof l !== "object") { errors.push(`${where} isn't an object.`); return; }
      if (!l.id) errors.push(`${where}: missing "id".`);
      else if (ids.has(l.id)) errors.push(`${where}: the id "${l.id}" is used twice.`);
      else ids.add(l.id);
      if (!l.name) errors.push(`${where}: missing "name".`);
      if (!l.topic) warnings.push(`${where}: no "topic", so it'll be grouped under "Levels".`);
      if (!Array.isArray(l.steps) || !l.steps.length) { errors.push(`${where}: no steps.`); return; }
      if (!l.steps.some((st) => st && st.type === "show")) warnings.push(`${where}: no worked example ("show" step).`);
      const introStep = /^before you start/i.test((l.steps[0] && l.steps[0].title) || "");
      if (!l.context && !introStep) warnings.push(`${where}: no "context" (the Before you start screen: situation, problem, why).`);
      else if (l.context && (typeof l.context !== "object" || !(l.context.main || l.context.situation || l.context.problem || l.context.why)))
        errors.push(`${where}: "context" should look like { "situation": "…", "problem": "…", "why": "…" }.`);
      l.steps.forEach((st, si) => {
        steps++;
        const w = `${where}, step ${si + 1}`;
        if (!st || !st.type) { errors.push(`${w}: missing "type".`); return; }
        if (st.figure !== undefined) {
          if (typeof st.figure !== "string" || !st.figure.trim()) errors.push(`${w}: "figure" should be a file name, like "qq-plot.png".`);
          else if (/[\\/]/.test(st.figure)) warnings.push(`${w}: "figure" should be just the file name (it's looked up in courses/figures).`);
          else if (!/\.(png|svg)$/i.test(st.figure)) warnings.push(`${w}: "figure" should be a .png or .svg file.`);
        }
        if (st.caption !== undefined && typeof st.caption !== "string") errors.push(`${w}: "caption" should be text.`);
        if (st.type === "show") {
          if (!Array.isArray(st.lines) || !st.lines.length) errors.push(`${w}: a "show" step needs "lines" (a list of text lines).`);
        } else if (st.type === "cue") {
          if (!st.text) errors.push(`${w}: a "cue" step needs "text".`);
        } else if (st.type === "ask") {
          if (!st.question) errors.push(`${w}: missing "question".`);
          const o = st.options;
          if (!Array.isArray(o) || o.length < 2 || o.length > 6) errors.push(`${w}: needs 2 to 6 options.`);
          else {
            const right = o.filter((x) => x && x.correct === true).length;
            if (right === 0) errors.push(`${w}: no option is marked "correct": true.`);
            if (right > 1) errors.push(`${w}: more than one option is marked correct.`);
            if (o.some((x) => !x || !x.text)) errors.push(`${w}: an option is missing its "text".`);
          }
          if (!st.reason) warnings.push(`${w}: no "reason" shown after the answer.`);
          if (st.plot && !plots.includes(st.plot)) errors.push(`${w}: "plot" must be one of ${plots.join(", ")}.`);
        } else if (st.type === "tap") {
          const toks = [...String(st.output || "").matchAll(/\[\[(.+?)\]\]/g)].map((m) => m[1]);
          if (!st.question) errors.push(`${w}: missing "question".`);
          if (!toks.length) errors.push(`${w}: "output" needs values wrapped in [[double brackets]].`);
          else if (!toks.includes(st.answer)) errors.push(`${w}: "answer" doesn't match any [[bracketed]] value.`);
        } else if (st.type === "sim") {
          if (typeof st.observed !== "number" || typeof st.sd !== "number") errors.push(`${w}: a "sim" step needs numbers for "observed" and "sd".`);
        } else errors.push(`${w}: unknown type "${st.type}". Use show, cue or ask.`);
      });
    });
    return { errors, warnings, course: c, summary: `${c.levels.length} levels, ${steps} steps` };
  }

  let makeState = { type: "math", name: "", copied: false, checkText: "", result: null };

  function renderMake() {
    levelState = null;
    const ms = makeState;
    const type = COURSE_TYPES.find((t) => t.id === ms.type) || COURSE_TYPES[0];
    const prompt = buildPrompt(type, ms.name);
    const r = ms.result;
    let resultHtml = "";
    if (r) {
      if (!r.errors.length)
        resultHtml = `<div class="check ok"><p class="fb-label">Looks good</p><p>${esc(r.summary)}.${r.warnings.length ? " A few small things:" : ""}</p>
          ${r.warnings.length ? `<ul>${r.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
          <button class="btn secondary" data-act="preview">Preview it</button></div>`;
      else
        resultHtml = `<div class="check bad"><p class="fb-label">${r.errors.length} thing${r.errors.length === 1 ? "" : "s"} to fix</p>
          <ul>${r.errors.slice(0, 12).map((e) => `<li>${esc(e)}</li>`).join("")}</ul>
          ${r.errors.length > 12 ? `<p>…and ${r.errors.length - 12} more.</p>` : ""}
          ${r.warnings.length ? `<p class="check-sub">Also:</p><ul>${r.warnings.slice(0, 6).map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
          <p class="check-sub">Tip: paste these problems back into the AI chat and ask it to fix them.</p></div>`;
    }

    app.innerHTML = `
      <div class="topbar"><button class="icon-btn" data-act="home" aria-label="Home">${icon.back}</button></div>
      <h1 class="course-title">Make a course</h1>
      <p class="course-count">Pick the kind of course, copy the prompt, and paste it into any AI chat with your notes, slides or past tests.</p>

      <h3 class="setting-label">1 · Kind of course</h3>
      <div class="types">${COURSE_TYPES.map((t) => `<button class="type${t.id === type.id ? " on" : ""}" data-type="${t.id}">
        <span class="type-name">${esc(t.name)}</span><span class="type-desc">${esc(t.desc)}</span></button>`).join("")}</div>

      <h3 class="setting-label">2 · Course name</h3>
      <input class="name-input" data-act="cname" type="text" placeholder="e.g. MATH 1600 Linear Algebra" value="${esc(ms.name)}">

      <h3 class="setting-label">3 · Copy the prompt</h3>
      <button class="btn primary wide" data-act="copy">${ms.copied ? "Copied" : "Copy prompt"}</button>
      <details class="mini"><summary>See the prompt</summary><pre class="prompt">${esc(prompt)}</pre></details>
      <p class="setting-note">Paste it into a new AI chat, attach or paste your course materials under it, and send. You'll get back a course file.</p>

      <h3 class="setting-label">4 · Check the file</h3>
      <textarea class="check-input" data-act="ctext" rows="6" placeholder="Paste the course file the AI gave you">${esc(ms.checkText)}</textarea>
      <button class="btn secondary wide" data-act="check">Check it</button>
      ${resultHtml}
      <p class="setting-note">When it looks good, send the file to Claude to add it, or add it to the courses folder on GitHub (see the README).</p>`;

    app.querySelector('[data-act="home"]').onclick = () => go("#/");
    app.querySelectorAll("[data-type]").forEach((b) => { b.onclick = () => { ms.type = b.dataset.type; ms.copied = false; render(); }; });
    app.querySelector('[data-act="cname"]').oninput = (e) => { ms.name = e.target.value; ms.copied = false; };
    app.querySelector('[data-act="ctext"]').oninput = (e) => { ms.checkText = e.target.value; };
    app.querySelector('[data-act="copy"]').onclick = async () => {
      const text = buildPrompt(type, ms.name);
      try { await navigator.clipboard.writeText(text); }
      catch (e) {
        const t = document.createElement("textarea");
        t.value = text; document.body.appendChild(t); t.select();
        try { document.execCommand("copy"); } catch (e2) { /* ignore */ }
        t.remove();
      }
      ms.copied = true; haptic(); render();
    };
    app.querySelector('[data-act="check"]').onclick = () => {
      const t = ms.checkText.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
      ms.result = t ? checkCourse(t) : { errors: ["Paste a course file first."], warnings: [] };
      render();
    };
    const pv = app.querySelector('[data-act="preview"]');
    if (pv) pv.onclick = () => {
      const c = normaliseCourse(ms.result.course, "preview.json");
      c.id = "preview-" + c.id;
      c.title = "Preview: " + c.title;
      courses = courses.filter((x) => x.id !== c.id).concat(c);
      go(courseHash(c.id));
    };
  }

  /* ---------- If-then plan ---------- */
  const WHEN_PICKS = ["I finish dinner", "I get home from class", "I make my coffee", "I sit down on the bus"];
  const WHAT_PICKS = ["do one level", "do a quick review", "study for 10 minutes"];
  let planDraft = null;
  function renderPlan() {
    levelState = null;
    if (!planDraft) planDraft = getPlan() || { when: "", what: "do one level" };
    const d = planDraft;
    const chips = (list, field) => list.map((t) => `<button class="pill${d[field] === t ? " on" : ""}" data-${field}="${esc(t)}">${esc(t)}</button>`).join("");
    app.innerHTML = `
      <div class="topbar"><button class="icon-btn" data-act="back" aria-label="Back">${icon.back}</button></div>
      <h1 class="course-title">Your plan</h1>
      <p class="course-count">Deciding the moment ahead of time makes starting almost automatic.</p>
      <h3 class="setting-label">When…</h3>
      <div class="pills plan-pills">${chips(WHEN_PICKS, "when")}</div>
      <input class="name-input" data-act="when" type="text" placeholder="or write your own" value="${esc(WHEN_PICKS.includes(d.when) ? "" : d.when)}">
      <h3 class="setting-label">I'll…</h3>
      <div class="pills plan-pills">${chips(WHAT_PICKS, "what")}</div>
      <div class="cue plan-preview"><p class="cue-label">Your plan</p><p>When ${esc(d.when || "___")}, I'll ${esc(d.what || "___")}.</p></div>
      <div class="actions">
        <button class="btn primary" data-act="save" ${d.when && d.what ? "" : "disabled"}>Save plan</button>
        ${getPlan() ? `<button class="btn ghost" data-act="remove">Remove plan</button>` : ""}
      </div>`;
    const leave = () => { planDraft = null; go("#/"); };
    app.querySelector('[data-act="back"]').onclick = leave;
    app.querySelectorAll("[data-when]").forEach((b) => { b.onclick = () => { d.when = b.dataset.when; render(); }; });
    app.querySelectorAll("[data-what]").forEach((b) => { b.onclick = () => { d.what = b.dataset.what; render(); }; });
    const w = app.querySelector('[data-act="when"]');
    w.oninput = () => {
      d.when = w.value.trim();
      app.querySelector(".plan-preview p:last-child").textContent = `When ${d.when || "___"}, I'll ${d.what || "___"}.`;
      app.querySelector('[data-act="save"]').disabled = !(d.when && d.what);
      app.querySelectorAll("[data-when]").forEach((b) => b.classList.remove("on"));
    };
    app.querySelector('[data-act="save"]').onclick = () => { localStorage.setItem(PLAN_KEY, JSON.stringify(d)); haptic(); leave(); };
    const rm = app.querySelector('[data-act="remove"]');
    if (rm) rm.onclick = () => { localStorage.removeItem(PLAN_KEY); leave(); };
  }

  /* ---------- Remember cards (all cue cards of a course) ---------- */

  function renderRemember(course) {
    levelState = null;
    const groups = [];
    course.levels.forEach((l) => {
      const cues = l.steps.filter((st) => st.type === "cue");
      if (!cues.length) return;
      let g = groups.find((x) => x.topic === l.topic);
      if (!g) groups.push((g = { topic: l.topic, items: [] }));
      cues.forEach((c) => g.items.push({ l, text: c.text }));
    });
    app.innerHTML = `
      <div class="topbar"><button class="icon-btn" data-act="back" aria-label="Back to course">${icon.back}</button></div>
      <h1 class="course-title">Remember cards</h1>
      <p class="course-count">${esc(course.title)} · every "see this, do this" rule</p>
      ${groups.map((g) => `<section class="topic"><h3>${esc(g.topic)}</h3>
        ${g.items.map((it) => `<button class="cue cue-card" data-level="${esc(it.l.id)}">
          <span class="cue-label">${esc(it.l.name)}</span><p>${fmt(it.text)}</p></button>`).join("")}
      </section>`).join("") || '<p class="empty">No remember cards in this course yet.</p>'}`;
    app.querySelector('[data-act="back"]').onclick = () => go(courseHash(course.id));
    app.querySelectorAll("[data-level]").forEach((b) => { b.onclick = () => go(levelHash(course.id, b.dataset.level)); });
    window.scrollTo(0, 0);
  }

  /* ---------- Your notes (per course) ---------- */

  function renderNotes(course) {
    levelState = null;
    const notes = getNotes();
    const items = [];
    course.levels.forEach((l) => l.steps.forEach((st, i) => {
      const n = notes[stepKey(course.id, l.id, i)];
      if (n) items.push({ l, i, st, n });
    }));
    app.innerHTML = `
      <div class="topbar"><button class="icon-btn" data-act="back" aria-label="Back to course">${icon.back}</button></div>
      <h1 class="course-title">Your notes</h1>
      <p class="course-count">${esc(course.title)}</p>
      ${items.length ? items.map((it, k) => `<button class="note note-item" data-k="${k}">
          <span class="note-label">${esc(it.l.name)} · step ${it.i + 1}</span>
          <span class="note-from">${fmt(it.st.question || it.st.title || it.st.text || "")}</span>
          <span class="note-text">${esc(it.n.text)}</span>
        </button>`).join("")
        : '<p class="empty">No notes yet. Tap "+ Note" on any step to add one.</p>'}`;
    app.querySelector('[data-act="back"]').onclick = () => go(courseHash(course.id));
    app.querySelectorAll("[data-k]").forEach((b) => {
      const it = items[Number(b.dataset.k)];
      b.onclick = () => goLevelAt(course, it.l, it.i);
    });
    window.scrollTo(0, 0);
  }

  /* ---------- Quick review ---------- */

  let reviewState = null;
  const REVIEW_SIZE = 5;

  // The steps just before a question, so follow-up questions make sense on their own.
  function earlierSteps(level, i) {
    let start = i - 1;
    while (start >= 0 && level.steps[start].type !== "show") start--;
    const out = [];
    for (let j = Math.max(start, 0); j < i; j++) {
      const st = level.steps[j];
      if (st.type === "show" && j === start) out.push(`<li><strong>${fmt(st.title || "Worked example")}</strong></li>`);
      else if (st.type === "ask") {
        const right = (st.options || []).find((o) => o.correct);
        out.push(`<li>${fmt(st.question)} <span class="earlier-ans">→ ${fmt(right ? right.text : "")}</span></li>`);
      } else if (st.type === "tap") out.push(`<li>${fmt(st.question)} <span class="earlier-ans">→ ${esc(st.answer)}</span></li>`);
    }
    return out;
  }

  function renderReview() {
    levelState = null;
    if (!reviewState) {
      const items = reviewItems().slice(0, REVIEW_SIZE);
      if (!items.length) { go("#/"); return; }
      reviewState = { items, idx: 0, step: null, cleared: 0 };
    }
    const rs = reviewState;
    if (rs.idx >= rs.items.length) {
      const left = reviewItems().length;
      app.innerHTML = `
        <div class="topbar"><button class="icon-btn" data-act="home" aria-label="Home">${icon.back}</button>
          <div class="progress"><div style="width:100%"></div></div></div>
        <div class="done-screen">
          <div class="done-mark">${icon.check}</div>
          <h1>Review done</h1>
          <p>${rs.cleared} cleared${left ? ` · ${left} still to revisit` : ""}</p>
          ${!left ? `<p class="milestone">Your review list is empty. Nice work.</p>` : ""}
        </div>
        <div class="actions">
          ${left ? `<button class="btn primary" data-act="again">Review ${Math.min(left, REVIEW_SIZE)} more</button>` : ""}
          <button class="btn ${left ? "ghost" : "primary"}" data-act="home2">Back home</button>
        </div>`;
      app.querySelector('[data-act="home"]').onclick = () => { reviewState = null; go("#/"); };
      app.querySelector('[data-act="home2"]').onclick = () => { reviewState = null; go("#/"); };
      const again = app.querySelector('[data-act="again"]');
      if (again) again.onclick = () => { reviewState = null; render(); };
      return;
    }
    const it = rs.items[rs.idx];
    if (!rs.step) rs.step = initStep(it.step);
    stepRef = { c: it.c, l: it.l, i: it.i };
    const cue = it.level.steps.find((st) => st.type === "cue");
    const earlier = earlierSteps(it.level, it.i);
    const pct = Math.round((rs.idx / rs.items.length) * 100);
    const body = it.step.type === "tap" ? tapBody(it.step, rs.step) : askBody(it.step, rs.step);
    app.innerHTML = `
      <div class="topbar">
        <button class="icon-btn" data-act="home" aria-label="Home">${icon.back}</button>
        <div class="progress"><div style="width:${pct}%"></div></div>
        <button class="text-btn" data-act="skip">Skip</button>
      </div>
      ${stepCard({
        key: "review-" + rs.idx, phase: "Review",
        sub: `<p class="review-from">${esc(it.level.name)} · ${esc(it.course.title)}</p>
          ${cue ? `<details class="mini"><summary>Remember</summary><p>${fmt(cue.text)}</p></details>` : ""}
          ${earlier.length ? `<details class="mini"><summary>Earlier steps in this problem</summary><ul>${earlier.join("")}</ul></details>` : ""}`,
        main: leadHtml(it.step) + body.main, actions: body.actions,
      })}`;
    const next = () => {
      if (rs.step.solved && !rs.step.wrong.length) rs.cleared++;
      rs.idx++; rs.step = null; render(); window.scrollTo(0, 0);
    };
    app.querySelector('[data-act="home"]').onclick = () => { reviewState = null; go("#/"); };
    app.querySelector('[data-act="skip"]').onclick = () => { rs.idx++; rs.step = null; render(); };
    bindStep(it.course, it.level, it.step, rs.step);
    const c = app.querySelector('[data-act="continue"]');
    if (c) c.onclick = next;
    fitLines();
  }

  /* ---------- Level ---------- */

  const PHASE = { show: "Watch", cue: "Remember", ask: "Your turn", tap: "Your turn", sim: "Try it" };

  function renderLevel(course, level) {
    if (!levelState || levelState.courseId !== course.id || levelState.levelId !== level.id) {
      levelState = { courseId: course.id, levelId: level.id, i: 0, step: null, states: [], finished: false };
      if (checkinOn() && !checkedInToday()) levelState.checkin = "ask";
      if (level.context) levelState.intro = true;
      const p = getProgress(course.id);
      p.current = level.id;
      localStorage.setItem(LAST_KEY, JSON.stringify({ course: course.id, level: level.id }));
      saveProgress(course.id, p);
    }
    const st = levelState;
    if (st.finished || st.i >= level.steps.length) return renderLevelDone(course, level);
    if (st.checkin) return renderCheckin(course, level);
    if (st.intro) return renderIntro(course, level);

    const step = level.steps[st.i];
    if (!st.step) st.step = initStep(step);
    stepRef = { c: course.id, l: level.id, i: st.i };

    const pct = Math.round((st.i / level.steps.length) * 100);
    const top = `
      <div class="topbar">
        <button class="icon-btn" data-act="back" aria-label="Back to course">${icon.back}</button>
        <div class="progress" role="progressbar" aria-valuenow="${st.i}" aria-valuemax="${level.steps.length}"><div style="width:${pct}%"></div></div>
        <button class="text-btn" data-act="skip">Skip</button>
      </div>`;

    let body = "";
    if (step.type === "show") body = showBody(step, st.step);
    else if (step.type === "cue") body = cueBody(step);
    else if (step.type === "tap") body = tapBody(step, st.step);
    else if (step.type === "sim") body = simBody(step, st.step);
    else body = askBody(step, st.step);

    // Previous step: lets you look back at earlier parts of a problem.
    // Each step keeps its state, so answered questions still show their answer.
    const prev = st.i > 0 || level.context ? `<button class="btn round" data-act="prev" aria-label="Previous step">${icon.back}</button>` : "";
    const nk = stepKey(course.id, level.id, st.i);
    const note = getNotes()[nk];
    let noteHtml = "";
    if (noteEdit === nk)
      noteHtml = `<div class="note editing">
          <p class="note-label">Your note</p>
          <textarea class="note-input" data-act="note-text" rows="3" placeholder="A reminder for future you">${esc(note ? note.text : "")}</textarea>
          <div class="note-row"><button class="btn ghost" data-act="note-cancel">Cancel</button><button class="btn secondary" data-act="note-save">Save</button></div>
        </div>`;
    else if (note)
      noteHtml = `<button class="note" data-act="note-edit"><span class="note-label">Your note</span><span class="note-text">${esc(note.text)}</span></button>`;
    const noteBtn = noteEdit === nk || note ? "" : `<button class="note-btn" data-act="note-edit" aria-label="Add a note">${icon.pencil}</button>`;
    app.innerHTML = top + stepCard({
      key: nk + (step.type === "show" ? ":p" + (st.step.page || 0) : ""), phase: PHASE[step.type], cls: step.type === "cue" ? "is-cue" : "",
      corner: noteBtn, main: leadHtml(step) + body.main + noteHtml, actions: prev + body.actions,
    });

    app.querySelector('[data-act="back"]').onclick = () => go(courseHash(course.id));
    app.querySelector('[data-act="skip"]').onclick = () => nextStep(course, level);
    const pb = app.querySelector('[data-act="prev"]');
    if (pb) pb.onclick = () => {
      noteEdit = null;
      if (st.i === 0) { st.states[0] = st.step; st.intro = true; render(); }
      else prevStep();
    };
    app.querySelectorAll('[data-act="note-edit"]').forEach((b) => { b.onclick = () => { noteEdit = nk; render(); const t = app.querySelector(".note-input"); if (t) t.focus(); }; });
    const ns = app.querySelector('[data-act="note-save"]');
    if (ns) ns.onclick = () => { setNote(nk, app.querySelector(".note-input").value); noteEdit = null; render(); };
    const nc = app.querySelector('[data-act="note-cancel"]');
    if (nc) nc.onclick = () => { noteEdit = null; render(); };
    bindStep(course, level, step, st.step);
    fitLines();
  }

  // One step = one card, with a row of buttons pinned to the bottom.
  // key identifies the step, so a re-render of the same step (after an answer)
  // keeps the card's scroll position instead of jumping back to the top.
  let cardMemo = { key: "", top: 0, hadFb: false };
  function stepCard({ key = "", phase, cls = "", corner = "", sub = "", main, actions }) {
    app.classList.add("fit");
    const old = app.querySelector(".step-card");
    const same = old && old.dataset.key === key;
    cardMemo = { key, top: same ? old.scrollTop : 0, hadFb: same && !!old.querySelector(".feedback") };
    return `<div class="stage">
      <div class="step-card ${cls}" data-key="${esc(key)}">
        <div class="card-head"><span class="phase-pill">${phase}</span>${corner}</div>
        ${sub}
        ${main}
      </div>
      <div class="actions-row">${actions}</div>
    </div>`;
  }

  // "Emotion first": one tap about how starting feels, and a kind reply.
  const FEELINGS = [
    { id: "ready", label: "Ready", reply: "Love that. Let's go." },
    { id: "meh", label: "Meh", reply: "" },
    { id: "dread", label: "Dreading it", reply: "That feeling is normal, and it usually fades once you start. Just watch the first example. You can stop after that." },
  ];
  function renderCheckin(course, level) {
    const st = levelState;
    const playlist = localStorage.getItem(PLAYLIST_KEY) || "";
    const picked = FEELINGS.find((f) => f.id === st.checkin);
    const reply = picked
      ? picked.id === "meh"
        ? `Fair. This one is about ${levelMins(level)} minutes, and you can skip any step.`
        : picked.reply
      : "";
    app.innerHTML = `
      <div class="topbar">
        <button class="icon-btn" data-act="back" aria-label="Back">${icon.back}</button>
        <div class="spacer"></div>
        <button class="text-btn" data-act="start">Skip</button>
      </div>
      ${stepCard({
        phase: "Check-in",
        main: `<h2 class="step-title">How do you feel about studying right now?</h2>
          <div class="options feelings">${FEELINGS.map((f) =>
            `<button class="option${picked && picked.id === f.id ? " right" : ""}" data-feel="${f.id}" ${picked ? "disabled" : ""}><span class="opt-text">${f.label}</span></button>`).join("")}</div>
          ${reply ? `<div class="feedback shown"><p>${esc(reply)}</p></div>` : ""}`,
        actions: `${playlist ? `<a class="btn ghost${picked ? "" : " solo"}" href="${esc(playlist)}" target="_blank" rel="noopener">${icon.music}Playlist</a>` : ""}${picked ? `<button class="btn primary" data-act="start">Start</button>` : ""}`,
      })}`;
    app.querySelector('[data-act="back"]').onclick = () => go("#/");
    app.querySelectorAll('[data-act="start"]').forEach((b) => {
      b.onclick = () => { localStorage.setItem(CHECKIN_KEY, dayKey(new Date())); st.checkin = null; render(); };
    });
    app.querySelectorAll("[data-feel]").forEach((b) => {
      b.onclick = () => {
        st.checkin = b.dataset.feel;
        localStorage.setItem(CHECKIN_KEY, dayKey(new Date()));
        if (b.dataset.feel === "dread") { const a = getActivity(); today(a).dread = (today(a).dread || 0) + 1; saveActivity(a); }
        haptic();
        render();
      };
    });
  }

  // "New part: …" lead-in when a level switches to a new idea partway through.
  const leadHtml = (step) => (step && step.lead ? `<p class="lead-line">${fmt(step.lead)}</p>` : "");

  // "Before you start": the situation, the problem and why it matters, before any rule or code.
  const CONTEXT_PARTS = [["main", "Main idea"], ["situation", "Where we are"], ["problem", "The problem"], ["why", "Why it matters"]];
  function renderIntro(course, level) {
    const st = levelState, c = level.context;
    const blocks = CONTEXT_PARTS.filter(([k]) => c[k]).map(([k, label]) => {
      const parts = sentences(c[k]);
      const body = parts.length >= 2 ? `<ul class="points">${parts.map((x) => `<li>${fmt(x)}</li>`).join("")}</ul>` : `<p>${fmt(c[k])}</p>`;
      return `<div class="ctx-block"><p class="ctx-label">${label}</p>${body}</div>`;
    }).join("");
    app.innerHTML = `
      <div class="topbar">
        <button class="icon-btn" data-act="back" aria-label="Back to course">${icon.back}</button>
        <div class="progress"><div style="width:0%"></div></div>
        <button class="text-btn" data-act="go">Skip</button>
      </div>
      ${stepCard({
        key: "intro-" + level.id, phase: "Before you start", cls: "is-intro",
        main: `<h2 class="step-title">${esc(level.name)}</h2>${blocks}`,
        actions: `<button class="btn primary" data-act="go">Let's go</button>`,
      })}`;
    app.querySelector('[data-act="back"]').onclick = () => go(courseHash(course.id));
    app.querySelectorAll('[data-act="go"]').forEach((b) => { b.onclick = () => { st.intro = false; render(); }; });
    fitLines();
  }

  // Open a level at a given step (used by notes).
  function goLevelAt(course, level, i) {
    levelState = { courseId: course.id, levelId: level.id, i, step: null, states: [], finished: false };
    noteEdit = null;
    go(levelHash(course.id, level.id));
    render();
  }

  function initStep(step) {
    if (step.type === "tap") return { wrong: [], solved: false, revealed: false };
    if (step.type === "sim") return { vals: [], rand: rnd((Date.now() % 100000) + 7) };
    if (step.type === "show") return { shown: 1, page: 0 };
    if (step.type === "ask") {
      const opts = (step.options || []).map((o, idx) =>
        typeof o === "string" ? { text: o, correct: idx === step.answer, idx } : { text: o.text, correct: !!o.correct, idx }
      );
      return { order: shuffle(opts), wrong: [], solved: false, revealed: false };
    }
    return {};
  }

  function nextStep(course, level) {
    noteEdit = null;
    const st = levelState;
    st.states[st.i] = st.step;
    st.i += 1;
    st.step = st.states[st.i] || null;
    if (st.step) st.step.animate = false;
    render();
    window.scrollTo(0, 0);
  }

  function prevStep() {
    const st = levelState;
    if (st.i === 0) return;
    st.states[st.i] = st.step;
    st.i -= 1;
    st.step = st.states[st.i] || null;
    if (st.step) st.step.animate = false;
    render();
    window.scrollTo(0, 0);
  }

  // A grey box of worked-example lines. data-cols = the longest table row of
  // the whole step, so the font is sized once and doesn't jump as lines appear.
  function linesBox(visible, all, newIdx) {
    // Box diagrams (┌ │ └) break if a row wraps, so they're measured and shrunk like tables.
    const diagram = all.some((l) => /^\s*[┌│├└]/.test(l));
    const cols = Math.max(0, ...all.filter((l) => /\S {2,}\S/.test(l) || (diagram && /^\s*[┌│├└]/.test(l))).map((l) => l.length));
    // 3+ columns (regression output etc.) read badly wrapped, so they may shrink further first
    const table = diagram || all.some((l) => (l.match(/\S {2,}(?=\S)/g) || []).length >= 2);
    return `<div class="lines${table ? " table" : ""}" data-cols="${cols}">${visible
      .map((ln, k) => {
        // where the second column starts, so a wrapped row can hang under it
        const m = /^\s*\S.*?\s{2,}(?=\S)/.exec(ln);
        const hang = m && m[0].length <= 16 ? ` style="--hang:${m[0].length}ch"` : "";
        return `<div class="${lineClass(ln)}${k === newIdx ? " new" : ""}"${hang}>${esc(ln) || "&nbsp;"}</div>`;
      })
      .join("")}</div>`;
  }

  // Shrink monospace text so table rows fit the box width: no sideways scrolling.
  // If they still wouldn't fit at 11px, let them wrap instead.
  function fitLines() {
    app.querySelectorAll(".lines[data-cols]").forEach((box) => {
      if (!Number(box.dataset.cols)) return;
      box.classList.remove("wrap");
      let size = 14;
      const set = (v) => box.style.setProperty("--mono-size", v + "px");
      set(size);
      // Tap tables can't wrap (you tap cells in columns), so they may shrink a little further.
      const tap = box.classList.contains("tap-out");
      const min = tap ? 9 : box.classList.contains("table") ? 9.5 : 11.5;
      while (box.scrollWidth > box.clientWidth + 1 && size > min) set((size -= 0.5));
      // Too wide even when small: keep a readable size and wrap each row under its second column.
      if (!tap && box.scrollWidth > box.clientWidth + 1) { set(12.5); box.classList.add("wrap"); }
    });
    bindFigures();
    fitCard();
  }
  // If a long question + explanation won't fit, tighten the card's type in two steps
  // so everything stays on one screen (the card only scrolls as a last resort).
  function fitCard() {
    const card = app.querySelector(".step-card");
    if (!card) return;
    card.classList.remove("dense", "denser");
    const over = () => card.scrollHeight > card.clientHeight + 1;
    if (over()) card.classList.add("dense");
    if (over()) card.classList.add("denser");
    // Very long steps (full exam questions) scroll inside the card; the buttons stay put.
    card.scrollTop = cardMemo.top;
    const fb = card.querySelector(".feedback");
    if (fb && !cardMemo.hadFb && over()) {
      const target = fb.offsetTop + fb.offsetHeight + 18 - card.clientHeight;
      if (target > card.scrollTop) card.scrollTo({ top: target, behavior: "smooth" });
    }
  }
  window.addEventListener("resize", () => fitLines());

  // Watch: worked example, one line at a time.
  // A worked example can have parts: a line of "---" splits it into screens.
  // Still one step, so step numbers (notes, review) never shift.
  function showPages(step) {
    const pages = [[]];
    (step.lines || []).forEach((ln) => (ln.trim() === "---" ? pages.push([]) : pages[pages.length - 1].push(ln)));
    return pages.filter((p) => p.length);
  }

  /* ---------- Figures ----------
   * Any step can have "figure": "<file in courses/figures>" and an optional "caption".
   * Shown above the step's text, scaled to fit; tap it to see it full screen.
   * A file that can't load shows a small "figure missing" note instead. */
  const FIG_DIR = "courses/figures/";
  // Only a plain file name: no folders, so a course can't point outside the figures folder.
  const figName = (f) => String(f || "").split(/[\\/]/).pop().trim();
  const missingFigs = new Set(); // remembered, so re-renders don't flash a broken image
  const missingNote = (name) => `<p class="fig-missing">Figure missing: ${esc(name)}</p>`;
  function figureHtml(step) {
    const name = figName(step.figure);
    if (!name) return "";
    if (missingFigs.has(name)) return missingNote(name);
    const cap = step.caption ? `<figcaption>${fmt(step.caption)}</figcaption>` : "";
    return `<figure class="fig">
        <button class="fig-btn" data-act="figzoom" aria-label="View figure full screen">
          <img src="${FIG_DIR + encodeURIComponent(name)}" alt="${esc(step.caption || "Figure")}" data-name="${esc(name)}">
        </button>${cap}
      </figure>`;
  }
  function bindFigures() {
    app.querySelectorAll(".fig img").forEach((img) => {
      const missing = () => {
        const fig = img.closest(".fig");
        missingFigs.add(img.dataset.name);
        if (fig) fig.outerHTML = missingNote(img.dataset.name);
        fitCard();
      };
      img.addEventListener("error", missing, { once: true });
      img.addEventListener("load", () => fitCard(), { once: true });
    });
    app.querySelectorAll('[data-act="figzoom"]').forEach((b) => {
      b.onclick = () => openFigure(b.querySelector("img"), b.closest(".fig").querySelector("figcaption"));
    });
  }
  // Full-screen view: tap anywhere, the close button or Escape to go back.
  function openFigure(img, cap) {
    const v = document.createElement("div");
    v.className = "fig-viewer";
    v.setAttribute("role", "dialog");
    v.setAttribute("aria-label", "Figure");
    v.innerHTML = `<button class="fig-close" aria-label="Close">×</button>
      <div class="fig-full"><img src="${esc(img.getAttribute("src"))}" alt="${esc(img.alt)}"></div>
      ${cap ? `<p class="fig-full-cap">${cap.innerHTML}</p>` : ""}`;
    const close = () => { v.remove(); document.removeEventListener("keydown", onKey); };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    v.onclick = close;
    document.addEventListener("keydown", onKey);
    document.body.appendChild(v);
    v.querySelector(".fig-close").focus();
  }

  function showBody(step, s) {
    const pages = showPages(step);
    const page = Math.min(s.page || 0, pages.length - 1);
    const lines = pages[page] || [];
    const visible = lines.slice(0, s.shown);
    const allShown = s.shown >= lines.length;
    const lastPage = page >= pages.length - 1;
    const partTag = pages.length > 1 ? `<p class="part-tag">Part ${page + 1} of ${pages.length}</p>` : "";
    return {
      main: `
      ${step.title ? `<h2 class="step-title">${fmt(step.title)}</h2>` : ""}
      ${partTag}
      ${figureHtml(step)}
      ${linesBox(visible, lines, s.animate ? s.shown - 1 : -1)}`,
      actions: !allShown
        ? `<button class="btn ghost" data-act="showall">Show all</button><button class="btn primary" data-act="nextline">Next line</button>`
        : lastPage
          ? `${page > 0 ? `<button class="btn ghost" data-act="prevpart">Back a part</button>` : ""}<button class="btn primary" data-act="continue">Continue</button>`
          : `${page > 0 ? `<button class="btn ghost" data-act="prevpart">Back a part</button>` : ""}<button class="btn primary" data-act="nextpart">Next part</button>`,
    };
  }

  // Remember: one cue card.
  function cueBody(step) {
    return {
      main: `${figureHtml(step)}<div class="cue-inner"><p class="cue-label">See this, do this</p><p class="cue-text">${fmt(step.text)}</p></div>`,
      actions: `<button class="btn primary" data-act="continue">Got it</button>`,
    };
  }

  // Your turn: multiple choice with instant feedback.
  function askBody(step, s) {
    const done = s.solved || s.revealed;
    const opts = s.order
      .map((o, k) => {
        const wrong = s.wrong.includes(o.idx);
        const right = done && o.correct;
        const cls = ["option", wrong ? "wrong" : "", right ? "right" : ""].join(" ");
        const disabled = wrong || done ? "disabled" : "";
        const key = right ? icon.check : wrong ? icon.cross : "ABCDEF"[k];
        return `<button class="${cls}" data-opt="${o.idx}" ${disabled}><span class="opt-key">${key}</span><span class="opt-text">${fmt(o.text)}</span></button>`;
      })
      .join("");
    const hint = !done && s.wrong.length ? `<p class="hint">Not quite. Try another one.</p>` : "";
    return {
      main: `
      ${figureHtml(step)}
      ${step.lines && step.lines.length ? linesBox(step.lines, step.lines, -1) : ""}
      ${questionHtml(step.question)}
      ${step.plot ? plotSvg(step.plot) : ""}
      <div class="options">${opts}</div>
      ${hint}${feedbackHtml(step, s)}`,
      actions: done
        ? `<button class="btn primary" data-act="continue">Continue</button>`
        : `<button class="btn ghost solo" data-act="showme">Show me</button>`,
    };
  }

  // Feedback box shared by "ask" and "tap" steps.
  // Split text into sentences, without breaking on decimals or "e.g." style abbreviations.
  function sentences(text) {
    const out = [];
    String(text || "").split(/(?<=[.?!])\s+(?=["“(A-Z0-9])/).forEach((part) => {
      const prev = out[out.length - 1];
      if (prev && (/\b(e\.g|i\.e|vs|etc|approx|Dr|Mr|Ms|St)\.$/i.test(prev) || /^(Figure|Fig|Table) \d+\.$/i.test(prev))) out[out.length - 1] = prev + " " + part;
      else out.push(part.trim());
    });
    return out.filter(Boolean);
  }

  // Long questions read as point form: the scenario as spaced bullets, the actual question last and bold.
  function questionHtml(q) {
    const parts = sentences(q);
    if (String(q).length < 160 || parts.length < 3) return `<p class="question">${fmt(q)}</p>`;
    const ask = parts.pop();
    return `<ul class="points scenario">${parts.map((x) => `<li>${fmt(x)}</li>`).join("")}</ul>
      <p class="question ask-line">${fmt(ask)}</p>`;
  }

  // Explanations: "From W26 Q10." becomes a small source tag, the rest one point per sentence.
  function reasonHtml(r) {
    if (!r) return "";
    let text = String(r).trim(), src = "";
    const m = /^((?:From|Based on) [^.]*?\.)\s+/.exec(text);
    if (m) { src = m[1].replace(/\.$/, ""); text = text.slice(m[0].length); }
    const parts = sentences(text);
    const body = parts.length >= 2
      ? `<ul class="points">${parts.map((x) => `<li>${fmt(x)}</li>`).join("")}</ul>`
      : `<p>${fmt(text)}</p>`;
    return body + (src ? `<p class="fb-src">${fmt(src)}</p>` : "");
  }

  function feedbackHtml(step, s) {
    if (s.solved)
      return `<div class="feedback"><p class="fb-label">Right</p>${reasonHtml(step.reason)}</div>`;
    if (s.revealed)
      return `<div class="feedback shown"><p class="fb-label">Here's the answer</p>${reasonHtml(step.reason)}</div>`;
    return "";
  }

  // Tap: tap the right value inside a block of output. [[x]] marks a tappable value.
  function tapBody(step, s) {
    const done = s.solved || s.revealed;
    const out = esc(step.output || "").replace(/\[\[(.+?)\]\]/g, (m, t) => {
      const wrong = s.wrong.includes(t);
      const right = done && t === step.answer;
      const cls = ["tok", wrong ? "wrong" : "", right ? "right" : ""].join(" ");
      return `<button class="${cls}" data-tok="${t}" ${wrong || done ? "disabled" : ""}>${t}</button>`;
    });
    const hint = !done && s.wrong.length ? `<p class="hint">Not quite. Try another one.</p>` : "";
    const longest = Math.max(...String(step.output || "").replace(/\[\[|\]\]/g, "").split("\n").map((l) => l.length));
    return {
      main: `
      ${figureHtml(step)}
      ${questionHtml(step.question)}
      <div class="lines tap-out" data-cols="${longest}">${out}</div>
      ${hint}${feedbackHtml(step, s)}`,
      actions: done
        ? `<button class="btn primary" data-act="continue">Continue</button>`
        : `<button class="btn ghost solo" data-act="showme">Show me</button>`,
    };
  }

  // Sim: a shuffle simulator that builds a null distribution 100 shuffles at a time.
  function simBody(step, s) {
    const obs = Number(step.observed), sd = Number(step.sd) || 1;
    const lo = Number(step.min ?? -3 * sd), hi = Number(step.max ?? 3 * sd), nb = 24;
    const right = step.tail === "right";
    const bins = new Array(nb).fill(0);
    s.vals.forEach((v) => {
      const i = Math.floor(((v - lo) / (hi - lo)) * nb);
      if (i >= 0 && i < nb) bins[i]++;
    });
    const mx = Math.max(1, ...bins);
    const ext = s.vals.filter((v) => (right ? v >= obs : v <= obs)).length;
    const bw = (hi - lo) / nb;
    const bars = bins
      .map((c, i) => {
        const mid = lo + (i + 0.5) * bw;
        const pink = right ? mid >= obs : mid <= obs;
        return `<i class="${pink ? "ext" : ""}" style="height:${(c / mx) * 100}%"></i>`;
      })
      .join("");
    const label = step.observedLabel || String(obs);
    const need = Number(step.minShuffles ?? 500);
    return {
      main: `
      ${step.title ? `<h2 class="step-title">${fmt(step.title)}</h2>` : ""}
      ${figureHtml(step)}
      ${step.text ? `<p class="sim-sub">${fmt(step.text)}</p>` : ""}
      <div class="sim">${bars}<b style="left:${((obs - lo) / (hi - lo)) * 100}%"></b></div>
      <p class="sim-count">${s.vals.length} shuffles · ${ext} ${right ? "at or above" : "at or below"} the observed ${esc(label)}${
        s.vals.length ? ` → P ≈ ${(ext / s.vals.length).toFixed(3)}` : ""}</p>`,
      actions: s.vals.length >= need
        ? `<button class="btn ghost" data-act="shuffle">Shuffle more</button><button class="btn primary" data-act="continue">Continue</button>`
        : `<button class="btn primary" data-act="shuffle">Shuffle 100 times</button>`,
    };
  }

  /* Small seeded random numbers, and drawn plots for "ask" steps
     (plot: "qqgood", "qqheavy", "fan", "curve", "strip"). */
  function rnd(seed) {
    let x = seed;
    return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; };
  }
  function nrm(r) {
    let u = 0, v = 0;
    while (!u) u = r();
    while (!v) v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function plotSvg(t) {
    const W = 260, H = 170, P = 26;
    const r = rnd(t.length * 97 + 11 + (t === "fan" ? 41 : 0));
    let pts = [], extra = "", xl = "", yl = "";
    const X = (v) => P + v * (W - P - 10), Y = (v) => H - P - v * (H - P - 10);
    if (t.startsWith("qq")) {
      xl = "theoretical"; yl = "sample";
      for (let i = 0; i < 30; i++) {
        const q = 0.1 + (0.8 * (i + 0.5)) / 30, z = q - 0.5;
        const v = 0.5 + 0.8 * z + (t === "qqheavy" ? 2.2 * z * z * z : 0), n = (r() - 0.5) * 0.04;
        pts.push([q, v + n]);
      }
      extra = `<line x1="${X(0.05)}" y1="${Y(0.5 + 0.8 * -0.45)}" x2="${X(0.95)}" y2="${Y(0.5 + 0.8 * 0.45)}" stroke="var(--accent)" stroke-width="2"/>`;
    } else if (t === "fan" || t === "curve") {
      xl = "x"; yl = "residual";
      for (let i = 0; i < 45; i++) {
        const x = r();
        const sp = t === "fan" ? 0.02 + 0.42 * x * x : 0.08;
        const base = t === "curve" ? 2.2 * (x - 0.5) * (x - 0.5) - 0.18 : 0;
        pts.push([x, 0.5 + base + nrm(r) * sp * (t === "fan" ? 0.9 : 0.5)]);
      }
      extra = `<line x1="${X(0)}" y1="${Y(0.5)}" x2="${X(1)}" y2="${Y(0.5)}" stroke="var(--muted)" stroke-dasharray="4 4"/>`;
    } else if (t === "strip") {
      yl = "response";
      [0.2, 0.5, 0.8].forEach((g, j) => {
        for (let i = 0; i < 14; i++) pts.push([g + (r() - 0.5) * 0.08, 0.5 + nrm(r) * (j === 2 ? 0.2 : 0.06)]);
      });
      extra = ["1", "2", "3"]
        .map((s2, j) => `<text x="${X([0.2, 0.5, 0.8][j])}" y="${H - 8}" font-size="11" text-anchor="middle" fill="var(--muted)">${s2}</text>`)
        .join("");
    }
    pts = pts.map(([x, y]) => [x, Math.min(1, Math.max(0, y))]);
    return `<svg class="plot" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t)} plot">
      <line x1="${P}" y1="${H - P}" x2="${W - 6}" y2="${H - P}" stroke="var(--muted)"/>
      <line x1="${P}" y1="6" x2="${P}" y2="${H - P}" stroke="var(--muted)"/>${extra}
      ${pts.map(([x, y]) => `<circle cx="${X(x).toFixed(1)}" cy="${Y(y).toFixed(1)}" r="3" fill="var(--text)" opacity=".75"/>`).join("")}
      <text x="${W / 2}" y="${H - 12}" font-size="10" fill="var(--muted)" text-anchor="middle">${xl}</text>
      <text x="10" y="${H / 2}" font-size="10" fill="var(--muted)" transform="rotate(-90 10 ${H / 2})" text-anchor="middle">${yl}</text>
    </svg>`;
  }

  function bindStep(course, level, step, s) {
    const on = (act, fn) => {
      const el = app.querySelector(`[data-act="${act}"]`);
      if (el) el.onclick = fn;
    };
    on("continue", () => nextStep(course, level));

    if (step.type === "show") {
      const pageLen = () => (showPages(step)[s.page || 0] || []).length;
      on("nextline", () => { s.shown += 1; s.animate = true; render(); });
      on("showall", () => { s.shown = pageLen(); s.animate = false; render(); });
      on("nextpart", () => { s.page = (s.page || 0) + 1; s.shown = 1; s.animate = false; render(); });
      on("prevpart", () => { s.page = Math.max(0, (s.page || 0) - 1); s.shown = pageLen(); s.animate = false; render(); });
    }
    if (step.type === "tap") {
      app.querySelectorAll("[data-tok]").forEach((b) => {
        b.onclick = () => {
          const t = b.dataset.tok;
          if (s.solved || s.revealed) return;
          if (t === step.answer) { s.solved = true; haptic(); if (!s.wrong.length) clearMiss(); }
          else if (!s.wrong.includes(t)) { s.wrong.push(t); noteMiss(); }
          render();
        };
      });
      on("showme", () => { s.revealed = true; noteMiss(); render(); });
    }
    if (step.type === "sim") {
      on("shuffle", () => {
        const sd = Number(step.sd) || 1;
        for (let i = 0; i < 100; i++) s.vals.push(nrm(s.rand) * sd);
        render();
      });
    }
    if (step.type === "ask") {
      app.querySelectorAll("[data-opt]").forEach((b) => {
        b.onclick = () => {
          const idx = Number(b.dataset.opt);
          const opt = s.order.find((o) => o.idx === idx);
          if (!opt || s.solved || s.revealed) return;
          if (opt.correct) { s.solved = true; haptic(); if (!s.wrong.length) clearMiss(); }
          else if (!s.wrong.includes(idx)) { s.wrong.push(idx); noteMiss(); }
          render();
        };
      });
      on("showme", () => { s.revealed = true; noteMiss(); render(); });
    }
  }

  function renderLevelDone(course, level) {
    const st = levelState;
    const p = getProgress(course.id);
    if (!st.finished) {
      st.finished = true;
      p.done[level.id] = Date.now();
      recordLevelDone();
      haptic();
      const idx = course.levels.findIndex((l) => l.id === level.id);
      const after = course.levels.slice(idx + 1).find((l) => !p.done[l.id]);
      const any = course.levels.find((l) => !p.done[l.id]);
      p.current = (after || any || {}).id || null;
      saveProgress(course.id, p);
      st.milestone = milestoneFor(course, level);
    }
    const idx = course.levels.findIndex((l) => l.id === level.id);
    const next = course.levels[idx + 1];

    app.innerHTML = `
      <div class="topbar">
        <button class="icon-btn" data-act="back" aria-label="Back to course">${icon.back}</button>
        <div class="progress"><div style="width:100%"></div></div>
      </div>
      <div class="done-screen">
        <div class="done-mark">${icon.check}</div>
        <h1>Level done</h1>
        <p>${doneCount(course, p)} of ${course.levels.length} levels done</p>
        ${st.milestone ? `<p class="milestone">${esc(st.milestone)}</p>` : ""}
      </div>
      <div class="actions">
        ${next ? `<button class="btn primary" data-act="next">Next level</button>` : ""}
        <button class="btn ${next ? "ghost" : "primary"}" data-act="course">Back to course</button>
      </div>`;
    app.querySelector('[data-act="back"]').onclick = () => go(courseHash(course.id));
    app.querySelector('[data-act="course"]').onclick = () => go(courseHash(course.id));
    const n = app.querySelector('[data-act="next"]');
    if (n) n.onclick = () => go(levelHash(course.id, next.id));
  }

  /* ---------- Start ---------- */

  applyTheme();
  window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
  app.innerHTML = "";
  loadCourses().then(render);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch((e) => console.warn("SW failed", e));
    });
  }
})();
