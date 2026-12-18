const sourceUrl = window.location.href;
const source = new URL(sourceUrl);
const logPrefix = "[Image Downloader] [download]";

let filename = source.pathname.split("/").filter(Boolean).pop() || "image";
if (!/\.[a-z0-9]+$/i.test(filename)) {
  const match = sourceUrl.match(/\.(jpg|jpeg|png|gif|webp|avif|mp4|webm)(?:$|[?#])/i);
  if (match) filename += `.${match[1].toLowerCase()}`;
}
filename = filename.replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_");

if (typeof browser !== "undefined" && browser.runtime?.sendMessage) {
  console.info(`${logPrefix} sending request to extension`, {
    site: source.hostname,
  });
  browser.runtime.sendMessage({
    type: "download",
    url: sourceUrl,
    filename,
    referrer: document.referrer,
  }).then((response) => {
    if (!response?.started) {
      console.error(`${logPrefix} extension rejected download request`, {
        site: source.hostname,
        error: response?.error || "No response details",
      });
      return;
    }
    console.info(`${logPrefix} extension accepted download request`, {
      site: source.hostname,
      downloadId: response.downloadId,
    });
  }).catch((error) => {
    console.error(`${logPrefix} could not contact extension`, {
      site: source.hostname,
      error,
    });
  });
} else {
  console.warn(`${logPrefix} extension API unavailable; using page download link`, {
    site: source.hostname,
  });
  const anchor = document.createElement("a");
  anchor.href = sourceUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  console.info(`${logPrefix} triggered page download link`, {
    site: source.hostname,
  });
}
