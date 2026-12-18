const logPrefix = "[Image Downloader] [open-image]";

function main() {
  let url = window.location.href;
  if (
    !(
      (url.includes("gelbooru.com") && url.includes("s=view")) ||
      (url.includes("rule34.xxx") && url.includes("s=view")) ||
      (url.includes("lolibooru.moe") && url.includes("show")) ||
      (url.includes("yande.re") && url.includes("show"))
    )
  ) {
    console.info(`${logPrefix} skipped non-image page`, {
      site: window.location.hostname,
    });
    return 0;
  }

  let searchText;
  const artists = [];
  let openImage = false;

  const artistLi = document.querySelectorAll(".tag-type-artist");

  if (artistLi.length == 0) {
    openImage = true;
  } else {
    artistLi.forEach((li) => {
      li.querySelectorAll("a").forEach((a) => {
        if (a.innerText != "+" && a.innerText != "–" && a.innerText != "?")
          artists.push(a);
      });
    });

    const searchValue = (
      url.includes("gelbooru.com")
        ? document.getElementById("tags-search")
        : document.getElementById("tags")
    )?.value || "";
    if (
      url.includes("gelbooru.com") ||
      url.includes("rule34.xxx") ||
      url.includes("lolibooru.moe") ||
      url.includes("yande.re")
    ) {
      openImage = artists.some((artist) =>
        searchValue.includes(artist.innerText.replaceAll(" ", "_")),
      );
    }

    if (!openImage) {
      if (artists.length > 0) {
        console.info(`${logPrefix} opening artist tag pages`, {
          count: artists.length,
          site: window.location.hostname,
        });
        for (let i = 0; i < artists.length - 1; i++) {
          const href = artists[i].getAttribute("href");
          if (href) window.open(href, "_blank");
        }
        const lastHref = artists[artists.length - 1]?.getAttribute("href");
        if (lastHref) window.location.assign(lastHref);
      }
      if (artists.length === 0) {
        console.warn(`${logPrefix} artist tags were present but no artist links were usable`);
      }
      return;
    }
  }

  if (url.includes("gelbooru.com") || url.includes("rule34.xxx")) {
    searchText = "Original image";
  } else if (url.includes("lolibooru.moe") || url.includes("yande.re")) {
    searchText = "Download larger version";
  }
  if (!searchText) return;

  const aTags = document.querySelectorAll("a");
  let found;

  for (let i = 0; i < aTags.length; i++) {
    if (aTags[i].textContent.includes(searchText)) {
      found = aTags[i];
      break;
    }
  }

  if (found) {
    console.info(`${logPrefix} opening original image`, {
      site: window.location.hostname,
    });
    found.click();
    setTimeout(() => window.close(), 1);
  } else {
    console.warn(`${logPrefix} original-image link was not found`, {
      site: window.location.hostname,
      expectedText: searchText,
    });
  }
}

main();
