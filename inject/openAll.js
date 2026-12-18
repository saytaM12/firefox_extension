const logPrefix = "[Image Downloader] [open-listing]";

function openSlowly(imageLinks) {
  let i = 0;
  if (imageLinks.length === 0) {
    console.warn(`${logPrefix} no image links found`);
    return;
  }
  const uniqueLinks = [...new Set(imageLinks)];
  let blockedCount = 0;
  console.info(`${logPrefix} opening image tabs`, {
    found: imageLinks.length,
    unique: uniqueLinks.length,
  });
  const interval = window.setInterval(() => {
    const link = uniqueLinks[i];
    const popup = window.open(link, "_blank");
    if (popup) popup.blur();
    else blockedCount++;
    window.focus();
    if (++i >= uniqueLinks.length) {
      window.clearInterval(interval);
      console.info(`${logPrefix} finished opening image tabs`, {
        opened: uniqueLinks.length - blockedCount,
        blocked: blockedCount,
      });
      setTimeout(() => {
        browser.runtime.sendMessage({ type: "action", text: "o" })
          .then(() => console.info(`${logPrefix} requested image-tab processing`))
          .catch((error) =>
            console.error(`${logPrefix} could not request image-tab processing`, error),
          );
      }, 2000);
    }
  }, 100);
}

function isListingPage(url) {
  if (
    (url.includes("gelbooru.com") && !url.includes("s=view")) ||
    (url.includes("rule34.xxx") && !url.includes("s=view")) ||
    (url.includes("lolibooru.moe") && !url.includes("show")) ||
    (url.includes("yande.re") && !url.includes("show"))
  ) return true;
  return false;
}

function findImageLinks(url) {
  const imageLinks = [];

  if (url.includes("gelbooru.com")) {
    document.querySelector(".thumbnail-container")
      ?.querySelectorAll("a")
      .forEach((image) => {
        if (image.href) imageLinks.push(image.href);
      });
  }

  if (url.includes("rule34.xxx")) {
    document.querySelector(".image-list")
      ?.querySelectorAll("a")
      .forEach((image) => {
        if (image.href) imageLinks.push(image.href);
      });
  }

  if (url.includes("lolibooru.moe") || url.includes("yande.re")) {
    document.querySelectorAll(".directlink").forEach((image) => {
      if (image.href) imageLinks.push(image.href);
    });
  }

  return [...new Set(imageLinks)];
}

async function main() {
  const url = window.location.href;
  if (!isListingPage(url)) {
    console.info(`${logPrefix} skipped unsupported page`, {
    site: window.location.hostname,
    });
    return;
  }

  let imageLinks = [];
  for (let attempt = 0; attempt < 20; attempt++) {
    imageLinks = findImageLinks(url);
    if (imageLinks.length > 0) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  console.info(`${logPrefix} scanned listing`, {
    site: window.location.hostname,
    links: imageLinks.length,
  });
  if (imageLinks.length === 0) {
    console.warn(`${logPrefix} listing stayed empty after waiting for results`);
    return;
  }
  openSlowly(imageLinks);
}

main().catch((error) => console.error(`${logPrefix} listing scan failed`, error));
