/**
 * Main Application Controller
 * Coordinates OTP Verification, Cab Slot Upload, Calendar Gallery, and Slot Joining.
 */
(function (global) {
  "use strict";

  global.CabShare = global.CabShare || {};

  document.addEventListener("DOMContentLoaded", () => {
    const Config = global.CabShare.Config;
    const Utils = global.CabShare.Utils;
    const authService = new global.CabShare.OtpAuthService();
    const store = new global.CabShare.CabSlotStore();

    const today = new Date();
    const state = {
      viewYear: today.getFullYear(),
      viewMonth: today.getMonth(),
      selectedDate: Utils.toISODate(today),
      viewMode: "calendar", // "calendar" | "gallery"
      searchQuery: "",
      timeOfDay: "all",
      onlyOpen: false,
      onlyMine: false,
      postOtpCallback: null,
      activeDetailSlotId: null,
      otpTimerInterval: null
    };

    // DOM Elements
    const modeDot = document.getElementById("modeDot");
    const modeLabel = document.getElementById("modeLabel");
    const hostingModeDesc = document.getElementById("hostingModeDesc");
    const authStatusBtn = document.getElementById("authStatusBtn");
    const authBtnText = document.getElementById("authBtnText");

    const searchInput = document.getElementById("searchInput");
    const timeOfDayFilter = document.getElementById("timeOfDayFilter");
    const onlyOpenCheckbox = document.getElementById("onlyOpenCheckbox");
    const myRidesCheckbox = document.getElementById("myRidesCheckbox");

    const prevMonthBtn = document.getElementById("prevMonthBtn");
    const nextMonthBtn = document.getElementById("nextMonthBtn");
    const todayBtn = document.getElementById("todayBtn");
    const viewTabs = document.querySelectorAll(".view-tab");

    // Modals
    const otpModal = document.getElementById("otpModal");
    const uploadModal = document.getElementById("uploadModal");
    const detailModal = document.getElementById("detailModal");
    const hostingModal = document.getElementById("hostingModal");

    // OTP Modal Elements
    const otpStepPhone = document.getElementById("otpStepPhone");
    const otpStepCode = document.getElementById("otpStepCode");
    const otpVerifiedSummary = document.getElementById("otpVerifiedSummary");
    const riderNameInput = document.getElementById("riderNameInput");
    const phoneInput = document.getElementById("phoneInput");
    const otpPhoneError = document.getElementById("otpPhoneError");
    const sendOtpBtn = document.getElementById("sendOtpBtn");
    const otpTargetPhoneDisplay = document.getElementById("otpTargetPhoneDisplay");
    const changePhoneBtn = document.getElementById("changePhoneBtn");
    const otpDigits = Array.from(document.querySelectorAll(".otp-digit"));
    const otpExpiryText = document.getElementById("otpExpiryText");
    const resendOtpBtn = document.getElementById("resendOtpBtn");
    const otpCodeError = document.getElementById("otpCodeError");
    const verifyOtpBtn = document.getElementById("verifyOtpBtn");
    const verifiedNameDisplay = document.getElementById("verifiedNameDisplay");
    const verifiedPhoneDisplay = document.getElementById("verifiedPhoneDisplay");
    const logoutPhoneBtn = document.getElementById("logoutPhoneBtn");

    // Virtual SMS Toast
    const virtualSmsToast = document.getElementById("virtualSmsToast");
    const smsToastMessage = document.getElementById("smsToastMessage");
    const autofillOtpBtn = document.getElementById("autofillOtpBtn");
    const closeSmsToastBtn = document.getElementById("closeSmsToastBtn");

    // Upload Modal Elements
    const uploadSlotForm = document.getElementById("uploadSlotForm");
    const uploadVerifyBanner = document.getElementById("uploadVerifyBanner");
    const uploadInlineVerifyBtn = document.getElementById("uploadInlineVerifyBtn");
    const slotPickup = document.getElementById("slotPickup");
    const slotDrop = document.getElementById("slotDrop");
    const slotDate = document.getElementById("slotDate");
    const slotTime = document.getElementById("slotTime");
    const slotSeats = document.getElementById("slotSeats");
    const slotVehicle = document.getElementById("slotVehicle");
    const slotFare = document.getElementById("slotFare");
    const slotNotes = document.getElementById("slotNotes");
    const uploadFormError = document.getElementById("uploadFormError");

    // Detail Modal Elements
    const detailSlotDateBadge = document.getElementById("detailSlotDateBadge");
    const detailModalTitle = document.getElementById("detailModalTitle");
    const detailModalBody = document.getElementById("detailModalBody");

    const appToast = document.getElementById("appToast");
    let toastTimeout = null;
    let lastSimulatedOtp = "";

    function showToast(msg) {
      appToast.textContent = msg;
      appToast.classList.remove("hidden");
      clearTimeout(toastTimeout);
      toastTimeout = setTimeout(() => appToast.classList.add("hidden"), 3400);
    }

    function openModal(el) {
      el.classList.remove("hidden");
      document.body.style.overflow = "hidden";
    }

    function closeModal(el) {
      el.classList.add("hidden");
      const anyOpen = document.querySelector(".modal-backdrop:not(.hidden)");
      if (!anyOpen) document.body.style.overflow = "";
    }

    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = document.getElementById(btn.dataset.closeModal);
        if (target) closeModal(target);
      });
    });

    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeModal(backdrop);
      });
    });

    // Update Mode Badge
    function updateModeIndicator() {
      const isLive = authService.isFirebaseEnabled();
      modeDot.className = "status-dot " + (isLive ? "live" : "demo");
      modeLabel.textContent = isLive ? "Live Sync" : "Demo Mode";
      hostingModeDesc.textContent = isLive
        ? "Firebase Live Mode is active: real SMS OTP and cloud Firestore syncing are enabled."
        : "Local Demo Mode (works immediately with a simulated +91 SMS inbox and browser storage; switchable to Firebase anytime).";
    }

    // Update Auth Button
    function updateAuthUI() {
      const user = authService.getVerifiedUser();
      if (user) {
        authStatusBtn.classList.add("is-verified");
        authBtnText.textContent = `${user.name.split(" ")[0]} · ${Utils.maskIndianPhone(user.phone)}`;
        uploadVerifyBanner.classList.add("hidden");
      } else {
        authStatusBtn.classList.remove("is-verified");
        authBtnText.textContent = "Verify +91 Phone";
        uploadVerifyBanner.classList.remove("hidden");
      }
    }

    // Calendar Gallery View
    const calendarView = new global.CabShare.CalendarGalleryView({
      onSelectDate: (iso, y, m) => {
        state.selectedDate = iso;
        state.viewYear = y;
        state.viewMonth = m;
        renderAll();
      },
      onUploadForDate: (iso) => {
        openUploadModal(iso);
      },
      onOpenSlotDetail: (slotId) => {
        openSlotDetailModal(slotId);
      }
    });

    function getFilteredSlots() {
      const user = authService.getVerifiedUser();
      const q = state.searchQuery.trim().toLowerCase();

      return store.getAllSlots().filter((slot) => {
        if (q) {
          const hay = `${slot.pickup} ${slot.drop} ${slot.hostName} ${slot.vehicle} ${slot.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (state.timeOfDay !== "all") {
          if (Utils.getTimeOfDayBucket(slot.time) !== state.timeOfDay) return false;
        }
        if (state.onlyOpen && slot.riders.length >= slot.totalSeats) {
          return false;
        }
        if (state.onlyMine) {
          if (!user) return false;
          const isMine =
            slot.hostPhone === user.phone ||
            slot.riders.some((r) => r.phone === user.phone);
          if (!isMine) return false;
        }
        return true;
      });
    }

    function renderAll() {
      updateAuthUI();
      calendarView.render({
        year: state.viewYear,
        month: state.viewMonth,
        selectedDate: state.selectedDate,
        filteredSlots: getFilteredSlots(),
        currentUser: authService.getVerifiedUser(),
        viewMode: state.viewMode
      });
    }

    // Virtual SMS Handler for Demo Mode
    authService.onSmsSimulated = ({ formattedPhone, code }) => {
      lastSimulatedOtp = code;
      smsToastMessage.innerHTML = `Your CabShare OTP for <strong>${Utils.escapeHtml(formattedPhone)}</strong> is <strong class="mono">${code}</strong>. Valid for 2 mins. Do not share.`;
      virtualSmsToast.classList.remove("hidden");
    };

    autofillOtpBtn.addEventListener("click", () => {
      if (!lastSimulatedOtp) return;
      otpDigits.forEach((input, idx) => {
        input.value = lastSimulatedOtp[idx] || "";
      });
      virtualSmsToast.classList.add("hidden");
      verifyOtpBtn.focus();
    });

    closeSmsToastBtn.addEventListener("click", () => {
      virtualSmsToast.classList.add("hidden");
    });

    // OTP Modal Logic
    function openOtpModal(onVerifiedCallback) {
      state.postOtpCallback = typeof onVerifiedCallback === "function" ? onVerifiedCallback : null;
      otpPhoneError.classList.add("hidden");
      otpCodeError.classList.add("hidden");

      const currentUser = authService.getVerifiedUser();
      if (currentUser && !state.postOtpCallback) {
        otpStepPhone.classList.add("hidden");
        otpStepCode.classList.add("hidden");
        otpVerifiedSummary.classList.remove("hidden");
        verifiedNameDisplay.textContent = currentUser.name;
        verifiedPhoneDisplay.textContent = Utils.formatIndianPhone(currentUser.phone);
      } else {
        otpStepPhone.classList.remove("hidden");
        otpStepCode.classList.add("hidden");
        otpVerifiedSummary.classList.add("hidden");
        if (currentUser) {
          riderNameInput.value = currentUser.name;
          phoneInput.value = currentUser.phone;
        }
      }
      openModal(otpModal);
    }

    function startOtpCountdown(expiresAt, resendAllowedAt) {
      clearInterval(state.otpTimerInterval);
      const tick = () => {
        const now = Date.now();
        const expSec = Math.max(0, Math.ceil((expiresAt - now) / 1000));
        const mm = String(Math.floor(expSec / 60)).padStart(2, "0");
        const ss = String(expSec % 60).padStart(2, "0");
        otpExpiryText.textContent = expSec > 0 ? `Expires in ${mm}:${ss}` : "OTP expired";

        const waitSec = Math.max(0, Math.ceil((resendAllowedAt - now) / 1000));
        if (waitSec > 0) {
          resendOtpBtn.disabled = true;
          resendOtpBtn.textContent = `Resend OTP (${waitSec}s)`;
        } else {
          resendOtpBtn.disabled = false;
          resendOtpBtn.textContent = "Resend OTP";
        }
        if (expSec === 0 && waitSec === 0) {
          clearInterval(state.otpTimerInterval);
        }
      };
      tick();
      state.otpTimerInterval = setInterval(tick, 1000);
    }

    async function triggerSendOtp() {
      otpPhoneError.classList.add("hidden");
      otpCodeError.classList.add("hidden");
      sendOtpBtn.disabled = true;
      sendOtpBtn.textContent = "Generating OTP...";

      try {
        const res = await authService.sendOtp(riderNameInput.value, phoneInput.value);
        otpTargetPhoneDisplay.textContent = Utils.formatIndianPhone(res.phone);
        otpStepPhone.classList.add("hidden");
        otpStepCode.classList.remove("hidden");
        otpDigits.forEach((d) => (d.value = ""));
        otpDigits[0].focus();
        startOtpCountdown(res.expiresAt, res.resendAllowedAt);
      } catch (err) {
        otpPhoneError.textContent = err.message;
        otpPhoneError.classList.remove("hidden");
      } finally {
        sendOtpBtn.disabled = false;
        sendOtpBtn.textContent = "Generate & Send OTP";
      }
    }

    sendOtpBtn.addEventListener("click", triggerSendOtp);

    resendOtpBtn.addEventListener("click", async () => {
      otpCodeError.classList.add("hidden");
      try {
        const res = await authService.sendOtp(riderNameInput.value, phoneInput.value);
        otpDigits.forEach((d) => (d.value = ""));
        otpDigits[0].focus();
        startOtpCountdown(res.expiresAt, res.resendAllowedAt);
        showToast("A fresh 6-digit OTP has been sent.");
      } catch (err) {
        otpCodeError.textContent = err.message;
        otpCodeError.classList.remove("hidden");
      }
    });

    changePhoneBtn.addEventListener("click", () => {
      clearInterval(state.otpTimerInterval);
      otpStepCode.classList.add("hidden");
      otpStepPhone.classList.remove("hidden");
    });

    // Smooth 6-digit OTP box navigation & paste support
    otpDigits.forEach((input, idx) => {
      input.addEventListener("input", (e) => {
        const val = e.target.value.replace(/\D/g, "");
        e.target.value = val.slice(0, 1);
        if (val && idx < otpDigits.length - 1) {
          otpDigits[idx + 1].focus();
        }
      });
      input.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !input.value && idx > 0) {
          otpDigits[idx - 1].focus();
        }
      });
      input.addEventListener("paste", (e) => {
        const pasted = (e.clipboardData || global.clipboardData).getData("text").replace(/\D/g, "");
        if (pasted.length === 6) {
          e.preventDefault();
          otpDigits.forEach((box, i) => (box.value = pasted[i] || ""));
          otpDigits[5].focus();
        }
      });
    });

    verifyOtpBtn.addEventListener("click", async () => {
      otpCodeError.classList.add("hidden");
      const code = otpDigits.map((d) => d.value).join("");
      verifyOtpBtn.disabled = true;
      verifyOtpBtn.textContent = "Verifying...";

      try {
        const user = await authService.verifyOtp(code);
        clearInterval(state.otpTimerInterval);
        virtualSmsToast.classList.add("hidden");
        closeModal(otpModal);
        renderAll();
        showToast(`Verified ${Utils.formatIndianPhone(user.phone)}!`);

        if (state.postOtpCallback) {
          const cb = state.postOtpCallback;
          state.postOtpCallback = null;
          cb(user);
        }
      } catch (err) {
        otpCodeError.textContent = err.message;
        otpCodeError.classList.remove("hidden");
      } finally {
        verifyOtpBtn.disabled = false;
        verifyOtpBtn.textContent = "Verify & Continue";
      }
    });

    logoutPhoneBtn.addEventListener("click", () => {
      authService.logout();
      closeModal(otpModal);
      renderAll();
      showToast("Signed out of +91 session.");
    });

    // Upload Slot Modal Logic
    function openUploadModal(preselectedDate) {
      uploadFormError.classList.add("hidden");
      slotDate.value = preselectedDate || state.selectedDate || Utils.toISODate(new Date());
      if (!slotTime.value) slotTime.value = "09:00";
      updateAuthUI();
      openModal(uploadModal);
    }

    document.querySelectorAll(".quick-chips").forEach((group) => {
      const targetEl = document.getElementById(group.dataset.target);
      group.querySelectorAll(".chip-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (targetEl) targetEl.value = btn.dataset.val;
        });
      });
    });

    uploadInlineVerifyBtn.addEventListener("click", () => {
      openOtpModal(() => {
        updateAuthUI();
      });
    });

    uploadSlotForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      uploadFormError.classList.add("hidden");

      const submitSlot = async (user) => {
        try {
          const created = await store.createSlot(
            {
              pickup: slotPickup.value,
              drop: slotDrop.value,
              date: slotDate.value,
              time: slotTime.value,
              totalSeats: slotSeats.value,
              vehicle: slotVehicle.value,
              farePerPerson: slotFare.value,
              notes: slotNotes.value
            },
            user
          );

          const dt = Utils.parseISODate(created.date);
          state.viewYear = dt.getFullYear();
          state.viewMonth = dt.getMonth();
          state.selectedDate = created.date;

          uploadSlotForm.reset();
          closeModal(uploadModal);
          renderAll();
          showToast("Cab slot published to calendar!");
        } catch (err) {
          uploadFormError.textContent = err.message;
          uploadFormError.classList.remove("hidden");
        }
      };

      const user = authService.getVerifiedUser();
      if (!user) {
        openOtpModal((verifiedUser) => submitSlot(verifiedUser));
        return;
      }
      await submitSlot(user);
    });

    // Slot Detail & Join Modal
    function openSlotDetailModal(slotId) {
      state.activeDetailSlotId = slotId;
      const slot = store.getSlotById(slotId);
      if (!slot) return;

      const user = authService.getVerifiedUser();
      const esc = Utils.escapeHtml;
      const isHost = Boolean(user && slot.hostPhone === user.phone);
      const isJoined = Boolean(user && slot.riders.some((r) => r.phone === user.phone));
      const canSeePhones = isHost || isJoined;
      const seatsLeft = Math.max(0, slot.totalSeats - slot.riders.length);

      detailSlotDateBadge.textContent = `${Utils.formatShortDate(slot.date).toUpperCase()} · ${Utils.formatTime12h(slot.time)} · ${Utils.getTimeOfDayLabel(slot.time).toUpperCase()}`;
      detailModalTitle.textContent = `${slot.pickup} → ${slot.drop}`;

      const ridersHtml = slot.riders.length
        ? slot.riders
            .map(
              (r) => `
              <li class="rider-row">
                <div>
                  <strong>${esc(r.name)}</strong>
                  <span class="mono" style="margin-left:8px; color:var(--text-muted); font-size:0.82rem;">
                    ${esc(canSeePhones ? Utils.formatIndianPhone(r.phone) : Utils.maskIndianPhone(r.phone))}
                  </span>
                </div>
                <span class="rider-role">Co-rider</span>
              </li>`
            )
            .join("")
        : `<li class="rider-row" style="color:var(--text-muted);">No co-riders have joined yet.</li>`;

      let footerActionHtml = "";
      if (isHost) {
        footerActionHtml = `
          <button id="cancelSlotBtn" class="btn btn-danger-outline" type="button">Cancel My Cab Slot</button>
        `;
      } else if (isJoined) {
        footerActionHtml = `
          <button id="leaveSlotBtn" class="btn btn-danger-outline" type="button">Leave This Cab Slot</button>
        `;
      } else if (seatsLeft > 0) {
        footerActionHtml = `
          <button id="joinSlotBtn" class="btn btn-primary" type="button">
            ${user ? "Book 1 Seat in This Cab" : "Verify +91 OTP & Join Cab"}
          </button>
        `;
      } else {
        footerActionHtml = `<button class="btn btn-secondary" disabled type="button">Cab Slot Full</button>`;
      }

      detailModalBody.innerHTML = `
        <div class="detail-grid">
          <div class="detail-stat">
            <span>Departure Date</span>
            <strong>${esc(Utils.formatReadableDate(slot.date))}</strong>
          </div>
          <div class="detail-stat">
            <span>Departure Time</span>
            <strong>${esc(Utils.formatTime12h(slot.time))} (${esc(Utils.getTimeOfDayLabel(slot.time))})</strong>
          </div>
          <div class="detail-stat">
            <span>Vehicle &amp; Est. Share</span>
            <strong>${esc(slot.vehicle)} · ${esc(Utils.formatINR(slot.farePerPerson))}/person</strong>
          </div>
          <div class="detail-stat">
            <span>Seats Availability</span>
            <strong>${seatsLeft} of ${slot.totalSeats} shareable seats left</strong>
          </div>
        </div>

        ${slot.notes ? `<p class="slot-notes"><strong>Host Notes:</strong> ${esc(slot.notes)}</p>` : ""}

        <h4 style="margin:12px 0 6px; font-size:0.95rem;">Verified Riders (${slot.riders.length + 1})</h4>
        <ul class="riders-list">
          <li class="rider-row">
            <div>
              <strong>${esc(slot.hostName)}</strong>
              <span class="mono" style="margin-left:8px; color:var(--text-muted); font-size:0.82rem;">
                ${esc(canSeePhones ? Utils.formatIndianPhone(slot.hostPhone) : Utils.maskIndianPhone(slot.hostPhone))}
              </span>
            </div>
            <span class="rider-role">Host · Verified</span>
          </li>
          ${ridersHtml}
        </ul>

        ${
          !canSeePhones
            ? `<p class="field-hint" style="margin-bottom:14px;">Full +91 phone numbers are revealed only after you join this cab slot for rider privacy.</p>`
            : `<p class="field-hint" style="margin-bottom:14px; color:#15803d;">✓ You are part of this ride — full +91 numbers are visible above for coordination.</p>`
        }

        <div id="detailActionError" class="alert alert-error hidden"></div>

        <div class="modal-footer-actions" style="justify-content:space-between;">
          <button id="copyShareLinkBtn" class="btn btn-ghost btn-sm" type="button">Copy Slot Link</button>
          <div style="display:flex; gap:10px;">
            <button class="btn btn-secondary" data-close-detail="true" type="button">Close</button>
            ${footerActionHtml}
          </div>
        </div>
      `;

      detailModalBody.querySelector("[data-close-detail]").addEventListener("click", () => closeModal(detailModal));

      detailModalBody.querySelector("#copyShareLinkBtn").addEventListener("click", async () => {
        const url = new URL(window.location.href);
        url.searchParams.set("date", slot.date);
        url.searchParams.set("slot", slot.id);
        try {
          await navigator.clipboard.writeText(url.toString());
          showToast("Shareable slot link copied!");
        } catch (_) {
          showToast("Date & slot selected in URL.");
        }
      });

      const detailErr = detailModalBody.querySelector("#detailActionError");
      const showDetailErr = (msg) => {
        detailErr.textContent = msg;
        detailErr.classList.remove("hidden");
      };

      const joinBtn = detailModalBody.querySelector("#joinSlotBtn");
      if (joinBtn) {
        joinBtn.addEventListener("click", async () => {
          const performJoin = async (verifiedUser) => {
            try {
              await store.joinSlot(slot.id, verifiedUser);
              renderAll();
              openSlotDetailModal(slot.id);
              showToast("Seat booked! Co-rider contact details unlocked.");
            } catch (err) {
              showDetailErr(err.message);
            }
          };

          const activeUser = authService.getVerifiedUser();
          if (!activeUser) {
            openOtpModal((verifiedUser) => performJoin(verifiedUser));
            return;
          }
          await performJoin(activeUser);
        });
      }

      const leaveBtn = detailModalBody.querySelector("#leaveSlotBtn");
      if (leaveBtn) {
        leaveBtn.addEventListener("click", async () => {
          try {
            await store.leaveSlot(slot.id, authService.getVerifiedUser());
            renderAll();
            openSlotDetailModal(slot.id);
            showToast("You have left this cab slot.");
          } catch (err) {
            showDetailErr(err.message);
          }
        });
      }

      const cancelBtn = detailModalBody.querySelector("#cancelSlotBtn");
      if (cancelBtn) {
        cancelBtn.addEventListener("click", async () => {
          try {
            await store.cancelSlot(slot.id, authService.getVerifiedUser());
            closeModal(detailModal);
            renderAll();
            showToast("Cab slot cancelled and removed.");
          } catch (err) {
            showDetailErr(err.message);
          }
        });
      }

      openModal(detailModal);
    }

    // Wire Global Controls
    authStatusBtn.addEventListener("click", () => openOtpModal());
    document.getElementById("openUploadBtn").addEventListener("click", () => openUploadModal());
    document.getElementById("heroUploadBtn").addEventListener("click", () => openUploadModal());
    document.getElementById("addSlotForDateBtn").addEventListener("click", () => openUploadModal(state.selectedDate));

    document.getElementById("hostingInfoBtn").addEventListener("click", () => openModal(hostingModal));
    document.getElementById("footerHostingBtn").addEventListener("click", () => openModal(hostingModal));

    document.getElementById("resetDemoBtn").addEventListener("click", () => {
      store.resetSampleData();
      renderAll();
      showToast("Sample cab slots restored.");
    });

    prevMonthBtn.addEventListener("click", () => {
      if (state.viewMonth === 0) {
        state.viewMonth = 11;
        state.viewYear -= 1;
      } else {
        state.viewMonth -= 1;
      }
      renderAll();
    });

    nextMonthBtn.addEventListener("click", () => {
      if (state.viewMonth === 11) {
        state.viewMonth = 0;
        state.viewYear += 1;
      } else {
        state.viewMonth += 1;
      }
      renderAll();
    });

    todayBtn.addEventListener("click", () => {
      const now = new Date();
      state.viewYear = now.getFullYear();
      state.viewMonth = now.getMonth();
      state.selectedDate = Utils.toISODate(now);
      renderAll();
    });

    viewTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        viewTabs.forEach((t) => {
          t.classList.remove("active");
          t.setAttribute("aria-selected", "false");
        });
        tab.classList.add("active");
        tab.setAttribute("aria-selected", "true");
        state.viewMode = tab.dataset.view;
        renderAll();
      });
    });

    searchInput.addEventListener("input", () => {
      state.searchQuery = searchInput.value;
      renderAll();
    });

    timeOfDayFilter.addEventListener("change", () => {
      state.timeOfDay = timeOfDayFilter.value;
      renderAll();
    });

    onlyOpenCheckbox.addEventListener("change", () => {
      state.onlyOpen = onlyOpenCheckbox.checked;
      renderAll();
    });

    myRidesCheckbox.addEventListener("change", () => {
      if (myRidesCheckbox.checked && !authService.getVerifiedUser()) {
        myRidesCheckbox.checked = false;
        openOtpModal(() => {
          myRidesCheckbox.checked = true;
          state.onlyMine = true;
          renderAll();
        });
        return;
      }
      state.onlyMine = myRidesCheckbox.checked;
      renderAll();
    });

    // Deep link handling (?date=YYYY-MM-DD&slot=id)
    const params = new URLSearchParams(window.location.search);
    const paramDate = params.get("date");
    const paramSlot = params.get("slot");
    if (paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate)) {
      const dt = Utils.parseISODate(paramDate);
      state.viewYear = dt.getFullYear();
      state.viewMonth = dt.getMonth();
      state.selectedDate = paramDate;
    }

    store.subscribe(() => renderAll());
    updateModeIndicator();
    store.init();

    if (paramSlot && store.getSlotById(paramSlot)) {
      openSlotDetailModal(paramSlot);
    }
  });
})(window);
