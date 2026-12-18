# Study

A small personal lesson app, one idea at a time. It installs to your phone's home screen and works offline.

Every level has the same flow:

1. **Watch**: a worked example, one line at a time.
2. **Remember**: one "see this, do this" cue card.
3. **Your turn**: a new problem in small multiple-choice steps, with instant feedback.

Live app: https://tamiadunola.github.io/personal-pwa/

## Product decisions

Built for one user with one problem: putting off hard courses. Each choice trades something away on purpose.

**Learning design**
- **Worked example before the rule** (Watch → Remember → Your turn). Built for bottom-up learners: the rule makes sense once you've seen it work. *Trade-off:* slower to write than flashcards.
- **Context before content.** Every level opens with "Before you start": the main idea in one sentence, where we are, the problem, why it matters. Mid-level switches get a "New part:" line, and terms are defined where they first appear. A rule with no situation doesn't stick. *Trade-off:* one extra tap per level.
- **Long worked examples split into parts, not crammed.** A `---` line in a worked example makes a new screen; it stays one step, so notes and review (keyed by step number) never shift. *Trade-off:* a few more taps.
- **One decision per step, multiple choice, instant feedback.** Wrong options are real mistakes, so errors teach. *Trade-off:* no typed answers; less recall practice, much less friction.
- **No timers, skip anything, one idea per screen.** Pressure and dense screens raise dread. *Trade-off:* more taps, no exam-speed practice.
- **Long questions and explanations shown as point form**, one sentence per bullet, the actual question set apart in bold. Walls of exam text are hard to parse; done in the app, so course files keep the exact exam wording. *Trade-off:* sentence splitting is automatic, so the odd split can look off.
- **Each step is one card that fits the screen, with buttons pinned at the bottom.** No scrolling to find Continue; wide tables shrink or wrap instead of scrolling sideways, and long steps tighten their text. Full exam-length questions scroll inside the card, keeping your place when you answer. *Trade-off:* very wide tables get small text; exam wording beats one-screen fit.

**Motivation, from procrastination research**
- **Treated as an emotion problem, not a time problem.** "Just one level · about 3 min", a once-a-day feeling check-in with a kind reply, and an if-then plan ("When I finish dinner, I'll do one level").
- **Forgiving streaks.** One automatic freeze a week; a broken streak reads "Fresh start", not 0. A week-view row was removed because empty days read as guilt. *Trade-off:* less streak pressure than most apps.
- **Progress as "4 of 24", never a percentage bar.** Counts feel reachable; 17% feels far.
- **Review only what you missed**, 5 at a time, with the earlier steps for context. *Trade-off:* simpler than full spaced repetition.
- **Left out on purpose:** body doubling (weak evidence) and push reminders (need a server, and can't tell if you already studied).

**Platform and data**
- **PWA on GitHub Pages, not a native app.** Free, installs from Safari, updates instantly. *Trade-off:* iOS limits, like no scheduled notifications.
- **No accounts; everything stays on the phone.** Private, zero setup, works offline. *Trade-off:* no sync across devices.
- **Vanilla JS, no framework or build step.** Easy for me or an AI to read and change. *Trade-off:* hand-written rendering.

**Content**
- **Courses are JSON files, separate from the code.** Any AI chat can write one using the in-app prompt for that course type; a built-in checker explains errors in plain words.
- **Figures are files referenced by name, not embedded in the course.** Any step can add `"figure"` (a PNG or SVG in `courses/figures`) and a `"caption"`; it's scaled to fit the card, tap for full screen, and a missing file shows a small note instead of breaking the step. Keeps course JSON small and lets an AI write a course before the images exist. *Trade-off:* images are added by hand, so a name typo shows as "missing".
- **Box diagrams (UML, wireframes) shrink instead of wrapping.** A wrapped row breaks the drawing, so smaller text is the lesser evil. *Trade-off:* wide boxes get small text on phones.
- **A course can open each level with a "Before you start" step instead of the built-in screen.** AI-written courses often do this, so the checker accepts either. *Trade-off:* two styles of intro across courses.
- **Progress is saved by level id, not position**, so courses can be edited or extended without losing progress.
- **Adding steps to the start of a level moves your notes along with them.** Notes and review are saved by step number, so a one-time fix-up shifts them (done for STATS levels 7–17's new "The plan for this level" step). *Trade-off:* each such content change needs a small fix-up entry in the code.

---

## Adding a new course

1. Make a new file in the `courses` folder, for example `courses/math-1600.json`, in the format below.
2. Add its file name to the **end** of the list in `courses/index.json` (the app shows the newest course at the top of the home screen):

   ```json
   {
     "courses": [
       "cs1020b.json",
       "math-1600.json"
     ]
   }
   ```

3. Commit and push. GitHub Pages updates in a minute or two. Open the app while online once and the new course is saved for offline use.

You never need to touch `app.js`, `index.html` or `sw.js` to add a course.

### Updating a course without losing progress

Progress is saved on your phone per course, by **level `id`**. So:

- Never change an existing level's `id`, and never change the course's `id`.
- Add new levels at the **end** of the `levels` list.
- You can fix typos, reword steps, or change topics freely.

---

## Course file format

```json
{
  "id": "math-1600",
  "title": "MATH 1600",
  "description": "Linear algebra.",
  "levels": [
    {
      "id": "m1600-01",
      "topic": "Vectors",
      "name": "Adding vectors",
      "description": "Add two vectors one entry at a time.",
      "context": {
        "situation": "Two arrows on a graph each describe a move. You do one move, then the other.",
        "problem": "Where do you end up? That's the sum of the two vectors.",
        "why": "Adding vectors is the first step of almost every linear algebra question."
      },
      "steps": [
        {
          "type": "show",
          "title": "Add [1, 2] + [3, 5]",
          "lines": [
            "[1, 2] + [3, 5]",
            "first:  1 + 3 = 4",
            "second: 2 + 5 = 7",
            "= [4, 7]"
          ]
        },
        {
          "type": "cue",
          "text": "See two vectors added? Add the matching entries."
        },
        {
          "type": "ask",
          "lines": ["[2, 0] + [1, 4]"],
          "question": "What is the first entry?",
          "options": [
            { "text": "3", "correct": true },
            { "text": "2" },
            { "text": "6" }
          ],
          "reason": "Add the first entries: 2 + 1 = 3."
        }
      ]
    }
  ]
}
```

### Fields

**Course**

| Field | What it is |
|---|---|
| `id` | Short unique id for the course. Never change it once you've started. |
| `title` | Name shown on the home screen. |
| `description` | Optional one line. |
| `levels` | List of levels, in order. |

**Level**

| Field | What it is |
|---|---|
| `id` | Unique id within the course, e.g. `m1600-01`. Never change it. |
| `topic` | Topic group name. Levels with the same topic are listed together. |
| `name` | Short level name. |
| `description` | One line about what the level teaches. |
| `context` | **Before you start** screen, shown before step 1: `{ "main": "…", "situation": "…", "problem": "…", "why": "…" }` in plain English. `main` (optional) is the level's one-sentence main idea, shown first. It isn't a step, so adding it never shifts step numbers. |
| `steps` | List of steps (below). |

**Steps** (there are three kinds)

| `type` | Fields | Shows as |
|---|---|---|
| `show` | `title`, `lines` (list of strings) | **Watch.** A worked example in a grey monospace box, one line per tap. |
| `cue` | `text` (one sentence) | **Remember.** The pink "see this, do this" card. |
| `ask` | `question`, `options`, `reason`, optional `lines` | **Your turn.** Multiple choice. `options` is 2 to 6 items like `{ "text": "...", "correct": true }`; exactly one is correct. The app shuffles them. `reason` is shown after the right answer. Optional `lines` shows the problem in a grey box above the question. |

### Optional extra step types

These are used in STATS 2244. You don't need them for a normal course.

| `type` | Fields | Shows as |
|---|---|---|
| `tap` | `question`, `output`, `answer`, `reason` | **Your turn.** A block of output (like R output) where you tap the right value. In `output`, wrap each tappable value in double square brackets, e.g. `[[0.1852]]`, and use `\n` for new lines. `answer` must exactly match one bracketed value. |
| `sim` | `title`, `text`, `observed`, `observedLabel`, `sd`, `min`, `max`, `tail` (`"left"` or `"right"`), `minShuffles` | **Try it.** A shuffle simulator: each tap adds 100 shuffles to a null distribution and shows the P-value so far. Continue appears after `minShuffles`. |
| `ask` + `plot` | add `"plot": "qqgood"`, `"qqheavy"`, `"fan"`, `"curve"` or `"strip"` to an `ask` step | Draws that plot (good QQ plot, heavy-tailed QQ plot, fan-shaped residuals, curved residuals, or a stripchart with one extra-spread group) under the question. |

Any step can also have `"lead": "New part: …"`, a highlighted line at the top of the card for when a level switches to a new idea partway through.

### Figures

Any step (`show`, `cue`, `ask`, `tap` or `sim`) can show an image above its text:

```json
{ "type": "ask", "figure": "stats2244-06-tiredness.png", "caption": "Figure 1. Tiredness by workout type",
  "question": "…", "options": [ … ], "reason": "…" }
```

| Field | What it is |
|---|---|
| `figure` | A file name in `courses/figures/` (PNG or SVG). Just the name, no folder. |
| `caption` | Optional one short line under the image. |

- Save the image in `courses/figures/` with exactly that name. Simple lowercase names with no spaces work best, e.g. `cs2212-11-class-box.svg`.
- The image is scaled to fit the card on a white background (so it reads in dark mode too). Tap it to see it full screen; tap again or press Esc to close.
- If the file isn't there, the step shows a small "Figure missing: name" note and works as normal.
- Figures used by any course are saved for offline use when the app installs or updates.

### Text tips

- In a `show` step, a line that is just `---` splits the worked example into parts (Part 1 of 2, …) with a **Next part** button. It's still one step.
- Label multi-step working `Step 1:`, `Step 2:` … and define each term the first time it appears (`SE = standard error = …`).

- Wrap code or math in backticks to show it in monospace inside a question, option or reason: `` "`x = 3`" ``.
- In `lines`, each string is its own line. Spaces are kept, so you can line things up. A line with runs of 2+ spaces is treated as a table row: it never wraps (the box scrolls sideways instead), so columns stay aligned. Plain sentences wrap normally.
- Keep text short. One idea per step.

### Checking a file

If a course doesn't show up, the JSON probably has a typo (often a missing or extra comma). Paste it into https://jsonlint.com to find the line.

---

## Easiest way: the in-app helper

On the home screen, tap **Make a new course**. Pick the kind of course (math & proofs, statistics & data, coding, concepts & theory, or formulas & calculations), type the course name and tap **Copy prompt**. Paste it into any AI chat with your notes, slides or past tests. Then paste the file it gives you back into **Check the file**: it tells you in plain words if anything needs fixing, and **Preview it** lets you try the course before adding it.

## Prompt for generating a course with another AI chat (manual version)

Copy this into a new chat, fill in the top two lines, and attach your notes or slides:

```text
Course: <COURSE CODE AND NAME>
Topics to cover: <LIST, OR "based on the attached notes">

Make a course file for my study app as one JSON code block, in exactly this format:

{
  "id": "<short-lowercase-id>",
  "title": "<Course title>",
  "description": "<one line>",
  "levels": [
    {
      "id": "<course-id>-01",
      "topic": "<topic group>",
      "name": "<short name>",
      "description": "<one line>",
      "context": { "situation": "<where we are, plain English>", "problem": "<what we're working out>", "why": "<why it matters>" },
      "steps": [
        { "type": "show", "title": "<worked example title>", "lines": ["<line 1>", "<line 2>", "..."] },
        { "type": "cue", "text": "<one-sentence 'see this, do this' rule>" },
        { "type": "ask", "lines": ["<the new problem>"], "question": "<small step question>",
          "options": [ { "text": "<right>", "correct": true }, { "text": "<wrong>" }, { "text": "<wrong>" } ],
          "reason": "<one short sentence why>" }
      ]
    }
  ]
}

Rules:
- Every level starts with "context": the situation, the problem and why it matters, before any rule, code or numbers.
- Every level is: one "show" step, then one "cue" step, then 3 to 6 "ask" steps.
- When a level switches to a new idea partway, add "lead": "New part: <what>" to that step.
- Define every term the first time it appears. Label working Step 1, Step 2, … and write out all of it. Split a long worked example into parts with a "---" line instead of cramming it.
- Concrete wording: say what you'd actually see or do.
- The "show" step is a fully worked example, one small move per line. Draw out every step. No skipped algebra.
- The "cue" is one sentence: "See X? Do Y."
- The "ask" steps walk through a NEW problem of the same kind, one small decision per step.
- Each "ask" has 2 to 6 options, exactly one with "correct": true. Wrong options should be common mistakes.
- "reason" is one short sentence.
- Short text everywhere. One idea per level. Worked example before any rule.
- Level ids are "<course-id>-01", "<course-id>-02", ... and must be unique.
- Put code or math inside questions/options/reasons in `backticks`.
- Optional figures: any step can add "figure": "<file name>.png" (or .svg) and "caption": "<one short line>" to show an image above its text. Images live in the app's courses/figures folder, so use simple lowercase names like "<course-id>-03-boxplot.png". Only add one when the step really needs an image, and after the JSON list every figure file name with what image to save under it.
- Output valid JSON only, no comments.
```

---

## Streaks, time and the weekly recap

All of this is saved on your phone only.

- **Streak:** a day counts when you finish at least one level. Your best streak is kept.
- **Time:** counts while the app is open, on screen, and you've tapped in the last 2 minutes. Background time and idle time don't count.
- **Weekly recap:** weeks run Monday to Sunday. On Sunday the home screen shows "Your week". If you didn't open the app on Sunday, "Last week" waits for you until you tap Thanks.
- **Your name** for the greeting is set on the Appearance screen (gear icon).

## Other features

- **Streak freeze:** one missed day per week (Monday to Sunday) is covered automatically, as long as you studied the day before it. It works quietly in the background.
- **Quick review:** questions you got wrong or tapped "Show me" on are saved. The home screen offers them back 5 at a time, with the level's Remember card and the earlier steps of the problem. Getting one right on the first try clears it.
- **Notes:** tap "+ Note" on any step. All notes for a course are under "Your notes" on the course page, and tapping one jumps back to that step.
- **Remember cards:** every "see this, do this" rule for a course, on one page.
- **Milestones:** a small message on the Level done screen for firsts, finished topics, finished courses, streaks and level counts.
- **Appearance:** colour, light/dark, your name, each course's cover shade and letter, and the app icon (photo or minimal).

## Built around procrastination research

- **Just one level:** the home screen offers one level with a time estimate, to make starting feel small.
- **Feeling check-in:** one tap before the first level of the day (Ready / Meh / Dreading it) with a kind reply. Turn it off in Appearance.
- **Fresh start:** a missed streak shows "Fresh start" instead of 0, and the weekly recap notices days you started while dreading it.
- **If-then plan:** "When ___, I'll ___", shown on the home screen.
- **Study playlist:** a music link that shows up when you start studying.

## How it works (for future you)

| File | Purpose |
|---|---|
| `index.html` | The single page. |
| `app.js` | Screens, routing, progress saving. |
| `styles.css` | Look and feel, light and dark mode. |
| `sw.js` | Service worker: caches everything so the app works offline. |
| `manifest.webmanifest` | Tells the phone the app's name, icon and colours so it can be installed. |
| `courses/` | Course content. |
| `fonts/`, `icons/` | Self-hosted Outfit and Inter fonts (so they work offline), and app icons. |

Progress is stored in the browser's `localStorage` under `study.progress.v1.<course id>`. Deleting the app from your home screen (or clearing Safari/Chrome website data) clears it.

To run locally: `python3 -m http.server` in this folder, then open http://localhost:8000.
