// Manual release step. Only newly published or substantively changed guides
// should be submitted. The verification file is public by design.


const host = "matein4.com";
const site = "https://" + host;
const key = "764ce5b940794fa4bf113821526e2056";
// Update this list for each manual release. Do not submit unchanged URLs.
const changed = new Set(["", "research", "workshop", "openings",
  "openings/grunfeld-defense", "openings/english-opening", "openings/slav-defense",
  "openings/semi-slav-defense", "openings/modern-defense", "openings/catalan-opening"]);

async function read(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok || response.url !== url) throw Error("Check production URL " + url + " → " + response.url + " (" + response.status + ")");
  return response.text();
}

const sitemap = await read(site + "/sitemap.xml");
if ((await read(site + "/" + key + ".txt")).trim() !== key) throw Error("Domain verification file missing.");
if (!(await read(site + "/robots.txt")).includes("Sitemap: " + site + "/sitemap.xml"))
  throw Error("Missing sitemap directive");
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
if (!urls.includes(site + "/tactics/") || new Set(urls).size !== urls.length)
  throw Error("Expected a published sitemap with unique URLs");
const urlList = [];
for (const url of urls) {
  if (!url.startsWith(site + "/") || !/^\/(?:[a-z0-9-]+\/)*$/.test(url.slice(site.length)))
    throw Error("Unexpected sitemap entry");
  const path = url.slice(site.length+1, -1);
  const html = await read(url);
  if (!html.includes('rel="canonical" href="' + url + '"') ||
      !html.includes("<h1>") || !html.includes('name="description"') ||
      (/^(openings|tactics)(\/|$)/.test(path) && !html.includes('src="/guide.js"'))) {
    throw Error("Page is not ready at " + url);
  }
  if (changed.delete(path) || /^tactics(\/|$)/.test(path)) urlList.push(url);
  console.log("Verified", url);
}
if (changed.size) throw Error("Missing pages: " + [...changed].join(", "));
const result = await fetch("https://api.indexnow.org/indexnow", {
  method:"POST",
  headers:{"Content-Type":"application/json; charset=utf-8"},
  body:JSON.stringify({host, key, urlList}),
  signal:AbortSignal.timeout(20000)
});
console.log("IndexNow status", result.status, "for",urlList.length,"URLs");
if (![200,202].includes(result.status)) throw Error("IndexNow did not accept this batch.");
