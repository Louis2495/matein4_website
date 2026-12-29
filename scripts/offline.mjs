import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const out = [];
  for (const e of entries) {
    const p = dir + "/" + e.name;
    if (e.isDirectory()) out.push(...(await files(p)));
    else out.push(p);
  }
  return out;
}
const all = (await files("dist"))
  .filter(
    (p) =>
      !p.endsWith("/sw.js") &&
      p !== "dist/_headers" && p !== "dist/_redirects" &&
      // Daily packs duplicate the offline puzzle collection. Cache on demand.
      !p.includes("/data/daily/") &&
      !p.includes("/tactics/") &&
      !p.includes("/guide-cards/") &&
      // Optional artwork is cached by the fetch handler when first displayed.
      !p.includes("/flags/") &&
      !p.includes("/memes/") &&
      !p.endsWith("/opening-club-sheet.pdf") &&
      !p.endsWith(".mp3") &&
      !p.endsWith(".woff") &&
      !p.includes("/licenses/"),
  )
  .sort();
const hash = createHash("sha256");
const revisions = {};
for (const f of all) {
  hash.update(f);
  const bytes=await readFile(f);
  hash.update(bytes);
  revisions["./"+f.slice(5)]=createHash("sha256").update(bytes).digest("hex");
}
const version = hash.digest("hex").slice(0, 12);
const urls = all.map((p) => "./" + p.slice(5));
const sw = `const prefix='novachess-'+self.registration.scope+'-';const CACHE=prefix+${JSON.stringify(version)};const FILES=${JSON.stringify(urls)};const REVISIONS=${JSON.stringify(revisions)};const META=new URL('__asset-revisions.json',self.registration.scope).href;
// A Pages fallback can return index.html with a 200 status for an old asset.
function usable(url,response) {
  if (!response || !response.ok) return false;
  const path = new URL(url).pathname;
  const type = response.headers.get('content-type') || '';
  // Missing data or images can also get a successful SPA fallback response.
  if (type.includes('text/html') && !path.endsWith('.html') && !path.endsWith('/')) return false;
  if (path.endsWith('.js')) return type.includes('javascript') || type.includes('ecmascript');
  if (path.endsWith('.css')) return type.includes('text/css');
  if (path.endsWith('.wasm')) return type.includes('application/wasm');
  return true;
}
self.addEventListener('install',event=>{event.waitUntil((async()=>{
 const cache=await caches.open(CACHE),keys=await caches.keys();
 const previousKey=keys.filter(k=>k.startsWith(prefix)&&k!==CACHE).pop();
 const previous=previousKey?await caches.open(previousKey):null;
 let old={};if(previous){try{const metadata=await previous.match(META);if(metadata)old=await metadata.json();}catch{}}
 let cursor=0;await Promise.all(Array.from({length:6},async()=>{while(cursor<FILES.length){const file=FILES[cursor++],url=new URL(file,self.registration.scope).href;let response=previous&&old[file]===REVISIONS[file]?await previous.match(url):null;if(!usable(url,response))response=await fetch(new Request(url,{cache:file.startsWith('./assets/')?'default':'reload',priority:'low'}));if(!usable(url,response))throw Error('Offline asset unavailable');await cache.put(url,response);}}));
 // Existing tabs can still request lazy chunks from the previous build.
 // Carry forward only its versioned JS/CSS, never old HTML or data. Keeping
 // them out of REVISIONS ensures they expire on the following release.
 if(previous) for(const file of Object.keys(old)) {
   if(!file.startsWith('./assets/') || !(file.endsWith('.js') || file.endsWith('.css')) || Object.hasOwn(REVISIONS,file)) continue;
   try {
     const url=new URL(file,self.registration.scope).href;
     const response=await previous.match(url);
     if(usable(url,response)) await cache.put(url,response);
   } catch { /* An optional old chunk must not block the new install. */ }
 }
 await cache.put(META,new Response(JSON.stringify(REVISIONS),{headers:{'Content-Type':'application/json'}}));await self.skipWaiting();
})())});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    if (request.mode === 'navigate') {
      let response;
      try {
        response = await fetch(request);
        if (response.status < 500) return response;
      } catch {}
      const path = url.pathname.endsWith('/') ? url.pathname : url.pathname + '/';
      const cache = await caches.open(CACHE);
      return await cache.match(new URL(path + 'index.html', url)) ||
        await cache.match(new URL('./index.html', self.registration.scope)) ||
        response || Response.error();
    }
    // Read only this release. An installing worker's cache may be incomplete.
    const cache = await caches.open(CACHE).catch(() => null);
    // Precache uses URL-only requests. A module fetch may add Origin and
    // miss an otherwise identical static asset when the server varies on it.
    const bundled = Object.hasOwn(REVISIONS, './' + url.href.slice(self.registration.scope.length));
    const versioned = url.href.startsWith(new URL('assets/',self.registration.scope).href) &&
      (url.pathname.endsWith('.js') || url.pathname.endsWith('.css'));
    const hit = cache && await cache.match(bundled || versioned ? url.href : request).catch(() => null);
    if (usable(url,hit)) return hit;
    const response = await fetch(request);
    if (cache && response.status === 200 && usable(url,response)) {
      event.waitUntil(cache.put(request,response.clone()).catch(() => {}));
    }
    return response;
  })());
});`;

await writeFile("dist/sw.js", sw);
console.log(
  `Offline cache: ${urls.length} local assets. Music caches after first use.`,
);
