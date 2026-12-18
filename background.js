const LOG_PREFIX = "[Image Downloader]";
const SUPPORTED_BOARDS = [
  "gelbooru.com",
  "rule34.xxx",
  "lolibooru.moe",
  "yande.re",
];
const SUPPORTED_URL_PATTERNS = SUPPORTED_BOARDS.flatMap((domain) => [
  `*://${domain}/*`,
  `*://*.${domain}/*`,
]);

function logInfo(area, message, details = {}) {
  console.info(`${LOG_PREFIX} [${area}] ${message}`, details);
}

function logWarn(area, message, details = {}) {
  console.warn(`${LOG_PREFIX} [${area}] ${message}`, details);
}

function logError(area, message, error, details = {}) {
  console.error(`${LOG_PREFIX} [${area}] ${message}`, details, error);
}

function siteForUrl(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "unknown site";
  }
}

function runAction(name, operation) {
  logInfo(name, "started");
  Promise.resolve()
    .then(operation)
    .then(() => logInfo(name, "finished"))
    .catch((error) => logError(name, "failed", error));
}

function supportedBoardForHost(host) {
  return SUPPORTED_BOARDS.find(
    (domain) => host === domain || host.endsWith(`.${domain}`),
  );
}

async function getCurrentTab() {
  const [tab] = await browser.tabs.query({
    active: true,
    lastFocusedWindow: true,
  });
  return tab;
}

async function waitForTabComplete(tabId, timeoutMs = 30000) {
  const tab = await browser.tabs.get(tabId);
  if (tab.status === "complete") return tab;

  logInfo("page-load", "waiting for current tab to finish loading", { tabId });
  return new Promise((resolve, reject) => {
    let timeout;
    const cleanup = () => {
      clearTimeout(timeout);
      browser.tabs.onUpdated.removeListener(onUpdated);
      browser.tabs.onRemoved.removeListener(onRemoved);
    };
    const onUpdated = (updatedTabId, changeInfo, updatedTab) => {
      if (updatedTabId !== tabId || changeInfo.status !== "complete") return;
      cleanup();
      resolve(updatedTab);
    };
    const onRemoved = (removedTabId) => {
      if (removedTabId !== tabId) return;
      cleanup();
      reject(new Error(`Tab ${tabId} closed before loading completed`));
    };

    browser.tabs.onUpdated.addListener(onUpdated);
    browser.tabs.onRemoved.addListener(onRemoved);
    timeout = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for tab ${tabId} to load`));
    }, timeoutMs);

    browser.tabs.get(tabId).then((currentTab) => {
      if (currentTab.status === "complete") {
        cleanup();
        resolve(currentTab);
      }
    }).catch((error) => {
      cleanup();
      reject(error);
    });
  });
}

function isSupportedUrl(url) {
  if (!url) return false;
  try {
    return Boolean(supportedBoardForHost(new URL(url).hostname));
  } catch {
    return false;
  }
}

async function getAllTabs() {
  const tabs = await browser.tabs.query({ url: SUPPORTED_URL_PATTERNS });
  return tabs.filter((tab) => isSupportedUrl(tab.url));
}

function injectJS(tab, file) {
  if (!tab?.id) {
    logWarn("injection", "skipped because the tab is unavailable", { file });
    return Promise.resolve([]);
  }
  logInfo("injection", "injecting script", { tabId: tab.id, file });
  return browser.scripting
    .executeScript({
      target: { tabId: tab.id },
      files: ["inject/" + file],
    })
    .catch((error) => {
      logError("injection", "script injection failed", error, {
        tabId: tab.id,
        file,
        site: siteForUrl(tab.url),
      });
      throw error;
    });
}

async function injectCurrJS(file) {
  let tab = await getCurrentTab();
  if (!tab) {
    logWarn("injection", "no active tab available", { file });
    return;
  }
  if (tab.status !== "complete") tab = await waitForTabComplete(tab.id);
  return injectJS(tab, file);
}

async function workOnTabs() {
  const tabs = await getAllTabs();
  logInfo("open-images", "processing supported tabs", { count: tabs.length });
  const results = await Promise.allSettled(
    tabs.map((tab) => injectJS(tab, "openImage.js")),
  );
  const failures = results.filter((result) => result.status === "rejected").length;
  logInfo("open-images", "finished processing tabs", {
    count: tabs.length,
    failures,
  });
}

function isImageUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname;
    const hasImageExtension = /\.(jpg|jpeg|png|gif|webp|avif|mp4|webm)$/i.test(parsed.pathname);
    return (
      (host.endsWith(".gelbooru.com") && parsed.pathname.includes("/images/")) ||
      (host.endsWith(".rule34.xxx") && parsed.pathname.includes("/images/")) ||
      (host.endsWith(".yande.re") && parsed.pathname.includes("/image")) ||
      (isSupportedUrl(url) && hasImageExtension)
    );
  } catch {
    return false;
  }
}

function filenameForUrl(url) {
  try {
    const parsed = new URL(url);
    const name = parsed.pathname.split("/").filter(Boolean).pop();
    if (!name) return "image";
    return decodeURIComponent(name).replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_");
  } catch {
    return "image";
  }
}

const downloadJobs = new Map();
const completedDownloads = new Set();
const DOWNLOAD_TAB_KEY_PREFIX = "download-tab:";

function downloadTabKey(downloadId) {
  return `${DOWNLOAD_TAB_KEY_PREFIX}${downloadId}`;
}

async function rememberDownloadTab(downloadId, tabId) {
  downloadJobs.set(downloadId, tabId);
  try {
    await browser.storage.local.set({ [downloadTabKey(downloadId)]: tabId });
  } catch (error) {
    logError("download", "could not persist source tab association", error, {
      downloadId,
      tabId,
    });
  }
}

async function getDownloadTab(downloadId) {
  const cachedTabId = downloadJobs.get(downloadId);
  if (cachedTabId != null) return cachedTabId;

  try {
    const stored = await browser.storage.local.get(downloadTabKey(downloadId));
    const tabId = stored[downloadTabKey(downloadId)];
    if (typeof tabId === "number") downloadJobs.set(downloadId, tabId);
    return typeof tabId === "number" ? tabId : undefined;
  } catch (error) {
    logError("download", "could not read source tab association", error, {
      downloadId,
    });
    return undefined;
  }
}

async function forgetDownloadTab(downloadId) {
  downloadJobs.delete(downloadId);
  try {
    await browser.storage.local.remove(downloadTabKey(downloadId));
  } catch (error) {
    logError("download", "could not clear source tab association", error, {
      downloadId,
    });
  }
}

async function closeCompletedDownload(downloadId, tabId) {
  if (completedDownloads.has(downloadId)) return;
  completedDownloads.add(downloadId);
  try {
    await browser.tabs.remove(tabId);
  } catch (error) {
    logWarn("download", "could not close completed image tab", { tabId, error });
  } finally {
    await forgetDownloadTab(downloadId);
  }
}

async function downloadAll() {
  const tabs = await getAllTabs();
  const imageTabs = tabs.filter((tab) => isImageUrl(tab.url));
  logInfo("download", "starting downloads for open image tabs", {
    supportedTabs: tabs.length,
    imageTabs: imageTabs.length,
  });
  const results = await Promise.allSettled(imageTabs.map(startTabDownload));
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      logError("download", "could not start download for image tab", result.reason, {
        tabId: imageTabs[index].id,
        site: siteForUrl(imageTabs[index].url),
      });
    }
  });
}

async function startTabDownload(tab) {
  if (!tab.url) throw new Error("Image tab has no URL");
  let referrer;
  if (tab.openerTabId != null) {
    try {
      const opener = await browser.tabs.get(tab.openerTabId);
      referrer = opener.url;
    } catch (error) {
      logWarn("download", "could not read image tab opener", {
        tabId: tab.id,
        openerTabId: tab.openerTabId,
        error,
      });
    }
  }

  const parsedUrl = new URL(tab.url);
  const boardHost = supportedBoardForHost(parsedUrl.hostname);
  if (!referrer && boardHost) referrer = `https://${boardHost}/`;
  return startDownload(
    tab.url,
    tab.id,
    filenameForUrl(tab.url),
    referrer,
  );
}

async function startDownload(url, tabId, filename, referrer) {
  if (!isImageUrl(url)) throw new Error("Unsupported image URL");
  const options = { url, filename, saveAs: false };
  if (referrer) options.headers = [{ name: "Referer", value: referrer }];

  logInfo("download", "requesting browser download", {
    site: siteForUrl(url),
    tabId,
    hasReferrer: Boolean(referrer),
  });
  try {
    const downloadId = await browser.downloads.download(options);
    if (tabId != null) {
      await rememberDownloadTab(downloadId, tabId);
      try {
        const [item] = await browser.downloads.search({ id: downloadId });
        if (item?.state === "complete") {
          await closeCompletedDownload(downloadId, tabId);
        } else if (item?.state === "interrupted") {
          await forgetDownloadTab(downloadId);
        }
      } catch (error) {
        logWarn("download", "could not inspect download state", {
          downloadId,
          error,
        });
      }
    }
    logInfo("download", "browser accepted download", {
      downloadId,
      site: siteForUrl(url),
      tabId,
    });
    return downloadId;
  } catch (error) {
    logError("download", "browser rejected download request", error, {
      site: siteForUrl(url),
      tabId,
    });
    throw error;
  }
}

async function search(modifiersText) {
  const tab = await getCurrentTab();
  if (!tab) {
    logWarn("search", "no active tab available");
    return;
  }
  logInfo("search", "applying search modifiers", {
    tabId: tab.id,
    site: siteForUrl(tab.url),
  });
  const results = await browser.scripting.executeScript({
    target: { tabId: tab.id },
    args: [modifiersText],
    func: (input) => {
      const textBox =
        document.getElementById("tags-search") ||
        document.getElementById("tags");
      if (!textBox) {
        console.warn("[Image Downloader] [search] no supported search input found");
        return false;
      }

      const modifiers = [];
      if (input.includes("u")) modifiers.push("-censored");
      if (input.includes("s")) {
        if (window.location.hostname.includes("gelbooru.com") ||
            window.location.hostname.includes("rule34.xxx")) {
          modifiers.push("sort:score");
        } else {
          modifiers.push("order:score");
        }
      }
      if (modifiers.length) {
        textBox.value = `${textBox.value.trim()} ${modifiers.join(" ")}`.trim();
        textBox.dispatchEvent(new Event("input", { bubbles: true }));
      }

      const form = textBox.closest("form");
      if (form) form.requestSubmit();
      else textBox.nextElementSibling?.click();
      return true;
    },
  });
  if (results?.[0]?.result === false) {
    logWarn("search", "no supported search input found", { tabId: tab.id });
  }
}

function tabError(tab) {
  if (!isSupportedUrl(tab.url)) return false;
  const title = (tab.title || "").toLowerCase();
  return (
    title.includes("problem loading page") ||
    title.includes("429 too many requests") ||
    title.includes("temporarily unavailable") ||
    title === "301 moved permanently"
  );
}

async function reloadErrors(maxAttempts = 10) {
  logInfo("reload-errors", "checking supported tabs", { maxAttempts });
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const tabs = await getAllTabs();
    const errorTabs = tabs.filter(tabError);
    if (errorTabs.length === 0) {
      await workOnTabs();
      logInfo("reload-errors", "no remaining error tabs", { attempt });
      return;
    }
    const reloadableTabs = errorTabs.filter((tab) => tab.status === "complete");
    logInfo("reload-errors", "reloading error tabs", {
      attempt: attempt + 1,
      count: reloadableTabs.length,
      tabIds: reloadableTabs.map((tab) => tab.id),
    });
    const results = await Promise.allSettled(
      reloadableTabs.map((tab) => browser.tabs.reload(tab.id)),
    );
    results.forEach((result, index) => {
      if (result.status === "rejected") {
        logError("reload-errors", "tab reload failed", result.reason, {
          tabId: reloadableTabs[index].id,
        });
      }
    });
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  logWarn("reload-errors", "stopped after retry limit", { maxAttempts });
}

async function removeDuplicates() {
  const allTabs = await getAllTabs();
  const seen = new Set();
  const duplicates = [];
  allTabs.forEach((tab) => {
    if (seen.has(tab.url)) duplicates.push(tab.id);
    else seen.add(tab.url);
  });
  logInfo("duplicates", "removing duplicate supported tabs", {
    total: allTabs.length,
    duplicates: duplicates.length,
  });
  const results = await Promise.allSettled(
    duplicates.map((tabId) => browser.tabs.remove(tabId)),
  );
  results.forEach((result, index) => {
    if (result.status === "rejected") {
      logError("duplicates", "could not remove duplicate tab", result.reason, {
        tabId: duplicates[index],
      });
    }
  });
}

async function openArtistOnAllBoards() {
  const tab = await getCurrentTab();
  if (!tab) {
    logWarn("artist-search", "no active tab available");
    return;
  }
  const results = await browser.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      const artistLinks = Array.from(
        document.querySelectorAll(".tag-type-artist a"),
      );
      return artistLinks
        .map((link) => link.textContent.trim().replaceAll(" ", "_"))
        .find((text) => text && !["+", "–", "?"].includes(text));
    },
  });
  const artist = results?.[0]?.result;
  if (!artist) {
    logWarn("artist-search", "no artist tag found", { tabId: tab.id });
    return;
  }

  const encoded = encodeURIComponent(artist);
  const urls = [
    `https://gelbooru.com/index.php?page=post&s=list&tags=${encoded}`,
    `https://rule34.xxx/index.php?page=post&s=list&tags=${encoded}`,
    `https://lolibooru.moe/post?tags=${encoded}`,
    `https://yande.re/post?tags=${encoded}`,
  ];
  const resultsByBoard = await Promise.allSettled(
    urls.map((url) => browser.tabs.create({ url })),
  );
  const failures = resultsByBoard.filter((result) => result.status === "rejected").length;
  resultsByBoard.forEach((result, index) => {
    if (result.status === "rejected") {
      logError("artist-search", "could not open board search", result.reason, {
        site: siteForUrl(urls[index]),
      });
    }
  });
  logInfo("artist-search", "opened artist searches", {
    boards: urls.length - failures,
    failures,
  });
}

async function sortBySize() {
  const allTabs = await browser.tabs.query({ currentWindow: true });
  const tabs = allTabs.filter((tab) => isSupportedUrl(tab.url));
  logInfo("sort-tabs", "measuring supported tabs", { count: tabs.length });
  const measured = await Promise.all(
    tabs.map(async (tab) => {
      try {
        const results = await browser.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["inject/getArtistRenditions.js"],
        });
        return results?.[0]?.result;
      } catch (error) {
        logError("sort-tabs", "could not measure tab", error, {
          tabId: tab.id,
        });
        return null;
      }
    }),
  );

  const counts = new Map();
  tabs.forEach((tab, index) => {
    if (measured[index]?.count != null) {
      counts.set(tab.id, measured[index].count);
    }
  });

  const sortedIds = [...counts.entries()]
    .sort(([, a], [, b]) => b - a)
    .map(([tabId]) => tabId);
  if (sortedIds.length === 0) {
    logWarn("sort-tabs", "no tabs had a rendition count");
    return;
  }

  const firstSupportedIndex = allTabs.findIndex((tab) =>
    isSupportedUrl(tab.url),
  );
  if (firstSupportedIndex < 0) {
    logWarn("sort-tabs", "no supported tabs are in the current window");
    return;
  }
  await browser.tabs.move(sortedIds, { index: firstSupportedIndex });
  logInfo("sort-tabs", "moved measured tabs into count order", {
    count: sortedIds.length,
  });
}

browser.runtime.onMessage.addListener((message, sender) => {
  if (message.type === "download" && typeof message.url === "string") {
    if (!isImageUrl(message.url)) {
      logWarn("download", "rejected unsupported download URL", {
        site: siteForUrl(message.url),
        tabId: sender.tab?.id,
      });
      return Promise.resolve({
        started: false,
        error: "Unsupported image URL",
      });
    }

    let referrer = message.referrer;
    if (!referrer && sender.tab?.url) {
      try {
        const host = new URL(sender.tab.url).hostname;
        const boardHost = supportedBoardForHost(host) || host;
        referrer = `https://${boardHost}/`;
      } catch {
        referrer = "";
      }
    }

    return startDownload(
      message.url,
      sender.tab?.id,
      typeof message.filename === "string"
        ? message.filename
        : filenameForUrl(message.url),
      referrer,
    ).then((downloadId) => {
      return { started: true, downloadId };
    }).catch((error) => {
      return { started: false, error: String(error) };
    });
  }

  if (message.type !== "action" || typeof message.text !== "string") return;

  const processed = new Set();
  logInfo("actions", "received action command");
  const text = message.text.trim();
  if (text.startsWith("s")) {
    runAction("search", () => search(text.slice(1)));
    return;
  }

  for (const action of text) {
    if (processed.has(action)) continue;
    processed.add(action);

    switch (action) {
      case "o":
        runAction("open-images", async () => {
            await workOnTabs();
            setTimeout(() => runAction("reload-errors", reloadErrors), 10000);
        });
        break;
      case "d":
        runAction("download", downloadAll);
        break;
      case "l":
        runAction("open-and-prepare", async () => {
          await injectCurrJS("openAll.js");
          setTimeout(() => runAction("reload-errors", reloadErrors), 10000);
        });
        break;
      case "y":
        runAction("reload-errors", reloadErrors);
        break;
      case "u":
        runAction("remove-duplicates", removeDuplicates);
        break;
      case "c":
        runAction("artist-search", openArtistOnAllBoards);
        break;
      case "k":
        runAction("sort-tabs", sortBySize);
        break;
      default:
        logWarn("actions", "ignored unknown action code", { action });
    }
  }
});

browser.downloads.onChanged.addListener((change) => {
  if (change.state?.current === "in_progress") {
    logInfo("download", "download is in progress", {
      downloadId: change.id,
      tabId: downloadJobs.get(change.id),
    });
    return;
  }

  if (!change.error?.current && change.state?.current !== "complete") return;
  const handleChange = async () => {
    const tabId = await getDownloadTab(change.id);
    if (change.error?.current) {
      logError("download", "download interrupted", change.error.current, {
        downloadId: change.id,
        tabId,
      });
      if (tabId != null) await forgetDownloadTab(change.id);
      return;
    }

    logInfo("download", "download completed", { downloadId: change.id, tabId });
    if (tabId == null) return;
    await closeCompletedDownload(change.id, tabId);
  };
  return handleChange().catch((error) => {
    logError("download", "could not process download state change", error, {
      downloadId: change.id,
    });
  });
});

browser.commands.onCommand.addListener((command) => {
  logInfo("command", "received keyboard command", { command });
  switch (command) {
    case "master-shortcut":
      runAction("action-menu", () => injectCurrJS("selectAction.js"));
      break;
    case "close-tab":
      runAction("close-tab", async () => {
        const tab = await getCurrentTab();
        if (!tab) {
          logWarn("close-tab", "no active tab to close");
          return;
        }
        await browser.tabs.remove(tab.id);
        logInfo("close-tab", "closed active tab", { tabId: tab.id });
      });
      break;
    default:
      logWarn("command", "received unhandled keyboard command", { command });
  }
});

logInfo("background", "extension worker initialized");
