import { DAILY_TEMPLATES, getDailyMissions, MISSIONS, resolveMission } from "./src/missions.js";

const telegram = window.Telegram?.WebApp;
const initData = telegram?.initData || "";
const today = new Date().toISOString().slice(0, 10);
const localKey = "red-shadow-preview-v1";
const state = { user: { firstName: "Agent" }, completions: [], alerts: [], xp: 0, level: 1 };
let filter = "all";
let toastTimer;

telegram?.ready();
telegram?.expand();

function readPreview() {
  try {
    const saved = JSON.parse(localStorage.getItem(localKey) || "{}");
    state.completions = Array.isArray(saved.completions) ? saved.completions : [];
    state.alerts = Array.isArray(saved.alerts) ? saved.alerts : [];
  } catch {
    state.completions = [];
    state.alerts = [];
  }
  state.user.firstName = "Agent";
  updateProgress();
}

function savePreview() {
  localStorage.setItem(localKey, JSON.stringify({
    completions: state.completions,
    alerts: state.alerts
  }));
}

function updateProgress() {
  state.xp = state.completions.reduce((sum, item) => sum + (resolveMission(item.id)?.xp || 0), 0);
  state.level = Math.floor(state.xp / 100) + 1;
}

async function api(action, payload = {}) {
  const response = await fetch("/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData, action, ...payload })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The service could not complete that request.");
  return data;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2800);
}

function isComplete(id) {
  return state.completions.some((item) => item.id === id);
}

function missionCard(mission) {
  const completed = isComplete(mission.id);
  return `<article class="mission-card${completed ? " completed" : ""}">
    <div class="mission-top"><span class="category-tag">${escapeHtml(mission.category)}</span><span class="xp-tag">+${mission.xp} XP</span></div>
    <h3>${escapeHtml(mission.title)}</h3><p>${escapeHtml(mission.description)}</p>
    <button class="button ${completed ? "" : "button-primary"}" data-complete="${escapeHtml(mission.id)}" ${completed ? "disabled" : ""}>${completed ? "✓ Completed" : "Mark complete"}</button>
  </article>`;
}

function renderMissions() {
  const daily = getDailyMissions(today);
  const all = [...daily, ...MISSIONS];
  document.querySelector("#daily-preview").innerHTML = daily.slice(0, 3).map(missionCard).join("");
  const visible = filter === "daily" ? daily : filter === "standard" ? MISSIONS : all;
  document.querySelector("#mission-list").innerHTML = visible.map(missionCard).join("");
}

function renderHistory() {
  const history = [...state.completions].sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
  const list = (items) => items.length
    ? items.map((item) => {
      const mission = resolveMission(item.id);
      if (!mission) return "";
      return `<article class="history-row"><span class="history-check" aria-hidden="true">✓</span><div class="history-detail"><strong>${escapeHtml(mission.title)}</strong><small>Completed ${escapeHtml(formatDate(item.completedAt))}</small></div><span class="history-xp">+${mission.xp} XP</span></article>`;
    }).join("")
    : '<div class="empty-state">No completed missions yet. Your next step is waiting.</div>';
  document.querySelector("#history-list").innerHTML = list(history);
  const alerts = [...state.alerts].sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt));
  document.querySelector("#alert-history").innerHTML = alerts.length
    ? alerts.map((item) => `<article class="history-row"><span class="history-check" aria-hidden="true">${item.status === "delivered" ? "✓" : "!"}</span><div class="history-detail"><strong>Trusted check-in · ${escapeHtml(item.status)}</strong><small>${escapeHtml(formatDate(item.sentAt))}</small></div><span class="history-xp">${Number(item.delivered)}/${Number(item.total)} delivered</span></article>`).join("")
    : '<div class="empty-state">No alert requests have been sent.</div>';
}

function renderProfile() {
  const name = state.user.firstName || "Agent";
  const handle = state.user.username ? `@${state.user.username}` : "Telegram Mini App";
  document.querySelector("#agent-name").textContent = name;
  document.querySelector("#profile-name").textContent = name;
  document.querySelector("#profile-handle").textContent = handle;
  document.querySelector("#avatar-initials").textContent = [...name][0]?.toUpperCase() || "A";
  document.querySelector("#xp-value").textContent = String(state.xp);
  document.querySelector("#profile-xp").textContent = `${state.xp} XP`;
  document.querySelector("#completed-value").textContent = String(state.completions.length);
  document.querySelector("#level-value").textContent = String(state.level).padStart(2, "0");
  document.querySelector("#profile-level").textContent = String(state.level).padStart(2, "0");
  document.querySelector("#daily-count").textContent = String(DAILY_TEMPLATES.length).padStart(2, "0");
}

function render() {
  updateProgress();
  renderProfile();
  renderMissions();
  renderHistory();
}

function goTo(tab) {
  document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view.id === tab));
  document.querySelectorAll(".nav-item").forEach((button) => button.classList.toggle("active", button.dataset.tab === tab));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function confirmAlert() {
  const prompt = "Send a check-in request to your configured trusted recipients? This is not an emergency-service alert.";
  if (typeof telegram?.showConfirm === "function") {
    return new Promise((resolve) => telegram.showConfirm(prompt, resolve));
  }
  return Promise.resolve(window.confirm(prompt));
}

document.querySelector("#today-label").textContent = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(new Date());
document.querySelectorAll("[data-tab]").forEach((button) => button.addEventListener("click", () => goTo(button.dataset.tab)));
document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => goTo(button.dataset.go)));
document.querySelectorAll("[data-filter]").forEach((button) => button.addEventListener("click", () => {
  filter = button.dataset.filter;
  document.querySelectorAll("[data-filter]").forEach((item) => item.classList.toggle("selected", item === button));
  renderMissions();
}));

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-complete]");
  if (!button || button.disabled) return;
  const missionId = button.dataset.complete;
  button.disabled = true;
  try {
    if (initData) {
      const result = await api("complete_mission", { missionId });
      Object.assign(state, result.state);
    } else {
      if (!isComplete(missionId)) state.completions.push({ id: missionId, completedAt: new Date().toISOString() });
      savePreview();
    }
    render();
    showToast("Mission logged. XP added to your record.");
  } catch (error) {
    button.disabled = false;
    showToast(error.message);
  }
});

document.querySelector("#send-alert").addEventListener("click", async (event) => {
  if (!initData) {
    document.querySelector("#alert-feedback").textContent = "Open this Mini App in Telegram to request a trusted check-in.";
    return;
  }
  const confirmed = await confirmAlert();
  if (!confirmed) return;
  const button = event.currentTarget;
  button.disabled = true;
  document.querySelector("#alert-feedback").textContent = "Sending to configured trusted recipients…";
  try {
    const result = await api("send_alert", { confirmed: true });
    Object.assign(state, result.state);
    document.querySelector("#alert-feedback").textContent = `Delivery status: ${result.delivery.delivered} of ${result.delivery.total} recipients received the check-in.`;
    render();
  } catch (error) {
    document.querySelector("#alert-feedback").textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

if (initData) {
  try {
    const result = await api("get_state");
    Object.assign(state, result.state);
    document.querySelector("#preview-banner").hidden = true;
  } catch (error) {
    document.querySelector("#preview-banner").hidden = false;
    document.querySelector("#preview-banner").textContent = error.message;
  }
} else {
  document.querySelector("#preview-banner").hidden = false;
  readPreview();
}
render();
