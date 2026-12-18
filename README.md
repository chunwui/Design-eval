# Design Eval Loop — UX Critique

A single-file UX critique tool for internal use.

Scores, notes, and screenshots stay in your browser only (IndexedDB,
with localStorage fallback/mirror). No backend, database, or sign-in.

PWA: host `index.html` together with `manifest.webmanifest`, `sw.js`,
`icon-192.png`, and `icon-512.png` over HTTPS, then use the in-app
**Install app** button (or browser menu → Install app / Add to Home
Screen) for an installed, offline-launching copy. The single-file copy
still works in the browser without install.

Firebase Hosting is the chosen host: `firebase.json` + `.firebaserc`
(placeholder project id, no credentials) are in this repo. Deploy and
optional sync setup: see [FIREBASE.md](FIREBASE.md).
