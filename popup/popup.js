const STATE_KEY = "nmp:enabled";
const checkbox = document.getElementById("nmp-enabled");

chrome.storage.sync.get(STATE_KEY, (res) => {
  checkbox.checked = res[STATE_KEY] !== false; // default on
});

checkbox.addEventListener("change", () => {
  chrome.storage.sync.set({ [STATE_KEY]: checkbox.checked });
});
