# CabShare India — Verified `+91` Cab Pooling Calendar

A static, zero-build cab-sharing web application ready to host **for free on GitHub Pages**. Commuters can either **upload a cab-sharing slot** or **browse and join available cab slots** on an interactive **Monthly Calendar & Day Gallery** with clear denotation of month, date, time, route, fare split, and seat availability.

## Key Features

- **Calendar-First Cab Gallery**:
  - Interactive Month Calendar Grid (`SUN`–`SAT`) showing time & destination slot pills on each date, color-coded by seat availability (`Available`, `Almost Full`, `Full`, `Hosted/Joined`).
  - Split-pane **Selected Date Gallery** showing full date, 12-hour departure time, time-of-day badge (`Morning` / `Afternoon` / `Evening` / `Night`), route, cab type, fare split (`₹`), seat pips, and verified host info.
  - Switchable **All Month Cards** view + instant search, time-of-day filter, "Open Seats Only", and "My Rides" filter.
- **Indian Mobile (`+91`) OTP Verification & Anti-Redundancy**:
  - Strict validation for 10-digit Indian mobile numbers (`+91` followed by `[6-9]XXXXXXXXX`).
  - 6-digit OTP verification with 2-minute expiry, 30-second resend cooldown, and 5-attempt lockout.
  - **Anti-Redundancy Protection**:
    - One verified profile per `+91` phone number.
    - Prevents the same `+91` number from booking the same slot twice, joining their own hosted slot, or creating/joining overlapping slots within ±30 minutes.
  - **Rider Privacy**: Full `+91` numbers are masked publicly (`+91 98••• ••210`) and revealed only to confirmed co-riders of that slot.
- **Zero-Build Static Architecture**: Works directly via `index.html` or free **GitHub Pages** hosting.

---

## Free Hosting on GitHub Pages (2 Minutes)

1. Create a new public repository on GitHub (e.g. `cab-share-india`).
2. Push all files from this folder (`index.html`, `.nojekyll`, `css/`, `js/`, `README.md`) to the `main` branch.
3. On GitHub, go to **Settings → Pages**.
4. Under **Build and deployment → Source**, choose **Deploy from a branch**, select `main` and `/ (root)`, then click **Save**.
5. Your website will be live for free at `https://<your-username>.github.io/<repo-name>/`.

---

## Demo Mode vs. Live Multi-User SMS OTP Mode

### Out-of-the-Box (Demo Mode)
By default (`USE_FIREBASE: false` in `js/config.js`), the site works immediately with:
- A realistic on-screen **Simulated `+91` SMS Inbox** notification so anyone can test the full 6-digit OTP flow without paid SMS credits.
- Browser `localStorage` persistence with sample rides around the current month.

### Enabling Real SMS OTP & Multi-User Database (Free Firebase Spark Tier)
GitHub Pages serves static files only, so sending real SMS messages to Indian numbers and syncing slots across different users' phones requires a client-safe backend service like **Firebase** (free Spark tier includes Phone Auth + Firestore):

1. Create a free project at [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication → Sign-in method → Phone**.
3. Enable **Cloud Firestore** in production/test mode and add security rules matching your needs.
4. In **Authentication → Settings → Authorized domains**, add `<your-username>.github.io`.
5. In `index.html`, uncomment the 3 Firebase compat `<script>` tags near the bottom.
6. In `js/config.js`, set `USE_FIREBASE: true` and paste your `FIREBASE_CONFIG` object.
7. Push the changes to GitHub!
