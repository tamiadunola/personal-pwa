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

  /* ---------- Theme ---------- */

  function applyTheme() {
    const root = document.documentElement;
    const t = localStorage.getItem(THEME_KEY) || "auto";
    if (t === "auto") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", t);
    const a = localStorage.getItem(ACCENT_KEY) || "pink";
    if (a === "pink") root.removeAttribute("data-accent");
    else root.setAttribute("data-accent", a);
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
    if (parts[0] === "c" && parts[1]) return { course: parts[1], level: parts[2] || null };
    return {};
  }
  const go = (hash) => { location.hash = hash; };
  const courseHash = (cid) => "#/c/" + encodeURIComponent(cid);
  const levelHash = (cid, lid) => courseHash(cid) + "/" + encodeURIComponent(lid);

  function render() {
    const r = route();
    if (r.settings) return renderSettings();
    if (!r.course) return renderHome();
    const course = findCourse(r.course);
    if (!course) return renderHome();
    if (!r.level) return renderCourse(course);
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

  function streakInfo(a) {
    const studied = (d) => (a.days[dayKey(d)] || {}).levels > 0;
    const now = new Date();
    const doneToday = studied(now);
    let d = doneToday ? now : addDays(now, -1), n = 0;
    while (studied(d)) { n++; d = addDays(d, -1); }
    return { current: n, doneToday, best: Math.max(a.best || 0, n) };
  }

  function weekStats(a, start) {
    let secs = 0, levels = 0, days = 0;
    for (let i = 0; i < 7; i++) {
      const r = a.days[dayKey(addDays(start, i))];
      if (!r) continue;
      secs += r.secs || 0;
      levels += r.levels || 0;
      if ((r.levels || 0) > 0 || (r.secs || 0) >= 120) days++;
    }
    return { mins: Math.round(secs / 60), levels, days };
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

    // Stats row: label + value, quiet.
    const stats = `
      <div class="stats">
        <div class="stat"><p class="stat-value">${streak.current}</p><p class="stat-label">day streak</p></div>
        <div class="stat"><p class="stat-value">${fmtMins(week.mins)}</p><p class="stat-label">this week</p></div>
        <div class="stat"><p class="stat-value">${week.levels}</p><p class="stat-label">levels this week</p></div>
      </div>
      <p class="streak-note">${
        streak.doneToday
          ? "Today counts. Nice."
          : streak.current
            ? "Finish one level today to keep your streak."
            : "Finish one level today to start a streak."
      }${streak.best > 1 ? ` Best: ${streak.best} days.` : ""}</p>`;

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
          <span class="continue-label">${next.resume ? "Pick up where you left off" : "Up next"}</span>
          <span class="continue-name">${esc(next.level.name)}</span>
          <span class="continue-meta">${esc(next.course.title)} · level ${next.n} of ${next.course.levels.length}</span>
          <span class="continue-arrow">${icon.arrow}</span>
        </button>`;
    } else if (courses.length) {
      nextHtml = `<p class="all-done">Every level is done. Replay anything below.</p>`;
    }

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
          return `<a class="cover v${[1, 3, 2, 0][i % 4]}" href="${courseHash(c.id)}">
            <span class="cover-mark" aria-hidden="true">${esc(c.title.trim().charAt(0))}</span>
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
      ${stats}
      ${recapHtml}
      ${nextHtml}
      <h3 class="section-label">Your courses</h3>
      <div class="covers">${list}</div>`;

    app.querySelector('[data-act="settings"]').onclick = () => go("#/settings");
    const c = app.querySelector('[data-act="continue"]');
    if (c) c.onclick = () => go(levelHash(next.course.id, next.level.id));
    const ok = app.querySelector('[data-act="recap-ok"]');
    if (ok) ok.onclick = () => { localStorage.setItem(RECAP_KEY, recap.key); renderHome(); };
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
      <h3 class="setting-label">Colour</h3>
      <div class="swatches">${swatches}</div>
      <h3 class="setting-label">Mode</h3>
      <div class="segs">${modes}</div>
      <p class="setting-note">Auto follows your phone's light or dark setting.</p>`;

    app.querySelector('[data-act="home"]').onclick = () => go("#/");
    app.querySelector('[data-act="name"]').oninput = (e) => localStorage.setItem(NAME_KEY, e.target.value);
    app.querySelectorAll("[data-accent]").forEach((b) => {
      b.onclick = () => { localStorage.setItem(ACCENT_KEY, b.dataset.accent); applyTheme(); renderSettings(); };
    });
    app.querySelectorAll("[data-mode]").forEach((b) => {
      b.onclick = () => { localStorage.setItem(THEME_KEY, b.dataset.mode); applyTheme(); renderSettings(); };
    });
  }

  /* ---------- Course ---------- */

  function renderCourse(course) {
    levelState = null;
    const p = getProgress(course.id);
    const cur = currentLevelId(course, p);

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
      ${topics}
      <div class="course-foot"><button class="text-btn" data-act="reset">Reset progress</button></div>`;

    app.querySelector('[data-act="home"]').onclick = () => go("#/");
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

  /* ---------- Level ---------- */

  const PHASE = { show: "Watch", cue: "Remember", ask: "Your turn", tap: "Your turn", sim: "Try it" };

  function renderLevel(course, level) {
    if (!levelState || levelState.courseId !== course.id || levelState.levelId !== level.id) {
      levelState = { courseId: course.id, levelId: level.id, i: 0, step: null, states: [], finished: false };
      const p = getProgress(course.id);
      p.current = level.id;
      localStorage.setItem(LAST_KEY, JSON.stringify({ course: course.id, level: level.id }));
      saveProgress(course.id, p);
    }
    const st = levelState;
    if (st.finished || st.i >= level.steps.length) return renderLevelDone(course, level);

    const step = level.steps[st.i];
    if (!st.step) st.step = initStep(step);

    const pct = Math.round((st.i / level.steps.length) * 100);
    const top = `
      <div class="topbar">
        <button class="icon-btn" data-act="back" aria-label="Back to course">${icon.back}</button>
        <div class="progress" role="progressbar" aria-valuenow="${st.i}" aria-valuemax="${level.steps.length}"><div style="width:${pct}%"></div></div>
        <button class="text-btn" data-act="skip">Skip</button>
      </div>
      <p class="phase">${PHASE[step.type]}</p>`;

    let body = "";
    if (step.type === "show") body = showBody(step, st.step);
    else if (step.type === "cue") body = cueBody(step);
    else if (step.type === "tap") body = tapBody(step, st.step);
    else if (step.type === "sim") body = simBody(step, st.step);
    else body = askBody(step, st.step);

    // Previous step: lets you look back at earlier parts of a problem.
    // Each step keeps its state, so answered questions still show their answer.
    const prev = st.i > 0 ? `<button class="btn ghost prev-step" data-act="prev">← Previous step</button>` : "";
    app.innerHTML = top + `<div class="stage">${body}${prev}</div>`;

    app.querySelector('[data-act="back"]').onclick = () => go(courseHash(course.id));
    app.querySelector('[data-act="skip"]').onclick = () => nextStep(course, level);
    const pb = app.querySelector('[data-act="prev"]');
    if (pb) pb.onclick = () => prevStep();
    bindStep(course, level, step, st.step);
  }

  function initStep(step) {
    if (step.type === "tap") return { wrong: [], solved: false, revealed: false };
    if (step.type === "sim") return { vals: [], rand: rnd((Date.now() % 100000) + 7) };
    if (step.type === "show") return { shown: 1 };
    if (step.type === "ask") {
      const opts = (step.options || []).map((o, idx) =>
        typeof o === "string" ? { text: o, correct: idx === step.answer, idx } : { text: o.text, correct: !!o.correct, idx }
      );
      return { order: shuffle(opts), wrong: [], solved: false, revealed: false };
    }
    return {};
  }

  function nextStep(course, level) {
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

  // Watch: worked example, one line at a time.
  function showBody(step, s) {
    const lines = step.lines || [];
    const visible = lines.slice(0, s.shown);
    const allShown = s.shown >= lines.length;
    return `
      ${step.title ? `<h2 class="step-title">${fmt(step.title)}</h2>` : ""}
      <div class="lines">${visible
        .map((ln, k) => `<div class="${lineClass(ln)}${k === s.shown - 1 && s.animate ? " new" : ""}">${esc(ln) || "&nbsp;"}</div>`)
        .join("")}</div>
      <div class="actions">
        ${allShown
          ? `<button class="btn primary" data-act="continue">Continue</button>`
          : `<button class="btn primary" data-act="nextline">Next line</button>
             <button class="btn ghost" data-act="showall">Show all</button>`}
      </div>`;
  }

  // Remember: one cue card.
  function cueBody(step) {
    return `
      <div class="cue"><p class="cue-label">See this, do this</p><p>${fmt(step.text)}</p></div>
      <div class="actions"><button class="btn primary" data-act="continue">Got it</button></div>`;
  }

  // Your turn: multiple choice with instant feedback.
  function askBody(step, s) {
    const done = s.solved || s.revealed;
    const opts = s.order
      .map((o) => {
        const wrong = s.wrong.includes(o.idx);
        const right = done && o.correct;
        const cls = ["option", wrong ? "wrong" : "", right ? "right" : ""].join(" ");
        const disabled = wrong || done ? "disabled" : "";
        return `<button class="${cls}" data-opt="${o.idx}" ${disabled}>${fmt(o.text)}</button>`;
      })
      .join("");

    let feedback = "";
    if (s.solved)
      feedback = `<div class="feedback"><p class="fb-label">Right</p>${step.reason ? `<p>${fmt(step.reason)}</p>` : ""}</div>`;
    else if (s.revealed)
      feedback = `<div class="feedback shown"><p class="fb-label">Here's the answer</p>${step.reason ? `<p>${fmt(step.reason)}</p>` : ""}</div>`;

    const hint = !done && s.wrong.length ? `<p class="hint">Not quite. Try another one.</p>` : "";

    return `
      ${step.lines && step.lines.length ? `<div class="lines">${step.lines.map((ln) => `<div class="${lineClass(ln)}">${esc(ln) || "&nbsp;"}</div>`).join("")}</div>` : ""}
      <p class="question">${fmt(step.question)}</p>
      ${step.plot ? plotSvg(step.plot) : ""}
      <div class="options">${opts}</div>
      ${hint}${feedback}
      <div class="actions">
        ${done
          ? `<button class="btn primary" data-act="continue">Continue</button>`
          : `<button class="btn ghost" data-act="showme">Show me</button>`}
      </div>`;
  }

  // Feedback box shared by "ask" and "tap" steps.
  function feedbackHtml(step, s) {
    if (s.solved)
      return `<div class="feedback"><p class="fb-label">Right</p>${step.reason ? `<p>${fmt(step.reason)}</p>` : ""}</div>`;
    if (s.revealed)
      return `<div class="feedback shown"><p class="fb-label">Here's the answer</p>${step.reason ? `<p>${fmt(step.reason)}</p>` : ""}</div>`;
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
    return `
      <p class="question">${fmt(step.question)}</p>
      <div class="lines tap-out">${out}</div>
      ${hint}${feedbackHtml(step, s)}
      <div class="actions">
        ${done
          ? `<button class="btn primary" data-act="continue">Continue</button>`
          : `<button class="btn ghost" data-act="showme">Show me</button>`}
      </div>`;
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
    return `
      ${step.title ? `<h2 class="step-title">${fmt(step.title)}</h2>` : ""}
      ${step.text ? `<p class="sim-sub">${fmt(step.text)}</p>` : ""}
      <div class="sim">${bars}<b style="left:${((obs - lo) / (hi - lo)) * 100}%"></b></div>
      <p class="sim-count">${s.vals.length} shuffles · ${ext} ${right ? "at or above" : "at or below"} the observed ${esc(label)}${
        s.vals.length ? ` → P ≈ ${(ext / s.vals.length).toFixed(3)}` : ""}</p>
      <div class="actions">
        <button class="btn ${s.vals.length >= need ? "secondary" : "primary"}" data-act="shuffle">Shuffle 100 times</button>
        ${s.vals.length >= need ? `<button class="btn primary" data-act="continue">Continue</button>` : ""}
      </div>`;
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
      on("nextline", () => { s.shown += 1; s.animate = true; render(); });
      on("showall", () => { s.shown = (step.lines || []).length; s.animate = false; render(); });
    }
    if (step.type === "tap") {
      app.querySelectorAll("[data-tok]").forEach((b) => {
        b.onclick = () => {
          const t = b.dataset.tok;
          if (s.solved || s.revealed) return;
          if (t === step.answer) s.solved = true;
          else if (!s.wrong.includes(t)) s.wrong.push(t);
          render();
        };
      });
      on("showme", () => { s.revealed = true; render(); });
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
          if (opt.correct) s.solved = true;
          else if (!s.wrong.includes(idx)) s.wrong.push(idx);
          render();
        };
      });
      on("showme", () => { s.revealed = true; render(); });
    }
  }

  function renderLevelDone(course, level) {
    const st = levelState;
    const p = getProgress(course.id);
    if (!st.finished) {
      st.finished = true;
      p.done[level.id] = Date.now();
      recordLevelDone();
      const idx = course.levels.findIndex((l) => l.id === level.id);
      const after = course.levels.slice(idx + 1).find((l) => !p.done[l.id]);
      const any = course.levels.find((l) => !p.done[l.id]);
      p.current = (after || any || {}).id || null;
      saveProgress(course.id, p);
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
