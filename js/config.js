/**
 * CabShare Configuration
 * ----------------------
 * Out of the box, CabShare runs in Demo Mode (zero backend required),
 * ideal for instant previewing and free static GitHub Pages hosting.
 *
 * To enable REAL SMS OTPs to Indian (+91) numbers and cross-device shared
 * cab slots using Firebase's free Spark tier:
 *   1. Create a Firebase project -> Enable Phone Auth & Cloud Firestore.
 *   2. Add your GitHub Pages domain (e.g. username.github.io) to
 *      Authentication -> Settings -> Authorized domains.
 *   3. Set USE_FIREBASE: true and fill FIREBASE_CONFIG below.
 */
(function (global) {
  "use strict";

  global.CabShare = global.CabShare || {};

  global.CabShare.Config = {
    USE_FIREBASE: false,
    FIREBASE_CONFIG: {
      apiKey: "",
      authDomain: "",
      projectId: "",
      storageBucket: "",
      messagingSenderId: "",
      appId: ""
    },
    OTP_EXPIRY_SECONDS: 120,
    OTP_RESEND_COOLDOWN_SECONDS: 30,
    OTP_MAX_ATTEMPTS: 5,
    DUPLICATE_WINDOW_MINUTES: 30
  };
})(window);
