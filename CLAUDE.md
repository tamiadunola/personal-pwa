# Notes for Claude

- Whenever a change affects UX or product behaviour, update the **Product decisions** section in `README.md`. Keep it short: decision → why → trade-off, one line each, no rambling. Keep it current so the reasoning behind the app stays documented.
- The app is vanilla JS with no build step. Test changes in a phone-sized browser (light and dark) before pushing.
- Never change existing level ids or course ids: progress is keyed by them.
