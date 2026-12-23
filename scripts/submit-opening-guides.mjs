// Manual release step. Only newly published or substantively changed guides
// should be submitted. The verification file is public by design.
import { readdirSync } from "node:fs";

const host = "matein4.com";
const site = "https://" + host;
const key = "764ce5b940794fa4bf113821526e2056";
const paths = readdirSync("public/guide-cards")
  .filter(name => /^[a-z-]+\.png$/.test(name))
  .map(name => "/openings/" + name.slice(0,-4) + "/");
const urlList = [site + "/openings/", ...paths.map(path => site + path)];

async function read(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok || response.url !== url) throw Error("Check production URL " + url + " → " + response.url + " (" + response.status + ")");
  return response.text();
}

const sitemap = await read(site + "/sitemap.xml");
if ((await read(site + "/" + key + ".txt")).trim() !== key) throw Error("Domain verification file missing.");
for (const url of urlList) {
  const html = await read(url);
  if (!sitemap.includes("<loc>" + url + "</loc>") ||
      !html.includes('rel="canonical" href="' + url + '"') ||
      !html.includes("<h1>") || !html.includes('src="/guide.js"')) {
    throw Error("Guide is not ready at " + url);
  }
  console.log("Verified", url);
}
const result = await fetch("https://api.indexnow.org/indexnow", {
  method:"POST",
  headers:{"Content-Type":"application/json; charset=utf-8"},
  body:JSON.stringify({host, key, urlList}),
  signal:AbortSignal.timeout(20000)
});
console.log("IndexNow status", result.status, "for",urlList.length,"URLs");
if (![200,202].includes(result.status)) throw Error("IndexNow did not accept this batch.");
