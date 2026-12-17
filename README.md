# Amigo Secreto

Secret Santa sign-up and draw. Static pages on GitHub Pages, data in Firebase (Firestore + Auth). Pages are in Brazilian Portuguese.

- `index.html` – participant page: join with just a name (+ optional wish list). The browser remembers you; on another device you tap your name in the list. Anyone who joined can run the draw, unwrap their match, and late joiners are slotted in automatically.
- `admin.html` – organizer page (Google login): share link / WhatsApp invite, budget/date/place, open/close sign-up, draw, remove people, undo the draw, reveal pairs, and mark participants as organizers (their own page then shows who joined and who has a wish list).
- `i18n.js` – all texts in Portuguese (default), English, German and Spanish; the flag buttons switch and the choice is remembered per device (`?lang=de` also works).
- `scene.svg`, `favicon.svg` – the hand-drawn header scene (tree, Serra, arara, bananas, little angels) and the tab icon.
- `motion.js` – decorative movement: stickers pop in and sway while scrolling, ornaments drift by, taps and successes throw stars and holly (off with reduced motion).
- `firestore.rules` – security rules. Replace `ADMIN_EMAIL` with the organizer's Google account before pasting them into the Firebase console. All security lives here.
- `config.js` – the Firebase web config (not secret).
- `vendor/firebase.js` – Firebase JS SDK 10.14.1, bundled from `tools/firebase-entry.js`.

## Trust model
No passwords: this is for a private group. Anyone with the link can tap someone else's name and see that person's match. The rules only stop outsiders who never joined, and keep event settings, removals and undo for the organizer.

Wish lists live in `wishes/{key}`, readable only by the person and whoever drew them (not by the admin); `names` just carries `hasWish`. Old lists stored in `names.wish` are moved over automatically when the admin page or the owner opens the site.

## How the draw works
Everyone is put in one random circle (each person gives to the next), so nobody draws themselves. A late joiner is slotted into the circle between two people, so only one existing match changes. Removing someone after the draw closes the circle around them.

## Tests
`tools/rules.test.mjs` (40 rule checks) and `tools/e2e.cjs` (full browser flow) run against the Firebase emulators. Open the pages with `?emu=<name>` to use the local emulators with an isolated sandbox.
