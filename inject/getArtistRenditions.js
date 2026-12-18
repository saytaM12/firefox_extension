let count = 0;
const artistTagLists = document.querySelectorAll(".tag-type-artist");

if (artistTagLists.length === 1) {
  const counts = artistTagLists[0].querySelectorAll("span");
  const parsed = parseInt(counts[counts.length - 1]?.textContent?.trim(), 10);
  count = Number.isFinite(parsed) ? parsed : 0;
} else if (artistTagLists.length > 1) {
  const search = (
    document.getElementById("tags-search") ||
    document.getElementById("tags")
  )?.value || "";
  for (const artistTag of artistTagLists) {
    const name = artistTag.querySelector("a")?.textContent?.trim();
    if (!name || !search.includes(name.replaceAll(" ", "_"))) continue;
    const counts = artistTag.querySelectorAll("span");
    const parsed = parseInt(counts[counts.length - 1]?.textContent?.trim(), 10);
    count = Number.isFinite(parsed) ? parsed : 0;
    break;
  }
}

const result = { count };
console.info("[Image Downloader] [renditions] measured artist count", {
  count,
  site: window.location.hostname,
});
result;
