// service_worker.js

const MIN_MIN = 1;
const MAX_MIN = 6;
const STORAGE_KEYS = {
  ENABLED: "rar_enabled",
  NEXT_AT: "rar_nextAt" // timestamp in ms
};

let intervalId = null;

// utility: random minutes between MIN_MIN and MAX_MIN (inclusive)
function randomMinutes() {
  return Math.floor(Math.random() * (MAX_MIN - MIN_MIN + 1)) + MIN_MIN;
}

function scheduleNextReload() {
  const mins = randomMinutes();
  const nextAt = Date.now() + mins * 60_000;
  // create an alarm to fire for reload
  chrome.alarms.create("rar_reload", { when: nextAt });
  // also store
  chrome.storage.local.set({ [STORAGE_KEYS.NEXT_AT]: nextAt });
  updateBadge(nextAt);
  return nextAt;
}

function updateBadge(nextAt) {
  if (!nextAt) {
    chrome.action.setBadgeText({ text: "" });
    chrome.action.setBadgeBackgroundColor({ color: [0,0,0,0] });
    return;
  }
  const secsRemaining = Math.max(0, Math.round((nextAt - Date.now()) / 1000));
  const mins = Math.floor(secsRemaining / 60);
  // show minutes on badge (if 0 show "0")
  const text = String(mins);
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: [80, 70, 200, 255] });
}

// when alarm fires
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === "rar_reload") {
    // reload current active tab of current window
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tabs && tabs[0] && tabs[0].id) {
        chrome.tabs.reload(tabs[0].id);
      }
    } catch (e) {
      console.error("Reload error:", e);
    }
    // schedule next if still enabled
    chrome.storage.local.get(STORAGE_KEYS.ENABLED, (res) => {
      if (res[STORAGE_KEYS.ENABLED]) {
        scheduleNextReload();
      } else {
        chrome.storage.local.remove(STORAGE_KEYS.NEXT_AT);
        updateBadge(null);
      }
    });
  }
});

// update badge periodically (minute-based) because service worker might be unloaded if idle.
// We'll also set a periodic alarm every 1 minute to wake worker to update badge.
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "rar_tick") {
    chrome.storage.local.get(STORAGE_KEYS.NEXT_AT, (res) => {
      updateBadge(res[STORAGE_KEYS.NEXT_AT]);
    });
  }
});

// On install / startup: ensure tick alarm exists
chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("rar_tick", { periodInMinutes: 1 });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create("rar_tick", { periodInMinutes: 1 });
});

// messages from popup
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.action === "start") {
    chrome.storage.local.set({ [STORAGE_KEYS.ENABLED]: true }, () => {
      const nextAt = scheduleNextReload();
      sendResponse({ nextAt });
    });
    // keep channel open for async response
    return true;
  }
  if (msg?.action === "stop") {
    chrome.storage.local.set({ [STORAGE_KEYS.ENABLED]: false }, () => {
      chrome.alarms.clear("rar_reload");
      chrome.storage.local.remove(STORAGE_KEYS.NEXT_AT);
      updateBadge(null);
      sendResponse({ stopped: true });
    });
    return true;
  }
  if (msg?.action === "getStatus") {
    chrome.storage.local.get([STORAGE_KEYS.ENABLED, STORAGE_KEYS.NEXT_AT], (res) => {
      sendResponse({
        enabled: !!res[STORAGE_KEYS.ENABLED],
        nextAt: res[STORAGE_KEYS.NEXT_AT] || null
      });
    });
    return true;
  }
});
