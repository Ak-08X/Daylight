const defaultSchedule = [
  { time: "5:00 AM", title: "Wake up & get ready", kind: "Morning routine", duration: "30 min" },
  { time: "5:30 AM", title: "Study session", kind: "Focused work", duration: "45 min" },
  { time: "6:15 AM", title: "Short break", kind: "Rest and reset", duration: "10 min" },
  { time: "6:25 AM", title: "Morning activity", kind: "Movement or hobby", duration: "45 min" },
  { time: "7:10 AM", title: "Breakfast", kind: "Refuel and recover", duration: "35 min" },
  { time: "7:45 AM", title: "Study session", kind: "Focused work", duration: "50 min" },
  { time: "8:35 AM", title: "Free time", kind: "Your time", duration: "30 min" }
];

const storageKeys = {
  tasks: "daylight-tasks-v1",
  schedule: "daylight-schedule-v1",
  focus: "daylight-focus-minutes-v1",
  focusHistory: "daylight-focus-history-v1",
  weeklyGoal: "daylight-weekly-goal-v1",
  theme: "daylight-theme-v1",
  alarm: "daylight-alarm-enabled-v1"
};

function load(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const todayKey = dateKey(new Date());
let tasks = load(storageKeys.tasks, []);
let schedule = load(storageKeys.schedule, defaultSchedule);
let focusHistory = load(storageKeys.focusHistory, {});
if (!Array.isArray(tasks)) tasks = [];
if (!Array.isArray(schedule)) schedule = defaultSchedule;
if (!focusHistory || typeof focusHistory !== "object" || Array.isArray(focusHistory)) focusHistory = {};
const legacyFocusMinutes = load(storageKeys.focus, 0);
if (focusHistory[todayKey] === undefined && Number.isFinite(legacyFocusMinutes) && legacyFocusMinutes > 0) {
  focusHistory[todayKey] = legacyFocusMinutes;
}
let focusMinutes = Number(focusHistory[todayKey]) || 0;
let weeklyGoal = Number(load(storageKeys.weeklyGoal, 300));
if (!Number.isFinite(weeklyGoal) || weeklyGoal < 30 || weeklyGoal > 3000) weeklyGoal = 300;

function saveData() {
  localStorage.setItem(storageKeys.tasks, JSON.stringify(tasks));
  localStorage.setItem(storageKeys.schedule, JSON.stringify(schedule));
  localStorage.setItem(storageKeys.focus, JSON.stringify(focusMinutes));
  localStorage.setItem(storageKeys.focusHistory, JSON.stringify(focusHistory));
  localStorage.setItem(storageKeys.weeklyGoal, JSON.stringify(weeklyGoal));
}

function showView(view, updateAddress = true) {
  const allowedViews = ["overview", "schedule", "tasks", "focus"];
  if (!allowedViews.includes(view)) view = "overview";

  document.querySelectorAll("[data-page-view]").forEach((page) => {
    const isActive = page.dataset.pageView === view;
    page.classList.toggle("active", isActive);
    page.hidden = !isActive;
  });

  document.querySelectorAll("[data-view-target]").forEach((link) => {
    const isActive = link.dataset.viewTarget === view;
    if (link.classList.contains("nav-link")) {
      link.classList.toggle("active", isActive);
      if (isActive) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  });

  if (updateAddress && location.hash !== `#${view}`) history.pushState(null, "", `#${view}`);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll("[data-view-target]").forEach((control) => {
  control.addEventListener("click", (event) => {
    event.preventDefault();
    showView(control.dataset.viewTarget);
  });
});
window.addEventListener("hashchange", () => showView(location.hash.slice(1), false));

function renderTasks() {
  const list = $("#taskList");
  list.innerHTML = "";
  $("#taskEmpty").hidden = tasks.length > 0;

  tasks.forEach((task, index) => {
    const row = document.createElement("div");
    row.className = `task-row${task.done ? " done" : ""}`;
    row.innerHTML = `
      <input class="task-check" type="checkbox" ${task.done ? "checked" : ""} aria-label="Mark ${escapeHtml(task.title)} complete">
      <span class="task-name">${escapeHtml(task.title)}</span>
      <span class="priority ${escapeHtml(task.priority)}">${escapeHtml(task.priority)}</span>
      <button class="delete-task" aria-label="Delete ${escapeHtml(task.title)}">×</button>
    `;
    row.querySelector(".task-check").addEventListener("change", (event) => {
      tasks[index].done = event.target.checked;
      saveData();
      renderTasks();
      renderStats();
    });
    row.querySelector(".delete-task").addEventListener("click", () => {
      tasks.splice(index, 1);
      saveData();
      renderTasks();
      renderStats();
    });
    list.appendChild(row);
  });

  $("#taskCount").textContent = `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}`;
}

function renderSchedule() {
  const list = $("#scheduleList");
  list.innerHTML = "";
  schedule.forEach((block, index) => {
    const row = document.createElement("div");
    row.className = "schedule-row";
    row.innerHTML = `
      <span class="schedule-time">${escapeHtml(block.time)}</span>
      <span class="schedule-dot"></span>
      <span class="schedule-title">${escapeHtml(block.title)}<small class="schedule-kind">${escapeHtml(block.kind)}</small></span>
      <span class="schedule-duration">${escapeHtml(block.duration)}</span>
      <span class="schedule-actions"><button class="schedule-edit" aria-label="Edit ${escapeHtml(block.title)}">Edit</button><button class="schedule-delete" aria-label="Remove ${escapeHtml(block.title)}">×</button></span>
    `;
    row.querySelector(".schedule-edit").addEventListener("click", () => {
      const title = prompt("Activity name", block.title);
      if (title === null || !title.trim()) return;
      const time = prompt("Start time", block.time);
      if (time === null || !time.trim()) return;
      const duration = prompt("How long?", block.duration);
      if (duration === null || !duration.trim()) return;
      const kind = prompt("Short description", block.kind);
      if (kind === null) return;
      schedule[index] = { title: title.trim(), time: time.trim(), duration: duration.trim(), kind: kind.trim() || "My plan" };
      saveData();
      renderSchedule();
    });
    row.querySelector(".schedule-delete").addEventListener("click", () => {
      schedule.splice(index, 1);
      saveData();
      renderSchedule();
    });
    list.appendChild(row);
  });
  renderStats();
}

function renderStats() {
  const complete = tasks.filter((task) => task.done).length;
  $("#taskProgress").textContent = `${complete}/${tasks.length}`;
  $("#taskProgressBar").style.width = tasks.length ? `${(complete / tasks.length) * 100}%` : "0%";
  $("#focusTotal").textContent = `${focusMinutes} min`;
  const upcoming = schedule[0];
  $("#nextTitle").textContent = upcoming?.title || "Your day is open";
  $("#nextTime").textContent = upcoming ? `${upcoming.time} · ${upcoming.duration}` : "Add a block below";
  renderWeeklyProgress();
}

function renderWeeklyProgress() {
  const chart = $("#weeklyChart");
  const days = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    days.push({ date, minutes: Number(focusHistory[dateKey(date)]) || 0 });
  }

  const total = days.reduce((sum, day) => sum + day.minutes, 0);
  const percentage = Math.min(100, (total / Math.max(weeklyGoal, 1)) * 100);
  $("#weeklyMinutes").textContent = `${total} min`;
  $("#weeklyGoalLabel").textContent = `${weeklyGoal} min`;
  $("#weeklyGoalInput").value = weeklyGoal;
  $("#weeklyProgressBar").style.width = `${percentage}%`;
  chart.innerHTML = "";

  const maxMinutes = Math.max(60, ...days.map((day) => day.minutes));
  days.forEach(({ date, minutes }) => {
    const column = document.createElement("div");
    column.className = "week-day";
    const bar = document.createElement("div");
    bar.className = `week-bar${dateKey(date) === todayKey ? " today" : ""}`;
    bar.style.height = `${Math.max(5, (minutes / maxMinutes) * 100)}%`;
    bar.title = `${minutes} focused minutes`;
    const amount = document.createElement("span");
    amount.className = "week-amount";
    amount.textContent = minutes ? `${minutes}m` : "—";
    const label = document.createElement("span");
    label.className = "week-label";
    label.textContent = new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(date);
    column.append(amount, bar, label);
    chart.appendChild(column);
  });
}

$("#taskForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("#taskInput");
  const title = input.value.trim();
  if (!title) return;
  tasks.push({ title, priority: $("#taskPriority").value, done: false });
  input.value = "";
  saveData();
  renderTasks();
  renderStats();
  input.focus();
});

$("#goalForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const requestedGoal = Number($("#weeklyGoalInput").value);
  if (!Number.isFinite(requestedGoal) || requestedGoal < 30 || requestedGoal > 3000) {
    $("#weeklyGoalInput").value = weeklyGoal;
    return;
  }
  weeklyGoal = requestedGoal;
  saveData();
  renderWeeklyProgress();
});

$("#addBlockButton").addEventListener("click", () => {
  const time = prompt("What time does this block start? (e.g. 11:00 AM)");
  if (!time?.trim()) return;
  const title = prompt("What will you work on?");
  if (!title?.trim()) return;
  const duration = prompt("How long? (e.g. 30 min)", "30 min") || "30 min";
  schedule.push({ time: time.trim(), title: title.trim(), kind: "My plan", duration: duration.trim() });
  saveData();
  renderSchedule();
});

$("#todayDate").textContent = new Intl.DateTimeFormat(undefined, {
  weekday: "short", month: "short", day: "numeric"
}).format(new Date());

let focusLength = 25;
let breakLength = 5;
let activeFocusLength = focusLength;
let timerSeconds = focusLength * 60;
let timerRunning = false;
let isBreak = false;
let timerInterval = null;
let alarmAudioContext = null;

function prepareAlarmAudio() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  if (!alarmAudioContext) alarmAudioContext = new AudioContextClass();
  if (alarmAudioContext.state === "suspended") alarmAudioContext.resume().catch(() => {});
}

function playAlarm() {
  if (!$("#alarmEnabled").checked || !alarmAudioContext) return;
  const startAt = alarmAudioContext.currentTime;
  const sound = $("#alarmSound")?.value || "chime";
  if (sound === "silent") return;
  const notes = sound === "bell" ? [1046, 784, 1046] : sound === "digital" ? [520, 520, 780] : [880, 660, 880];
  notes.forEach((frequency, index) => {
    const start = startAt + index * 0.28;
    const oscillator = alarmAudioContext.createOscillator();
    const volume = alarmAudioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(0.18, start + 0.025);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.23);
    oscillator.connect(volume);
    volume.connect(alarmAudioContext.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.24);
  });
}

function notifyTimerComplete(title, message) {
  playAlarm();
  if (typeof showAnimeNotification === "function") showAnimeNotification(title, message);
  else if ("Notification" in window && Notification.permission === "granted") new Notification(title, { body: message });
}

function updateTimerDisplay() {
  const minutes = Math.floor(timerSeconds / 60).toString().padStart(2, "0");
  const seconds = (timerSeconds % 60).toString().padStart(2, "0");
  const value = `${minutes}:${seconds}`;
  $("#timerDisplay").textContent = value;
  const miniTime = $("#miniTime");
  if (miniTime) miniTime.textContent = value;
}

function setTimerPhase(phase) {
  isBreak = phase === "break";
  timerSeconds = (isBreak ? breakLength : focusLength) * 60;
  $("#timerMode").textContent = isBreak ? "Focus session done. Take a proper little break." : "Break over. Ready for another focus session?";
  $("#timerToggle").textContent = isBreak ? "Start break" : "Start focus";
  updateTimerDisplay();
}

function startTimer() {
  prepareAlarmAudio();
  if (!isBreak) activeFocusLength = focusLength;
  timerRunning = true;
  if (!isBreak) startWebsiteBlock(Math.ceil(timerSeconds / 60));
  $("#miniPlayer").hidden = false;
  $("#miniTitle").textContent = isBreak ? "Break time" : "Focus session";
  $("#miniSubtitle").textContent = isBreak ? "Recharge before the next level" : "Stay in your zone";
  $("#miniPause").textContent = "Ⅱ";
  $("#timerToggle").textContent = "Pause";
  timerInterval = setInterval(() => {
    timerSeconds -= 1;
    updateTimerDisplay();

    if (timerSeconds <= 0) {
      clearInterval(timerInterval);
      timerRunning = false;
      stopWebsiteBlock();
      $("#miniPlayer").hidden = true;
      if (!isBreak) {
        notifyTimerComplete("Focus session complete", `Time for a ${breakLength}-minute break.`);
        focusMinutes = (Number(focusHistory[todayKey]) || 0) + activeFocusLength;
        focusHistory[todayKey] = focusMinutes;
        saveData();
        renderStats();
        setTimerPhase("break");
      } else {
        notifyTimerComplete("Break complete", "Your next focus session is ready when you are.");
        setTimerPhase("focus");
      }
    }
  }, 1000);
}

$("#timerToggle").addEventListener("click", () => {
  if (timerRunning) {
    clearInterval(timerInterval);
    timerRunning = false;
    pauseWebsiteBlock();
    $("#miniPause").textContent = "▶";
    $("#timerToggle").textContent = "Resume";
    return;
  }
  startTimer();
});

$("#timerReset").addEventListener("click", () => {
  clearInterval(timerInterval);
  timerRunning = false;
  stopWebsiteBlock();
  $("#miniPlayer").hidden = true;
  isBreak = false;
  timerSeconds = focusLength * 60;
  $("#timerMode").textContent = "Ready when you are.";
  $("#timerToggle").textContent = "Start focus";
  updateTimerDisplay();
});

$("#focusLength").addEventListener("change", (event) => {
  focusLength = Number(event.target.value);
  if (!timerRunning && !isBreak) {
    timerSeconds = focusLength * 60;
    updateTimerDisplay();
  }
});
$("#breakLength").addEventListener("change", (event) => {
  breakLength = Number(event.target.value);
  if (!timerRunning && isBreak) {
    timerSeconds = breakLength * 60;
    updateTimerDisplay();
  }
});

$("#alarmEnabled").checked = load(storageKeys.alarm, true);
$("#alarmEnabled").addEventListener("change", (event) => {
  localStorage.setItem(storageKeys.alarm, JSON.stringify(event.target.checked));
});
$("#focusMode").addEventListener("change", (event) => {
  document.body.classList.toggle("focus-mode", event.target.checked);
});
$("#themeButton").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem(storageKeys.theme, document.body.classList.contains("dark") ? "dark" : "light");
});

if (load(storageKeys.theme, "light") === "dark") document.body.classList.add("dark");
renderTasks();
renderSchedule();
updateTimerDisplay();
showView(location.hash.slice(1) || "overview", false);


// Daylight 2.0: mini player, Spotify embed, anime notifications and Chrome blocking.
const extraKeys = { sites: "daylight-blocked-sites-v2", spotify: "daylight-spotify-link-v2", style: "daylight-notification-style-v2", sound: "daylight-alarm-sound-v2", message: "daylight-custom-message-v2", block: "daylight-block-enabled-v2" };
let blockedSites = load(extraKeys.sites, ["youtube.com", "instagram.com"]);
if (!Array.isArray(blockedSites)) blockedSites = [];
const extensionAvailable = () => typeof chrome !== "undefined" && !!chrome.runtime && !!chrome.runtime.sendMessage;
function extensionMessage(message) {
  if (!extensionAvailable()) return;
  try { chrome.runtime.sendMessage(message, () => { void chrome.runtime.lastError; }); } catch (_) {}
}
function renderBlockedSites() {
  const holder = $("#blockedSites"); if (!holder) return;
  holder.innerHTML = "";
  blockedSites.forEach((site, index) => {
    const chip = document.createElement("span"); chip.className = "site-chip";
    const name = document.createElement("span"); name.textContent = site;
    const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "×"; remove.setAttribute("aria-label", `Remove ${site}`);
    remove.addEventListener("click", () => { blockedSites.splice(index, 1); localStorage.setItem(extraKeys.sites, JSON.stringify(blockedSites)); renderBlockedSites(); extensionMessage({ type: "UPDATE_SITES", sites: blockedSites }); });
    chip.append(name, remove); holder.appendChild(chip);
  });
  const status = $("#blockerStatus");
  if (status) status.textContent = extensionAvailable() ? "Chrome extension connected. These sites can be blocked during focus." : "Chrome extension not detected. Install Daylight's extension to enforce website blocking.";
}
function cleanDomain(raw) {
  let value = raw.trim().toLowerCase();
  if (!value) return "";
  try { if (!value.includes("://")) value = `https://${value}`; return new URL(value).hostname.replace(/^www\./, ""); } catch (_) { return ""; }
}
$("#addSite")?.addEventListener("click", () => {
  const input = $("#siteInput"); const domain = cleanDomain(input.value);
  if (!domain || !domain.includes(".")) { input.focus(); input.setCustomValidity("Enter a valid website, like youtube.com"); input.reportValidity(); return; }
  input.setCustomValidity(""); if (!blockedSites.includes(domain)) blockedSites.push(domain);
  localStorage.setItem(extraKeys.sites, JSON.stringify(blockedSites)); input.value = ""; renderBlockedSites(); extensionMessage({ type: "UPDATE_SITES", sites: blockedSites });
});
$("#siteInput")?.addEventListener("keydown", e => { if (e.key === "Enter") $("#addSite").click(); });
function startWebsiteBlock(minutes) {
  if (!$("#blockDuringFocus")?.checked || !blockedSites.length) return;
  extensionMessage({ type: "START_BLOCK", sites: blockedSites, durationMinutes: minutes });
  const status = $("#blockerStatus"); if (status && extensionAvailable()) status.textContent = `Blocking ${blockedSites.length} selected site(s) for this focus session. You can cancel anytime.`;
}
function stopWebsiteBlock() { extensionMessage({ type: "STOP_BLOCK" }); }
function pauseWebsiteBlock() { extensionMessage({ type: "PAUSE_BLOCK" }); }
$("#cancelBlock")?.addEventListener("click", () => { stopWebsiteBlock(); const status = $("#blockerStatus"); if (status) status.textContent = "Website blocking cancelled."; });
$("#blockDuringFocus")?.addEventListener("change", e => localStorage.setItem(extraKeys.block, JSON.stringify(e.target.checked)));
if ($("#blockDuringFocus")) $("#blockDuringFocus").checked = load(extraKeys.block, true);
renderBlockedSites();

function loadSpotifyEmbed(raw) {
  const wrap = $("#spotifyFrameWrap"); let url;
  try { url = new URL(raw); } catch (_) { wrap.innerHTML = '<div class="spotify-placeholder">Paste a valid Spotify link first.</div>'; return; }
  if (!/(^|\.)spotify\.com$/.test(url.hostname)) { wrap.innerHTML = '<div class="spotify-placeholder">Please use an open.spotify.com link.</div>'; return; }
  const parts = url.pathname.split("/").filter(Boolean); const type = parts[0]; const id = parts[1];
  if (!["track", "album", "playlist", "episode", "show"].includes(type) || !id) { wrap.innerHTML = '<div class="spotify-placeholder">Use a Spotify track, album, playlist or episode link.</div>'; return; }
  const frame = document.createElement("iframe"); frame.src = `https://open.spotify.com/embed/${type}/${encodeURIComponent(id)}?utm_source=generator&theme=0`; frame.title = "Spotify player"; frame.loading = "lazy"; frame.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
  wrap.replaceChildren(frame); localStorage.setItem(extraKeys.spotify, raw);
}
$("#loadSpotify")?.addEventListener("click", () => loadSpotifyEmbed($("#spotifyLink").value));
const savedSpotify = load(extraKeys.spotify, ""); if (savedSpotify && $("#spotifyLink")) { $("#spotifyLink").value = savedSpotify; loadSpotifyEmbed(savedSpotify); }
if ($("#notificationStyle")) $("#notificationStyle").value = load(extraKeys.style, "anime");
if ($("#alarmSound")) $("#alarmSound").value = load(extraKeys.sound, "chime");
if ($("#customMessage")) $("#customMessage").value = load(extraKeys.message, "");

function showAnimeNotification(title, body) {
  const style = $("#notificationStyle")?.value || load(extraKeys.style, "anime");
  const custom = $("#customMessage")?.value || load(extraKeys.message, "");
  const titles = { anime: "✦ SYSTEM ALERT · " + title, minimal: title, quest: "⚔ QUEST UPDATE · " + title };
  const message = custom || body;
  if ("Notification" in window && Notification.permission === "granted") new Notification(titles[style] || title, { body: message, icon: "" });
  else { const status = $("#timerMode"); if (status) status.textContent = `${titles[style] || title} — ${message}`; }
}
$("#notificationStyle")?.addEventListener("change", e => localStorage.setItem(extraKeys.style, JSON.stringify(e.target.value)));
$("#alarmSound")?.addEventListener("change", e => localStorage.setItem(extraKeys.sound, JSON.stringify(e.target.value)));
$("#customMessage")?.addEventListener("change", e => localStorage.setItem(extraKeys.message, JSON.stringify(e.target.value)));
$("#testNotification")?.addEventListener("click", async () => {
  if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission();
  showAnimeNotification("Focus protocol ready", "Your next level starts now. You have got this!");
});
$("#miniPause")?.addEventListener("click", () => $("#timerToggle").click());
$("#miniExpand")?.addEventListener("click", () => { showView("focus"); document.querySelector("#view-focus")?.scrollIntoView({ behavior: "smooth" }); });
