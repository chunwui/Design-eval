# Firebase sync setup (optional)

Design Eval works fully offline without Firebase: data lives in
IndexedDB in your browser. Add Firebase only if you want the same
evaluations on another device. No config or credentials are bundled
in this repo — you paste your own config into the app, where it is
stored only in that browser.

Decided setup: **Google sign-in + Firestore + Storage + offline
persistence + private per-user rules.**

## 1. Create the Firebase project

1. Go to <https://console.firebase.google.com> → **Add project**
   (e.g. `design-eval`). Google Analytics is optional.
2. **Build → Authentication → Get started → Sign-in method →
   Google → Enable**, pick a support email, save.
3. **Build → Firestore Database → Create database** → production
   mode → choose a region near you (e.g. `asia-southeast1`).
4. **Build → Storage → Get started** → production mode → same region.
5. **Project settings (gear) → General → Your apps → Web (`</>`)** →
   register app `design-eval` and tick **Also set up Firebase
   Hosting**. Copy the `firebaseConfig` object shown.

## 2. Deploy on Firebase Hosting

Hosting serves the PWA shell together — `index.html`,
`manifest.webmanifest`, `sw.js`, `icon-192.png`, `icon-512.png` —
so install and offline launch work. `firebase.json` in this repo
already sets the public folder, SPA fallback to `index.html`,
no-cache headers for `index.html` / `sw.js` / manifest (so updates
land), and ignores tests and Markdown docs. No credentials are in
the repo: `.firebaserc` holds a placeholder project id.

1. Install the CLI once: `npm install -g firebase-tools`
2. `firebase login` (opens your browser; sign in as the project
   owner). This is the only credential step and it stays on your
   machine.
3. Set your project: `firebase use --add` and pick the project
   (writes the real id into `.firebaserc`), or edit
   `design-eval` in `.firebaserc` by hand.
4. Preview locally: `firebase emulators:start --only hosting`
   then open the printed `http://localhost:5000` URL.
5. Deploy: `firebase deploy --only hosting`
6. Open the printed `https://<project>.web.app` URL. That domain is
   automatically an authorized domain for Google sign-in; add any
   custom domain under Authentication → Settings → Authorized
   domains (step 4 below).

The hosted copy is a public static page: anyone with the URL can
open the app, but their data stays in their own browser, and sync
data is protected by the private rules below. Keep the passcode on.

## 3. Private per-user rules

Firestore → **Rules**, replace with:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

Storage → **Rules**, replace with:

```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /users/{uid}/{allPaths=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

Publish both. Only the signed-in owner can read/write their own
`users/{uid}/…` data; everyone else is denied.

## 4. Authorized domains

Authentication → **Settings → Authorized domains** → add the domain
where you open Design Eval (the published URL's domain, plus
`localhost` for local testing). Google sign-in popups are blocked on
domains not listed here.

## 5. Connect the app

1. Open Design Eval → Home → **Sync → Configure Firebase**.
2. Paste the `firebaseConfig` (JSON or the console object literal).
   Required fields: `apiKey`, `authDomain`, `projectId`
   (`storageBucket` needed for Storage uploads).
3. **Sign in with Google**, then **Sync now**.

What syncs: evaluations JSON to Firestore
`users/{uid}/designEval/state`. Changes made offline queue locally
and sync when you are back online and signed in. Screenshot/document
upload helper targets private Storage path
`users/{uid}/design-eval/…`.

Notes:

- The Firebase web `apiKey` identifies the project; it is not a
  secret. Security comes from the rules above + Google sign-in.
- Removing the config in the app returns to offline-only; local data
  is untouched. Deleting cloud data: delete the
  `users/{uid}` documents/objects in the Firebase console.
- Firestore offline persistence is enabled in the app, so the cloud
  copy also caches on-device; IndexedDB remains the local source of
  truth until sync runs.
