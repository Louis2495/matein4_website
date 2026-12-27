import { existsSync } from "node:fs";
import { tacticPages } from "./tactics.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { openingPages } from "./opening-guides.mjs";
import { resolveConfig } from "vite";

const site = "https://matein4.com/";
const homeImage = site + "icon-512.png";
const pages = JSON.parse(
  await readFile(new URL("../src/seo-pages.json", import.meta.url), "utf8"),
);
const { base } = await resolveConfig({}, "build");
const template = await readFile("dist/index.html", "utf8");
const head = /<!-- page-seo:start -->[\s\S]*?<!-- page-seo:end -->/;
const root = '<div id="root"></div>';
if (!head.test(template) || !template.includes(root)) {
  throw new Error(
    "The built HTML is missing the search-page template markers.",
  );
}

const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escape = (value) =>
  value.replace(/[&<>"]/g, (character) => entities[character]);
const pathFor = (key) => (key === "home" ? "" : key + "/");
const openings = openingPages(
  base,
  JSON.parse(await readFile("public/data/lessons.json", "utf8")),
);
const tactics = tacticPages(base, JSON.parse(await readFile("public/data/puzzles.json", "utf8")));
const allPages = { ...pages, ...openings, ...tactics };
const entries = Object.entries(allPages);
function previewCard(key) {
  const card = "guide-cards/" + key.split("/")[1] + ".png";
  return key.startsWith("openings/") && existsSync("dist/" + card) ? card : "";
}
const guideTemplate = template
  .replace(/<script type="module"[^>]*><\/script>/g, "")
  .replace(/<link rel="(?:modulepreload|stylesheet)"[^>]*>/g, "")
  .replace(
    "</head>",
    `<link rel="stylesheet" href="${base}openings.css">
    <script type="module" src="${base}guide.js"></script></head>`,
  );

for (const [key, page] of entries) {
  const path = pathFor(key);
  const canonical = site + path;
  const home = key === "home";
  const title = escape(home ? page.title : page.title + " | Matein4");
  const image = home ? homeImage : site + "matein4-social-preview.png";
  const description = escape(page.description);
  const schema = home
    ? {
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "WebSite", name: "Matein4", url: site },
          {
            "@type": "WebPage", name: page.title, description: page.description, url: site,
            thumbnailUrl: image,
            primaryImageOfPage: { "@type": "ImageObject", url: image, width: 512, height: 512 },
          },
        ],
      }
    : {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: ["home", ...key.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/"))]
          .map((part, i) => ({
            "@type": "ListItem", position: i + 1,
            name: part === "home" ? "Matein4" : allPages[part].heading,
            item: site + pathFor(part),
          })),
      };
  const links = entries
    .filter(([other]) => other !== key && !other.startsWith("openings/") && !other.startsWith("tactics/"))
    .map(
      ([other, item]) =>
        `<li><a href="${escape(base + pathFor(other))}">${escape(item.heading)}</a></li>`,
    )
    .join("\n");
  const metadata = `<title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${canonical}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Matein4" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="${home ? 512 : 1200}" />
    <meta property="og:image:height" content="${home ? 512 : 630}" />
    <meta property="og:image:alt" content="Ivory and red M4 logo" />
    <meta name="twitter:card" content="${home ? "summary" : "summary_large_image"}" />
    <meta name="twitter:image" content="${image}" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <script type="application/ld+json">${JSON.stringify(schema).replaceAll("<", "\\u003c")}</script>`;
  const fallback = `<noscript>
      <main>
        <h1>${escape(page.heading)}</h1>
        <p>${description}</p>
        <nav aria-label="Explore Matein4"><ul>${links}</ul></nav>
      </main>
    </noscript>`;
  await mkdir("dist/" + path, { recursive: true });
  const body = page.content
    ? `<header><a href="${base}"><img src="${base}matein4-logo.png" alt="">Matein4</a>
      <button hidden>Share</button></header>
      <main>${page.content}</main>
      <footer><a href="${base}openings/">Opening guides</a>
      <a href="${base}tactics/">Puzzles by theme</a><a href="${base}workshop/">Workshop</a>
      <a href="${base}puzzles/daily/">Daily puzzle</a><a href="${base}analysis/">Analysis board</a></footer>`
    : root + "\n    " + fallback;
  let html = (page.content ? guideTemplate : template)
    .replace(head, () => metadata)
    .replace(root, () => body);
  const card = previewCard(key);
  if (card) {
    const png = await readFile("dist/" + card);
    if (png.readUInt32BE(16) !== 1200 || png.readUInt32BE(20) !== 630)
      throw Error("Invalid preview " + card);
    html = html
      .replaceAll("matein4-social-preview.png", card)
      .replace(
        "Ivory and red M4 logo",
        escape(page.title),
      );
  }
  await writeFile("dist/" + path + "index.html", html);
}

const urls = entries.map(([key]) => {
  const imageUrl = key === "home" ? homeImage : previewCard(key)
    ? site + previewCard(key)
    : "";
  const image = imageUrl ? `<image:image><image:loc>${imageUrl}</image:loc></image:image>` : "";
  return `  <url><loc>${site + pathFor(key)}</loc>${image}</url>`;
});
await writeFile(
  "dist/sitemap.xml",
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n"),
);
console.log(`Generated ${entries.length} public search pages and sitemap.xml.`);
