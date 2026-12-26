# Put Ultimate Billiards online with Firebase (free Spark plan)

## In the Firebase console (console.firebase.google.com)
1. Create a project.
2. Build > Authentication > Get started > enable **Email/Password**.
3. Build > Firestore Database > Create database > **production mode**.
4. Project settings > Your apps > Web (`</>`) > register an app. You do not need to copy the config: Firebase Hosting hands it to the game.

## On your computer (needs Node.js)
Unzip, open a terminal in the `ultimate-billiards` folder, then:

    npm install -g firebase-tools
    firebase login
    firebase use --add        # pick your project
    firebase deploy           # uploads the site and the security rules

The terminal prints your address, like https://YOUR-PROJECT.web.app.

## Check it works
Open the address in two different browsers (or one normal and one private window). Create two accounts, choose Play Online,
use **Create private room** in one and **Join** with the code in the other, and play a few shots each.

## If something fails
- "Online play needs your own Firebase project": step 4 was skipped, or you are not on the Hosting address.
- "operation-not-allowed": Email/Password is not enabled.
- "Missing or insufficient permissions": run `firebase deploy --only firestore:rules`.

## Before you invite strangers
- Game results are decided by the players' browsers, so a modified client can cheat and inflate the leaderboard.
  Fixing that needs a server that re-runs each shot (Cloud Functions, which requires the paid Blaze plan).
- Email addresses are not verified.
- The free plan has daily limits on database reads and writes. Watch usage in the console.
