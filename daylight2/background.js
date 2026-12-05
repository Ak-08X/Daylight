const RELEASE_ALARM = "daylight-release-block";
async function setRules(sites) {
  const current = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = current.map(rule => rule.id);
  const addRules = (sites || []).filter(Boolean).map((domain, index) => ({
    id: index + 1,
    priority: 1,
    action: { type: "redirect", redirect: { extensionPath: "/blocked.html" } },
    condition: { requestDomains: [domain], resourceTypes: ["main_frame"] }
  }));
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  await chrome.storage.local.set({ daylightBlockedSites: sites || [], daylightBlockActive: addRules.length > 0 });
}
async function stopBlock() {
  await chrome.alarms.clear(RELEASE_ALARM);
  await setRules([]);
  await chrome.storage.local.remove("daylightBlockExpiresAt");
}
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    if (message?.type === "START_BLOCK") {
      const sites = [...new Set((message.sites || []).map(s => String(s).toLowerCase().replace(/^www\./, "")).filter(s => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s)))];
      const duration = Math.max(1, Math.min(600, Number(message.durationMinutes) || 25));
      await setRules(sites);
      const expiresAt = Date.now() + duration * 60 * 1000;
      await chrome.storage.local.set({ daylightBlockExpiresAt: expiresAt });
      await chrome.alarms.create(RELEASE_ALARM, { when: expiresAt });
      sendResponse({ ok: true, count: sites.length });
    } else if (message?.type === "PAUSE_BLOCK" || message?.type === "STOP_BLOCK") {
      // Pausing or cancelling the focus timer must never leave websites blocked indefinitely.
      await stopBlock();
      sendResponse({ ok: true });
    } else if (message?.type === "UPDATE_SITES") {
      await chrome.storage.local.set({ daylightBlockedSites: message.sites || [] });
      sendResponse({ ok: true });
    }
  })().catch(error => sendResponse({ ok: false, error: String(error) }));
  return true;
});
chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === RELEASE_ALARM) stopBlock(); });
chrome.runtime.onStartup.addListener(async () => {
  const data = await chrome.storage.local.get("daylightBlockExpiresAt");
  if (data.daylightBlockExpiresAt && data.daylightBlockExpiresAt <= Date.now()) await stopBlock();
});
