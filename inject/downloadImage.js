let url = window.location.href;
let file = "";

if (url.includes(".gelbooru.com/images/")) {
    file = url.substring(url.lastIndexOf("/") + 1);
} else if (url.includes("https://wimg.rule34.xxx//images/")) {
    file = url.substring(url.lastIndexOf("/") + 1, url.indexOf("?"));
} else if (url.includes("https://files.yande.re/")) {
    file = url.substring(23);
    file = file.substring(file.indexOf("/") + 1);
    file = file.substring(0, file.indexOf("/"));
    file += url.substring(url.lastIndexOf("."));
}

const anchorElement = document.createElement('a');
anchorElement.href = url;
anchorElement.download = file;

document.body.appendChild(anchorElement);
anchorElement.click();
