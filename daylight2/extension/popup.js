const status = document.getElementById("status");
function refreshStatus() {
  chrome.storage.local.get(["daylightBlockActive", "daylightBlockedSites"], data => {
    status.textContent = data.daylightBlockActive
      ? `Blocking ${(data.daylightBlockedSites || []).length} selected site(s). You can release them below.`
      : "No active website block.";
  });
}
refreshStatus();
document.getElementById("unblock").addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "STOP_BLOCK" }, response => {
    void chrome.runtime.lastError;
    refreshStatus();
    document.getElementById("unblock").textContent = response?.ok ? "All websites unblocked ✓" : "Try again";
  });
});
document.getElementById("open").addEventListener("click", () => chrome.tabs.create({ url: chrome.runtime.getURL("index.html") }));
