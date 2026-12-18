async function getCurrentTab() {
  const [tab] = await browser.tabs.query({
    active: true,
    lastFocusedWindow: true,
  });
  return tab;
}

async function injectCurrent(file) {
  const tab = await getCurrentTab();
  if (!tab) {
    console.warn("[Image Downloader] [popup] no active tab to inject into");
    return;
  }
  console.info("[Image Downloader] [popup] injecting action menu", {
    tabId: tab.id,
    file,
  });
  await browser.scripting.executeScript({
    target: { tabId: tab.id },
    files: [`inject/${file}`],
  });
  document.getElementById("status").textContent = "Action menu opened";
}

async function sendAction(text) {
  console.info("[Image Downloader] [popup] sending action");
  await browser.runtime.sendMessage({ type: "action", text });
  document.getElementById("status").textContent = "Action started";
}

document.querySelectorAll("[data-action]").forEach((button) => {
  button.addEventListener("click", () => {
    const action = button.dataset.action;
    const operation =
      action === "menu"
        ? injectCurrent("selectAction.js")
        : sendAction(action);
    Promise.resolve(operation).catch((error) => {
      console.error("[Image Downloader] [popup] action failed", {
        action,
        error,
      });
      document.getElementById("status").textContent =
        "Action failed; see the extension console.";
    });
  });
});
