# Eval Loop — UX Critique

Linus's single-file UX critique tool. Open `index.html`. Scores, notes, and screenshots stay in the browser's `localStorage` only. There is no backend, database, or sign-in.

## Republish

This is a static site. `index.html` is the app and must stay byte-identical to the source file.

In Grok Build, open this repo with a cloud agent and ask it to deploy the repo as an app. When the Publish tray appears, choose the name `design-eval` and set visibility to **Team** (or invite-only if Team is not offered). Do not make it public. Publishing runs Grok Build's checks; nothing goes live until someone clicks Publish.
