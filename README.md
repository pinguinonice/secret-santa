# Amigo Secreto

Secret Santa sign-up and draw. Static pages on GitHub Pages, data in Firebase (Firestore + Auth). Pages are in Brazilian Portuguese.

- `admin.html` – organizer page (Google login): share link, open/close sign-up, draw, include late joiners, remove people, see matches.
- `index.html` – participant page: join with name + wish list + secret word, edit wish list, see your match on any device (name + secret word).
- `firestore.rules` – security rules. Replace `ADMIN_EMAIL` with the organizer's Google account before pasting them into the Firebase console. All security lives here.
- `config.js` – the Firebase web config (not secret).
- `vendor/firebase.js` – Firebase JS SDK 10.14.1, bundled from `tools/firebase-entry.js`.

## How the draw works
Everyone is put in one random circle (each person gives to the next), so nobody draws themselves. A late joiner is slotted into the circle between two people, so only one existing match changes. Removing someone after the draw closes the circle around them.

## Tests
`tools/rules.test.mjs` (35 rule checks) and `tools/e2e.cjs` (full browser flow) run against the Firebase emulators. Open the pages with `?emu=1` to use the local emulators.
