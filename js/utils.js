/**
 * Utility helpers: Indian phone validation/masking, date/time formatting, escaping.
 */
(function (global) {
  "use strict";

  global.CabShare = global.CabShare || {};

  const MONTHS_FULL = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const MONTHS_SHORT = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

  const WEEKDAYS_FULL = [
    "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"
  ];

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeIndianPhone(raw) {
    const digits = String(raw || "").replace(/\D/g, "");
    if (digits.length === 12 && digits.startsWith("91")) {
      return digits.slice(2);
    }
    if (digits.length === 11 && digits.startsWith("0")) {
      return digits.slice(1);
    }
    return digits;
  }

  function isValidIndianMobile(tenDigits) {
    return /^[6-9]\d{9}$/.test(tenDigits);
  }

  function formatIndianPhone(tenDigits) {
    const clean = sanitizeIndianPhone(tenDigits);
    if (!isValidIndianMobile(clean)) return "+91 " + clean;
    return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`;
  }

  function maskIndianPhone(tenDigits) {
    const clean = sanitizeIndianPhone(tenDigits);
    if (clean.length !== 10) return "+91 ••••• •••••";
    return `+91 ${clean.slice(0, 2)}••• ••${clean.slice(7)}`;
  }

  function toISODate(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function parseISODate(iso) {
    const [y, m, d] = String(iso).split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function formatMonthYear(year, monthIndex) {
    return `${MONTHS_FULL[monthIndex]} ${year}`;
  }

  function formatReadableDate(iso) {
    const dt = parseISODate(iso);
    return `${WEEKDAYS_FULL[dt.getDay()]}, ${dt.getDate()} ${MONTHS_SHORT[dt.getMonth()]} ${dt.getFullYear()}`;
  }

  function formatShortDate(iso) {
    const dt = parseISODate(iso);
    const day = String(dt.getDate()).padStart(2, "0");
    return `${day} ${MONTHS_SHORT[dt.getMonth()]} ${dt.getFullYear()}`;
  }

  function formatTime12h(hhmm) {
    const [hStr, mStr] = String(hhmm || "00:00").split(":");
    let h = parseInt(hStr, 10);
    const m = mStr || "00";
    const suffix = h >= 12 ? "PM" : "AM";
    h = h % 12;
    if (h === 0) h = 12;
    return `${String(h).padStart(2, "0")}:${m} ${suffix}`;
  }

  function timeToMinutes(hhmm) {
    const [h, m] = String(hhmm || "00:00").split(":").map(Number);
    return h * 60 + m;
  }

  function getTimeOfDayBucket(hhmm) {
    const [h] = String(hhmm || "00:00").split(":").map(Number);
    if (h >= 5 && h < 12) return "morning";
    if (h >= 12 && h < 17) return "afternoon";
    if (h >= 17 && h < 22) return "evening";
    return "night";
  }

  function getTimeOfDayLabel(hhmm) {
    const bucket = getTimeOfDayBucket(hhmm);
    if (bucket === "morning") return "Morning";
    if (bucket === "afternoon") return "Afternoon";
    if (bucket === "evening") return "Evening";
    return "Night";
  }

  function formatINR(amount) {
    const num = Number(amount) || 0;
    return "₹" + num.toLocaleString("en-IN");
  }

  function generateId(prefix) {
    const rand = Math.random().toString(36).slice(2, 8);
    return `${prefix || "id"}_${Date.now().toString(36)}_${rand}`;
  }

  global.CabShare.Utils = {
    escapeHtml,
    sanitizeIndianPhone,
    isValidIndianMobile,
    formatIndianPhone,
    maskIndianPhone,
    toISODate,
    parseISODate,
    formatMonthYear,
    formatReadableDate,
    formatShortDate,
    formatTime12h,
    timeToMinutes,
    getTimeOfDayBucket,
    getTimeOfDayLabel,
    formatINR,
    generateId
  };
})(window);
