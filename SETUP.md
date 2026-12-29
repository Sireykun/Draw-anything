# Put the app online, free

The app needs no account, no database and no paid service. Each person's work is kept in the browser on their own phone, iPad or computer. All it needs is a web address, and it must begin with `https://`.

## Hosting on GitHub Pages

The app is served from the `main` branch of the GitHub repository `Draw-anything`. To turn it on, once:

1. Open the repository on GitHub, then **Settings -> Pages**.
2. Under **Branch** choose `main` and `/ (root)`, and press **Save**.
3. After a minute or two the app is at `https://sireykun.github.io/Draw-anything/`.

To put up a newer version, commit the changes and push them to `main`. Do not rename the repository: browsers keep work per address, so people would find the app empty.

## Tell your students

- **Open the link in Safari or Chrome**, not inside Telegram or Facebook. Those apps have a browser of their own, and work done there is not in Safari or Chrome.
- **iPhone and iPad:** in Safari press **Share**, then **Add to Home Screen**, and always open the app from there. Safari can clear the work of a site that is not opened for about a week.
- **Do not clear browser data**, and do not use a private window. Both lose the work.
- **Save a backup** from **My drawings** now and then. It is one file with every drawing, photo and note, and the lesson in progress.
- **To move to another device:** send the backup file there, then use **My drawings → Open a backup**.
- **On a shared iPad** everyone sees the same drawings.

---

# Later, only if you want it: phone sign-in

Signing in with a phone number would let people continue on another device without a backup file, and keep students apart on a shared iPad. It needs Google Firebase, and real SMS messages cost money. The code is in the app, switched off while `js/config.js` is empty. `firebase.json` and `firestore.rules` are only for this.

1. At https://console.firebase.google.com create a project, add a **web app**, and copy its `apiKey`, `authDomain`, `projectId` and `appId` into `js/config.js`.
2. **Firestore Database → Create database**, in production mode, in a location near you such as `asia-southeast1`.
3. **Authentication → Sign-in method → Phone**: enable it. Under **Settings → SMS region policy** allow Cambodia. Under **Settings → Authorized domains** add your web address.
4. In a terminal in this folder: `npx firebase-tools login`, then `npx firebase-tools deploy --only firestore:rules --project YOUR-PROJECT-ID`. The rules are what keep each person's work private.
5. Try it free with a made-up number under **Phone → Phone numbers for testing**. It does not work from `localhost`.
6. Real messages need the Blaze plan: about $0.22 each to Cambodia when this was written, the first 10 a day not charged. Check https://cloud.google.com/identity-platform/pricing and set a budget alert.
