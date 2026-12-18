function main() {
  console.info("[Image Downloader] [action-menu] opened", {
    site: window.location.hostname,
  });
  let def = "o";

  let url = window.location.href;
  if (
    url.includes(".gelbooru.com/images/") ||
    url.includes("https://wimg.rule34.xxx//images/") ||
    url.includes("https://lolibooru.moe/image/") ||
    url.includes("https://files.yande.re/")
  ) {
    def = "d";
  }

  const artists = [];
  const artistLi = document.querySelectorAll(".tag-type-artist");

  if (!(artistLi.length == 0)) {
    artistLi.forEach((li) => {
      li.querySelectorAll("a").forEach((a) => {
        if (a.innerText != "+" && a.innerText != "–" && a.innerText != "?")
          artists.push(a.innerText.replaceAll(" ", "_"));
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
      if (artists.some((artist) => searchValue.includes(artist))) def = "l";
    }
  }

  const text = prompt(
    "\
s - (first) add to search bar\n\
    u - '-censored'\n\
    s - 'sort:score'\n\
d - download open images\n\
o - open correct things in correct tabs\n\
l - open and prepare all images on this tab\n\
y - reload all errors\n\
u - remove duplicate tabs\n\
c - open artist on all boards\n\
k - sort tabs by number of artist renditions",
    def,
  );
  if (text !== null) {
    console.info("[Image Downloader] [action-menu] submitted action");
    browser.runtime.sendMessage({ type: "action", text }).catch((error) => {
      console.error("[Image Downloader] [action-menu] could not send action", error);
    });
  } else {
    console.info("[Image Downloader] [action-menu] cancelled");
  }
}

main();
