/**
 * Cab Slot Data Store & Anti-Redundancy Rules
 */
(function (global) {
  "use strict";

  global.CabShare = global.CabShare || {};

  const SLOTS_KEY = "cabshare_slots_v1";

  class CabSlotStore {
    constructor() {
      this.config = global.CabShare.Config;
      this.utils = global.CabShare.Utils;
      this.slots = [];
      this.listeners = [];
    }

    subscribe(fn) {
      this.listeners.push(fn);
    }

    _notify() {
      this.listeners.forEach((fn) => fn(this.slots));
    }

    init() {
      if (this._isFirestoreReady()) {
        this._initFirestoreListener();
        return;
      }
      this._loadFromLocalStorage();
      this._notify();
    }

    _isFirestoreReady() {
      return Boolean(
        this.config.USE_FIREBASE &&
        this.config.FIREBASE_CONFIG &&
        this.config.FIREBASE_CONFIG.apiKey &&
        typeof global.firebase !== "undefined" &&
        global.firebase.firestore
      );
    }

    _initFirestoreListener() {
      if (!global.firebase.apps.length) {
        global.firebase.initializeApp(this.config.FIREBASE_CONFIG);
      }
      const db = global.firebase.firestore();
      db.collection("cabSlots")
        .orderBy("date", "asc")
        .onSnapshot((snapshot) => {
          this.slots = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
          this._notify();
        });
    }

    _loadFromLocalStorage() {
      try {
        const raw = localStorage.getItem(SLOTS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            this.slots = parsed;
            return;
          }
        }
      } catch (_) {}

      this.slots = this._buildSampleSlots();
      this._saveLocal();
    }

    _saveLocal() {
      localStorage.setItem(SLOTS_KEY, JSON.stringify(this.slots));
    }

    resetSampleData() {
      this.slots = this._buildSampleSlots();
      this._saveLocal();
      this._notify();
    }

    getAllSlots() {
      return [...this.slots].sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.time.localeCompare(b.time);
      });
    }

    getSlotById(slotId) {
      return this.slots.find((s) => s.id === slotId) || null;
    }

    /**
     * Create a new cab slot with anti-redundancy validation:
     * Prevents the same verified +91 number from posting overlapping slots
     * within DUPLICATE_WINDOW_MINUTES on the same day.
     */
    async createSlot(payload, user) {
      if (!user || !this.utils.isValidIndianMobile(user.phone)) {
        throw new Error("Please verify your +91 mobile number first.");
      }

      const pickup = String(payload.pickup || "").trim();
      const drop = String(payload.drop || "").trim();
      const date = String(payload.date || "").trim();
      const time = String(payload.time || "").trim();
      const totalSeats = parseInt(payload.totalSeats, 10);
      const farePerPerson = parseInt(payload.farePerPerson, 10);
      const vehicle = String(payload.vehicle || "Sedan").trim();
      const notes = String(payload.notes || "").trim();

      if (!pickup || !drop) {
        throw new Error("Both Pickup Point and Drop Destination are required.");
      }
      if (pickup.toLowerCase() === drop.toLowerCase()) {
        throw new Error("Pickup and Drop locations cannot be the same.");
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
        throw new Error("Please select a valid departure date and time.");
      }
      if (!(totalSeats >= 1 && totalSeats <= 6)) {
        throw new Error("Shareable seats must be between 1 and 6.");
      }
      if (!(farePerPerson >= 20 && farePerPerson <= 25000)) {
        throw new Error("Estimated split fare must be between ₹20 and ₹25,000.");
      }

      // Anti-redundancy: Check duplicate/overlapping slot by same +91 user
      const newMins = this.utils.timeToMinutes(time);
      const conflict = this.slots.find((slot) => {
        if (slot.hostPhone !== user.phone || slot.date !== date) return false;
        const diff = Math.abs(this.utils.timeToMinutes(slot.time) - newMins);
        return diff < this.config.DUPLICATE_WINDOW_MINUTES;
      });

      if (conflict) {
        throw new Error(
          `Anti-redundancy check: You already host a cab slot on ${this.utils.formatShortDate(date)} at ${this.utils.formatTime12h(conflict.time)} (${conflict.pickup} → ${conflict.drop}).`
        );
      }

      const newSlot = {
        id: this.utils.generateId("cab"),
        pickup,
        drop,
        date,
        time,
        totalSeats,
        farePerPerson,
        vehicle,
        notes,
        hostName: user.name,
        hostPhone: user.phone,
        riders: [],
        createdAt: new Date().toISOString()
      };

      if (this._isFirestoreReady()) {
        const db = global.firebase.firestore();
        await db.collection("cabSlots").doc(newSlot.id).set(newSlot);
      } else {
        this.slots.push(newSlot);
        this._saveLocal();
        this._notify();
      }

      return newSlot;
    }

    /**
     * Join an existing cab slot with anti-redundancy checks:
     * - Host cannot join their own cab as a passenger
     * - Same +91 phone cannot join the same slot twice
     * - Same +91 phone cannot join another overlapping slot within 30 mins
     * - Cannot exceed totalSeats
     */
    async joinSlot(slotId, user) {
      if (!user || !this.utils.isValidIndianMobile(user.phone)) {
        throw new Error("Verify your +91 mobile number before joining a cab slot.");
      }

      const slot = this.getSlotById(slotId);
      if (!slot) throw new Error("Cab slot not found.");

      if (slot.hostPhone === user.phone) {
        throw new Error("You are the host of this cab slot.");
      }

      if (slot.riders.some((r) => r.phone === user.phone)) {
        throw new Error("Duplicate prevented: Your +91 number has already joined this cab slot.");
      }

      if (slot.riders.length >= slot.totalSeats) {
        throw new Error("Sorry, all shareable seats in this cab are already booked.");
      }

      // Check overlapping booking for same +91 number on the same date
      const slotMins = this.utils.timeToMinutes(slot.time);
      const overlappingJoin = this.slots.find((other) => {
        if (other.id === slot.id || other.date !== slot.date) return false;
        const involvesUser =
          other.hostPhone === user.phone ||
          other.riders.some((r) => r.phone === user.phone);
        if (!involvesUser) return false;
        return Math.abs(this.utils.timeToMinutes(other.time) - slotMins) < this.config.DUPLICATE_WINDOW_MINUTES;
      });

      if (overlappingJoin) {
        throw new Error(
          `Anti-redundancy check: Your +91 number is already booked on ${this.utils.formatShortDate(overlappingJoin.date)} at ${this.utils.formatTime12h(overlappingJoin.time)}.`
        );
      }

      const updatedRiders = [
        ...slot.riders,
        {
          name: user.name,
          phone: user.phone,
          joinedAt: new Date().toISOString()
        }
      ];

      if (this._isFirestoreReady()) {
        await global.firebase.firestore().collection("cabSlots").doc(slot.id).update({
          riders: updatedRiders
        });
      } else {
        slot.riders = updatedRiders;
        this._saveLocal();
        this._notify();
      }

      return slot;
    }

    async leaveSlot(slotId, user) {
      if (!user) throw new Error("Not verified.");
      const slot = this.getSlotById(slotId);
      if (!slot) throw new Error("Cab slot not found.");

      const nextRiders = slot.riders.filter((r) => r.phone !== user.phone);
      if (nextRiders.length === slot.riders.length) {
        throw new Error("You are not booked in this slot.");
      }

      if (this._isFirestoreReady()) {
        await global.firebase.firestore().collection("cabSlots").doc(slot.id).update({
          riders: nextRiders
        });
      } else {
        slot.riders = nextRiders;
        this._saveLocal();
        this._notify();
      }
    }

    async cancelSlot(slotId, user) {
      if (!user) throw new Error("Not verified.");
      const slot = this.getSlotById(slotId);
      if (!slot) throw new Error("Cab slot not found.");
      if (slot.hostPhone !== user.phone) {
        throw new Error("Only the host who uploaded this slot can cancel it.");
      }

      if (this._isFirestoreReady()) {
        await global.firebase.firestore().collection("cabSlots").doc(slot.id).delete();
      } else {
        this.slots = this.slots.filter((s) => s.id !== slotId);
        this._saveLocal();
        this._notify();
      }
    }

    _buildSampleSlots() {
      const today = new Date();
      const addDays = (offset) => {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
        return this.utils.toISODate(d);
      };

      return [
        {
          id: "cab_sample_1",
          pickup: "Indiranagar 100ft Road",
          drop: "Kempegowda Airport (BLR)",
          date: addDays(0),
          time: "06:30",
          totalSeats: 3,
          farePerPerson: 380,
          vehicle: "Airport BluSmart / EV",
          notes: "Early morning flight, leaving near CMH Metro Pillar 64.",
          hostName: "Rohan Kulkarni",
          hostPhone: "9845011234",
          riders: [{ name: "Meera Nair", phone: "9886022345", joinedAt: new Date().toISOString() }],
          createdAt: new Date().toISOString()
        },
        {
          id: "cab_sample_2",
          pickup: "HSR Layout Sector 2",
          drop: "Whitefield ITPL Gate 2",
          date: addDays(0),
          time: "09:00",
          totalSeats: 3,
          farePerPerson: 160,
          vehicle: "Sedan (Dzire / Etios)",
          notes: "Daily office commute via Outer Ring Road.",
          hostName: "Ananya Iyer",
          hostPhone: "9740033456",
          riders: [
            { name: "Vikram Rao", phone: "9900144567", joinedAt: new Date().toISOString() },
            { name: "Kabir Mehta", phone: "9811255678", joinedAt: new Date().toISOString() }
          ],
          createdAt: new Date().toISOString()
        },
        {
          id: "cab_sample_3",
          pickup: "Kempegowda Airport (BLR)",
          drop: "Koramangala Sony Signal",
          date: addDays(0),
          time: "18:45",
          totalSeats: 2,
          farePerPerson: 420,
          vehicle: "SUV (Innova / Ertiga)",
          notes: "Arriving on IndiGo 6E-412. Happy to wait 15 mins at Arrival Gate.",
          hostName: "Siddharth Verma",
          hostPhone: "9820166789",
          riders: [],
          createdAt: new Date().toISOString()
        },
        {
          id: "cab_sample_4",
          pickup: "Hauz Khas Metro Gate 1",
          drop: "Cyber City Gurugram",
          date: addDays(1),
          time: "08:45",
          totalSeats: 3,
          farePerPerson: 140,
          vehicle: "Sedan (Dzire / Etios)",
          notes: "AC sedan, direct via NH-48. No smoking.",
          hostName: "Priya Malhotra",
          hostPhone: "9810277890",
          riders: [{ name: "Arjun Kapoor", phone: "9999088901", joinedAt: new Date().toISOString() }],
          createdAt: new Date().toISOString()
        },
        {
          id: "cab_sample_5",
          pickup: "Bandra West Linking Rd",
          drop: "Mumbai CSMIA Terminal 2",
          date: addDays(2),
          time: "14:15",
          totalSeats: 2,
          farePerPerson: 220,
          vehicle: "Hatchback (WagonR / Swift)",
          notes: "1 cabin bag per person preferred.",
          hostName: "Neha Deshmukh",
          hostPhone: "9821399012",
          riders: [
            { name: "Dev Joshi", phone: "9833410123", joinedAt: new Date().toISOString() },
            { name: "Tara Sen", phone: "9769521234", joinedAt: new Date().toISOString() }
          ],
          createdAt: new Date().toISOString()
        },
        {
          id: "cab_sample_6",
          pickup: "Pune Station Main Gate",
          drop: "Hinjewadi Phase 2",
          date: addDays(4),
          time: "10:30",
          totalSeats: 3,
          farePerPerson: 190,
          vehicle: "Sedan (Dzire / Etios)",
          notes: "Deccan Queen arrival share.",
          hostName: "Aditya Joshi",
          hostPhone: "9822532345",
          riders: [],
          createdAt: new Date().toISOString()
        },
        {
          id: "cab_sample_7",
          pickup: "Gachibowli Circle",
          drop: "RGIA Hyderabad Airport",
          date: addDays(6),
          time: "20:00",
          totalSeats: 3,
          farePerPerson: 310,
          vehicle: "SUV (Innova / Ertiga)",
          notes: "ORR expressway route, 25 mins travel time.",
          hostName: "Karthik Reddy",
          hostPhone: "9849643456",
          riders: [{ name: "Sneha Rao", phone: "9885754567", joinedAt: new Date().toISOString() }],
          createdAt: new Date().toISOString()
        },
        {
          id: "cab_sample_8",
          pickup: "Salt Lake Sector V",
          drop: "Netaji Subhas Airport (CCU)",
          date: addDays(9),
          time: "07:15",
          totalSeats: 2,
          farePerPerson: 240,
          vehicle: "Book Together (Uber/Ola)",
          notes: "Will book Uber Premier once 1 co-rider confirms.",
          hostName: "Ritika Banerjee",
          hostPhone: "9830865678",
          riders: [],
          createdAt: new Date().toISOString()
        }
      ];
    }
  }

  global.CabShare.CabSlotStore = CabSlotStore;
})(window);
