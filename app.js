const WORKER_BASE = "https:" + "//training-bot.6fvk4hn7i4lbf6607x7w78-59q5u0t.workers.dev";
const API_URL = WORKER_BASE + "/api/training?scope=shared";

const MUSCLE_LABELS_EN = {
  chest: "Chest",
  front_delts: "Front Delts",
  side_delts: "Side Delts",
  rear_delts: "Rear Delts",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
  traps: "Traps",
  lats: "Lats",
  upper_back: "Upper Back",
  lower_back: "Lower Back",
  abs: "Abs",
  obliques: "Obliques",
  quads: "Quads",
  hamstrings: "Hamstrings",
  glutes: "Glutes",
  adductors: "Adductors",
  calves: "Calves",
};

const PERSIAN_MONTHS = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"
];

const state = {
  data: null,
  anatomyMode: "weekly", // weekly | recovery | monthly
  mobileAthlete: "amin",
  historyFilter: "all",
  calYear: 1405,
  calMonth: 10,
  charts: {
    amin: { front: null, back: null },
    mohammad: { front: null, back: null },
  },
  bodyMuscleIndex: [], // نگاشت خودکار IDهای body-muscles به ۱۸ عضله ربات
};

// -------------------- شروع برنامه --------------------

document.addEventListener("DOMContentLoaded", () => {
  initCurrentJalaliMonth();
  buildBodyMuscleIndex();
  bindUIEvents();
  fetchAndRender();
});

function initCurrentJalaliMonth() {
  const now = new Date();
  const [jy, jm] = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  state.calYear = jy;
  state.calMonth = jm;
}

function bindUIEvents() {
  document.getElementById("refresh-btn").addEventListener("click", fetchAndRender);

  // سوییچ حالت آناتومی (Weekly Load / Recovery / Monthly)
  document.querySelectorAll(".mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".mode-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.anatomyMode = btn.dataset.mode;
      document.getElementById("muscle-detail-panel").classList.add("hidden");
      renderAnatomy();
    });
  });

  // سوییچ ورزشکار در موبایل (آناتومی)
  document.querySelectorAll(".mob-ath-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ath = btn.dataset.athlete;
      state.mobileAthlete = ath;
      document.querySelectorAll(".mob-ath-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("anatomy-card-amin").classList.toggle("mobile-visible", ath === "amin");
      document.getElementById("anatomy-card-mohammad").classList.toggle("mobile-visible", ath === "mohammad");
    });
  });

  // بستن کارت جزئیات عضله
  document.getElementById("md-close").addEventListener("click", () => {
    document.getElementById("muscle-detail-panel").classList.add("hidden");
  });

  // ناوبری ماه تقویم شمسی
  document.getElementById("cal-prev").addEventListener("click", () => {
    state.calMonth -= 1;
    if (state.calMonth < 1) {
      state.calMonth = 12;
      state.calYear -= 1;
    }
    renderCalendar();
  });

  document.getElementById("cal-next").addEventListener("click", () => {
    state.calMonth += 1;
    if (state.calMonth > 12) {
      state.calMonth = 1;
      state.calYear += 1;
    }
    renderCalendar();
  });

  // انتخاب ورزشکار و حرکت برای نمودار رشد
  document.getElementById("prog-athlete").addEventListener("change", () => {
    populateExerciseSelect();
    renderProgressSection();
  });

  document.getElementById("prog-exercise").addEventListener("change", renderProgressChart);

  // فیلتر تاریخچه
  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.historyFilter = btn.dataset.filter;
      renderHistory();
    });
  });

  // ناوبری پایین صفحه در موبایل
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.target;
      document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      document.querySelectorAll(".tab-section").forEach((sec) => {
        sec.classList.toggle("active", sec.id === target);
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });
}

// -------------------- دریافت دیتا از API --------------------

async function fetchAndRender() {
  const banner = document.getElementById("status-banner");
  const updatedEl = document.getElementById("last-updated");
  updatedEl.textContent = "در حال همگام‌سازی...";

  try {
    const res = await fetch(API_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.data = await res.json();
    banner.classList.add("hidden");

    const updatedDate = state.data.updated_at ? new Date(state.data.updated_at) : new Date();
    updatedEl.textContent = `آخرین بروزرسانی: ${formatJalaliDateFromDate(updatedDate)}`;

    renderOverview();
    renderAnatomy();
    renderCalendar();
    populateExerciseSelect();
    renderProgressSection();
    renderHistory();
  } catch (err) {
    banner.textContent =
      "خطا در دریافت اطلاعات زنده از سرور. اگر با اینترنت ایران هستی، لطفاً فیلترشکن رو چک کن و دکمه ↻ رو بزن.";
    banner.classList.remove("hidden");
    updatedEl.textContent = "عدم اتصال به API";
    console.error(err);
  }
}

function getSessions(athleteKey) {
  return state.data?.athletes?.[athleteKey]?.sessions || [];
}

// -------------------- بخش ۱: مقایسه ۷ روزه و ۴ هفته اخیر --------------------

function renderOverview() {
  ["amin", "mohammad"].forEach((key) => {
    const recent = getRecentSessions(getSessions(key), 7);
    let sets = 0;
    let volume = 0;
    let prs = 0;

    recent.forEach((s) => {
      sets += s.stats?.total_sets || 0;
      volume += s.stats?.total_volume_kg || 0;
      prs += s.stats?.prs_count || 0;
    });

    document.getElementById(`${key}-sessions`).textContent = recent.length;
    document.getElementById(`${key}-sets`).textContent = sets;
    document.getElementById(`${key}-volume`).textContent = Math.round(volume).toLocaleString("en-US");
    document.getElementById(`${key}-prs`).textContent = prs;
    document.getElementById(`${key}-streak`).textContent = `${toFaDigits(recent.length)} جلسه این هفته`;
  });

  renderFourWeekBars();
}

function renderFourWeekBars() {
  const container = document.getElementById("weekly-bars");
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const labels = ["۳ هفته قبل", "۲ هفته قبل", "هفته قبل", "این هفته"];
  const buckets = [];

  for (let i = 3; i >= 0; i--) {
    const end = now - i * 7 * dayMs;
    const start = end - 7 * dayMs;
    const countSets = (key) =>
      getSessions(key)
        .filter((s) => {
          const ts = getSessionTimestamp(s);
          return ts >= start && ts < end;
        })
        .reduce((acc, s) => acc + (s.stats?.total_sets || 0), 0);

    buckets.push({
      label: labels[3 - i],
      amin: countSets("amin"),
      mohammad: countSets("mohammad"),
    });
  }

  const maxSets = Math.max(10, ...buckets.flatMap((b) => [b.amin, b.mohammad]));

  container.innerHTML = buckets
    .map((b) => {
      const aH = Math.round((b.amin / maxSets) * 74);
      const mH = Math.round((b.mohammad / maxSets) * 74);
      return `
        <div class="week-col">
          <div class="bar-pair">
            <div class="bar-wrap">
              <span class="bar-num">${b.amin}</span>
              <div class="bar-fill amin-bg" style="height:${aH}px" title="Amin: ${b.amin} sets"></div>
            </div>
            <div class="bar-wrap">
              <span class="bar-num">${b.mohammad}</span>
              <div class="bar-fill mohammad-bg" style="height:${mH}px" title="Mohammad: ${b.mohammad} sets"></div>
            </div>
          </div>
          <div class="week-label">${b.label} (ست)</div>
        </div>
      `;
    })
    .join("");
}

// -------------------- بخش ۲: آناتومی SVG (body-muscles) --------------------

function buildBodyMuscleIndex() {
  if (!window.BodyMuscles) return;
  const { FRONT_MUSCLES, BACK_MUSCLES, MUSCLE_MAP } = window.BodyMuscles;
  const raw = [];

  const collect = (src) => {
    if (!src) return;
    if (Array.isArray(src)) {
      src.forEach((m) => m && m.id && raw.push(m));
    } else if (typeof src === "object") {
      Object.entries(src).forEach(([k, v]) => {
        if (v && typeof v === "object") raw.push({ id: v.id || k, name: v.name || k });
      });
    }
  };

  collect(FRONT_MUSCLES);
  collect(BACK_MUSCLES);
  if (raw.length === 0) collect(MUSCLE_MAP);

  const seen = new Set();
  state.bodyMuscleIndex = raw
    .filter((m) => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    })
    .map((m) => ({
      id: m.id,
      name: m.name || m.id,
      canonical: mapLibMuscleToCanonical(m.id, m.name || ""),
    }));
}

function mapLibMuscleToCanonical(id, name) {
  const s = `${id} ${name}`.toLowerCase();

  if (/\bchest\b|\bpec/.test(s)) return "chest";
  if (/front.*delt|anterior.*delt|shoulder.*front/.test(s)) return "front_delts";
  if (/rear.*delt|posterior.*delt|shoulder.*back|shoulder.*rear/.test(s)) return "rear_delts";
  if (/side.*delt|lateral.*delt|mid.*delt|shoulder|deltoid/.test(s)) return "side_delts";
  if (/tricep/.test(s)) return "triceps";
  if (/bicep|brachialis/.test(s) && !/femoris/.test(s)) return "biceps";
  if (/forearm|brachioradialis|wrist|flexor|extensor/.test(s)) return "forearms";
  if (/trap/.test(s)) return "traps";
  if (/\blat\b|\blats\b|latissimus|lat-/.test(s)) return "lats";
  if (/lower.?back|erector|lumbar|spine/.test(s)) return "lower_back";
  if (/upper.?back|mid.?back|rhomboid|teres|infraspinatus/.test(s)) return "upper_back";
  if (/oblique|serratus/.test(s)) return "obliques";
  if (/\bab\b|\babs\b|abdom|rectus.?abdom|core/.test(s)) return "abs";
  if (/hamstring|biceps.?femoris|semitend|semimemb|back.?thigh/.test(s)) return "hamstrings";
  if (/adductor|inner.?thigh|groin|gracilis|pectineus/.test(s)) return "adductors";
  if (/quad|vastus|rectus.?femoris|sartorius|thigh/.test(s)) return "quads";
  if (/glut|hip|tensor|piriformis/.test(s)) return "glutes";
  if (/calf|calves|gastroc|soleus|tibialis|shin|peroneus/.test(s)) return "calves";
  return null;
}

function computeMuscleMetrics(athleteKey) {
  const sessions = getSessions(athleteKey);
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const metrics = {};

  Object.keys(MUSCLE_LABELS_EN).forEach((m) => {
    metrics[m] = {
      weeklySets: 0,
      monthlySets: 0,
      lastTs: 0,
      lastDate: null,
      exercises: new Set(),
    };
  });

  sessions.forEach((session) => {
    const ts = getSessionTimestamp(session);
    const ageDays = (now - ts) / dayMs;

    (session.exercises || []).forEach((ex) => {
      const setCount = (ex.sets || []).length || 1;
      const exName = ex.canonical_name || ex.name;

      (ex.primary_muscles || []).forEach((m) => {
        if (!metrics[m]) return;
        if (ageDays <= 7) metrics[m].weeklySets += setCount;
        if (ageDays <= 30) {
          metrics[m].monthlySets += setCount;
          metrics[m].exercises.add(exName);
        }
        if (ts > metrics[m].lastTs) {
          metrics[m].lastTs = ts;
          metrics[m].lastDate = session.date;
        }
      });

      (ex.secondary_muscles || []).forEach((m) => {
        if (!metrics[m]) return;
        const halfSets = setCount * 0.5;
        if (ageDays <= 7) metrics[m].weeklySets += halfSets;
        if (ageDays <= 30) {
          metrics[m].monthlySets += halfSets;
          metrics[m].exercises.add(exName);
        }
        if (ts > metrics[m].lastTs) {
          metrics[m].lastTs = ts;
          metrics[m].lastDate = session.date;
        }
      });
    });
  });

  return metrics;
}

function buildBodyStateFromMetrics(metrics) {
  const bodyState = {};
  const now = Date.now();
  const hourMs = 60 * 60 * 1000;
  let activeCount = 0;

  const intensityByCanonical = {};
  Object.entries(metrics).forEach(([m, info]) => {
    let intensity = 0;
    if (state.anatomyMode === "weekly") {
      if (info.weeklySets > 0) {
        intensity = Math.min(10, Math.max(2, Math.round((info.weeklySets / 14) * 10)));
      }
    } else if (state.anatomyMode === "monthly") {
      if (info.monthlySets > 0) {
        intensity = Math.min(10, Math.max(2, Math.round((info.monthlySets / 45) * 10)));
      }
    } else if (state.anatomyMode === "recovery") {
      if (info.lastTs > 0) {
        const hours = (now - info.lastTs) / hourMs;
        if (hours < 24) intensity = 10;       // تازه تمرین‌شده (نیاز به ریکاوری)
        else if (hours < 48) intensity = 6;   // در حال ریکاوری
        else if (hours < 72) intensity = 3;   // نزدیک به آمادگی کامل
        else intensity = 0;                   // آماده تمرین
      }
    }
    if (intensity > 0) activeCount += 1;
    intensityByCanonical[m] = intensity;
  });

  state.bodyMuscleIndex.forEach((entry) => {
    if (!entry.canonical) return;
    const val = intensityByCanonical[entry.canonical] || 0;
    if (val > 0) {
      bodyState[entry.id] = { intensity: val, selected: false };
    }
  });

  return { bodyState, activeCount };
}

function renderAnatomy() {
  renderAnatomyLegend();

  if (!window.BodyMuscles) {
    ["svg-amin-front", "svg-amin-back", "svg-mohammad-front", "svg-mohammad-back"].forEach((id) => {
      document.getElementById(id).innerHTML =
        `<p class="empty-note">فایل body-muscles.umd.min.js پیدا نشد.</p>`;
    });
    return;
  }

  const { BodyChart, ViewSide } = window.BodyMuscles;

  ["amin", "mohammad"].forEach((athleteKey) => {
    const metrics = computeMuscleMetrics(athleteKey);
    const { bodyState, activeCount } = buildBodyStateFromMetrics(metrics);

    document.getElementById(`${athleteKey}-muscle-summary`).textContent =
      state.anatomyMode === "recovery"
        ? `${toFaDigits(activeCount)} عضله در حال ریکاوری`
        : `${toFaDigits(activeCount)} عضله فعال`;

    const onClick = (libId) => {
      const found = state.bodyMuscleIndex.find((x) => x.id === libId);
      const canonical = found?.canonical || mapLibMuscleToCanonical(libId, "");
      if (canonical && metrics[canonical]) {
        showMuscleDetail(athleteKey, canonical, metrics[canonical]);
      }
    };

    ["front", "back"].forEach((side) => {
      const el = document.getElementById(`svg-${athleteKey}-${side}`);
      const view = side === "front" ? ViewSide.FRONT : ViewSide.BACK;

      if (!state.charts[athleteKey][side]) {
        state.charts[athleteKey][side] = new BodyChart(el, {
          view,
          bodyState,
          showViewLabel: false,
          enableTransitions: true,
          onMuscleClick: onClick,
        });
      } else {
        state.charts[athleteKey][side].update({ bodyState });
      }
    });
  });
}

function renderAnatomyLegend() {
  const el = document.getElementById("anatomy-legend");
  if (state.anatomyMode === "recovery") {
    el.innerHTML = `
      <span class="legend-item"><i class="swatch" style="background:#ef4444"></i> زیر ۲۴ ساعت (خسته / تازه تمرین‌شده)</span>
      <span class="legend-item"><i class="swatch" style="background:#f97316"></i> ۲۴ تا ۴۸ ساعت (در حال ریکاوری)</span>
      <span class="legend-item"><i class="swatch" style="background:#facc15"></i> ۴۸ تا ۷۲ ساعت (تقریباً آماده)</span>
      <span class="legend-item"><i class="swatch" style="background:#475569"></i> بالای ۷۲ ساعت (آماده تمرین)</span>
    `;
  } else {
    const label = state.anatomyMode === "weekly" ? "۷ روز اخیر" : "۳۰ روز اخیر";
    el.innerHTML = `
      <span class="legend-item">شدت تمرین (${label}):</span>
      <span class="legend-item"><i class="swatch" style="background:#475569"></i> بدون ست</span>
      <span class="legend-item"><i class="swatch" style="background:#facc15"></i> سبک</span>
      <span class="legend-item"><i class="swatch" style="background:#f97316"></i> متوسط</span>
      <span class="legend-item"><i class="swatch" style="background:#ef4444"></i> پرفشار</span>
    `;
  }
}

function showMuscleDetail(athleteKey, canonical, info) {
  const panel = document.getElementById("muscle-detail-panel");
  const badge = document.getElementById("md-athlete-badge");
  badge.textContent = athleteKey === "amin" ? "Amin" : "Mohammad";
  badge.className = `pill ${athleteKey === "amin" ? "pill-amin" : "pill-mohammad"}`;

  document.getElementById("md-muscle-name").textContent = MUSCLE_LABELS_EN[canonical] || canonical;

  const hoursAgo = info.lastTs ? Math.floor((Date.now() - info.lastTs) / (60 * 60 * 1000)) : null;
  const recoveryLabel =
    hoursAgo === null
      ? "ثبت نشده"
      : hoursAgo < 24
      ? `${toFaDigits(hoursAgo)} ساعت پیش (در حال ریکاوری)`
      : hoursAgo < 72
      ? `${toFaDigits(Math.round(hoursAgo / 24))} روز پیش`
      : "آماده تمرین";

  document.getElementById("md-stats").innerHTML = `
    <span class="md-chip">ست ۷ روز اخیر: <strong class="en-font">${Math.round(info.weeklySets * 10) / 10}</strong></span>
    <span class="md-chip">ست ۳۰ روز اخیر: <strong class="en-font">${Math.round(info.monthlySets * 10) / 10}</strong></span>
    <span class="md-chip">آخرین تمرین: <strong>${info.lastDate ? formatJalaliDateStr(info.lastDate) : "—"}</strong></span>
    <span class="md-chip">وضعیت ریکاوری: <strong>${recoveryLabel}</strong></span>
  `;

  const exArr = Array.from(info.exercises);
  document.getElementById("md-exercises").innerHTML =
    exArr.length > 0
      ? exArr.map((name) => `<span class="ex-tag">${escapeHtml(name)}</span>`).join("")
      : `<span class="muted-small">در ۳۰ روز اخیر حرکتی برای این عضله ثبت نشده.</span>`;

  panel.classList.remove("hidden");
  panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// -------------------- بخش ۳: تقویم شمسی و نمودار رشد --------------------

function renderCalendar() {
  const jy = state.calYear;
  const jm = state.calMonth;
  document.getElementById("cal-title").textContent = `${PERSIAN_MONTHS[jm - 1]} ${toFaDigits(jy)}`;

  const daysInMonth = getJalaliMonthLength(jy, jm);
  const [gY, gM, gD] = jalaliToGregorian(jy, jm, 1);
  const firstWeekday = (new Date(gY, gM - 1, gD).getDay() + 1) % 7; // شنبه = 0

  const aminDates = groupSessionsByDate(getSessions("amin"));
  const mohammadDates = groupSessionsByDate(getSessions("mohammad"));

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;

  const grid = document.getElementById("cal-grid");
  const cells = [];

  for (let i = 0; i < firstWeekday; i++) {
    cells.push(`<div class="cal-cell empty"></div>`);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const [gy, gm, gd] = jalaliToGregorian(jy, jm, d);
    const iso = `${gy}-${String(gm).padStart(2, "0")}-${String(gd).padStart(2, "0")}`;
    const hasA = Boolean(aminDates[iso]);
    const hasM = Boolean(mohammadDates[iso]);
    const cls = [
      "cal-cell",
      iso === todayStr ? "today" : "",
      hasA && hasM ? "hit-both" : hasA ? "hit-amin" : hasM ? "hit-mohammad" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const dots = [];
    if (hasA) dots.push(`<i class="dot amin-bg"></i>`);
    if (hasM) dots.push(`<i class="dot mohammad-bg"></i>`);

    cells.push(`
      <button class="${cls}" data-iso="${iso}" data-jday="${d}">
        <span>${toFaDigits(d)}</span>
        <span class="cal-dots">${dots.join("")}</span>
      </button>
    `);
  }

  grid.innerHTML = cells.join("");

  grid.querySelectorAll(".cal-cell[data-iso]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const iso = btn.dataset.iso;
      const d = btn.dataset.jday;
      showCalendarDayDetail(iso, `${toFaDigits(d)} ${PERSIAN_MONTHS[jm - 1]} ${toFaDigits(jy)}`, aminDates[iso], mohammadDates[iso]);
    });
  });
}

function showCalendarDayDetail(iso, jalaliLabel, aminList, mohammadList) {
  const box = document.getElementById("cal-day-detail");
  if (!aminList && !mohammadList) {
    box.innerHTML = `<span class="muted-small">${jalaliLabel}: تمرینی ثبت نشده.</span>`;
    box.classList.remove("hidden");
    return;
  }

  const parts = [`<div style="margin-bottom:8px;font-weight:600;">📅 ${jalaliLabel}</div>`];
  const addBlock = (name, cls, list) => {
    if (!list) return;
    list.forEach((s) => {
      parts.push(
        `<div style="margin-bottom:6px;"><span class="pill ${cls}">${name}</span> ` +
          `<strong>${escapeHtml(s.title)}</strong> — ` +
          `<span class="en-font">${s.stats?.total_sets || 0} sets • ${(s.stats?.total_volume_kg || 0).toLocaleString("en-US")} kg</span></div>`
      );
    });
  };

  addBlock("Amin", "pill-amin", aminList);
  addBlock("Mohammad", "pill-mohammad", mohammadList);
  box.innerHTML = parts.join("");
  box.classList.remove("hidden");
}

function populateExerciseSelect() {
  const athleteKey = document.getElementById("prog-athlete").value;
  const select = document.getElementById("prog-exercise");
  const counts = new Map();

  getSessions(athleteKey).forEach((s) => {
    (s.exercises || []).forEach((ex) => {
      const name = ex.canonical_name || ex.name;
      counts.set(name, (counts.get(name) || 0) + 1);
    });
  });

  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  if (sorted.length === 0) {
    select.innerHTML = `<option value="">هنوز حرکتی ثبت نشده</option>`;
    return;
  }

  select.innerHTML = sorted
    .map(([name, c]) => `<option value="${escapeHtml(name)}">${escapeHtml(name)} (${c})</option>`)
    .join("");
}

function renderProgressSection() {
  renderProgressChart();
  renderPrBoard();
}

function renderProgressChart() {
  const athleteKey = document.getElementById("prog-athlete").value;
  const exName = document.getElementById("prog-exercise").value;
  const box = document.getElementById("prog-chart-box");

  if (!exName) {
    box.innerHTML = `<p class="empty-note">هنوز حرکتی برای نمایش نمودار ثبت نشده.</p>`;
    return;
  }

  const points = [];
  getSessions(athleteKey).forEach((s) => {
    (s.exercises || []).forEach((ex) => {
      if ((ex.canonical_name || ex.name) === exName) {
        let best1RM = 0;
        let maxW = 0;
        (ex.sets || []).forEach((st) => {
          if (st.weight_kg > maxW) maxW = st.weight_kg;
          const est = calc1RM(st.weight_kg, st.reps);
          if (est > best1RM) best1RM = est;
        });
        if (best1RM > 0) {
          points.push({ date: s.date, est1RM: best1RM, maxW });
        }
      }
    });
  });

  if (points.length === 0) {
    box.innerHTML = `<p class="empty-note">برای این حرکت وزنه ثبت نشده.</p>`;
    return;
  }

  const color = athleteKey === "amin" ? "#f97316" : "#38bdf8";
  const w = 420;
  const h = 150;
  const pad = 26;
  const vals = points.map((p) => p.est1RM);
  const minV = Math.min(...vals) * 0.9;
  const maxV = Math.max(...vals) * 1.08 || 10;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? w / 2
        : pad + (idx / (points.length - 1)) * (w - pad * 2);
    const y = h - pad - ((p.est1RM - minV) / (maxV - minV || 1)) * (h - pad * 2);
    return { x, y, ...p };
  });

  const poly = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const dots = coords
    .map(
      (c) => `
      <circle cx="${c.x}" cy="${c.y}" r="4.5" fill="${color}" />
      <text x="${c.x}" y="${c.y - 9}" fill="#e2e8f0" font-size="10" text-anchor="middle">${c.est1RM}kg</text>
    `
    )
    .join("");

  box.innerHTML = `
    <div style="width:100%;">
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block;">
        <polyline fill="none" stroke="${color}" stroke-width="2.5" points="${poly}" />
        ${dots}
      </svg>
      <div class="muted-small" style="text-align:center;margin-top:4px;">
        نمودار تخمین <span class="en-font">1RM</span> برای <span class="en-font">${escapeHtml(exName)}</span>
      </div>
    </div>
  `;
}

function renderPrBoard() {
  const athleteKey = document.getElementById("prog-athlete").value;
  const listEl = document.getElementById("pr-board-list");
  const best = new Map();

  getSessions(athleteKey).forEach((s) => {
    (s.exercises || []).forEach((ex) => {
      const name = ex.canonical_name || ex.name;
      let maxW = 0;
      let max1RM = 0;
      (ex.sets || []).forEach((st) => {
        if (st.weight_kg > maxW) maxW = st.weight_kg;
        const est = calc1RM(st.weight_kg, st.reps);
        if (est > max1RM) max1RM = est;
      });
      if (maxW <= 0) return;
      const cur = best.get(name);
      if (!cur || maxW > cur.maxW || (maxW === cur.maxW && max1RM > cur.max1RM)) {
        best.set(name, { name, maxW, max1RM });
      }
    });
  });

  const rows = Array.from(best.values()).sort((a, b) => b.maxW - a.maxW).slice(0, 10);
  if (rows.length === 0) {
    listEl.innerHTML = `<p class="empty-note">هنوز رکوردی ثبت نشده.</p>`;
    return;
  }

  listEl.innerHTML = rows
    .map(
      (r) => `
      <div class="pr-row">
        <span class="en-font">${escapeHtml(r.name)}</span>
        <strong class="en-font">${r.maxW} kg <span class="muted-small">(1RM ≈ ${r.max1RM})</span></strong>
      </div>
    `
    )
    .join("");
}

// -------------------- بخش ۴: تاریخچه تمرین‌ها --------------------

function renderHistory() {
  const container = document.getElementById("history-list");
  const combined = [];

  if (state.historyFilter === "all" || state.historyFilter === "amin") {
    getSessions("amin").forEach((s) => combined.push({ athlete: "amin", name: "Amin", session: s }));
  }
  if (state.historyFilter === "all" || state.historyFilter === "mohammad") {
    getSessions("mohammad").forEach((s) =>
      combined.push({ athlete: "mohammad", name: "Mohammad", session: s })
    );
  }

  combined.sort((a, b) => getSessionTimestamp(b.session) - getSessionTimestamp(a.session));

  if (combined.length === 0) {
    container.innerHTML = `<div class="panel"><p class="empty-note">هنوز تمرین باشگاهی ثبت نشده.</p></div>`;
    return;
  }

  container.innerHTML = combined
    .slice(0, 20)
    .map(({ athlete, name, session }) => {
      const pillCls = athlete === "amin" ? "pill-amin" : "pill-mohammad";
      const cardCls = athlete === "amin" ? "card-amin" : "card-mohammad";
      const exHtml = (session.exercises || [])
        .map((ex) => {
          const sets = (ex.sets || [])
            .map((st) => (st.weight_kg > 0 ? `${st.weight_kg}×${st.reps}` : `${st.reps}`))
            .join(" , ");
          return `
            <div class="ex-item">
              <span class="en-font">${escapeHtml(ex.canonical_name || ex.name)}</span>
              <span class="ex-sets">${escapeHtml(sets)}</span>
            </div>
          `;
        })
        .join("");

      return `
        <article class="session-card ${cardCls}">
          <div class="session-top">
            <span class="pill ${pillCls}">${name}</span>
            <span class="muted-small">${formatJalaliDateStr(session.date)}</span>
          </div>
          <h3>${escapeHtml(session.title)}</h3>
          <div class="session-meta">
            <span>${toFaDigits(session.exercises?.length || 0)} حرکت</span>
            <span>${toFaDigits(session.stats?.total_sets || 0)} ست</span>
            <span class="en-font">${(session.stats?.total_volume_kg || 0).toLocaleString("en-US")} kg</span>
          </div>
          <div class="ex-list">${exHtml}</div>
          ${session.coach_note ? `<div class="coach-box">💡 ${escapeHtml(session.coach_note)}</div>` : ""}
        </article>
      `;
    })
    .join("");
}

// -------------------- ابزارهای کمکی و تبدیل تقویم شمسی --------------------

function getSessionTimestamp(s) {
  return new Date(s.logged_at || `${s.date}T12:00:00Z`).getTime();
}

function getRecentSessions(sessions, days) {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return sessions.filter((s) => getSessionTimestamp(s) >= cutoff);
}

function groupSessionsByDate(sessions) {
  const map = {};
  sessions.forEach((s) => {
    if (!s.date) return;
    if (!map[s.date]) map[s.date] = [];
    map[s.date].push(s);
  });
  return map;
}

function calc1RM(w, r) {
  if (!w || !r) return 0;
  if (r === 1) return w;
  return Math.round(w * (1 + r / 30) * 10) / 10;
}

function toFaDigits(num) {
  return String(num).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatJalaliDateStr(isoDate) {
  const m = String(isoDate || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return isoDate || "";
  const [jy, jm, jd] = gregorianToJalali(Number(m[1]), Number(m[2]), Number(m[3]));
  return `${toFaDigits(jd)} ${PERSIAN_MONTHS[jm - 1]} ${toFaDigits(jy)}`;
}

function formatJalaliDateFromDate(dateObj) {
  const [jy, jm, jd] = gregorianToJalali(
    dateObj.getFullYear(),
    dateObj.getMonth() + 1,
    dateObj.getDate()
  );
  return `${toFaDigits(jd)} ${PERSIAN_MONTHS[jm - 1]} ${toFaDigits(jy)}`;
}

function isJalaliLeap(jy) {
  return (((((jy - (jy > 0 ? 474 : 473)) % 2820) + 474) + 38) * 682) % 2816 < 682;
}

function getJalaliMonthLength(jy, jm) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeap(jy) ? 30 : 29;
}

function gregorianToJalali(gy, gm, gd) {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    gdm[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}

function jalaliToGregorian(jy, jm, jd) {
  jy += 1595;
  let days =
    -355668 +
    365 * jy +
    Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const salA = [0, 31, (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (gm = 1; gm <= 12 && gd > salA[gm]; gm++) {
    gd -= salA[gm];
  }
  return [gy, gm, gd];
}
