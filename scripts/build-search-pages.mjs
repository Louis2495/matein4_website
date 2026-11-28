import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolveConfig } from "vite";

const site = "https://matein4.com/";
const pages = JSON.parse(await readFile(new URL("../src/seo-pages.json", import.meta.url), "utf8"));
const { base } = await resolveConfig({}, "build");
const template = await readFile("dist/index.html", "utf8");
const head = /<!-- page-seo:start -->[\s\S]*?<!-- page-seo:end -->/;
const root = '<div id="root"></div>';
if (!head.test(template) || !template.includes(root)) {
  throw new Error("The built HTML is missing the search-page template markers.");
}

const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escape = (value) => value.replace(/[&<>"]/g, (character) => entities[character]);
const pathFor = (key) => key === "home" ? "" : key + "/";
const entries = Object.entries(pages);

for (const [key, page] of entries) {
  const path = pathFor(key);
  const canonical = site + path;
  const title = escape(page.title + " | Matein4");
  const description = escape(page.description);
  const siteName = key === "home"
    ? '\n    <script type="application/ld+json">' + JSON.stringify({
        "@context": "https://schema.org", "@type": "WebSite", name: "Matein4", url: site,
      }) + "</script>"
    : "";
  const links = entries
    .filter(([other]) => other !== key)
    .map(([other, item]) => `<li><a href="${escape(base + pathFor(other))}">${escape(item.heading)}</a></li>`)
    .join("\n");
  const metadata = `<title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${canonical}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Matein4" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${canonical}" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />${siteName}`;
  const fallback = `<noscript>
      <main>
        <h1>${escape(page.heading)}</h1>
        <p>${description}</p>
        <nav aria-label="Explore Matein4"><ul>${links}</ul></nav>
      </main>
    </noscript>`;
  await mkdir("dist/" + path, { recursive: true });
  const html = template.replace(head, () => metadata).replace(root, () => root + "\n    " + fallback);
  await writeFile("dist/" + path + "index.html", html);
}

const urls = entries.map(([key]) => `  <url><loc>${site + pathFor(key)}</loc></url>`);
await writeFile("dist/sitemap.xml", [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...urls,
  "</urlset>",
  "",
].join("\n"));
console.log(`Generated ${entries.length} public search pages and sitemap.xml.`);
