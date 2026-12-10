# UIUC GradSAC Table Tennis Cup

A single-page GitHub Pages site. Spectators can switch between doubles and singles on the landing page. Admins use **Admin access** on the same page to edit the roster and seeding, select winners, and correct results.

## Preview

Run `python3 -m http.server 3000` in this folder. Open the page and choose **Admin access → Try local demo**. Demo data stays in that browser. The initial 11-team roster is preloaded.

The draw supports up to 16 two-player teams. With 9–16 teams there are two doubles rounds. With 5–8 teams there is one doubles round. With 1–4 teams players advance directly to singles. Byes advance automatically. Each qualifying team supplies both players for one singles quarterfinal. The singles champion's building is shown with their name.

## Publish on GitHub Pages

1. Publish this folder as the standalone public repository `skumar-ml/uiuc-gradsac-table-tennis-cup`. Push the files to `main`.
2. Open the new repository's **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then select **main** and **/ (root)** and save.
3. Use the URL GitHub shows once the deployment succeeds. The intended address is `https://skumar-ml.github.io/uiuc-gradsac-table-tennis-cup/`.

## Set up Firebase before entering the real roster

1. In the [Firebase console](https://console.firebase.google.com/), create a project and register a **Web** app in **Project settings → General**. Paste the Firebase web config object into [firebase-config.mjs](firebase-config.mjs) in place of `null`. The web config belongs in the frontend. Keep passwords, service account keys, and other private credentials out of the repository.
2. Under **Authentication → Sign-in method**, enable **Google**. Under **Authentication → Settings → Authorized domains**, add `skumar-ml.github.io` as a hostname. For local live testing, also add `localhost`.
3. Under **Firestore Database**, create a database in **Production mode**. Open **Rules**, paste [firestore.rules](firestore.rules), and publish. The rules allow spectators to read just the tournament document and allow writes only from Google accounts listed in the private admin collection.
4. Push the Firebase web config and wait for Pages to redeploy. From the site choose **Admin access → Sign in with Google**, then sign in with the account that should administer the tournament. This first sign-in registers the user in Firebase.
5. Copy that user's UID from **Firebase Authentication → Users**. In **Firestore Database → Data**, add a collection named `admins` and create one document whose ID is that exact UID. Add a boolean field such as `enabled` with value `true`. **Document existence grants access. To revoke access, delete that document.**
6. Sign in again, review the preloaded teams, and verify the public roster in a signed-out window. Saving the first change creates the tournament document. Only use player names and building names that are intended for the public bracket.

Use the seed arrows to reorder the opening doubles draw. Changing the draw or correcting a winner clears affected results if the matchup changes. Firestore transactions reject saves made against an older revision so simultaneous admins cannot overwrite each other's updates.
