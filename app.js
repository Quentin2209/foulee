const STORAGE_KEY = "foulee-data-v1";

const state = loadState();
let toastTimer;

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      runs: Array.isArray(saved.runs) ? saved.runs : [],
      strength: Array.isArray(saved.strength) ? saved.strength : [],
      coachSettings: {
        endpoint: typeof saved.coachSettings?.endpoint === "string" ? saved.coachSettings.endpoint : "",
        accessToken: typeof saved.coachSettings?.accessToken === "string" ? saved.coachSettings.accessToken : "",
        daysPerWeek: [2, 3, 4, 5, 6].includes(Number(saved.coachSettings?.daysPerWeek)) ? Number(saved.coachSettings.daysPerWeek) : 3,
        goal: typeof saved.coachSettings?.goal === "string" ? saved.coachSettings.goal : ""
      },
      coachAdvice: saved.coachAdvice && typeof saved.coachAdvice === "object" ? saved.coachAdvice : null,
      coachGeneratedAt: typeof saved.coachGeneratedAt === "string" ? saved.coachGeneratedAt : ""
    };
  } catch (error) {
    console.error("Impossible de lire les données locales.", error);
    return {
      runs: [],
      strength: [],
      coachSettings: { endpoint: "", accessToken: "", daysPerWeek: 3, goal: "" },
      coachAdvice: null,
      coachGeneratedAt: ""
    };
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error("Impossible d’enregistrer les données locales.", error);
    showToast("Stockage indisponible : exportez vos données et libérez de l’espace.");
    throw error;
  }
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function number(value) {
  if (value === "" || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isoToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function asDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateLabel(value, options = { day: "numeric", month: "short", year: "numeric" }) {
  const date = asDate(value);
  return date ? new Intl.DateTimeFormat("fr-FR", options).format(date) : "Date inconnue";
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  const whole = Math.round(seconds);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  return h ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min${s ? ` ${String(s).padStart(2, "0")} s` : ""}`;
}

function parseDuration(value) {
  if (value === "" || value == null) return null;
  const parts = String(value).trim().split(":").map(Number);
  if (!parts.length || parts.some(part => !Number.isFinite(part) || part < 0)) return null;
  if (parts.length === 1) return parts[0] * 60;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function formatPace(secondsPerKm) {
  if (!Number.isFinite(secondsPerKm) || secondsPerKm <= 0) return "—";
  const total = Math.round(secondsPerKm);
  return `${Math.floor(total / 60)}′${String(total % 60).padStart(2, "0")}″`;
}

function paceSeconds(value) {
  if (value === "" || value == null) return null;
  const parts = String(value).trim().split(":").map(Number);
  if (parts.length === 1) return parts[0] * 60;
  if (parts.length === 2 && parts.every(Number.isFinite)) return parts[0] * 60 + parts[1];
  return null;
}

function formatKm(value, digits = 1) {
  return Number.isFinite(value) ? `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits }).format(value)} km` : "—";
}

function runTypeLabel(type) {
  return ({
    ef: "Endurance fondamentale",
    fractionne: "Fractionné / intervalles",
    tempo: "Tempo / seuil",
    "sortie-longue": "Sortie longue",
    sl: "Sortie longue",
    autre: "Autre séance"
  })[type] || "Course";
}

function runTitle(run) {
  return run.title || runTypeLabel(run.type);
}

function runDistance(run) {
  return number(run.distance);
}

function runDuration(run) {
  return number(run.durationSeconds) ?? number(run.duration);
}

function runPace(run) {
  const explicit = number(run.paceSeconds);
  if (explicit) return explicit;
  const distance = runDistance(run);
  const duration = runDuration(run);
  return distance > 0 && duration > 0 ? duration / distance : null;
}

function sortNewest(items) {
  return [...items].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function navigate(page) {
  document.querySelectorAll(".view").forEach(view => view.classList.toggle("active", view.id === `view-${page}`));
  document.querySelectorAll(".nav-item, .top-nav-item").forEach(item => item.classList.toggle("active", item.dataset.page === page));
  history.replaceState(null, "", `#${page}`);
  if (page === "statistiques") renderStats();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function runCard(run, withActions = false) {
  const distance = runDistance(run);
  const pace = runPace(run);
  const duration = runDuration(run);
  const isInterval = run.type === "fractionne";
  const details = [];
  if (run.interval?.reps) details.push(`${run.interval.reps} × ${run.interval.workMinutes || "—"} min`);
  if (run.heartRate) details.push(`${run.heartRate} bpm`);
  if (run.rpe !== null && run.rpe !== undefined && run.rpe !== "") details.push(`Effort ${run.rpe}/10`);
  return `<article class="session-card ${isInterval ? "interval" : ""}">
    <div class="session-symbol" aria-hidden="true">${isInterval ? "⌁" : "↗"}</div>
    <div class="session-main"><h3>${escapeHtml(runTitle(run))}</h3><div class="session-sub">${escapeHtml(dateLabel(run.date))}${details.length ? ` · ${details.map(escapeHtml).join(" · ")}` : ""}</div></div>
    <div class="session-numbers">${distance !== null ? `<div><span class="number-value">${formatKm(distance)}</span><span class="number-label">Distance</span></div>` : ""}${duration !== null ? `<div><span class="number-value">${formatDuration(duration)}</span><span class="number-label">Durée</span></div>` : ""}${pace !== null && !isInterval ? `<div class="pace-column"><span class="number-value">${formatPace(pace)}</span><span class="number-label">Allure</span></div>` : ""}</div>
    ${withActions ? `<div class="session-actions"><button class="session-action" data-edit-run="${escapeHtml(run.id)}" aria-label="Modifier ${escapeHtml(runTitle(run))}" title="Modifier">✎</button><button class="session-action destructive" data-delete-run="${escapeHtml(run.id)}" aria-label="Supprimer ${escapeHtml(runTitle(run))}" title="Supprimer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 3v6m4-6v6"/></svg></button></div>` : ""}
  </article>`;
}

function renderDashboard() {
  const today = new Date();
  document.querySelector("#today-label").textContent = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(today).toUpperCase();
  const nowMonth = today.getMonth();
  const nowYear = today.getFullYear();
  const monthRuns = state.runs.filter(run => {
    const date = asDate(run.date);
    return date && date.getMonth() === nowMonth && date.getFullYear() === nowYear;
  });
  const monthDistance = monthRuns.reduce((sum, run) => sum + (runDistance(run) || 0), 0);
  const totalDistance = state.runs.reduce((sum, run) => sum + (runDistance(run) || 0), 0);
  const totalDuration = state.runs.reduce((sum, run) => sum + (runDuration(run) || 0), 0);
  const metrics = [
    { icon: "↗", label: "Distance ce mois", value: formatKm(monthDistance), caption: `${monthRuns.length} course${monthRuns.length === 1 ? "" : "s"}` },
    { icon: "◷", label: "Temps de course", value: formatDuration(totalDuration), caption: "au total" },
    { icon: "◎", label: "Courses", value: state.runs.length, caption: `${formatKm(totalDistance)} parcourus` },
    { icon: "◈", label: "Musculation", value: state.strength.length, caption: "séance(s) notée(s)" }
  ];
  document.querySelector("#dashboard-metrics").innerHTML = metrics.map(metric => `<article class="metric-card"><div class="metric-top"><span>${metric.label}</span><span class="metric-icon">${metric.icon}</span></div><div class="metric-value">${metric.value}</div><div class="metric-caption">${metric.caption}</div></article>`).join("");
  const recent = sortNewest(state.runs).slice(0, 3);
  document.querySelector("#dashboard-recent").innerHTML = recent.length ? recent.map(run => runCard(run)).join("") : `<div class="empty-state"><span>↗</span><h3>Votre première course vous attend.</h3><p>Ajoutez une séance pour commencer votre carnet.</p></div>`;
}

function renderCoachWeek(week, label) {
  const sessions = Array.isArray(week?.sessions) ? week.sessions.slice(0, 6) : [];
  const sessionRows = sessions.length
    ? sessions.map(session => {
      const meta = [
        number(session.distanceKm) !== null ? formatKm(number(session.distanceKm)) : null,
        number(session.durationMinutes) !== null ? `${Math.round(number(session.durationMinutes))} min` : null,
        session.effort
      ].filter(Boolean).map(escapeHtml).join(" · ");
      return `<article class="coach-session"><div class="coach-session-day">${escapeHtml(session.day || "Séance")}</div><div class="coach-session-main"><strong>${escapeHtml(session.title || session.type || "Course")}</strong><span>${meta}</span>${session.details ? `<p>${escapeHtml(session.details)}</p>` : ""}</div></article>`;
    }).join("")
    : `<p class="coach-rest">Pas de séance proposée. Gardez de la place pour récupérer.</p>`;
  const target = number(week?.targetDistanceKm);
  return `<section class="coach-week"><div class="coach-week-heading"><div><p class="eyebrow">${label}</p><h3>${escapeHtml(week?.focus || "Progression régulière")}</h3></div>${target !== null ? `<span class="coach-target">${formatKm(target)}</span>` : ""}</div><div class="coach-sessions">${sessionRows}</div>${week?.recovery ? `<p class="coach-recovery"><span>Récupération</span> ${escapeHtml(week.recovery)}</p>` : ""}</section>`;
}

function renderCoach() {
  const result = document.querySelector("#coach-result");
  const advice = state.coachAdvice;
  if (!advice) {
    result.innerHTML = `<p class="coach-placeholder">Un plan simple, ajusté à vos séances récentes, sans promesse magique. Configurez votre Worker dans <button class="inline-link" data-page="parametres">Plus</button>, puis demandez votre premier programme.</p>`;
    return;
  }
  result.innerHTML = `<div class="coach-advice"><p class="coach-headline">${escapeHtml(advice.headline || "Votre feuille de route")}</p>${advice.summary ? `<p class="coach-summary">${escapeHtml(advice.summary)}</p>` : ""}<div class="coach-weeks">${renderCoachWeek(advice.thisWeek, "CETTE SEMAINE")}${renderCoachWeek(advice.nextWeek, "SEMAINE PROCHAINE")}</div>${advice.safetyNote ? `<p class="coach-safety">${escapeHtml(advice.safetyNote)}</p>` : ""}${state.coachGeneratedAt ? `<p class="coach-generated">Mis à jour le ${escapeHtml(dateLabel(state.coachGeneratedAt.slice(0, 10)))}</p>` : ""}</div>`;
}

function saveCoachSettings() {
  const endpointInput = document.querySelector("#coach-endpoint");
  const endpoint = endpointInput.value.trim().replace(/\/+$/, "");
  if (endpoint) {
    try {
      const url = new URL(endpoint);
      if (url.protocol !== "https:") throw new Error("L’adresse doit commencer par https://.");
    } catch (error) {
      document.querySelector("#settings-message").textContent = error.message || "Adresse du Worker invalide.";
      endpointInput.focus();
      return;
    }
  }
  state.coachSettings = {
    endpoint,
    accessToken: document.querySelector("#coach-token").value.trim(),
    daysPerWeek: Number(document.querySelector("#coach-days").value),
    goal: document.querySelector("#coach-goal").value.trim()
  };
  saveState();
  document.querySelector("#settings-message").textContent = "Configuration du coach enregistrée sur cet appareil.";
  showToast("Configuration du coach enregistrée.");
}

function buildCoachContext() {
  const today = isoToday();
  const windowStart = new Date();
  windowStart.setDate(windowStart.getDate() - 28);
  const windowStartIso = `${windowStart.getFullYear()}-${String(windowStart.getMonth() + 1).padStart(2, "0")}-${String(windowStart.getDate()).padStart(2, "0")}`;
  const recentRuns = sortNewest(state.runs)
    .filter(run => run.date >= windowStartIso && run.date <= today)
    .slice(0, 20)
    .map(run => ({
      date: run.date,
      type: runTypeLabel(run.type),
      distanceKm: runDistance(run),
      durationMinutes: runDuration(run) === null ? null : Math.round(runDuration(run) / 60),
      paceSecondsPerKm: runPace(run) === null ? null : Math.round(runPace(run)),
      perceivedEffort: number(run.rpe)
    }));
  const weeks = periodBuckets("week", 4).map(week => {
    const runs = state.runs.filter(run => {
      const date = asDate(run.date);
      return run.date <= today && date && date >= week.start && date < week.end;
    });
    return {
      weekStarting: week.key,
      runCount: runs.length,
      distanceKm: Number(runs.reduce((sum, run) => sum + (runDistance(run) || 0), 0).toFixed(1))
    };
  });
  const recentStrength = state.strength.filter(workout => workout.date >= windowStartIso && workout.date <= today);
  return {
    today,
    availableRunDaysPerWeek: state.coachSettings.daysPerWeek,
    goal: state.coachSettings.goal,
    recentWeeks: weeks,
    recentRuns,
    strengthSessionsLast28Days: recentStrength.length
  };
}

async function generateCoachAdvice() {
  const endpoint = state.coachSettings.endpoint;
  const status = document.querySelector("#coach-status");
  const button = document.querySelector("#generate-coach");
  if (!endpoint || !state.coachSettings.accessToken) {
    status.textContent = "Configurez d’abord l’adresse et le code privé de votre Worker dans Plus.";
    navigate("parametres");
    document.querySelector(endpoint ? "#coach-token" : "#coach-endpoint").focus();
    return;
  }
  button.disabled = true;
  button.classList.add("loading");
  button.innerHTML = `<span class="coach-spinner" aria-hidden="true"></span> Préparation…`;
  status.textContent = "Analyse de vos dernières semaines en cours…";
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.coachSettings.accessToken}`
      },
      body: JSON.stringify(buildCoachContext()),
      signal: AbortSignal.timeout(45000)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Le service IA a répondu avec le code ${response.status}.`);
    if (!result.advice?.thisWeek || !result.advice?.nextWeek) throw new Error("La réponse du coach est incomplète. Réessayez dans quelques instants.");
    state.coachAdvice = result.advice;
    state.coachGeneratedAt = result.generatedAt || new Date().toISOString();
    saveState();
    renderCoach();
    status.textContent = "Programme préparé à partir de vos séances récentes.";
  } catch (error) {
    console.error("Génération du programme IA impossible.", error);
    status.textContent = `Impossible de générer le programme : ${error.message}`;
  } finally {
    button.disabled = false;
    button.classList.remove("loading");
    button.innerHTML = "<span>✦</span> Actualiser mon programme";
  }
}

function renderRuns() {
  const query = document.querySelector("#run-search").value.trim().toLocaleLowerCase("fr");
  const filter = document.querySelector("#run-filter").value;
  const runs = sortNewest(state.runs).filter(run => {
    const text = `${runTitle(run)} ${run.notes || ""} ${runTypeLabel(run.type)}`.toLocaleLowerCase("fr");
    return (!query || text.includes(query)) && (filter === "all" || run.type === filter || (filter === "sortie-longue" && run.type === "sl"));
  });
  document.querySelector("#run-count").textContent = `${runs.length} séance${runs.length === 1 ? "" : "s"}`;
  document.querySelector("#run-list").innerHTML = runs.map(run => runCard(run, true)).join("");
  document.querySelector("#run-empty").classList.toggle("hidden", runs.length > 0);
}

function periodBuckets(period, count = 12) {
  const now = new Date();
  const buckets = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    const start = period === "week"
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
      : new Date(now.getFullYear(), now.getMonth(), 1);
    if (period === "week") start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - offset * 7);
    else if (period === "month") start.setMonth(start.getMonth() - offset);
    else start.setFullYear(start.getFullYear() - offset);
    if (period === "week") {
      const monday = new Date(start.getFullYear(), start.getMonth(), start.getDate());
      const end = new Date(monday);
      end.setDate(end.getDate() + 7);
      buckets.push({ key: `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`, label: `${monday.getDate()} ${new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(monday)}`, start: monday, end });
    } else if (period === "month") {
      const month = new Date(start.getFullYear(), start.getMonth(), 1);
      buckets.push({ key: `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`, label: new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(month), start: month, end: new Date(month.getFullYear(), month.getMonth() + 1, 1) });
    } else {
      const year = new Date(start.getFullYear(), 0, 1);
      buckets.push({ key: String(year.getFullYear()), label: String(year.getFullYear()), start: year, end: new Date(year.getFullYear() + 1, 0, 1) });
    }
  }
  return buckets;
}

function renderStats() {
  const period = document.querySelector("#stats-period").value;
  const buckets = periodBuckets(period);
  const active = buckets[buckets.length - 1];
  const currentRuns = state.runs.filter(run => {
    const date = asDate(run.date);
    return date && date >= active.start && date < active.end;
  });
  const distance = currentRuns.reduce((sum, run) => sum + (runDistance(run) || 0), 0);
  const duration = currentRuns.reduce((sum, run) => sum + (runDuration(run) || 0), 0);
  const paceValues = currentRuns.filter(run => runPace(run) && runDistance(run) > 0);
  const averagePace = paceValues.length
    ? paceValues.reduce((sum, run) => sum + runPace(run) * runDistance(run), 0) / paceValues.reduce((sum, run) => sum + runDistance(run), 0)
    : null;
  const labels = { week: "Cette semaine", month: "Ce mois-ci", year: "Cette année" };
  document.querySelector("#stats-summary").innerHTML = [
    { label: "Distance", value: formatKm(distance), foot: labels[period] },
    { label: "Temps de course", value: formatDuration(duration), foot: `${currentRuns.length} séance${currentRuns.length === 1 ? "" : "s"}` },
    { label: "Allure moyenne", value: formatPace(averagePace), foot: "sur la période" }
  ].map(item => `<article class="summary-card"><div class="summary-label">${item.label}</div><div class="summary-value">${item.value}</div><div class="summary-foot">${item.foot}</div></article>`).join("");
  const sessionsPerWeek = currentRuns.length ? currentRuns.length / (period === "week" ? 1 : period === "month" ? 4.35 : 52) : 0;
  document.querySelector("#stats-sessions").innerHTML = `<div class="detail-row"><span>Cette période</span><strong>${currentRuns.length}</strong></div><div class="detail-row"><span>Moyenne hebdomadaire</span><strong>${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(sessionsPerWeek)}</strong></div><div class="detail-row"><span>Fractionnés</span><strong>${currentRuns.filter(run => run.type === "fractionne").length}</strong></div>`;
  document.querySelector("#stats-pace").innerHTML = `<div class="detail-row"><span>Allure moyenne</span><strong>${formatPace(averagePace)} /km</strong></div><div class="detail-row"><span>Meilleure allure enregistrée</span><strong>${formatPace(Math.min(...paceValues.map(run => runPace(run)), Infinity))}</strong></div><div class="detail-row"><span>Calories renseignées</span><strong>${currentRuns.reduce((sum, run) => sum + (number(run.calories) || 0), 0) || "—"} kcal</strong></div>`;
  const chartData = buckets.map(bucket => ({
    label: bucket.label,
    value: state.runs.filter(run => {
      const date = asDate(run.date);
      return date && date >= bucket.start && date < bucket.end;
    }).reduce((sum, run) => sum + (runDistance(run) || 0), 0)
  }));
  drawChart(chartData);
  document.querySelector("#chart-labels").innerHTML = chartData.map((item, index) => `<span class="${index % (period === "week" ? 2 : 1) ? "chart-label-muted" : ""}">${index % (period === "week" ? 2 : 1) ? "" : escapeHtml(item.label)}</span>`).join("");
  const breakdown = buckets.slice(-6).reverse().map(bucket => {
    const list = state.runs.filter(run => {
      const date = asDate(run.date);
      return date && date >= bucket.start && date < bucket.end;
    });
    const km = list.reduce((sum, run) => sum + (runDistance(run) || 0), 0);
    const label = period === "week" ? `Semaine du ${dateLabel(bucket.key, { day: "numeric", month: "long" })}` : period === "month" ? new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(bucket.start) : bucket.label;
    return `<div class="breakdown-row"><span>${escapeHtml(label)}</span><span>${list.length} course${list.length === 1 ? "" : "s"}</span><strong>${formatKm(km)}</strong></div>`;
  }).join("");
  document.querySelector("#stats-breakdown").innerHTML = breakdown;
}

function drawChart(data) {
  const canvas = document.querySelector("#distance-chart");
  const context = canvas.getContext("2d");
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.floor(rect.width * ratio));
  canvas.height = Math.max(1, Math.floor(rect.height * ratio));
  context.scale(ratio, ratio);
  const width = rect.width;
  const height = rect.height;
  const pad = { top: 12, right: 7, bottom: 11, left: 34 };
  const plotWidth = width - pad.left - pad.right;
  const plotHeight = height - pad.top - pad.bottom;
  const max = Math.max(5, ...data.map(item => item.value));
  context.clearRect(0, 0, width, height);
  context.font = "10px DM Sans, sans-serif";
  context.textAlign = "right";
  for (let index = 0; index <= 3; index++) {
    const y = pad.top + (plotHeight / 3) * index;
    context.strokeStyle = "#edf0ed";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(pad.left, y);
    context.lineTo(width - pad.right, y);
    context.stroke();
    context.fillStyle = "#929c95";
    context.fillText(`${Math.round(max * (1 - index / 3))}`, pad.left - 7, y + 3);
  }
  const slot = plotWidth / data.length;
  const barWidth = Math.max(5, Math.min(20, slot * .48));
  data.forEach((item, index) => {
    const barHeight = item.value ? Math.max(2, (item.value / max) * plotHeight) : 0;
    const x = pad.left + index * slot + (slot - barWidth) / 2;
    const y = pad.top + plotHeight - barHeight;
    context.fillStyle = item.value ? "#5579e1" : "#edf0f7";
    context.beginPath();
    context.roundRect(x, y, barWidth, barHeight || 2, [4, 4, 1, 1]);
    context.fill();
    if (item.value > 0) {
      context.fillStyle = "#6e7c73";
      context.textAlign = "center";
      context.fillText(new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(item.value), x + barWidth / 2, Math.max(10, y - 5));
    }
  });
  document.querySelector("#chart-empty").classList.toggle("hidden", data.some(item => item.value > 0));
}

function renderStrength() {
  const sessions = sortNewest(state.strength);
  const totalExercises = state.strength.reduce((sum, workout) => sum + (workout.exercises?.length || 0), 0);
  const totalSets = state.strength.reduce((sum, workout) => sum + (workout.exercises || []).reduce((count, exercise) => count + (number(exercise.sets) || 0), 0), 0);
  const totalVolume = state.strength.reduce((sum, workout) => sum + (workout.exercises || []).reduce((count, exercise) => count + (number(exercise.sets) || 0) * (number(exercise.reps) || 0) * (number(exercise.weight) || 0), 0), 0);
  document.querySelector("#strength-summary").innerHTML = [
    { label: "Séances notées", value: state.strength.length },
    { label: "Exercices", value: totalExercises },
    { label: "Séries totales", value: totalSets }
  ].map(item => `<article class="strength-stat"><span>${item.label}</span><strong>${item.value}</strong></article>`).join("");
  document.querySelector("#strength-list").innerHTML = sessions.map(workout => {
    const chips = (workout.exercises || []).map(exercise => `<span class="exercise-chip">${escapeHtml(exercise.name)}${exercise.sets ? ` · ${exercise.sets}×${exercise.reps || "—"}` : ""}${number(exercise.weight) ? ` · ${exercise.weight} kg` : ""}</span>`).join("");
    const tonnage = (workout.exercises || []).reduce((sum, exercise) => sum + (number(exercise.sets) || 0) * (number(exercise.reps) || 0) * (number(exercise.weight) || 0), 0);
    return `<article class="strength-card"><div class="strength-card-top"><div class="strength-title-wrap"><div class="strength-symbol">◈</div><div><h3>${escapeHtml(workout.title || workout.focus || "Séance de musculation")}</h3><p>${escapeHtml(dateLabel(workout.date))} · ${escapeHtml(workout.focus || "Corps complet")}</p></div></div><button class="session-menu" data-edit-strength="${escapeHtml(workout.id)}" aria-label="Modifier ${escapeHtml(workout.title || "la séance")}">···</button></div><div class="strength-meta"><span>${workout.duration ? `${workout.duration} min` : "Durée non notée"}</span><span>${workout.exercises?.length || 0} exercices</span><span>${tonnage ? `${new Intl.NumberFormat("fr-FR").format(tonnage)} kg cumulés` : `Effort ${workout.rpe ?? "—"}/10`}</span></div>${chips ? `<div class="exercise-chips">${chips}</div>` : ""}${workout.notes ? `<p class="session-sub" style="margin:12px 0 0 54px">${escapeHtml(workout.notes)}</p>` : ""}</article>`;
  }).join("");
  document.querySelector("#strength-empty").classList.toggle("hidden", state.strength.length > 0);
}

function openRunForm(run = null) {
  const form = document.querySelector("#run-form");
  form.reset();
  form.elements.id.value = run?.id || "";
  form.elements.date.value = run?.date || isoToday();
  form.elements.type.value = run?.type || "ef";
  form.elements.title.value = run?.title || "";
  form.elements.distance.value = run?.distance ?? "";
  form.elements.duration.value = run?.durationSeconds ? formatClock(run.durationSeconds) : run?.duration ? formatClock(run.duration) : "";
  form.elements.pace.value = run?.paceSeconds ? formatClock(run.paceSeconds) : "";
  form.elements.calories.value = run?.calories ?? "";
  form.elements.heartRate.value = run?.heartRate ?? "";
  form.elements.cadence.value = run?.cadence ?? "";
  form.elements.rpe.value = run?.rpe ?? 5;
  form.elements.notes.value = run?.notes || "";
  form.elements.warmup.value = run?.interval?.warmupMinutes ?? "";
  form.elements.reps.value = run?.interval?.reps ?? "";
  form.elements.work.value = run?.interval?.workMinutes ?? "";
  form.elements.recovery.value = run?.interval?.recoveryMinutes ?? "";
  form.elements.cooldown.value = run?.interval?.cooldownMinutes ?? "";
  document.querySelector("#run-dialog-title").textContent = run ? "Modifier la course" : "Nouvelle course";
  document.querySelector("#run-form button[type=submit]").textContent = run ? "Enregistrer les modifications" : "Enregistrer la course";
  updateRunTypeFields();
  updateRangeLabel(form.elements.rpe, "#rpe-value");
  document.querySelector("#run-dialog").showModal();
}

function formatClock(seconds) {
  if (!Number.isFinite(Number(seconds))) return "";
  const value = Math.round(Number(seconds));
  const h = Math.floor(value / 3600);
  const m = Math.floor((value % 3600) / 60);
  const s = value % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

function updateRunTypeFields() {
  const isInterval = document.querySelector('#run-form [name="type"]').value === "fractionne";
  document.querySelectorAll(".regular-field").forEach(field => field.classList.toggle("hidden", isInterval && field.querySelector('[name="duration"],[name="pace"]')));
  document.querySelector(".interval-fields").classList.toggle("hidden", !isInterval);
}

function updateRangeLabel(input, selector) {
  document.querySelector(selector).textContent = `${input.value} / 10`;
}

function normalizeRun(run) {
  const distance = number(run.distance);
  let durationSeconds = number(run.durationSeconds);
  if (durationSeconds === null && number(run.duration) !== null) {
    durationSeconds = number(run.duration) * (run.durationUnit === "seconds" ? 1 : 60);
  }
  const storedPace = number(run.paceSeconds);
  return {
    id: String(run.id || crypto.randomUUID()),
    date: /^\d{4}-\d{2}-\d{2}$/.test(run.date || "") ? run.date : isoToday(),
    type: run.type === "sl" ? "sortie-longue" : (["ef", "fractionne", "tempo", "sortie-longue", "autre"].includes(run.type) ? run.type : "autre"),
    title: String(run.title || run.name || ""),
    distance,
    durationSeconds,
    paceSeconds: storedPace,
    calories: number(run.calories ?? run.kcal),
    heartRate: number(run.heartRate ?? run.hr),
    cadence: number(run.cadence),
    rpe: number(run.rpe),
    notes: String(run.notes || run.comment || ""),
    interval: run.interval || (run.type === "fractionne" ? {
      reps: number(run.reps),
      workMinutes: number(run.workMinutes),
      recoveryMinutes: number(run.recoveryMinutes),
      warmupMinutes: number(run.warmupMinutes),
      cooldownMinutes: number(run.cooldownMinutes)
    } : null)
  };
}

function submitRun(form) {
  const data = new FormData(form);
  const type = String(data.get("type"));
  const id = String(data.get("id") || crypto.randomUUID());
  const old = state.runs.find(run => run.id === id);
  const durationSeconds = parseDuration(data.get("duration"));
  const pace = paceSeconds(data.get("pace"));
  const run = normalizeRun({
    id,
    date: data.get("date"),
    type,
    title: data.get("title"),
    distance: data.get("distance"),
    durationSeconds,
    paceSeconds: pace,
    calories: data.get("calories"),
    heartRate: data.get("heartRate"),
    cadence: data.get("cadence"),
    rpe: data.get("rpe"),
    notes: data.get("notes"),
    interval: type === "fractionne" ? {
      warmupMinutes: number(data.get("warmup")),
      reps: number(data.get("reps")),
      workMinutes: number(data.get("work")),
      recoveryMinutes: number(data.get("recovery")),
      cooldownMinutes: number(data.get("cooldown"))
    } : null
  });
  if (old) state.runs = state.runs.map(item => item.id === id ? run : item);
  else state.runs.push(run);
  saveState();
  renderAll();
  document.querySelector("#run-dialog").close();
  showToast(old ? "Course mise à jour." : "Course ajoutée à votre carnet.");
}

function exerciseRow(exercise = {}) {
  const row = document.createElement("div");
  row.className = "exercise-row";
  row.innerHTML = `<div class="exercise-row-top"><input class="exercise-name" type="text" placeholder="Nom de l’exercice (ex. Squat)" value="${escapeHtml(exercise.name || "")}" aria-label="Nom de l’exercice"><button type="button" class="remove-exercise" aria-label="Supprimer cet exercice">×</button></div><div class="exercise-fields"><label>Séries<input class="exercise-sets" type="number" min="0" step="1" value="${escapeHtml(exercise.sets ?? "")}" placeholder="3"></label><label>Répétitions<input class="exercise-reps" type="number" min="0" step="1" value="${escapeHtml(exercise.reps ?? "")}" placeholder="10"></label><label>Charge (kg)<input class="exercise-weight" type="number" min="0" step="0.5" value="${escapeHtml(exercise.weight ?? "")}" placeholder="—"></label><label>Repos (s)<input class="exercise-rest" type="number" min="0" step="5" value="${escapeHtml(exercise.restSeconds ?? "")}" placeholder="90"></label></div>`;
  row.querySelector(".remove-exercise").addEventListener("click", () => row.remove());
  return row;
}

function openStrengthForm(workout = null) {
  const form = document.querySelector("#strength-form");
  form.reset();
  form.elements.id.value = workout?.id || "";
  form.elements.date.value = workout?.date || isoToday();
  form.elements.focus.value = workout?.focus || "Corps complet";
  form.elements.title.value = workout?.title || "";
  form.elements.duration.value = workout?.duration ?? "";
  form.elements.rpe.value = workout?.rpe ?? 5;
  form.elements.notes.value = workout?.notes || "";
  const list = document.querySelector("#exercise-list");
  list.replaceChildren();
  (workout?.exercises || [{}]).forEach(exercise => list.append(exerciseRow(exercise)));
  document.querySelector("#strength-dialog-title").textContent = workout ? "Modifier la séance" : "Nouvelle séance";
  document.querySelector("#strength-form button[type=submit]").textContent = workout ? "Enregistrer les modifications" : "Enregistrer la séance";
  updateRangeLabel(form.elements.rpe, "#strength-rpe-value");
  document.querySelector("#strength-dialog").showModal();
}

function submitStrength(form) {
  const data = new FormData(form);
  const id = String(data.get("id") || crypto.randomUUID());
  const old = state.strength.find(workout => workout.id === id);
  const exercises = [...document.querySelectorAll(".exercise-row")].map(row => ({
    name: row.querySelector(".exercise-name").value.trim(),
    sets: number(row.querySelector(".exercise-sets").value),
    reps: number(row.querySelector(".exercise-reps").value),
    weight: number(row.querySelector(".exercise-weight").value),
    restSeconds: number(row.querySelector(".exercise-rest").value)
  })).filter(exercise => exercise.name);
  const workout = {
    id, date: String(data.get("date")), focus: String(data.get("focus")),
    title: String(data.get("title") || ""), duration: number(data.get("duration")),
    rpe: number(data.get("rpe")), notes: String(data.get("notes") || ""), exercises
  };
  if (old) state.strength = state.strength.map(item => item.id === id ? workout : item);
  else state.strength.push(workout);
  saveState();
  renderAll();
  document.querySelector("#strength-dialog").close();
  showToast(old ? "Séance mise à jour." : "Séance de musculation ajoutée.");
}

function normalizeImportedRun(run, index) {
  const durationSeconds = number(run.durationSeconds) ?? number(run.duration);
  const result = normalizeRun({
    ...run,
    id: run.id || `import-${run.date || "run"}-${index}`,
    durationSeconds,
    calories: run.calories ?? run.kcal,
    heartRate: run.heartRate ?? run.hr,
    type: run.type || "autre",
    distance: run.distance
  });
  if (!result.date || result.date === isoToday() && !/^\d{4}-\d{2}-\d{2}$/.test(run.date || "")) return null;
  return result;
}

async function importBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    const runs = Array.isArray(data) ? data : data.runs;
    if (!Array.isArray(runs)) throw new Error("Le fichier ne contient pas de liste de courses.");
    const imported = runs.map(normalizeImportedRun).filter(Boolean);
    if (!imported.length && runs.length) throw new Error("Aucune course valide n’a été trouvée dans le fichier.");
    const ids = new Set(state.runs.map(run => run.id));
    let added = 0;
    imported.forEach(run => {
      if (!ids.has(run.id)) {
        state.runs.push(run);
        ids.add(run.id);
        added++;
      }
    });
    if (Array.isArray(data.strength)) {
      const strengthIds = new Set(state.strength.map(workout => workout.id));
      data.strength.forEach(workout => {
        if (workout && workout.id && !strengthIds.has(workout.id)) state.strength.push(workout);
      });
    }
    saveState();
    renderAll();
    document.querySelector("#settings-message").textContent = `${added} course${added === 1 ? "" : "s"} importée${added === 1 ? "" : "s"}${imported.length - added ? ` · ${imported.length - added} déjà présente${imported.length - added === 1 ? "" : "s"}` : ""}.`;
    showToast(`${added} course${added === 1 ? "" : "s"} importée${added === 1 ? "" : "s"}.`);
  } catch (error) {
    console.error("Import de sauvegarde impossible.", error);
    document.querySelector("#settings-message").textContent = `Import impossible : ${error.message}`;
    showToast("Import impossible. Vérifiez le fichier JSON.");
  }
}

function exportData() {
  const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), runs: state.runs, strength: state.strength }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `foulee-sauvegarde-${isoToday()}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
  showToast("Votre sauvegarde a été téléchargée.");
}

function renderAll() {
  renderDashboard();
  renderCoach();
  renderRuns();
  renderStats();
  renderStrength();
}

document.querySelectorAll('[data-action="new-run"]').forEach(button => button.addEventListener("click", () => openRunForm()));
document.querySelectorAll('[data-action="new-strength"]').forEach(button => button.addEventListener("click", () => openStrengthForm()));
document.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => document.querySelector(`#${button.dataset.close}`).close()));
document.querySelector("#run-form").addEventListener("submit", event => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;
  submitRun(event.currentTarget);
});
document.querySelector("#strength-form").addEventListener("submit", event => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;
  submitStrength(event.currentTarget);
});
document.querySelector('#run-form [name="type"]').addEventListener("change", updateRunTypeFields);
document.querySelector('#run-form [name="rpe"]').addEventListener("input", event => updateRangeLabel(event.currentTarget, "#rpe-value"));
document.querySelector('#strength-form [name="rpe"]').addEventListener("input", event => updateRangeLabel(event.currentTarget, "#strength-rpe-value"));
document.querySelector("#add-exercise").addEventListener("click", () => document.querySelector("#exercise-list").append(exerciseRow()));
document.querySelector("#run-search").addEventListener("input", renderRuns);
document.querySelector("#run-filter").addEventListener("change", renderRuns);
document.querySelector("#stats-period").addEventListener("change", renderStats);
document.querySelector("#import-file").addEventListener("change", event => {
  const [file] = event.currentTarget.files;
  if (file) importBackup(file);
  event.currentTarget.value = "";
});
document.querySelector("#export-data").addEventListener("click", exportData);
document.querySelector("#save-coach-settings").addEventListener("click", saveCoachSettings);
document.querySelector("#generate-coach").addEventListener("click", generateCoachAdvice);
document.querySelector("#coach-endpoint").value = state.coachSettings.endpoint;
document.querySelector("#coach-token").value = state.coachSettings.accessToken;
document.querySelector("#coach-days").value = String(state.coachSettings.daysPerWeek);
document.querySelector("#coach-goal").value = state.coachSettings.goal;
document.addEventListener("click", event => {
  const pageButton = event.target.closest("[data-page]");
  const runButton = event.target.closest("[data-edit-run]");
  const deleteRunButton = event.target.closest("[data-delete-run]");
  const strengthButton = event.target.closest("[data-edit-strength]");
  if (pageButton) navigate(pageButton.dataset.page);
  if (runButton) {
    const run = state.runs.find(item => item.id === runButton.dataset.editRun);
    if (run) openRunForm(run);
  }
  if (deleteRunButton) {
    const run = state.runs.find(item => item.id === deleteRunButton.dataset.deleteRun);
    if (run && window.confirm(`Supprimer la course « ${runTitle(run)} » du ${dateLabel(run.date)} ? Cette action est définitive.`)) {
      state.runs = state.runs.filter(item => item.id !== run.id);
      saveState();
      renderAll();
      showToast("Course supprimée.");
    }
  }
  if (strengthButton) {
    const workout = state.strength.find(item => item.id === strengthButton.dataset.editStrength);
    if (workout) openStrengthForm(workout);
  }
});
window.addEventListener("resize", () => {
  if (document.querySelector("#view-statistiques").classList.contains("active")) renderStats();
});

const initialPage = location.hash.slice(1);
renderAll();
if (["accueil", "courses", "statistiques", "musculation", "parametres"].includes(initialPage)) navigate(initialPage);
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(error => console.error("Service worker indisponible.", error)));
}
