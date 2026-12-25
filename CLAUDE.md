# Orbit Star Lab: notes for Claude sessions

Read the Code and Build and test sections of README.md first.

- Edit files in `src/`, never `dist/` and never the published page's HTML. The published page is a build result, so a change made there is lost at the next build.
- After a change: `npm test`, then `npm run build`, then publish every file in `dist/` to the existing artifact, and leave its other files (such as `kmooc.json`) in place. Commit the source.
- Find the feature folder first. Every feature has the same shape: `ui/`, `service/`, `prompts.js`, `repository.js`.
- Calls go one way: `ui` → `service` → `repository` → `platform`. `tests/core/layers.test.js` fails when a file breaks this.
- Use the shared parts in `src/design-system/components/` and the names in `tokens.css`. Do not write new color or font-size values in a feature.
- State lives in `store` (saved data) and `ui` (what is open) in `src/core/store.js`. Change it, then call `notify()`. React draws the screens again.
- Services reach the office scene only through `src/core/scene.js`.
- Document paths, ids and field names under `data/users/<id>/arcana/` are shared with scheduled jobs outside the page. Do not change them.
- Comments that start with "우기 지시" record what Woogi asked for and when. Keep them, and keep the behaviour they describe.
- When a change to a screen is intended, run `npm test -- -u` and read the difference in `tests/app/expected/` before committing.
- This repository is public. Never commit lecture material, mail addresses, keys or saved data, and use made-up data in tests.
- Add a line to the Changelog in README.md for each version, and raise `version` in `package.json`.
