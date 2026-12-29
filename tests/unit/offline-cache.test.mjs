import test from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {execFileSync} from 'node:child_process';import vm from 'node:vm';
test('a new offline release reuses unchanged assets and fetches only changed files',async()=>{
 const root=mkdtempSync(join(tmpdir(),'nova-offline-')),stores=new Map(),fetches=[];mkdirSync(join(root,'dist'));writeFileSync(join(root,'dist/index.html'),'version one');writeFileSync(join(root,'dist/icon.png'),'same icon');
 const key=x=>String(x instanceof Request?x.url:x),caches={keys:async()=>[...stores.keys()],open:async(name)=>{if(!stores.has(name))stores.set(name,new Map());const store=stores.get(name);return{match:async url=>store.get(key(url))?.clone(),put:async(url,response)=>store.set(key(url),response.clone())};}};
 async function install(){execFileSync(process.execPath,[resolve('scripts/offline.mjs')],{cwd:root});const listeners={};const self={registration:{scope:'https://example.test/'},location:new URL('https://example.test/'),addEventListener:(name,fn)=>listeners[name]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{}}};vm.runInNewContext(readFileSync(join(root,'dist/sw.js'),'utf8'),{self,caches,URL,Request,Response,fetch:async request=>{const url=new URL(key(request));fetches.push(url.pathname);return new Response(readFileSync(join(root,'dist',url.pathname.slice(1))));}});let promise;listeners.install({waitUntil:p=>promise=p});await promise;}
 for (const folder of ["flags", "memes"]) {
   mkdirSync(join(root, "dist", folder));
   writeFileSync(join(root, "dist", folder, "optional.png"), "on demand");
 }
 for (const file of ['_headers','_redirects']) writeFileSync(join(root,'dist',file),'Pages configuration');
 try{await install();assert.deepEqual(fetches.sort(),['/icon.png','/index.html']);fetches.length=0;writeFileSync(join(root,'dist/index.html'),'version two');await install();assert.deepEqual(fetches,['/index.html']);}finally{rmSync(root,{recursive:true,force:true});}
});

test('offline refresh uses bundled scripts despite Vary: Origin and rejects HTML fallback scripts', async () => {
  const root = mkdtempSync(join(tmpdir(), 'matein4-sw-'));
  try {
    mkdirSync(join(root, 'dist'));
    writeFileSync(join(root, 'dist', 'app.js'), 'app');
    execFileSync(process.execPath, [resolve('scripts/offline.mjs')], {cwd:root});
    const listeners = {};
    const scope = 'https://example.test/';
    const self = {registration:{scope}, addEventListener:(name,fn)=>listeners[name]=fn};
    const script = new Response('app',{headers:{'Content-Type':'text/javascript','Vary':'Origin'}});
    let saved = 0;
    const cache = {
      match:async key => key === scope+'app.js' ? script.clone() : undefined,
      put:async () => { saved++; },
    };
    const fetch = async req => {
      if (req.url === scope+'app.js') throw Error('Offline');
      return new Response('<html>',{headers:{'Content-Type':'text/html'}});
    };
    vm.runInNewContext(readFileSync(join(root,'dist/sw.js'),'utf8'),{
      self,caches:{open:async()=>cache},URL,Request,Response,fetch
    });
    async function request(path) {
      let reply;
      listeners.fetch({
        request:new Request(scope+path,{headers:{Origin:'https://example.test'}}),
        respondWith:p=>reply=p,waitUntil:()=>{},
      });
      return (await reply).text();
    }
    assert.equal(await request('app.js'),'app');
    await request('missing.js');
    await request('data/missing.json');
    await request('missing.webp');
    assert.equal(saved,0);
  } finally {
    rmSync(root,{recursive:true,force:true});
  }
});

test("an open tab can load the previous Research bundle for one deployment", async () => {
  const root = mkdtempSync(join(tmpdir(), "research-releases-"));
  const scope = "https://example.test/app/";
  const stores = new Map();
  const caches = {
    keys: async () => [...stores.keys()],
    open: async name => {
      if (!stores.has(name)) stores.set(name, new Map());
      const files = stores.get(name);
      return {
        match: async url => files.get(url)?.clone(),
        put: async (url, response) => files.set(url, response.clone()),
      };
    },
    delete: async name => stores.delete(name),
  };
  async function deploy(version) {
    const listeners = {};
    const self = {
      registration:{scope}, addEventListener:(event,listener)=>listeners[event]=listener,
      skipWaiting:async()=>{}, clients:{claim:async()=>{}},
    };
    writeFileSync(join(root,"dist/index.html"),version);
    execFileSync(process.execPath,[resolve("scripts/offline.mjs")],{cwd:root});
    vm.runInNewContext(readFileSync(join(root,"dist/sw.js"),"utf8"),{
      self,caches,URL,Request,Response,
      fetch:async request => new Response(version,{headers:{"Content-Type":
        request.url.endsWith(".js") ? "text/javascript" :
        request.url.endsWith(".css") ? "text/css" : "text/html"}}),
    });
    for (const event of ["install","activate"]) {
      let done;
      listeners[event]({waitUntil:p=>done=p});
      await done;
    }
    return [...stores.values()][0];
  }
  try {
    const assets = join(root,"dist/assets");
    mkdirSync(assets,{recursive:true});
    for (const ext of ["js","css"]) writeFileSync(join(assets,"Research-old."+ext),"old");
    await deploy("one");
    rmSync(assets,{recursive:true});
    const next = await deploy("two");
    for (const ext of ["js","css"]) assert.equal(await next.get(scope+"assets/Research-old."+ext).text(),"one");
    assert.equal(await next.get(scope+"index.html").text(),"two");
    const last = await deploy("three");
    assert.equal(last.has(scope+"assets/Research-old.js"),false);
  } finally { rmSync(root,{recursive:true,force:true}); }
});
