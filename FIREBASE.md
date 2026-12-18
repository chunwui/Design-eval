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
   register app `design-eval` (no Hosting needed). Copy the
   `firebaseConfig` object shown.

## 2. Private per-user rules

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

## 3. Authorized domains

Authentication → **Settings → Authorized domains** → add the domain
where you open Design Eval (the published URL's domain, plus
`localhost` for local testing). Google sign-in popups are blocked on
domains not listed here.

## 4. Connect the app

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
