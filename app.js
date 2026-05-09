const STORAGE_KEY = "training-tracker.sessions.v1";

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const ACTIVITIES = ["bjj", "gym"];

const todayISO = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return toISO(d);
};

function toISO(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function fromISO(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function startOfWeek(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - x.getDay()); // Sunday-start
  return x;
}

function daysBetween(a, b) {
  const ms = fromISO(b) - fromISO(a);
  return Math.round(ms / 86400000);
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function save(sessions) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

let sessions = load();

function addSession(s) {
  sessions.push(s);
  sessions.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  save(sessions);
  render();
}

function deleteSession(id) {
  sessions = sessions.filter((s) => s.id !== id);
  save(sessions);
  render();
}

function countInRange(type, start, endInclusive) {
  return sessions.filter((s) => {
    if (type !== "all" && s.type !== type) return false;
    return s.date >= start && s.date <= endInclusive;
  }).length;
}

function computePeriodStats() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const today = toISO(now);
  const weekStart = toISO(startOfWeek(now));
  const monthStart = toISO(new Date(now.getFullYear(), now.getMonth(), 1));
  const yearStart = toISO(new Date(now.getFullYear(), 0, 1));

  for (const t of ["all", "bjj", "gym"]) {
    $(`[data-stat="week-${t}"]`).textContent = countInRange(t, weekStart, today);
    $(`[data-stat="month-${t}"]`).textContent = countInRange(t, monthStart, today);
    $(`[data-stat="year-${t}"]`).textContent = countInRange(t, yearStart, today);
  }
}

function uniqueDays(type) {
  const set = new Set();
  for (const s of sessions) {
    if (s.type === type) set.add(s.date);
  }
  return Array.from(set).sort();
}

function computeStreaks(type) {
  const days = uniqueDays(type);
  if (days.length === 0) return { current: 0, longest: 0 };

  let longest = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    if (daysBetween(days[i - 1], days[i]) === 1) {
      run++;
      longest = Math.max(longest, run);
    } else {
      run = 1;
    }
  }

  const today = todayISO();
  const last = days[days.length - 1];
  const gap = daysBetween(last, today);
  let current = 0;
  if (gap <= 1) {
    current = 1;
    for (let i = days.length - 2; i >= 0; i--) {
      if (daysBetween(days[i], days[i + 1]) === 1) current++;
      else break;
    }
  }
  return { current, longest };
}

function renderStreaks() {
  for (const t of ACTIVITIES) {
    const { current, longest } = computeStreaks(t);
    $(`[data-stat="current-${t}"]`).textContent = current;
    $(`[data-stat="longest-${t}"]`).textContent = longest;
  }
}

function renderHeatmap() {
  const container = $("#heatmap");
  container.innerHTML = "";

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = today;
  const start = new Date(end);
  start.setDate(start.getDate() - 364);
  const gridStart = startOfWeek(start);

  const byDate = new Map();
  for (const s of sessions) {
    const entry = byDate.get(s.date) || { bjj: 0, gym: 0, mins: 0, items: [] };
    entry[s.type] = (entry[s.type] || 0) + 1;
    entry.mins += Number(s.duration) || 0;
    entry.items.push(s);
    byDate.set(s.date, entry);
  }

  const totalDays = Math.round((end - gridStart) / 86400000) + 1;
  const weeks = Math.ceil(totalDays / 7);

  for (let w = 0; w < weeks; w++) {
    for (let dow = 0; dow < 7; dow++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      const cellDate = new Date(gridStart);
      cellDate.setDate(cellDate.getDate() + w * 7 + dow);
      if (cellDate < gridStart || cellDate > end) {
        cell.style.visibility = "hidden";
        container.appendChild(cell);
        continue;
      }
      const iso = toISO(cellDate);
      cell.dataset.date = iso;
      const entry = byDate.get(iso);
      if (entry) {
        const act = entry.bjj && entry.gym ? "both" : entry.bjj ? "bjj" : "gym";
        cell.dataset.act = act;
        const total = entry.bjj + entry.gym;
        cell.dataset.lvl = String(Math.min(4, total));
        cell.dataset.tip = buildTip(iso, entry);
      } else {
        cell.dataset.tip = `${formatNiceDate(iso)} — no sessions`;
      }
      container.appendChild(cell);
    }
  }
}

function buildTip(iso, entry) {
  const parts = [];
  if (entry.bjj) parts.push(`${entry.bjj} BJJ`);
  if (entry.gym) parts.push(`${entry.gym} Gym`);
  const mins = entry.mins ? ` · ${entry.mins} min` : "";
  return `${formatNiceDate(iso)} — ${parts.join(", ")}${mins}`;
}

function formatNiceDate(iso) {
  return fromISO(iso).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function renderHistory() {
  const list = $("#history");
  const empty = $("#history-empty");
  list.innerHTML = "";
  $("#history-count").textContent = `${sessions.length} session${sessions.length === 1 ? "" : "s"}`;
  empty.hidden = sessions.length > 0;

  for (const s of sessions) {
    const li = document.createElement("li");

    const badge = document.createElement("span");
    badge.className = `badge ${s.type}`;
    badge.textContent = s.type.toUpperCase();

    const date = document.createElement("span");
    date.className = "date";
    date.textContent = formatNiceDate(s.date);

    const notes = document.createElement("span");
    notes.className = "notes" + (s.notes ? "" : " empty");
    notes.textContent = s.notes || "no notes";

    const duration = document.createElement("span");
    duration.className = "duration";
    duration.textContent = s.duration ? `${s.duration} min` : "";

    const del = document.createElement("button");
    del.type = "button";
    del.className = "icon delete";
    del.textContent = "Delete";
    del.addEventListener("click", () => {
      if (confirm("Delete this session?")) deleteSession(s.id);
    });

    li.append(badge, date, notes, duration, del);
    list.appendChild(li);
  }
}

function render() {
  computePeriodStats();
  renderStreaks();
  renderHeatmap();
  renderHistory();
}

function setupForm() {
  const form = $("#log-form");
  $("#date").value = todayISO();
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const type = form.querySelector('input[name="type"]:checked').value;
    const date = $("#date").value;
    const durationRaw = $("#duration").value.trim();
    const duration = durationRaw ? Math.max(1, Math.min(600, parseInt(durationRaw, 10) || 0)) : null;
    const notes = $("#notes").value.trim();
    if (!date) return;

    addSession({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2),
      type,
      date,
      duration,
      notes,
    });

    $("#duration").value = "";
    $("#notes").value = "";
    $("#date").value = todayISO();
  });
}

function setupTooltip() {
  const tip = $("#tooltip");
  const heatmap = $("#heatmap");
  heatmap.addEventListener("mouseover", (e) => {
    const cell = e.target.closest(".cell");
    if (!cell || !cell.dataset.tip) return;
    tip.textContent = cell.dataset.tip;
    tip.hidden = false;
  });
  heatmap.addEventListener("mousemove", (e) => {
    if (tip.hidden) return;
    tip.style.left = `${e.clientX + 12}px`;
    tip.style.top = `${e.clientY + 12}px`;
  });
  heatmap.addEventListener("mouseleave", () => {
    tip.hidden = true;
  });
}

function setupExportImport() {
  $("#export-btn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(sessions, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `training-tracker-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  const fileInput = $("#import-file");
  $("#import-btn").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const incoming = JSON.parse(text);
      if (!Array.isArray(incoming)) throw new Error("invalid format");
      const valid = incoming.filter(
        (s) =>
          s &&
          ACTIVITIES.includes(s.type) &&
          typeof s.date === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(s.date),
      );
      if (!confirm(`Import ${valid.length} sessions? This will replace current data.`)) return;
      sessions = valid.map((s) => ({
        id: s.id || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()),
        type: s.type,
        date: s.date,
        duration: s.duration ?? null,
        notes: s.notes ?? "",
      }));
      sessions.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      save(sessions);
      render();
    } catch (err) {
      alert("Could not import file: " + err.message);
    } finally {
      fileInput.value = "";
    }
  });
}

setupForm();
setupTooltip();
setupExportImport();
render();
