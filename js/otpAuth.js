/**
 * Indian (+91) Mobile OTP Authentication & Anti-Redundancy Session Manager
 */
(function (global) {
  "use strict";

  global.CabShare = global.CabShare || {};

  const STORAGE_KEY = "cabshare_verified_user_v1";

  class OtpAuthService {
    constructor() {
      this.config = global.CabShare.Config;
      this.utils = global.CabShare.Utils;
      this.pendingChallenge = null;
      this.firebaseApp = null;
      this.firebaseConfirmation = null;
      this.recaptchaVerifier = null;
      this.onSmsSimulated = null;
    }

    isFirebaseEnabled() {
      return Boolean(
        this.config.USE_FIREBASE &&
        this.config.FIREBASE_CONFIG &&
        this.config.FIREBASE_CONFIG.apiKey &&
        typeof global.firebase !== "undefined"
      );
    }

    getVerifiedUser() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !this.utils.isValidIndianMobile(parsed.phone)) return null;
        return parsed;
      } catch (_) {
        return null;
      }
    }

    saveVerifiedUser(user) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    }

    logout() {
      localStorage.removeItem(STORAGE_KEY);
      this.pendingChallenge = null;
      if (this.isFirebaseEnabled() && global.firebase.auth) {
        try {
          global.firebase.auth().signOut();
        } catch (_) {}
      }
    }

    generateSixDigitOtp() {
      if (global.crypto && global.crypto.getRandomValues) {
        const arr = new Uint32Array(1);
        global.crypto.getRandomValues(arr);
        return String(100000 + (arr[0] % 900000));
      }
      return String(Math.floor(100000 + Math.random() * 900000));
    }

    async sendOtp(name, rawPhone) {
      const cleanName = String(name || "").trim();
      if (cleanName.length < 2) {
        throw new Error("Please enter your full name (at least 2 characters).");
      }

      const phone = this.utils.sanitizeIndianPhone(rawPhone);
      if (!this.utils.isValidIndianMobile(phone)) {
        throw new Error("Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.");
      }

      const now = Date.now();
      if (
        this.pendingChallenge &&
        this.pendingChallenge.phone === phone &&
        now < this.pendingChallenge.resendAllowedAt
      ) {
        const waitSec = Math.ceil((this.pendingChallenge.resendAllowedAt - now) / 1000);
        throw new Error(`Please wait ${waitSec}s before requesting another OTP.`);
      }

      if (this.isFirebaseEnabled()) {
        return this._sendFirebaseOtp(cleanName, phone);
      }

      const code = this.generateSixDigitOtp();
      this.pendingChallenge = {
        name: cleanName,
        phone,
        code,
        attempts: 0,
        expiresAt: now + this.config.OTP_EXPIRY_SECONDS * 1000,
        resendAllowedAt: now + this.config.OTP_RESEND_COOLDOWN_SECONDS * 1000
      };

      if (typeof this.onSmsSimulated === "function") {
        this.onSmsSimulated({
          phone,
          formattedPhone: this.utils.formatIndianPhone(phone),
          code
        });
      }

      return {
        phone,
        expiresAt: this.pendingChallenge.expiresAt,
        resendAllowedAt: this.pendingChallenge.resendAllowedAt,
        mode: "demo"
      };
    }

    async verifyOtp(inputCode) {
      const cleanCode = String(inputCode || "").replace(/\D/g, "");
      if (cleanCode.length !== 6) {
        throw new Error("Please enter the complete 6-digit OTP.");
      }

      if (!this.pendingChallenge) {
        throw new Error("No active OTP request found. Please generate a new OTP.");
      }

      if (this.isFirebaseEnabled() && this.firebaseConfirmation) {
        const result = await this.firebaseConfirmation.confirm(cleanCode);
        const user = {
          uid: result.user.uid,
          name: this.pendingChallenge.name,
          phone: this.pendingChallenge.phone,
          verifiedAt: new Date().toISOString()
        };
        this.saveVerifiedUser(user);
        this.pendingChallenge = null;
        return user;
      }

      const now = Date.now();
      if (now > this.pendingChallenge.expiresAt) {
        throw new Error("This OTP has expired. Please click Resend OTP.");
      }

      if (this.pendingChallenge.attempts >= this.config.OTP_MAX_ATTEMPTS) {
        throw new Error("Too many incorrect OTP attempts. Please request a fresh OTP.");
      }

      if (cleanCode !== this.pendingChallenge.code) {
        this.pendingChallenge.attempts += 1;
        const left = this.config.OTP_MAX_ATTEMPTS - this.pendingChallenge.attempts;
        throw new Error(`Incorrect OTP. ${left} attempt${left === 1 ? "" : "s"} remaining.`);
      }

      const user = {
        uid: "in_" + this.pendingChallenge.phone,
        name: this.pendingChallenge.name,
        phone: this.pendingChallenge.phone,
        verifiedAt: new Date().toISOString()
      };
      this.saveVerifiedUser(user);
      this.pendingChallenge = null;
      return user;
    }

    async _sendFirebaseOtp(name, phone) {
      if (!global.firebase.apps.length) {
        global.firebase.initializeApp(this.config.FIREBASE_CONFIG);
      }
      const auth = global.firebase.auth();
      if (!this.recaptchaVerifier) {
        this.recaptchaVerifier = new global.firebase.auth.RecaptchaVerifier(
          "firebaseRecaptchaContainer",
          { size: "invisible" }
        );
      }
      const e164 = "+91" + phone;
      this.firebaseConfirmation = await auth.signInWithPhoneNumber(e164, this.recaptchaVerifier);
      const now = Date.now();
      this.pendingChallenge = {
        name,
        phone,
        attempts: 0,
        expiresAt: now + this.config.OTP_EXPIRY_SECONDS * 1000,
        resendAllowedAt: now + this.config.OTP_RESEND_COOLDOWN_SECONDS * 1000
      };
      return {
        phone,
        expiresAt: this.pendingChallenge.expiresAt,
        resendAllowedAt: this.pendingChallenge.resendAllowedAt,
        mode: "firebase"
      };
    }
  }

  global.CabShare.OtpAuthService = OtpAuthService;
})(window);
