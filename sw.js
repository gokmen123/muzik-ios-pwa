const RELEASE = '0.7.32';
const CACHE_NAME = 'muzik-pwa-v43';
const SHELL = './index.html';
const CORE_ASSETS = [
  './appearance.css?v=0.7.32',
  './appearance.js?v=0.7.32',
  './manifest.json'
];
const ARTWORK = [
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/cover1.jpg',
  './icons/cover2.jpg',
  './icons/cover3.jpg',
  './icons/cover4.jpg',
  './icons/cover5.jpg',
  './icons/cover1.png',
  './icons/cover2.png',
  './icons/cover3.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const response = await fetch(SHELL, { cache: 'reload' });
    if (!response.ok || !(await response.clone().text()).includes('v' + RELEASE + ' iOS')) {
      throw new Error('App shell release does not match service worker');
    }
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_ASSETS.map(url => new Request(url, { cache: 'reload' })));
    await cache.put(SHELL, response);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('muzik-pwa-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// Do not wait for a tab or contact a server: a terminated worker can always reread the saved record.
function readLocalAudio(id) {
  return new Promise(resolve=>{
    const request=indexedDB.open('MuzikStoreDB');
    request.onupgradeneeded=()=>request.transaction.abort();
    request.onerror=()=>resolve(null);
    request.onsuccess=()=>{
      const db=request.result;
      db.onversionchange=()=>db.close();
      const has=key=>db.objectStoreNames.contains(key);
      if(!has('audio')&&!has('downloads')){db.close();resolve(null);return;}
      let blob=null;
      const tx=db.transaction(['audio','downloads'].filter(has),'readonly');
      tx.oncomplete=()=>{db.close();resolve(blob);};
      tx.onabort=()=>{db.close();resolve(null);};
      if(has('downloads')){
        const old=tx.objectStore('downloads').get(id);
        old.onsuccess=()=>{if(!blob&&old.result?.blob?.size)blob=old.result.blob;};
      }
      if(has('audio')){
        const audio=tx.objectStore('audio').get(id);
        audio.onsuccess=()=>{
          const row=audio.result;
          if(row?.buf?.byteLength)blob=new Blob([row.buf],{type:row.mime||'audio/mp4'});
        };
      }
    };
  });
}

async function serveLocalAudio(request,url) {
  const id=url.searchParams.get('id');
  if(!id||id.length>2048||request.mode==='navigate')return new Response(null,{status:404});
  const blob=await readLocalAudio(id);
  if(!blob?.size)return new Response(null,{status:404});
  const size=blob.size;
  const headers=new Headers({'Accept-Ranges':'bytes','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
    'Content-Type':/^(audio|video)\/[a-z0-9+.-]+$/i.test(blob.type)?blob.type:'application/octet-stream'});
  const range=request.headers.get('Range');
  if(!range){
    headers.set('Content-Length',String(size));
    return new Response(request.method==='HEAD'?null:blob,{headers});
  }
  const match=/^bytes=(\d*)-(\d*)$/i.exec(range);
  if(match&&(match[1]||match[2])){
    const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
    const end=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1;
    if(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&start<=end&&end<size){
      headers.set('Content-Length',String(end-start+1));
      headers.set('Content-Range',`bytes ${start}-${end}/${size}`);
      return new Response(request.method==='HEAD'?null:blob.slice(start,end+1),{status:206,headers});
    }
  }
  headers.set('Content-Range',`bytes */${size}`);
  return new Response(null,{status:416,headers});
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin) return;
  if (url.pathname === new URL('./__local_audio__',scope).pathname && ['GET','HEAD'].includes(request.method)) {
    event.respondWith(serveLocalAudio(request,url).catch(()=>new Response(null,{status:500})));
    return;
  }
  if (request.method !== 'GET' || request.headers.get('range')) return;

  const isShell = request.mode === 'navigate' &&
    (url.pathname === scope.pathname || url.pathname === new URL(SHELL, scope).pathname || url.pathname + '/' === scope.pathname);
  if (isShell) {
    event.respondWith((async () => {
      // WebKit may not fail a disconnected navigation promptly. Keep the
      // installed release usable even if the network is hanging, not just down.
      const controller = new AbortController();
      let timer;
      try {
        const response = await Promise.race([
          // Revalidate with the server so GitHub Pages' 10-minute HTTP cache cannot hand back the previous release.
          fetch(request, { signal: controller.signal, cache: 'no-cache' }),
          new Promise(resolve => { timer = setTimeout(() => { resolve(null); controller.abort(); }, 1400); })
        ]);
        if (response?.ok) {
          // Keep the offline copy on the newest release this worker knows, even before a new worker installs.
          const fresh = response.clone();
          event.waitUntil((async () => {
            try {
              if ((await fresh.clone().text()).includes('v' + RELEASE + ' iOS')) await (await caches.open(CACHE_NAME)).put(SHELL, fresh);
            } catch {}
          })());
          return response;
        }
      } catch {} finally { clearTimeout(timer); }
      const offline = await (await caches.open(CACHE_NAME)).match(SHELL);
      return offline || new Response('\u00c7evrimd\u0131\u015f\u0131. Uygulamay\u0131 ilk kez internet ba\u011flant\u0131s\u0131yla a\u00e7.', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await (await caches.open(CACHE_NAME)).match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && ARTWORK.some(asset => new URL(asset, scope).href === url.href)) {
      try { await (await caches.open(CACHE_NAME)).put(request, response.clone()); } catch {}
    }
    return response;
  })());
});

self.addEventListener('message', (event) => {
  if (event.data !== 'version' || !event.source) return;
  event.waitUntil((async () => {
    let offlineReady = false;
    try {
      const cache = await caches.open(CACHE_NAME);
      const entries = await Promise.all([SHELL, ...CORE_ASSETS].map(asset => cache.match(asset)));
      offlineReady = entries.every(Boolean);
    } catch {}
    event.source.postMessage({ sw: CACHE_NAME, localAudioRange:true, release:RELEASE, offlineReady });
  })());
});
