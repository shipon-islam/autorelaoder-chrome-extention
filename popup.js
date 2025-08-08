// popup.js

const toggleBtn = document.getElementById("toggleBtn");
const enabledText = document.getElementById("enabledText");
const countdownEl = document.getElementById("countdown");

let countdownInterval = null;

function formatMMSS(seconds) {
  const mm = Math.floor(seconds / 60).toString().padStart(2, "0");
  const ss = (seconds % 60).toString().padStart(2, "0");
  return `${mm}:${ss}`;
}

function startLocalCountdown(nextAt) {
  if (countdownInterval) clearInterval(countdownInterval);
  function tick() {
    const now = Date.now();
    const secs = Math.max(0, Math.round((nextAt - now) / 1000));
    countdownEl.textContent = formatMMSS(secs);
    if (secs <= 0) {
      // will be re-scheduled by background; clear until next status fetched
      clearInterval(countdownInterval);
      countdownInterval = null;
      // fetch new status after small delay to update UI
      setTimeout(fetchStatus, 1000);
    }
  }
  tick();
  countdownInterval = setInterval(tick, 1000);
}

function setUI(enabled, nextAt) {
  enabledText.textContent = enabled ? "Yes" : "No";
  toggleBtn.textContent = enabled ? "Stop" : "Start";
  if (enabled && nextAt) {
    startLocalCountdown(nextAt);
  } else {
    if (countdownInterval) clearInterval(countdownInterval);
    countdownInterval = null;
    countdownEl.textContent = "--:--";
  }
}

function fetchStatus() {
  chrome.runtime.sendMessage({ action: "getStatus" }, (res) => {
    if (chrome.runtime.lastError) {
      console.error(chrome.runtime.lastError);
      return;
    }
    setUI(res.enabled, res.nextAt);
  });
}

toggleBtn.addEventListener("click", () => {
  toggleBtn.disabled = true;
  chrome.runtime.sendMessage({ action: toggleBtn.textContent.toLowerCase() }, (resp) => {
    // small delay to allow background to schedule
    setTimeout(() => {
      fetchStatus();
      toggleBtn.disabled = false;
    }, 300);
  });
});

// init
fetchStatus();
