/**
 * Calendar Grid & Cab Slot Gallery Renderer
 */
(function (global) {
  "use strict";

  global.CabShare = global.CabShare || {};

  class CalendarGalleryView {
    constructor(handlers) {
      this.utils = global.CabShare.Utils;
      this.handlers = handlers || {};

      this.monthLabelEl = document.getElementById("currentMonthLabel");
      this.monthBadgeEl = document.getElementById("monthSummaryBadge");
      this.calendarGridEl = document.getElementById("calendarGrid");
      this.selectedDateHeadingEl = document.getElementById("selectedDateHeading");
      this.selectedDateMetaEl = document.getElementById("selectedDateMeta");
      this.daySlotsListEl = document.getElementById("daySlotsList");
      this.monthCardsGridEl = document.getElementById("monthCardsGrid");
      this.calendarViewContainer = document.getElementById("calendarViewContainer");
      this.monthGalleryContainer = document.getElementById("monthGalleryContainer");
    }

    setViewMode(mode) {
      if (mode === "gallery") {
        this.calendarViewContainer.classList.add("hidden");
        this.monthGalleryContainer.classList.remove("hidden");
      } else {
        this.calendarViewContainer.classList.remove("hidden");
        this.monthGalleryContainer.classList.add("hidden");
      }
    }

    render({ year, month, selectedDate, filteredSlots, currentUser, viewMode }) {
      this.setViewMode(viewMode);
      this.monthLabelEl.textContent = this.utils.formatMonthYear(year, month);

      const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
      const monthSlots = filteredSlots.filter((s) => s.date.startsWith(monthPrefix));
      const openMonthSlots = monthSlots.filter((s) => s.riders.length < s.totalSeats).length;

      this.monthBadgeEl.textContent = `${monthSlots.length} slot${monthSlots.length === 1 ? "" : "s"} · ${openMonthSlots} open`;

      const slotsByDate = {};
      filteredSlots.forEach((slot) => {
        if (!slotsByDate[slot.date]) slotsByDate[slot.date] = [];
        slotsByDate[slot.date].push(slot);
      });

      this._renderCalendarGrid(year, month, selectedDate, slotsByDate, currentUser);
      this._renderDayGallery(selectedDate, slotsByDate[selectedDate] || [], currentUser);
      this._renderMonthCardsGallery(monthSlots, currentUser);
    }

    _getSlotState(slot, currentUser) {
      const taken = slot.riders.length;
      const left = Math.max(0, slot.totalSeats - taken);
      const isHost = Boolean(currentUser && slot.hostPhone === currentUser.phone);
      const isJoined = Boolean(
        currentUser && slot.riders.some((r) => r.phone === currentUser.phone)
      );

      let badgeClass = "open";
      let statusLabel = `${left} seat${left === 1 ? "" : "s"} left`;

      if (isHost) {
        badgeClass = "mine";
        statusLabel = left === 0 ? "Hosting · Full" : `Hosting · ${left} left`;
      } else if (isJoined) {
        badgeClass = "mine";
        statusLabel = "Joined ✓";
      } else if (left === 0) {
        badgeClass = "full";
        statusLabel = "Full";
      } else if (left === 1) {
        badgeClass = "almost";
        statusLabel = "1 seat left";
      }

      return { taken, left, isHost, isJoined, badgeClass, statusLabel };
    }

    _renderCalendarGrid(year, month, selectedDate, slotsByDate, currentUser) {
      const firstOfMonth = new Date(year, month, 1);
      const startWeekday = firstOfMonth.getDay(); // 0=Sun
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7;
      const todayISO = this.utils.toISODate(new Date());

      const frag = document.createDocumentFragment();

      for (let i = 0; i < totalCells; i++) {
        const cellDate = new Date(year, month, 1 - startWeekday + i);
        const iso = this.utils.toISODate(cellDate);
        const inMonth = cellDate.getMonth() === month;
        const daySlots = slotsByDate[iso] || [];

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cal-day";
        btn.dataset.date = iso;
        if (!inMonth) btn.classList.add("is-outside");
        if (iso < todayISO) btn.classList.add("is-past");
        if (iso === todayISO) btn.classList.add("is-today");
        if (iso === selectedDate) btn.classList.add("is-selected");

        const topRow = document.createElement("div");
        topRow.className = "cal-day-top";

        const numSpan = document.createElement("span");
        numSpan.className = "cal-day-num";
        numSpan.textContent = String(cellDate.getDate());
        topRow.appendChild(numSpan);

        if (daySlots.length > 0) {
          const cnt = document.createElement("span");
          cnt.className = "cal-day-count";
          cnt.textContent = `${daySlots.length}`;
          cnt.title = `${daySlots.length} cab slot(s) on ${iso}`;
          topRow.appendChild(cnt);
        }

        btn.appendChild(topRow);

        if (daySlots.length > 0) {
          const pillsWrap = document.createElement("div");
          pillsWrap.className = "cal-pills";

          daySlots.slice(0, 2).forEach((slot) => {
            const state = this._getSlotState(slot, currentUser);
            const pill = document.createElement("div");
            pill.className = `cal-slot-pill ${state.badgeClass === "open" ? "available" : state.badgeClass}`;
            pill.textContent = `${this.utils.formatTime12h(slot.time)} · ${slot.drop}`;
            pill.title = `${this.utils.formatTime12h(slot.time)} | ${slot.pickup} → ${slot.drop} (${state.statusLabel})`;
            pillsWrap.appendChild(pill);
          });

          if (daySlots.length > 2) {
            const more = document.createElement("div");
            more.className = "cal-more-label";
            more.textContent = `+${daySlots.length - 2} more`;
            pillsWrap.appendChild(more);
          }

          btn.appendChild(pillsWrap);
        }

        btn.addEventListener("click", () => {
          if (typeof this.handlers.onSelectDate === "function") {
            this.handlers.onSelectDate(iso, cellDate.getFullYear(), cellDate.getMonth());
          }
        });

        frag.appendChild(btn);
      }

      this.calendarGridEl.innerHTML = "";
      this.calendarGridEl.appendChild(frag);
    }

    _renderDayGallery(selectedDate, daySlots, currentUser) {
      this.selectedDateHeadingEl.textContent = this.utils.formatReadableDate(selectedDate);
      const openCount = daySlots.filter((s) => s.riders.length < s.totalSeats).length;
      this.selectedDateMetaEl.textContent = `${daySlots.length} cab slot${daySlots.length === 1 ? "" : "s"} · ${openCount} with open seats`;

      this.daySlotsListEl.innerHTML = "";

      if (daySlots.length === 0) {
        this.daySlotsListEl.innerHTML = `
          <div class="empty-state">
            <h4>No cab slots listed on this date</h4>
            <p>Be the first to upload a departure slot for ${this.utils.escapeHtml(this.utils.formatShortDate(selectedDate))} and split your cab fare.</p>
            <button class="btn btn-primary btn-sm" type="button" data-empty-upload="true">+ Upload Slot for This Date</button>
          </div>
        `;
        const emptyBtn = this.daySlotsListEl.querySelector("[data-empty-upload]");
        if (emptyBtn && this.handlers.onUploadForDate) {
          emptyBtn.addEventListener("click", () => this.handlers.onUploadForDate(selectedDate));
        }
        return;
      }

      const frag = document.createDocumentFragment();
      daySlots.forEach((slot) => {
        frag.appendChild(this._createSlotCard(slot, currentUser));
      });
      this.daySlotsListEl.appendChild(frag);
    }

    _renderMonthCardsGallery(monthSlots, currentUser) {
      this.monthCardsGridEl.innerHTML = "";

      if (monthSlots.length === 0) {
        this.monthCardsGridEl.innerHTML = `
          <div class="empty-state" style="grid-column: 1 / -1;">
            <h4>No matching cab slots this month</h4>
            <p>Try clearing your search filters, switching months, or upload a new cab slot.</p>
          </div>
        `;
        return;
      }

      const frag = document.createDocumentFragment();
      monthSlots.forEach((slot) => {
        frag.appendChild(this._createSlotCard(slot, currentUser));
      });
      this.monthCardsGridEl.appendChild(frag);
    }

    _createSlotCard(slot, currentUser) {
      const state = this._getSlotState(slot, currentUser);
      const esc = this.utils.escapeHtml;

      const card = document.createElement("article");
      card.className = "slot-card";
      if (state.isHost || state.isJoined) card.classList.add("is-mine");

      let pipsHtml = "";
      for (let i = 0; i < slot.totalSeats; i++) {
        pipsHtml += `<span class="seat-pip ${i < state.taken ? "taken" : ""}"></span>`;
      }

      let actionBtnHtml = `<button class="btn btn-primary btn-xs" type="button" data-action="detail">Join / Details</button>`;
      if (state.isHost) {
        actionBtnHtml = `<button class="btn btn-outline btn-xs" type="button" data-action="detail">Manage Slot</button>`;
      } else if (state.isJoined) {
        actionBtnHtml = `<button class="btn btn-outline btn-xs" type="button" data-action="detail">View Booking</button>`;
      } else if (state.left === 0) {
        actionBtnHtml = `<button class="btn btn-ghost btn-xs" type="button" data-action="detail">View Full Slot</button>`;
      }

      card.innerHTML = `
        <div class="slot-card-top">
          <div class="slot-datetime-badge">
            <span>📅 ${esc(this.utils.formatShortDate(slot.date))}</span>
            <span>·</span>
            <span class="slot-time-strong">${esc(this.utils.formatTime12h(slot.time))}</span>
            <span>· ${esc(this.utils.getTimeOfDayLabel(slot.time))}</span>
          </div>
          <span class="slot-status-pill ${state.badgeClass}">${esc(state.statusLabel)}</span>
        </div>

        <div class="slot-route">
          <span>${esc(slot.pickup)}</span>
          <span class="route-arrow">→</span>
          <span>${esc(slot.drop)}</span>
        </div>

        <div class="slot-meta-row">
          <span title="Seats filled">
            <span class="seat-pips">${pipsHtml}</span>
            ${state.taken}/${slot.totalSeats} joined
          </span>
          <span>🚕 ${esc(slot.vehicle)}</span>
          <span><strong>${esc(this.utils.formatINR(slot.farePerPerson))}</strong> / person</span>
        </div>

        ${slot.notes ? `<p class="slot-notes">${esc(slot.notes)}</p>` : ""}

        <div class="slot-card-footer">
          <div class="host-chip">
            Host: <strong>${esc(slot.hostName)}</strong>
            <span class="verified-mini">✓ ${esc(this.utils.maskIndianPhone(slot.hostPhone))}</span>
          </div>
          <div class="slot-actions">
            ${actionBtnHtml}
          </div>
        </div>
      `;

      const detailBtn = card.querySelector('[data-action="detail"]');
      detailBtn.addEventListener("click", () => {
        if (typeof this.handlers.onOpenSlotDetail === "function") {
          this.handlers.onOpenSlotDetail(slot.id);
        }
      });

      return card;
    }
  }

  global.CabShare.CalendarGalleryView = CalendarGalleryView;
})(window);
