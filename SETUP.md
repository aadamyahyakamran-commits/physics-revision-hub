# Setup

## Run it
```
npm install
npm run dev        # http://localhost:5180
npm run build      # production build in dist/
npm run preview    # serve the build on :5180
```

## Switch on Google sign-in (about 5 minutes, free)
Until this is done the site runs in **local mode**: progress saves to profiles in your browser, friend rooms still work, and the racing "world record" only covers profiles on that browser.

1. Go to https://console.firebase.google.com and click **Add project** (call it anything, Analytics can be off).
2. In the project: **Build → Authentication → Get started → Sign-in method → Google → Enable**, pick a support email, Save.
3. **Build → Firestore Database → Create database** (production mode, any region near you).
4. **Project settings (gear) → General → Your apps → Web (</>)** → register an app. Copy the `firebaseConfig` object it shows.
5. Paste those values into `src/core/firebase-config.js`.
6. Firestore → **Rules** tab → paste the contents of `firestore.rules` → Publish.
7. Authentication → **Settings → Authorized domains**: `localhost` is there already. Add your hosting domain when you deploy (e.g. `your-project.web.app` or `yourname.github.io`).

The first time someone signs in with Google, their local guest progress is copied into their Google account.

## Put it online
Option A, Firebase Hosting (same project):
```
npm install -g firebase-tools
firebase login
firebase use --add          # pick your project
npm run build
firebase deploy
```
Option B, GitHub Pages: `npm run build`, then publish the `dist/` folder (the build uses relative paths, so it works from a sub-folder).

Multiplayer uses PeerJS's free public broker to connect browsers directly, so no game server is needed. Very strict school/work networks can block peer-to-peer connections.
