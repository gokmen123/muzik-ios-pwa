/* Run with npm-installed Playwright, or set PLAYWRIGHT_MODULE to playwright-core. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(process.env.MUSIC_TEST_ROOT||path.join(__dirname,'..'));
const wav=(tone)=>{const rate=8000,n=rate*12,b=Buffer.alloc(44+n*2);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)b.writeInt16LE(Math.round(1800*Math.sin(i/rate*tone*2*Math.PI)),44+i*2);return b;};
const file=(name,tone)=>({name,mimeType:'audio/wav',buffer:wav(tone)});
const a=file('Test - Ton A.wav',330),b=file('Test - Ton B.wav',440);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{
  try{let x=new URL(req.url,'http://localhost').pathname;if(x==='/')x='/index.html';if(x==='/__qa_deny_audio'){res.writeHead(403,{'Content-Type':'text/plain'}).end('Forbidden');return;}const f=path.resolve(root,'.'+x);if(!f.startsWith(root+path.sep))throw Error('Outside test checkout');
    const data=legacyFiles?.[path.basename(f)] ?? fs.readFileSync(f);res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
  }catch{res.writeHead(404).end();}
});
const wait=(p,condition,arg)=>p.waitForFunction(condition,arg,{timeout:7000});
const tab=(p,id)=>p.locator('.tab-item[data-tab="'+id+'"]').click();
const submit=async(p,v)=>{await p.locator('#searchInput').fill(v);await p.locator('#btnSearchSubmit').click();};
const head={'access-control-allow-origin':'*'};
const result=[];
async function test(engine,title,fn){const start=performance.now();let error;try{await fn();}catch(e){error=e.message.split('\n')[0];}const r={engine,title,ms:Math.round(performance.now()-start),pass:!error,error};result.push(r);console.log(JSON.stringify(r));}
async function run(engine,url){
 const browser=await (engine==='Chrome'?pw.chromium.launch({headless:true,args:['--mute-audio'],executablePath:process.env.MUSIC_CHROME_PATH||undefined}):pw.webkit.launch({headless:true,executablePath:process.env.MUSIC_WEBKIT_PATH||undefined}));
 const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:'block'});
 await c.addInitScript(()=>document.addEventListener('play',e=>{if(e.target instanceof HTMLMediaElement)e.target.muted=true;},true));
 const p=await c.newPage();p.setDefaultTimeout(5500);
 const id='QA_T00NE_A1';let searchCalls=0,ytCalls=0,mediaCalls=0;let waitForSlowStart;
 await c.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.origin===url)return r.continue();
   if(u.pathname.endsWith('/stats'))return r.fulfill({headers:head,json:{ok:true}});
   if(u.pathname.endsWith('/search')){
     searchCalls++;const q=u.searchParams.get('q');
     if(q==='ilk'){waitForSlowStart?.();await new Promise(x=>setTimeout(x,650));}
     if(q==='Ton A')await new Promise(x=>setTimeout(x,500));
     return r.fulfill({headers:head,json:[{videoId:id,title:q==='Ton A'?'Farklı çevrimiçi sonuç':q+' sonuç',author:'Test',lengthSeconds:12}]}).catch(()=>{});
   }
   if(u.pathname.includes('/api/v1/'))ytCalls++;
   if(u.pathname.includes('/videos/')){const v=u.pathname.split('/').pop();if(u.search.includes('recommendedVideos')){if(v==='QAFIX_A0001')await new Promise(r=>setTimeout(r,160));return r.fulfill({headers:head,json:{recommendedVideos:[{videoId:v==='QAFIX_B0002'?'QARELATED02':'QARELATED01',title:'Related music',author:'Artist',categoryId:10},{videoId:'QAGAMING001',title:'Gaming',categoryId:20}]}}).catch(()=>{});}return r.fulfill({headers:head,json:{videoId:v,title:v==='QAFIX_A0001'?'QA parça A':'QA parça B',author:'QA',lengthSeconds:12}});}
   if(u.pathname.includes('/playlists/'))return r.fulfill({headers:head,json:{title:'QA Açık Liste',videoCount:1,videos:[{videoId:id,title:'QA Parça',author:'QA',lengthSeconds:12}]}});
   if(u.pathname.includes('/companion/'))mediaCalls++;
   if(u.pathname.includes('/companion/'))return r.fulfill({headers:head,contentType:'audio/wav',body:a.buffer});
   return r.fulfill({status:404,headers:head,body:''});
 });
 try{
 await p.addInitScript(()=>{
   window.qaMediaActions = {};
   const realMedia = navigator.mediaSession;
   if (!realMedia) {
     Object.defineProperty(navigator, 'mediaSession', {value:{metadata:null, playbackState:'none', setPositionState(){}, setActionHandler(){}}, configurable:true});
     if(typeof MediaMetadata!=='function')window.MediaMetadata = class { constructor(x){Object.assign(this,x);} };
   }
   const media = navigator.mediaSession;
   const nativeSet = media.setActionHandler.bind(media);
   media.setActionHandler = (name, callback) => {
     window.qaMediaActions[name] = callback;
     try { nativeSet(name, callback); } catch {}
   };
   window.qaExport=null;
   const native=document.createElement.bind(document);
   document.createElement=(tag,...args)=>{
      const el=native(tag,...args);
      if(tag==='a'){
        const click=el.click.bind(el);
        el.click=()=>{
          if(!(el.download&&el.href.startsWith('blob:')))return click();
          fetch(el.href).then(async r=>{
            const bytes=new Uint8Array(await r.arrayBuffer());
            window.qaExport={name:el.download,size:bytes.length,header:String.fromCharCode(...bytes.slice(0,4)),mime:r.headers.get('content-type')};
          });
        };
      }return el;
   };
   Object.defineProperty(navigator,'canShare',{value:()=>false,configurable:true});
 });
 await p.goto(url,{waitUntil:'domcontentloaded'});
 await test(engine,'Görünüm ve 12 tasarım yüklendi',async()=>{await wait(p,()=>document.querySelectorAll('[data-appearance-layout]').length===12);assert.match(await p.locator('.ver-badge').innerText(),/0\.7\.32/);});
 await test(engine,'Geç cevap veren eski arama yeni sonucu ezmiyor',async()=>{
   await tab(p,'tabSearch');const waiting=new Promise(resolve=>{waitForSlowStart=resolve;});
   await submit(p,'ilk');await Promise.race([waiting,new Promise((_,j)=>setTimeout(()=>j(Error('İlk istek başlamadı')),5000))]);
   await submit(p,'son');await wait(p,()=>document.querySelector('#searchResultsList')?.innerText.includes('son sonuç'));await p.waitForTimeout(750);
   assert.match(await p.locator('#searchResultsList').innerText(),/son sonuç/);
 });
 await test(engine,'Google hesabı bağlanmış gibi gösterilmiyor',async()=>{
   await p.locator('#headerYtBtn').click();
   await p.getByRole('button',{name:'Hesap durumu',exact:true}).click();
   assert.equal(await p.locator('.btn-google-sign').count(),0);
   assert.match(await p.locator('#ytTabGoogle').innerText(),/etkin değil/);
   assert.notEqual(await p.locator('#ytAccountLabel').innerText(),'YouTube Bağlı');
   await p.evaluate(()=>closeModals());
 });
 await test(engine,'Dosya ve indirme yazma hatasında sahte başarı yok',async()=>{
   await p.evaluate(()=>{window.qaOriginalPut=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){if(this.name==='downloads')throw new DOMException('test','QuotaExceededError');return window.qaOriginalPut.apply(this,args);};});
   try{
      await p.locator('#fileAudioInput').setInputFiles(a);
      await wait(p,()=>document.body.innerText.includes('parça kaydedilemedi'));
      await tab(p,'tabDownloads');assert.equal(await p.locator('#offlineDownloadsList .track-item').count(),0);
      const remote=await p.evaluate(async id=>triggerDownload(id,{id,title:'QA remote',artist:'QA',cover:''},{quiet:true}),id);
      assert.equal(remote,'hata');
      const audioCount=await p.evaluate(async()=>{
         const counts=await new Promise((resolve,reject)=>{const q=db.transaction('audio','readonly').objectStore('audio').count();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
         return counts;
      });assert.equal(audioCount,0);
   }finally{await p.evaluate(()=>{IDBObjectStore.prototype.put=window.qaOriginalPut;});}
 });
 await test(engine,'Geçerli dosya kaydı ve aynı içeriğin ikinci kez atlanması',async()=>{
    await p.locator('#fileAudioInput').setInputFiles([a,b]);
    await wait(p,()=>document.querySelectorAll('#offlineDownloadsList .track-item').length===2);
    await p.locator('#fileAudioInput').setInputFiles(file('Aynı ses farklı ad.wav',330));
    await wait(p,()=>document.body.innerText.includes('parça zaten kayıtlı'));assert.equal(await p.locator('#offlineDownloadsList .track-item').count(),2);
 });
 await test(engine,'Enter ve Boşluk ile parça seçimi',async()=>{
   if(!await p.locator('#tabDownloads.active').count())await tab(p,'tabDownloads');
   await wait(p,()=>document.querySelectorAll('#offlineDownloadsList .track-item').length===2);
   await p.locator('#offlineDownloadsList .track-item').filter({hasText:'Ton A'}).press('Enter');
   await wait(p,()=>document.querySelector('#playerTitle').textContent==='Ton A');
   await p.locator('#offlineDownloadsList .track-item').filter({hasText:'Ton B'}).press('Space');
   await wait(p,()=>document.querySelector('#playerTitle').textContent==='Ton B');
 });
 await test(engine,'WAV gerçek uzantıyla, başlık ve bayt sayısı korunarak dışa aktarılıyor',async()=>{
   if(await p.locator('#playerTitle').innerText()!=='Ton B'){
     if(!await p.locator('#tabDownloads.active').count())await tab(p,'tabDownloads');
     await p.locator('#offlineDownloadsList .track-item').filter({hasText:'Ton B'}).click();
     await wait(p,()=>document.querySelector('#playerTitle').textContent==='Ton B');
   }
   await p.locator('#miniTitle').click();
   await p.locator('button[onclick="exportActiveTrackToFiles()"]').click();
   await wait(p,()=>window.qaExport);
   assert.deepEqual(await p.evaluate(()=>qaExport),{name:'Test - Ton B.wav',size:b.buffer.length,header:'RIFF',mime:'audio/wav'});
   await p.locator('button[aria-label="Oynatıcıyı kapat"]').click();
 });
 await test(engine,'Yerel sonuç hemen görünür, uzak sonuç sonra eklenir',async()=>{
   await tab(p,'tabSearch');await submit(p,'Ton A');
   await wait(p,()=>document.querySelector('#searchResultsList .track-primary-title')?.textContent==='Ton A');
   assert.match(await p.locator('#searchResultsList').innerText(),/Çevrimiçi aranıyor/);
   await wait(p,()=>document.querySelectorAll('#searchResultsList .track-item').length===2);
 });
 await test(engine,'Çevrimdışı arama ağ isteği olmadan yerel sonucu buluyor',async()=>{
   const prev=searchCalls;
   await c.setOffline(true);
   try{await submit(p,'Ton A');await wait(p,()=>document.querySelectorAll('#searchResultsList .track-item').length===1);assert.match(await p.locator('#searchResultsList').innerText(),/Ton A/);assert.equal(searchCalls,prev);}finally{await c.setOffline(false);}
 });
 await test(engine,'Açık liste bağlantısı ve kontrollü başarılı indirme',async()=>{
   await p.locator('#headerYtBtn').click();
   await p.getByRole('button',{name:'Link Yapıştır',exact:true}).click();
   await p.locator('#ytPlaylistInput').fill('https://www.youtube.com/playlist?list=TEST_ONLY');
   await p.locator('button[onclick="importFromInput()"]').click();
   await wait(p,()=>document.querySelector('#tabLibrary').classList.contains('active'));
   await p.locator('.custom-playlist-card').filter({hasText:'QA Açık Liste'}).click();
   await wait(p,()=>document.querySelector('#libraryTracksList')?.innerText.includes('QA Parça'));
   await p.locator('#libraryTracksList [data-dl]').click();
   await wait(p,()=>document.querySelector('#offlineDownloadsList')?.innerText.includes('QA Parça'));
   assert.equal(await p.evaluate(async id=>(await dbGetTrack(id)).blob.size,id),a.buffer.length);
 });
 await test(engine,'Kilit ekranı veri ve kontrolleri: başlık, sanatçı, kapak, önceki/sonraki, sarma',async()=>{
   const x=await p.evaluate(()=>{
     updateLockScreenNowPlaying({title:'Kilit test',artist:'QA',cover:'icons/cover2.png'});
     const m=navigator.mediaSession.metadata;
     return {title:m?.title,artist:m?.artist,art:m?.artwork?.map(a=>a.src),actions:Object.keys(qaMediaActions),active:Object.keys(qaMediaActions).filter(k=>typeof qaMediaActions[k]==='function'),cleared:qaMediaActions.seekbackward===null&&qaMediaActions.seekforward===null};
   });
   assert.equal(x.title,'Kilit test');assert.equal(x.artist,'QA');assert.ok(x.art[0].endsWith('/icons/cover2.png'));assert.ok(x.art[1].endsWith('/icons/apple-touch-icon.png'));
   assert.deepEqual(x.active.sort(),['nexttrack','pause','play','previoustrack','seekto']);
   assert.ok(x.cleared,'seekbackward/seekforward must be cleared so iOS shows previous/next track');
 });
 if(engine==='Chrome')await test(engine,'Sistem komutları canlı ses öğesinde duraklat, devam, sar ve parça değiştiriyor',async()=>{
   await tab(p,'tabDownloads');await p.locator('#offlineDownloadsList .track-item').filter({hasText:'Ton A'}).click();
   await wait(p,()=>{const a=document.querySelector('#coreAudio');return !a.paused&&a.currentTime>.1&&navigator.mediaSession.metadata?.title==='Ton A';});
   await p.evaluate(()=>qaMediaActions.pause());await wait(p,()=>document.querySelector('#coreAudio').paused&&navigator.mediaSession.playbackState==='paused');
   await p.evaluate(()=>qaMediaActions.seekto({seekTime:4}));await wait(p,()=>Math.abs(document.querySelector('#coreAudio').currentTime-4)<.5);
   await p.evaluate(()=>qaMediaActions.play());await wait(p,()=>document.querySelector('#coreAudio').currentTime>4.1&&navigator.mediaSession.playbackState==='playing');
   await p.evaluate(()=>qaMediaActions.seekto({seekTime:2}));
   await wait(p,()=>audio.currentTime>1.8&&audio.currentTime<3.9&&!audio.paused);
   await p.evaluate(()=>qaMediaActions.seekto({seekTime:5}));
   await wait(p,()=>audio.currentTime>4.75&&!audio.paused);
   await p.evaluate(()=>{audio.pause();audio.removeAttribute('src');audio.load();void qaMediaActions.play();});
   await wait(p,()=>audio.src.startsWith('blob:')&&!audio.paused&&audio.currentTime>.12);
   const queue=await p.locator('#offlineDownloadsList .track-primary-title').allTextContents();
   const next=queue[(queue.indexOf('Ton A')+1)%queue.length];
   await p.evaluate(()=>qaMediaActions.nexttrack());await wait(p,title=>navigator.mediaSession.metadata?.title===title&&!document.querySelector('#coreAudio').paused,next);
   await p.evaluate(()=>qaMediaActions.previoustrack());await wait(p,()=>navigator.mediaSession.metadata?.title==='Ton A'&&!document.querySelector('#coreAudio').paused);
 });
 await test(engine,'Açık ve koyu tema: mini/tam oynatıcı aynı tema, vurgu ve kapak',async()=>{
   await tab(p,'tabDownloads');await p.locator('#offlineDownloadsList .track-item').filter({hasText:'Ton A'}).click();
   const colors=[];
   for(const mode of ['light','dark']){
     await p.locator('#appearanceOpen').click();
     await p.locator('[data-appearance-mode='+mode+']').click();
     await p.locator('#appearanceClose').click();
     const x=await p.evaluate(()=>{
       openFullPlayer();
       const sheet=document.querySelector('#fullPlayer'),mini=document.querySelector('#miniPlayer');
       const color=varName=>{const el=document.createElement('div');el.style.backgroundColor='var('+varName+')';document.body.append(el);const v=getComputedStyle(el).backgroundColor;el.remove();return v;};
       return {theme:document.documentElement.dataset.theme,cover:document.querySelector('#miniThumb').src===document.querySelector('#playerArtwork').src,
        mini:getComputedStyle(mini).backgroundColor,full:getComputedStyle(sheet).backgroundColor,miniExpected:color('--surface'),fullExpected:color('--bg'),
        accentMini:getComputedStyle(mini).getPropertyValue('--accent').trim(),accentFull:getComputedStyle(sheet).getPropertyValue('--accent').trim(),
        anim:!!document.querySelector('.player-cover-flight')};
     });
     assert.equal(x.theme,mode);assert.ok(x.cover&&x.anim);assert.equal(x.mini,x.miniExpected);assert.equal(x.full,x.fullExpected);assert.equal(x.accentMini,x.accentFull);
     colors.push(x.full);
     await wait(p,()=>!document.querySelector('.player-cover-flight'));
     if(engine==='Chrome'&&process.env.MUSIC_PREVIEW_DIR)await p.screenshot({path:path.join(process.env.MUSIC_PREVIEW_DIR,'Muzik_Oynatici_'+mode+'.png')});
     await p.locator('button[aria-label="Oynatıcıyı kapat"]').click();await wait(p,()=>!document.querySelector('#fullPlayer.open'));
   }
   assert.notEqual(colors[0],colors[1]);
 });
 await test(engine,'Kapak büyür, kısa sürükleme iptal olur, aşağı çekince küçülür',async()=>{
   await p.locator('#miniTitle').click();await wait(p,()=>document.querySelector('#fullPlayer.open'));
   await wait(p,()=>!document.querySelector('.player-cover-flight'));
   const r=await p.locator('#playerDragHandle').boundingBox();const x=r.x+r.width/2,y=r.y+r.height/2;
   await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+30,{steps:4});await p.mouse.up();
   assert.ok(await p.locator('#fullPlayer.open').count());
   await wait(p,()=>getComputedStyle(document.querySelector('#fullPlayer')).transform === 'none');
   await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+120,{steps:8});await p.mouse.up();
   await wait(p,()=>!document.querySelector('#fullPlayer.open')&&!document.querySelector('.player-cover-flight'));
   assert.equal(await p.locator('#miniExpand').getAttribute('aria-expanded'),'false');
 });
 await test(engine,'Hareket azaltma: kullanıcı ayarı ve sistem tercihi anında geçiş yapıyor',async()=>{
   await p.locator('#appearanceOpen').click();await p.locator('#appearanceMotion').uncheck();await wait(p,()=>document.documentElement.dataset.motion==='off');await p.locator('#appearanceClose').click();
   assert.equal(await p.evaluate(()=>{openFullPlayer();return !!document.querySelector('.player-cover-flight')}),false,'Uygulama ayarı kapalıyken kapak hareket etti');
   await p.keyboard.press('Escape');await wait(p,()=>!document.querySelector('#fullPlayer.open'));
   await p.locator('#appearanceOpen').click();await p.locator('#appearanceMotion').check();await p.locator('#appearanceClose').click();
   await p.emulateMedia({reducedMotion:'reduce'});
   await wait(p,()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
   assert.equal(await p.evaluate(()=>{openFullPlayer();return !!document.querySelector('.player-cover-flight')}),false,'Sistem Hareketi Azalt açıkken kapak hareket etti');
   await p.keyboard.press('Escape');await wait(p,()=>!document.querySelector('#fullPlayer.open'));
   await p.emulateMedia({reducedMotion:'no-preference'});
 });
 if(engine==='Chrome')await test(engine,'Animasyon ve kapanış aynı ses kaynağını ve zamanı koruyor',async()=>{
   await tab(p,'tabDownloads');
   const lastSource=await p.locator('#coreAudio').evaluate(a=>a.currentSrc);
   await p.locator('#offlineDownloadsList .track-item').filter({hasText:'Ton A'}).click();
   await wait(p,old=>{const a=document.getElementById('coreAudio');return !!a.currentSrc&&a.currentSrc!==old&&!a.paused&&a.currentTime>0.1&&a.currentTime<4;},lastSource);
   const before=await p.evaluate(()=>{const a=document.getElementById('coreAudio');return {src:a.currentSrc,t:a.currentTime}});
   await p.locator('#miniTitle').click();await wait(p,()=>!document.querySelector('.player-cover-flight'));
   await p.locator('button[aria-label="Oynatıcıyı kapat"]').click();await wait(p,()=>!document.querySelector('#fullPlayer.open'));
   const after=await p.evaluate(()=>{const a=document.getElementById('coreAudio');return {src:a.currentSrc,t:a.currentTime,paused:a.paused}});
   assert.equal(after.src,before.src,'Kaynak değişti; önce='+before.t+' sonra='+after.t);assert.ok(!after.paused&&after.t>before.t,'Zaman ilerlemedi');
 });
 if(engine==='Chrome')await test(engine,'Chrome: kaydedilen ses oynuyor ve yeniden açınca kayıt korunuyor',async()=>{
    await tab(p,'tabDownloads');
    await p.locator('#offlineDownloadsList .track-item').filter({hasText:'Ton A'}).click();
    await wait(p,()=>{const audio=document.getElementById('coreAudio');return !audio.paused&&audio.src.startsWith('blob:')&&audio.currentTime>0.1;});
    await p.reload();await tab(p,'tabDownloads');await wait(p,()=>document.querySelectorAll('#offlineDownloadsList .track-item').length===3);
 });
 async function gallery(mode='light'){
   await p.locator('#appearanceOpen').click();
   await p.locator('[data-appearance-mode='+mode+']').click();
   await p.locator('[data-appearance-layout=gallery]').click();
   await p.locator('#appearanceClose').click();
   await tab(p,'tabHome');
 }
 if(engine==='Chrome')await test(engine,'Son dinlenen, süre ve gerçek çevrimdışı devam yeniden açınca korunuyor',async()=>{
   await tab(p,'tabDownloads');
   await p.locator('#offlineDownloadsList .track-item').filter({hasText:'Ton A'}).click();
   await wait(p,()=>{const a=document.querySelector('#coreAudio');return !a.paused&&a.currentTime>.1;});
   await p.evaluate(()=>{const a=document.querySelector('#coreAudio');a.currentTime=5;a.pause();});
   await wait(p,()=>JSON.parse(localStorage.getItem('muzik-listening-v1')||'[]')[0]?.position>=4.8);
   await gallery();
   assert.match(await p.locator('#homeResume').innerText(),/Kaldığın Yerden[\s\S]*Ton A/);
   assert.match(await p.locator('#homeResumeTime').innerText(),/0:05/);
   await p.reload({waitUntil:'domcontentloaded'});
   await wait(p,()=>!document.querySelector('#homeResume').hidden);
   assert.equal(await p.locator('#coreAudio').evaluate(x=>!!x.currentSrc),false,'Sayfa kendiliğinden müzik başlattı');
   await c.setOffline(true);
   try{
     await p.locator('#homeResume').click();
     await wait(p,()=>{const a=document.querySelector('#coreAudio');return !a.paused&&a.src.startsWith('blob:')&&a.currentTime>4.8&&a.currentTime<8});
     assert.equal(await p.locator('#playerTitle').innerText(),'Ton A');
   }finally{await c.setOffline(false);}
 });
 await test(engine,'Kapak Galerisi geçmişi gösteriyor, Klasik aynı kalıyor',async()=>{
   await p.evaluate(()=>{listening=[{track:compactListeningTrack(CURATED_FEED[0]),position:92,duration:429,completed:false},
      {track:compactListeningTrack(CURATED_FEED[1]),position:216,duration:216,completed:true},
      {track:compactListeningTrack(CURATED_FEED[2]),position:0,duration:122,completed:false}];
      listening.forEach((e,i)=>{e.track.cover='icons/cover'+(i+1)+'.png';});
      localStorage.setItem('muzik-listening-v1',JSON.stringify(listening));renderListeningHome();});
   await gallery('light');
   assert.equal(await p.locator('#homeListening').isVisible(),true);
   assert.equal(await p.locator('#homeRecentGrid .home-recent-card').count(),3);
   assert.match(await p.locator('#homeResumeTime').innerText(),/1:32/);
   assert.match(await p.locator('#homeResumeTitle').innerText(),/Erik Dalı/);
   for(const width of [320,390,430]){await p.setViewportSize({width,height:844});const x=await p.evaluate(()=>({outer:document.documentElement.scrollWidth,viewport:innerWidth}));assert.ok(x.outer<=x.viewport+1,JSON.stringify(x));}
   await p.setViewportSize({width:390,height:844});
   if(engine==='Chrome'&&process.env.MUSIC_HOME_PREVIEW){
     await p.reload({waitUntil:'domcontentloaded'});
     await wait(p,()=>document.documentElement.dataset.layout==='gallery'&&!document.querySelector('#homeListening').hidden);
     await p.screenshot({path:process.env.MUSIC_HOME_PREVIEW});
   }
   await p.locator('#appearanceOpen').click();
   await p.locator('[data-appearance-layout=standard]').click();
   await p.locator('#appearanceClose').click();
   assert.equal(await p.locator('#homeListening').isVisible(),false);
   assert.equal(await p.locator('#homeFeedList .track-item').count(),5);
 });
 await test(engine,'İndirilmemiş geçmiş kaydı internetsizken yanlış oynatma başlatmıyor',async()=>{
   await gallery();
   await p.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,value:false});});
   try{
     await p.locator('#homeResume').click();
     await wait(p,()=>document.body.innerText.includes('Bu parça indirilmemiş'));
     assert.notEqual(await p.locator('#playerTitle').innerText(),await p.locator('#homeResumeTitle').innerText());
   }finally{await p.evaluate(()=>{delete navigator.onLine;});}
 });
 await test(engine,'Geçmiş 20 kayıtla sınırlı ve aynı ID tekrar etmiyor',async()=>{
   const data=await p.evaluate(()=>{
     document.getElementById('coreAudio').pause();
     listening=[];
     for(let i=0;i<23;i++){_playSeq++;rememberListeningTrack({id:'history-test-'+i,title:'Test '+i,artist:'QA',cover:'icons/cover1.png'});}
     _playSeq++;rememberListeningTrack({id:'history-test-20',title:'Test 20',artist:'QA',cover:'icons/cover1.png'});
     return {size:listening.length,unique:new Set(listening.map(e=>e.track.id)).size,first:listening[0].track.id,stored:JSON.parse(localStorage.getItem('muzik-listening-v1')).length};
   });
   assert.deepEqual(data,{size:20,unique:20,first:'history-test-20',stored:20});
 });


 await test(engine,'Akış: sekiz açık palet dört sekme, ayarlar ve oynatıcıda aynı uygulanıyor',async()=>{
   await p.locator('#appearanceOpen').click();
   await p.locator('[data-appearance-layout=flow]').click();
   assert.equal(await p.locator('[data-flow-palette]').count(),8);
   const values=await p.locator('[data-flow-palette]').evaluateAll(x=>x.map(b=>b.dataset.flowPalette));
   const seen=new Set();
   for(const value of values){
     await p.locator('[data-flow-palette='+value+']').click();
     const v=await p.evaluate(()=>{const s=getComputedStyle(document.documentElement);return [s.getPropertyValue('--bg').trim(),document.documentElement.dataset.theme,document.documentElement.dataset.layout]});
     seen.add(v[0]);assert.deepEqual(v.slice(1),['light','flow']);
   }
   assert.equal(seen.size,8);
   await p.locator('[data-flow-palette=pearl]').click();
   await p.locator('#appearanceClose').click();
   for(const id of ['tabHome','tabSearch','tabLibrary','tabDownloads']){
     await tab(p,id); assert.ok(await p.locator('#'+id+'.active').isVisible());
     assert.ok(await p.locator('[data-tab='+id+'] .flow-nav-icon').isVisible());
     assert.equal(await p.locator('[data-tab='+id+'] .legacy-nav-icon').isVisible(),false);
     const fit=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);assert.ok(fit,id);
   }
   if(process.env.MUSIC_FLOW_PREVIEW && engine==='Chrome'){await tab(p,'tabHome');await p.screenshot({path:process.env.MUSIC_FLOW_PREVIEW});}
 });
 await test(engine,'Yeni indirmede kapak IndexedDB’ye yazılıyor ve çevrimdışı yeniden açılışta görünüyor',async()=>{
   const id='COVER_LOCAL_Fixture';
   assert.equal(await p.evaluate(async id=>{const b=await (await fetch('./audio/track1.wav')).blob();return dbSaveOfflineTrack({id,title:'Kapak testi',artist:'QA',cover:'icons/cover2.png'},b);},id),true);
   const saved=await p.evaluate(async id=>(await dbGetAllDownloads()).find(x=>x.id===id)?.coverData,id);
   assert.match(saved,/^data:image\/png;base64,/);
   await p.reload();
   await tab(p,'tabDownloads');
   await wait(p,id=>{const img=document.querySelector('[data-track-id='+id+'] img');return img?.complete&&img.naturalWidth>0&&img.src.startsWith('data:image/png');},id);
   await c.setOffline(true);
   try{await tab(p,'tabLibrary');await tab(p,'tabDownloads');await wait(p,id=>{const img=document.querySelector('#offlineDownloadsList [data-track-id='+id+'] img');return img?.complete&&img.naturalWidth>0&&img.src.startsWith('data:image/png');},id);}finally{await c.setOffline(false)}
 });

 const pasteYt=async input=>{
   await p.locator('#headerYtBtn').click();
   await p.getByRole('button',{name:'Link Yapıştır',exact:true}).click();
   await p.locator('#ytPlaylistInput').fill(input);
   await p.locator('#ytImportButton').click();
 };
 await test(engine,'Tek bağlantı ile doğru video metadata kaydediliyor',async()=>{
   await pasteYt('https://music.youtube.com/watch?v=QAFIX_A0001');
   await wait(p,()=>document.querySelector('#tabLibrary.active')&&document.querySelector('#currentViewPlaylistTitle').textContent==='YouTube · QA parça A');
   const pl=await p.evaluate(async()=>(await dbGetAllPlaylists()).find(x=>x.name==='YouTube · QA parça A'));
   assert.deepEqual(pl.tracks.map(x=>x.id),['QAFIX_A0001']);
 });
 await test(engine,'Karma çoklu bağlantı: liste + video, tekrar ve yanlış host ayrılıyor',async()=>{
   const input=['https://youtu.be/QAFIX_A0001','https://www.youtube.com/watch?v=QAFIX_A0001','https://music.youtube.com/watch?v=QAFIX_B0002','https://www.youtube.com/playlist?list=TEST_ONLY','https://www.youtube.com.evil.example/watch?v=QAFIX_BAD33'].join('\n');
   await pasteYt(input);
   await wait(p,()=>document.querySelector('#currentViewPlaylistTitle').textContent==='YouTube · 3 bağlantı');
   const pl=await p.evaluate(async()=>(await dbGetAllPlaylists()).find(x=>x.name==='YouTube · 3 bağlantı'));
   assert.deepEqual(pl.tracks.map(x=>x.id),['QAFIX_A0001','QAFIX_B0002',id]);
   assert.match(await p.locator('.toast-pill').textContent(),/1 geçersiz.*1 tekrar atlandı/);
 });
 await test(engine,'Özel liste ve disk yazma hatası yanlış başarı bildirmiyor',async()=>{
   const calls=ytCalls;
   await pasteYt('https://music.youtube.com/playlist?list=LM');
   assert.match(await p.locator('#ytImportStatus').innerText(),/Hesaba özel/);assert.equal(ytCalls,calls);
   await p.locator('#ytTabLink .btn-modal-cancel').click();
   await p.evaluate(()=>{window.qaSaveList=dbSavePlaylist;dbSavePlaylist=async()=>false;});
   try{
     await pasteYt('https://youtu.be/QAFIX_B0002');
     await wait(p,()=>document.querySelector('#ytImportStatus').textContent.includes('kaydedilemedi'));
     assert.equal(await p.locator('#ytImportButton').isEnabled(),true);
   }finally{await p.evaluate(()=>{dbSavePlaylist=qaSaveList;});await p.locator('#ytTabLink .btn-modal-cancel').click();}
 });
 await test(engine,'Toplu indirme iki yeni parçayı kaydeder, ikincide tekrar indirmez',async()=>{
   await tab(p,'tabLibrary');
   await p.locator('.custom-playlist-card').filter({hasText:'YouTube · 3 bağlantı'}).click();
   await p.locator('#dlAllBtn').click();
   await wait(p,()=>!dlAllRunning&&document.querySelector('.toast-pill').textContent.includes('2 yeni'));
   const after=mediaCalls;const out=await p.evaluate(async()=>(await dbGetAllDownloads()).filter(x=>x.id.startsWith('QAFIX')).length);
   assert.equal(out,2);
   await p.locator('#dlAllBtn').click();
   await wait(p,()=>!dlAllRunning&&document.querySelector('.toast-pill').textContent.includes('3 zaten vardı'));
   assert.equal(mediaCalls,after);
 });
 await test(engine,'Süre teşhisi MP4 dosya başlığı ile ses izini birbirinden bağımsız okur',async()=>{
  const result=await p.evaluate(()=>{
    const u32=x=>[(x>>>24)&255,(x>>>16)&255,(x>>>8)&255,x&255], name=s=>[...s].map(x=>x.charCodeAt(0));
    const box=(kind,...parts)=>{const b=parts.flat();return [...u32(8+b.length),...name(kind),...b];};
    const timing=(kind,scale,duration)=>box(kind,new Array(12).fill(0),u32(scale),u32(duration));
    const handler=box('hdlr',new Array(8).fill(0),name('soun'));
    const stts=box('stts',u32(0),u32(1),u32(100),u32(441));
    const sampleEntry=box('mp4a',new Array(24).fill(0),u32(44100*65536));
    const stsd=box('stsd',u32(0),u32(1),sampleEntry);
    const moov=box('moov',timing('mvhd',1000,1000),box('trak',box('mdia',timing('mdhd',44100,44100),handler,box('minf',box('stbl',stsd,stts)))));
    return [inspectAudioMp4(Uint8Array.from(moov).buffer),inspectAudioMp4(new ArrayBuffer(2))];
  });
  assert.deepEqual(result,[{movie:1,media:1,scale:44100,sampleSeconds:1,sampleRate:44100,fragmented:false},null]);
 });
 await test(engine,'İki kat süre düzeltmesi: sarma gerçek seste kalır ve eski geçersiz konum baştan açılır',async()=>{
   const pg=await c.newPage();
   try{
    await pg.goto(url,{waitUntil:'domcontentloaded'});
    const result=await pg.evaluate(()=>{
      const track={id:'V1n9skyCsgI',duration:'3:49',durationSec:229,title:'QA Bağdat'};
      const clip={id:'zU2_jPxz9q4',duration:'3:21',title:'QA Ara'};
      const bad={track:clip,position:294,duration:401.15,completed:false};
      const good={track:clip,position:90,duration:401.15,completed:false};
      const history=[resumeEligible(bad),resumeEligible(good)];
      let resume,at;
      playTrackAt=(_i,_q,t)=>resume=t;
      listening=[bad];
      playFromHistory(bad,true);
      Object.defineProperty(audio,'duration',{configurable:true,value:456.9});
      systemTrack=track;
      audio.dispatchEvent(new Event('loadedmetadata'));
      const label=labelTotalTime.textContent;
      _performSmoothSeek=t=>at=t;
      scrubberInput.value=75;
      scrubberInput.dispatchEvent(new Event('input'));
      scrubberInput.dispatchEvent(new Event('change'));
      return {history,resume,at,label,real:playbackDuration(track,228.45),
        unknown:playbackDuration({id:'local-recording',duration:'3:49'},456.9),
        notDouble:playbackDuration(track,310),end:playbackDuration(track,456.9)};
    });
    assert.deepEqual(result.history,[false,true]);assert.equal(result.resume,0);
    assert.equal(result.label,'3:48');assert.ok(Math.abs(result.at-171.3375)<.01);
    assert.equal(result.real,228.45);assert.equal(result.unknown,456.9);assert.equal(result.notDouble,310);
    assert.equal(result.end,228.45);
   }finally{await pg.close();}
 });
 await test(engine,'Toplu durum: arka plandan dönünce sıra sürer; reddedilen ve başarısız adları ayrı',async()=>{
   const pg=await c.newPage();
   try{
    await pg.goto(url,{waitUntil:'domcontentloaded'});
    const report=await pg.evaluate(async()=>{
      Object.defineProperty(navigator,'userAgent',{configurable:true,value:'iPhone QA'});
      Object.defineProperty(navigator,'onLine',{configurable:true,value:true});
      let hidden=false;
      Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});
      const visibility=v=>{hidden=v;document.dispatchEvent(new Event('visibilitychange'));};
      const tracks=[
        {id:'QA_BULK0001',title:'Kesintiye uğrayan'},
        {id:'QA_BULK0002',title:'Sunucu engeli'},
        {id:'QA_BULK0003',title:'Genel hata'},
        {id:'QA_BULK0004',title:'Önceden kayıtlı'}
      ];
      const calls=[];
      getTracksForTarget=async()=>tracks;
      triggerDownload=async(_,track)=>{
        calls.push(track.id);
        if(track===tracks[0]&&calls.length===1){visibility(true);return 'hata';}
        return ['ok','engelli','hata','var'][tracks.indexOf(track)];
      };
      openCustomPlaylistOrFav=()=>{};
      setDlAllTarget('QA Pop');
      const job=downloadAllCurrent();
      for(let n=0;n<20&&!bulkReports.get('QA Pop')?.paused;n++)await Promise.resolve();
      const pausedText=document.getElementById('dlAllStatus').textContent;
      const pausedCalls=calls.length;
      visibility(false);
      await job;
      const status=document.getElementById('dlAllStatus');
      const final=status.textContent;
      setDlAllTarget('QA Yabancı');
      const hiddenOther=status.style.display==='none';
      setDlAllTarget('QA Pop');
      return {pausedText,pausedCalls,calls,final,hiddenOther,restored:status.textContent===final,
        labels:[...status.querySelectorAll('li')].map(x=>x.textContent)};
    });
    assert.match(report.pausedText,/Uygulamaya dönünce devam eder/);
    assert.equal(report.pausedCalls,1);
    assert.deepEqual(report.calls,['QA_BULK0001','QA_BULK0001','QA_BULK0002','QA_BULK0003','QA_BULK0004']);
    assert.match(report.final,/2\/4 indirildi · 1 zaten vardı · 1 başarısız · 1 sunucu reddi/);
    assert.deepEqual(report.labels,['Genel hata · İndirme tamamlanamadı','Sunucu engeli · Ses sunucusu reddetti']);
    assert.equal(report.hiddenOther,true);
    assert.equal(report.restored,true);
   }finally{await pg.close();}
 });
 await test(engine,'Öneriler kuyruktan ayrı; uzun kuyrukta müzik dışı ve eski yanıt yok',async()=>{
   const ids=await p.evaluate(async()=>{activePlaylist=Array.from({length:7},(_,i)=>({id:i===0?'QAFIX_A0001':'QUEUE_'+i+'AAAA',title:'QA parça A',artist:'QA',cover:'icons/cover1.png'}));activeTrackIndex=0;await renderPlayerUpNext();return [...document.querySelectorAll('#relatedMusicList .track-item')].map(x=>x.dataset.trackId)});
   assert.deepEqual(ids,['QARELATED01']);assert.equal(await p.locator('#playerUpNextList .track-item').count(),6);
   const last=await p.evaluate(async()=>{const slow=renderPlayerUpNext();await new Promise(r=>setTimeout(r,35));activePlaylist[0]={id:'QAFIX_B0002',title:'QA parça B',artist:'QA'};const fast=renderPlayerUpNext();await Promise.all([slow,fast]);return [...document.querySelectorAll('#relatedMusicList .track-item')].map(x=>x.dataset.trackId)});
   assert.deepEqual(last,['QARELATED02']);
 });
 await test(engine,'Çevrimdışı: kuyrukta sadece kayıtlı; aktarım ve indirme ağ isteği yapmıyor',async()=>{
   const also='QAUNSAVED01',before=[ytCalls,mediaCalls];
   await c.setOffline(true);
   try{
     await wait(p,()=>navigator.onLine===false);
     const values=await p.evaluate(async id=>{
       activePlaylist=[{id:'QAFIX_A0001',title:'A',artist:'QA'},{id,title:'Uzaktaki',artist:'QA'},{id:'QAFIX_B0002',title:'B',artist:'QA'}];activeTrackIndex=0;
       await renderPlayerUpNext();
       const rows=[...document.querySelectorAll('#playerUpNextList .track-item')].map(x=>x.dataset.trackId);
       nextTrack(); const next=activePlaylist[activeTrackIndex].id;
       const dl=await triggerDownload(id,{id,title:'Eksik'},{quiet:true});return {rows,next,dl,related:!document.querySelector('#relatedMusicPanel').hidden};
     },also);
     assert.deepEqual(values,{rows:['QAFIX_B0002'],next:'QAFIX_B0002',dl:'çevrimdışı',related:false});
     await pasteYt('https://youtu.be/QAFIX_A0001');
     assert.match(await p.locator('#ytImportStatus').innerText(),/internet bağlantısı gerekiyor/);
     await p.locator('#ytTabLink .btn-modal-cancel').click();
     await p.evaluate(()=>setDlAllTarget('YouTube · 3 bağlantı'));
     await p.locator('#dlAllBtn').click();
     assert.match(await p.locator('.toast-pill').textContent(),/Toplu indirmek için internet/);
     assert.deepEqual([ytCalls,mediaCalls],before);
   }finally{await c.setOffline(false);}
 });
 await test(engine,'İndirme zaman sınırı ve bağlantı kesilince bekleyen istek iptali',async()=>{
   let calls=0;await p.route('https://example.test/qa-slow',async route=>{calls++;await new Promise(r=>setTimeout(r,550));return route.fulfill({contentType:'audio/wav',body:a.buffer}).catch(()=>{});});
   const bounded=await p.evaluate(async()=>{const t=performance.now();const blob=await fetchBlobWithStall('https://example.test/qa-slow',1500,120);return {ok:!!blob,ms:performance.now()-t};});
   assert.equal(bounded.ok,false);assert.ok(bounded.ms<500);
   const cut=await p.evaluate(async()=>{const t=performance.now();setTimeout(()=>dispatchEvent(new Event('offline')),80);const blob=await fetchBlobWithStall('https://example.test/qa-slow',1500,2500);return {ok:!!blob,ms:performance.now()-t};});
   assert.equal(cut.ok,false);assert.ok(cut.ms<500);assert.equal(calls,2);
 });
 await test(engine,'Aynı video kimliği: YouTube, Music, kısa bağlantı ve zaman parametresi tek indirme',async()=>{
   const before=mediaCalls;
   const value=await p.evaluate(async()=>{
     const id='QA_DEDUP001', aliases=[
       'https://www.youtube.com/watch?v='+id+'&t=42',
       'https://music.youtube.com/watch?v='+id+'&si=abcdef',
       'https://youtu.be/'+id+'?t=1',
       'https://youtube.com/shorts/'+id
     ], data={id,title:'URL tekilleme',artist:'QA'};
     const concurrent=await Promise.all(aliases.slice(0,2).map(url=>triggerDownload(url,data,{quiet:true})));
     const repeated=await Promise.all(aliases.slice(2).map(url=>triggerDownload(url,data,{quiet:true})));
     const stored=await dbGetTrack(aliases[2]);
     const bad=youtubeDownloadId('https://youtube.com.example/watch?v='+id);
     const different=youtubeDownloadId('https://youtu.be/QA_DEDUP00a');
     return {concurrent,repeated,key:stored?.id,hasAudio:!!stored?.blob?.size,bad,different};
   });
   assert.deepEqual(value,{concurrent:['ok','var'],repeated:['var','var'],key:'QA_DEDUP001',hasAudio:true,bad:'',different:'QA_DEDUP00a'});
   assert.equal(mediaCalls-before,1);
 });
 await test(engine,'Eski URL kaydı baştan indirilmez; farklı sekmeler aynı işi paylaşır',async()=>{
   const before=mediaCalls;
   const legacy=await p.evaluate(async()=>{
     const id='QA_DEDUP002', raw='https://youtu.be/'+id+'?si=old';
     const blob=new Blob([new Uint8Array(20000)],{type:'audio/mp4'});
     if(!await dbSaveOfflineTrack({id:raw,title:'Eski kayıt'},blob))throw Error('Legacy seed failed');
     const status=await triggerDownload('https://music.youtube.com/watch?v='+id,{id,title:'Eski kayıt'},{quiet:true});
     return {status,bytes:(await dbGetTrack(id))?.blob?.size,canonical:!!(await new Promise(ok=>{const q=db.transaction('downloads').objectStore('downloads').get(id);q.onsuccess=()=>ok(q.result);}))};
   });
   assert.deepEqual(legacy,{status:'var',bytes:20000,canonical:false});assert.equal(mediaCalls-before,0);
   assert.equal(await p.evaluate(()=>typeof navigator.locks?.request),'function');
   const p2=await c.newPage();
   try {
     await p2.goto(url,{waitUntil:'domcontentloaded'});
     await wait(p2,()=>!!db);
     const action=(pg,host)=>pg.evaluate(async host=>{
       const id='QA_DEDUP003';return triggerDownload(host+id,{id,title:'İki sekme',artist:'QA'},{quiet:true});
     },host);
     const both=await Promise.all([action(p,'https://youtu.be/'),action(p2,'https://music.youtube.com/watch?v=')]);
     assert.deepEqual(both.sort(),['ok','var']);assert.equal(mediaCalls-before,1);
   }finally{await p2.close();}
 });
 await test(engine,'Sonraki parça sıfırlanır; sessiz kalan ana kaynak yerine yedek gerçekten çalar',async()=>{
   const pg=await c.newPage();
   const fired=[];
   const hold=[];
   const nextId='QA_NEXT_001';
   try{
    await pg.route('**/companion/latest_version?*',async route=>{
     const u=new URL(route.request().url());
     if(u.searchParams.get('id')!==nextId)return route.fallback();
     if(route.request().resourceType()!=='media')return route.fulfill({status:404,headers:head,body:''});
     fired.push(u.hostname);
     if(u.hostname.startsWith('yt-comp1.')) {
       await new Promise(resolve=>hold.push(resolve));
       return route.abort().catch(()=>{});
     }
     const range=route.request().headers().range;
     const start=Number(range?.match(/bytes=(\d+)-/)?.[1]||0), end=Number(range?.match(/bytes=\d+-(\d+)/)?.[1]??(a.buffer.length-1));
     const body=a.buffer.subarray(start,end+1);
     return route.fulfill({status:range?206:200,headers:{...head,'content-type':'audio/wav','accept-ranges':'bytes',...(range?{'content-range':'bytes '+start+'-'+(start+body.length-1)+'/'+a.buffer.length}:{})},body});
    });
    await pg.goto(url,{waitUntil:'domcontentloaded'});
    await wait(pg,()=>!!db);
    await pg.evaluate(({id,bytes})=>{
      const clip=new Blob([new Uint8Array(bytes)],{type:'audio/wav'});
      playTrackAt(0,[{id:'local-qa-next',title:'Önceki',blob:clip},{id,title:'Yeni parça'}]);
    },{id:nextId,bytes:[...a.buffer]});
    if(engine==='Chrome')await wait(pg,()=>audio.currentTime>.1&&!audio.paused);
    else await wait(pg,()=>audio.src.startsWith('blob:'));
    await pg.evaluate(()=>{try{audio.currentTime=5;}catch{}labelCurrentTime.textContent='0:05';});
    await pg.locator('#miniPlayer [aria-label="Sonraki parça"]').evaluate(el=>el.addEventListener('click',()=>{window.resetAtTap=labelCurrentTime.textContent;},{once:true}));
    await pg.locator('#miniPlayer [aria-label="Sonraki parça"]').click({timeout:5000});
    assert.equal(await pg.evaluate(()=>window.resetAtTap),'0:00');
    if(engine==='Chrome'){
      await pg.waitForFunction(()=>systemTrack?.title==='Yeni parça'&&audio.currentSrc.includes('yt-comp3')&&!audio.paused&&audio.currentTime>.08,null,{timeout:12500});
      assert.ok(await pg.evaluate(()=>audio.currentTime<1.6));
    }else{
      await pg.waitForFunction(()=>systemTrack?.title==='Yeni parça'&&audio.src.includes('yt-comp3'),null,{timeout:12500});
    }
    if(engine==='Chrome') assert.deepEqual([...new Set(fired.map(x=>x.split('.')[0]))],['yt-comp1','yt-comp3']);
   }finally{hold.forEach(fn=>fn());await pg.close();}
 });
 await test(engine,'Eski URL kopyası listede indirilmiş görünür ve çevrimdışı çalar; yalnız metadata sayılmaz',async()=>{
   const before=mediaCalls;
   const savedId='QA_OLDYAB01', missingId='QA_OLDYAB02';
   const value=await p.evaluate(async ({savedId,missingId,bytes})=>{
     const legacy='https://music.youtube.com/watch?v='+savedId+'&si=old';
     const blob=new Blob([new Uint8Array(bytes)],{type:'audio/wav'});
     if(!await dbSaveOfflineTrack({id:legacy,title:'Eski Yabancı'},blob))throw Error('Cannot seed old record');
     await new Promise((ok,err)=>{
       const tx=db.transaction('downloads','readwrite');tx.objectStore('downloads').put({id:missingId,title:'Yalnız başlık'});
       tx.oncomplete=ok;tx.onabort=err;
     });
     await refreshDownloadedIds();
     const next=[{id:savedId,title:'Eski Yabancı'},{id:missingId,title:'Yalnız başlık'}];
     window.qaLegacyQueue=next;
     const rows=next.map(t=>({onDevice:isOnDevice(t),mark:!!createRow(t,next).querySelector('.downloaded, .badge-offline, [title="Cihazda kayıtlı"]')}));
     return {rows,valid:(await dbGetAllDownloads()).some(t=>t.id===legacy),missing:(await dbGetAllDownloads()).some(t=>t.id===missingId)};
   },{savedId,missingId,bytes:[...a.buffer]});
   assert.deepEqual(value.rows.map(t=>t.onDevice),[true,false]);assert.deepEqual(value.rows.map(t=>t.mark),[true,false]);assert.equal(value.valid,true);assert.equal(value.missing,false);
   await c.setOffline(true);
   try{
     await p.evaluate(()=>playTrackAt(0,window.qaLegacyQueue));
     if(engine==='Chrome')await wait(p,()=>audio.currentSrc.startsWith('blob:')&&!audio.paused&&audio.currentTime>.1);
     else await wait(p,()=>audio.src.startsWith('blob:')&&systemTrack?.title==='Eski Yabancı');
   }finally{await c.setOffline(false);}
   assert.equal(mediaCalls,before);
 });
 await test(engine,'Üç ses kaynağı 403 verince doğru resmî oynatıcı gelir; bilinmeyen kimlikte arama açılır',async()=>{
   const pg=await c.newPage();
   const attempted=[], youtubeFrames=[];
   try{
    await pg.route('**/companion/latest_version?*',r=>{const u=new URL(r.request().url());attempted.push(u.hostname.split('.')[0]);return r.fulfill({status:403,contentType:'text/html',body:'forbidden'});});
    await pg.route('https://www.youtube-nocookie.com/embed/**',r=>{youtubeFrames.push(r.request().url());return r.fulfill({contentType:'text/html',body:'<title>QA official embed fixture</title>'});});
    await pg.route('https://www.youtube.com/iframe_api',r=>r.fulfill({contentType:'text/javascript',body:
      'window.YT={Player:class{constructor(frame,options){window.qaYouTubeError=data=>options.events.onError({data});}destroy(){}}};window.onYouTubeIframeAPIReady();'}));
    await pg.goto(url,{waitUntil:'domcontentloaded'});await wait(pg,()=>!!db);
    await pg.evaluate(useLocal=>{
      const original=buildStreamUrl;
      window.qaHosts=[];
      buildStreamUrl=(id,host=COMPANION_INSTANCES[0])=>{
        if(id==='2hp7wHaWi9M')window.qaHosts.push(host);
        return useLocal?location.origin+'/__qa_deny_audio?host='+encodeURIComponent(host)+'&id='+id:original(id,host);
      };
      const raw=buildStreamUrl('2hp7wHaWi9M',COMPANION_INSTANCES[0]);
      window.qaHosts.length=0;
      _finalUrlCache.set(raw,{url:location.origin+'/__qa_deny_audio?cached=1',exp:Date.now()+3600000});
      activePlaylist=[{id:'2hp7wHaWi9M',title:'Sezen Aksu - Ne Ağlarsın',artist:'osmandipcin'}];document.getElementById('miniPlayer').style.display='flex';
    },engine==='WebKit');
    await pg.locator('#miniBtnPlay').click();
    await pg.waitForFunction(()=>document.getElementById('onlinePlayerFallback').open,null,{timeout:28000});
    const dialog=pg.locator('#onlinePlayerFallback');
    assert.deepEqual(await pg.evaluate(()=>window.qaHosts.map(host=>new URL(host).hostname.split('.')[0])),['yt-comp1','yt-comp1','yt-comp3','yt-comp2','yt-comp5','yt-comp4','yt-comp6','yt']);
    assert.equal(await dialog.locator('h2').textContent(),'Sezen Aksu - Ne Ağlarsın');
    const frameUrl=new URL(await dialog.locator('iframe').getAttribute('src'));
    assert.equal(frameUrl.origin+frameUrl.pathname,'https://www.youtube-nocookie.com/embed/2hp7wHaWi9M');
    assert.equal(frameUrl.searchParams.get('origin'),url);
    assert.equal(frameUrl.searchParams.get('enablejsapi'),'1');
    assert.equal(await dialog.locator('#officialPlayerLink').getAttribute('href'),'https://www.youtube.com/watch?v=2hp7wHaWi9M');
    assert.equal(await dialog.locator('#officialPlayerAlternate').getAttribute('href'),'https://www.youtube.com/watch?v=Kw0rdy_Nqdk');
    for(const [width,height] of [[320,568],[390,844],[430,932],[667,375],[900,900]]){
      await pg.setViewportSize({width,height});
      await pg.waitForFunction(()=>{
        const d=document.getElementById('onlinePlayerFallback'),r=d.getBoundingClientRect();
        return Math.abs((r.left+r.right)/2-innerWidth/2)<2&&Math.abs((r.top+r.bottom)/2-innerHeight/2)<2&&r.left>=13&&r.top>=12;
      },null,{timeout:2500});
      await pg.locator('#officialPlayerLink').scrollIntoViewIfNeeded();
    }
    await wait(pg,()=>typeof window.qaYouTubeError==='function');
    await pg.evaluate(()=>window.qaYouTubeError(150));
    assert.match(await dialog.locator('p').textContent(),/başka sitelerde oynatılamıyor/);
    assert.equal(await dialog.locator('iframe').count(),0);
    assert.ok(await dialog.locator('#officialPlayerLink').isVisible());
    if(engine==='Chrome')assert.deepEqual([...new Set(attempted)],['yt-comp1','yt-comp3','yt-comp2','yt-comp5','yt-comp4','yt-comp6']);
    await pg.locator('#closeOnlinePlayer').click();assert.equal(await dialog.locator('iframe').count(),0);
    await pg.evaluate(()=>playTrackAt(0,[{id:'local-without-video-id',artist:'osmandipcin',title:'Sezen Aksu - Ne Ağlarsın'}]));
    assert.match(await dialog.locator('#officialPlayerLink').getAttribute('href'),/search_query=osmandipcin%20Sezen%20Aksu%20-%20Ne%20A%C4%9Flars%C4%B1n$/);
    assert.equal(await dialog.locator('iframe').count(),0);
    await pg.locator('#closeOnlinePlayer').click();
    await c.setOffline(true);
    try {
     const before=attempted.length,frames=youtubeFrames.length;
     await pg.evaluate(()=>playTrackAt(0,[{id:'2hp7wHaWi9M',title:'Sezen Aksu - Ne Ağlarsın'}]));
     assert.ok(!await dialog.evaluate(x=>x.open));
     assert.equal(attempted.length,before);assert.equal(youtubeFrames.length,frames);
    }finally{await c.setOffline(false);}
   }finally{await pg.close();}
 });
 await test(engine,'Arama yedeği: Kate perry, Katy Perry sonuçları ve resmî bağlantılar',async()=>{
   const pg=await c.newPage();let hits=0;
   try {
    await pg.route('**/api/v1/search?*',r=>r.fulfill({status:403,body:'Forbidden'}));
    await pg.route('https://itunes.apple.com/search?*',r=>{
      hits++;assert.equal(new URL(r.request().url()).searchParams.get('term'),'Kate perry');
      return r.fulfill({headers:head,json:{results:[{trackName:'Dark Horse',artistName:'Katy Perry',trackViewUrl:'https://music.apple.com/tr/song/dark-horse/1',previewUrl:'https://audio-ssl.itunes.apple.com/preview.m4a'}]}});
    });
    await pg.goto(url,{waitUntil:'domcontentloaded'});await tab(pg,'tabSearch');await submit(pg,'Kate perry');
    const row=pg.locator('.online-catalog article');await row.waitFor();
    assert.match(await row.innerText(),/Katy Perry/);assert.match(await row.locator('a').first().getAttribute('href'),/Katy%20Perry%20Dark%20Horse/);
    assert.match(await row.locator('a').last().getAttribute('href'),/^https:\/\/music.apple.com\//);
    assert.equal(hits,1);
    await c.setOffline(true);
    try{await submit(pg,'Kate perry');await pg.waitForFunction(()=>document.getElementById('searchResultsList').textContent.includes('Çevrimdışısın'));assert.equal(hits,1);}
    finally{await c.setOffline(false);}
   }finally{await pg.close();}
 });
 await test(engine,'403 indirmeyi hızlı ve açık biçimde sonlandırır; reddeden sunucu tekrar denenmez',async()=>{
    const pg=await c.newPage();let count=0;
    try{
      await pg.route('**/companion/latest_version?*',r=>{count++;return r.fulfill({status:403,headers:head,body:'Forbidden'});});
      await pg.goto(url,{waitUntil:'domcontentloaded'});await wait(pg,()=>!!db);
      const outcome=await pg.evaluate(()=>triggerDownload('MwpMEbgC7DA',{id:'MwpMEbgC7DA',title:'Another Love'}));
      assert.equal(outcome,'engelli');assert.equal(count,3);assert.match(await pg.locator('#toastPillText').textContent(),/indirmeyi reddetti/);
    }finally{await pg.close();}
 });
 if(engine==='Chrome')await test(engine,'Kayıtlı dosyada sarma sonrası ses ilerler; takılırsa aynı kaynak bir kez yeniden yüklenir',async()=>{
   const pg=await c.newPage();
   try{
    await pg.goto(url,{waitUntil:'domcontentloaded'});
    await pg.evaluate(bytes=>{
      const clip=new Blob([new Uint8Array(bytes)],{type:'audio/wav'});
      playTrackAt(0,[{id:'local-seek-qa',title:'Sarma QA',blob:clip}]);
    },[...a.buffer]);
    await wait(pg,()=>audio.currentTime>.05&&!audio.paused);
    await pg.evaluate(()=>_performSmoothSeek(3));
    await wait(pg,()=>audio.currentTime>3.2&&!audio.paused);
    await pg.evaluate(()=>{
      window.recoveredAt=[];
      Object.defineProperty(audio,'currentTime',{configurable:true,get:()=>3.4,set:()=>{}});
      _restoreAudioAt=at=>window.recoveredAt.push(at);
      _performSmoothSeek(6);
    });
    await wait(pg,()=>window.recoveredAt.length===1);
    assert.deepEqual(await pg.evaluate(()=>window.recoveredAt),[6]);
   }finally{await pg.close();}
 });
 await test(engine,'İndirilen dosya silinebilir; vazgeç korur, onay listeden silmez',async()=>{
   const pg=await c.newPage();
   try{
     await pg.goto(url,{waitUntil:'domcontentloaded'});
     await wait(pg,()=>!!db);
     await pg.evaluate(async bytes=>{
       const clip=new Blob([new Uint8Array(bytes)],{type:'audio/wav'});
       const t={id:'QA_REMOVE01',title:'Silme QA'};
       await dbSaveOfflineTrack({...t,id:'https://youtu.be/'+t.id},clip);
       await dbSavePlaylist('Silme listesi',[t]);
       await dbToggleFav(t);
       await refreshDownloadedIds();
     },[...a.buffer]);
     await tab(pg,'tabDownloads');
     const button=pg.locator('#offlineDownloadsList button[aria-label="İndirilen dosyayı sil: Silme QA"]');
     await button.click();
     await pg.locator('#cancelRemoveDownload').click();
     assert.ok(await pg.evaluate(async()=>!!(await dbGetTrack('QA_REMOVE01'))?.blob));
     await button.click();
     await pg.locator('#confirmRemoveDownload').click();
     await wait(pg,()=>!document.getElementById('removeDownloadDialog').open);
     assert.equal(await pg.evaluate(()=>dbGetTrack('QA_REMOVE01')),null);
     assert.equal(await pg.evaluate(async()=> (await dbGetAllPlaylists()).find(x=>x.name==='Silme listesi').tracks.length),1);
     assert.equal(await pg.evaluate(()=>dbCheckFav('QA_REMOVE01')),true);
     assert.equal(await button.count(),0);
   }finally{await pg.close();}
 });
 await test(engine,'Yarım ses yanıtı kaydedilmiş dosya sayılmaz',async()=>{
   const fixture='https://example.test/partial-audio-022';
   await p.route(fixture,r=>r.fulfill({status:206,headers:{...head,'content-range':'bytes 0-19999/40000','access-control-expose-headers':'content-range'},contentType:'audio/mp4',body:Buffer.alloc(20000)}));
   try{assert.equal(await p.evaluate(async u=>Boolean(await fetchBlobWithStall(u)),fixture),false);}
   finally{await p.unroute(fixture);}
 });
 await test(engine,'Basılı tutma açılır; kaydırma ve parmak çekme parça başlatmaz; yeni listeye ekler',async()=>{
   const pg=await c.newPage();
   try{
     await pg.goto(url,{waitUntil:'domcontentloaded'});await wait(pg,()=>!!db);
     await pg.evaluate(async bytes=>{
       const t={id:'QA_SHEET001',title:'Menü parçası',artist:'QA'};
       await dbSaveOfflineTrack(t,new Blob([new Uint8Array(bytes)],{type:'audio/wav'}));
       await refreshDownloadedIds();
     },[...a.buffer]);
     await tab(pg,'tabDownloads');
     const row=pg.locator('#offlineDownloadsList [data-track-id="QA_SHEET001"]');
     await row.waitFor();
     const sheet=pg.locator('#trackActionsSheet');
     const gesture=(type,x,y)=>row.evaluate((e,{type,x,y})=>e.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:7,isPrimary:true,clientX:x,clientY:y})),{type,x,y});
     await gesture('pointerdown',60,220);await gesture('pointermove',61,248);await pg.waitForTimeout(580);
     assert.equal(await sheet.evaluate(x=>x.open),false);
     await gesture('pointerup',61,248);
     await gesture('pointerdown',60,220);
     await sheet.waitFor();
     await gesture('pointerup',60,220);
     await row.evaluate(e=>e.click());
     assert.notEqual(await pg.locator('#playerTitle').textContent(),'Menü parçası');
     assert.equal(await sheet.locator('h2').textContent(),'Menü parçası');
     await sheet.getByRole('button',{name:'Çalma listesine ekle',exact:true}).click();
     await sheet.getByRole('textbox',{name:'Yeni liste adı'}).fill('Basılı Menü QA');
     await sheet.getByRole('button',{name:'Oluştur',exact:true}).click();
     await wait(pg,()=>!document.getElementById('trackActionsSheet').open);
     assert.deepEqual(await pg.evaluate(async()=>(await dbGetAllPlaylists()).find(p=>p.name==='Basılı Menü QA').tracks.map(t=>t.id)),['QA_SHEET001']);
     await row.getByRole('button',{name:'Parça işlemleri: Menü parçası',exact:true}).click();
     await sheet.getByRole('button',{name:'Çalma listesine ekle',exact:true}).click();
     assert.equal(await sheet.getByRole('button',{name:'Basılı Menü QA · Listede var',exact:true}).isDisabled(),true);
     await sheet.getByRole('button',{name:'Vazgeç',exact:true}).click();
   }finally{await pg.close();}
 });
 await test(engine,'Parça menüsünden silme onay ister; listeden çıkarmak indirmeyi bozmaz',async()=>{
   const pg=await c.newPage();
   try{
     await pg.goto(url,{waitUntil:'domcontentloaded'});await wait(pg,()=>!!db);
     const saved=await pg.evaluate(async bytes=>{
       const t={id:'QA_SHEET002',title:'Menü silme QA',artist:'QA'};
       return await dbSaveOfflineTrack(t,new Blob([new Uint8Array(bytes)],{type:'audio/wav'}))&&await dbSavePlaylist('Çıkarma QA',[t])&&await dbSavePlaylist('Korunan QA',[t]);
     },[...a.buffer]);
     assert.ok(saved);
     await pg.evaluate(()=>refreshDownloadedIds());
     await tab(pg,'tabLibrary');
     await pg.locator('.custom-playlist-card').filter({hasText:'Çıkarma QA'}).click();
     const sheet=pg.locator('#trackActionsSheet'),remove=pg.locator('#removeDownloadDialog');
     await pg.locator('#libraryTracksList .track-menu-trigger').first().click();
     await sheet.getByRole('button',{name:'Listeden çıkar',exact:true}).click();
     await sheet.getByRole('button',{name:'Listeden çıkarmayı onayla',exact:true}).click();
     await wait(pg,()=>!document.getElementById('trackActionsSheet').open);
     assert.ok(await pg.evaluate(async()=>!!(await dbGetTrack('QA_SHEET002'))?.blob));
     assert.equal(await pg.evaluate(async()=>(await dbGetAllPlaylists()).find(x=>x.name==='Çıkarma QA').tracks.length),0);
     await tab(pg,'tabDownloads');
     const row=pg.locator('#offlineDownloadsList [data-track-id="QA_SHEET002"]');
     await row.locator('.track-menu-trigger').click();
     await sheet.getByRole('button',{name:'Cihazdan sil',exact:true}).click();
     await remove.waitFor();
     await remove.getByRole('button',{name:'Vazgeç',exact:true}).click();
     assert.ok(await pg.evaluate(async()=>!!(await dbGetTrack('QA_SHEET002'))?.blob));
     await row.locator('.track-menu-trigger').click();
     await sheet.getByRole('button',{name:'Cihazdan sil',exact:true}).click();
     await remove.getByRole('button',{name:'Cihazdan sil',exact:true}).click();
     await wait(pg,()=>!document.getElementById('removeDownloadDialog').open);
     assert.equal(await pg.evaluate(()=>dbGetTrack('QA_SHEET002')),null);
     assert.equal(await pg.evaluate(async()=>(await dbGetAllPlaylists()).find(x=>x.name==='Korunan QA').tracks.length),1);
   }finally{await pg.close();}
 });
 await test(engine,'Parça menüsü güvenli alanın üstünde, silme onayı ekranın ortasında',async()=>{
   const pg=await c.newPage();
   try{
     await pg.goto(url,{waitUntil:'domcontentloaded'});await wait(pg,()=>!!db);
     await pg.evaluate(async bytes=>{
       const item={id:'QA_UISTY024',title:'Katy Perry - Dark Horse ft. Juicy J',artist:'Katy Perry',cover:'icons/cover2.jpg'};
       await dbSaveOfflineTrack(item,new Blob([new Uint8Array(bytes)],{type:'audio/wav'}));
       await refreshDownloadedIds();
     },[...a.buffer]);
     await tab(pg,'tabDownloads');
     const row=pg.locator('#offlineDownloadsList [data-track-id="QA_UISTY024"]');
     const sheet=pg.locator('#trackActionsSheet'),remove=pg.locator('#removeDownloadDialog');
     for(const width of [320,390,430]){
       await pg.setViewportSize({width,height:844});
       await row.locator('.track-menu-trigger').click();
       await sheet.waitFor({state:'visible'});
       await sheet.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
       const geom=await sheet.evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {left:r.left,bottom:r.bottom,innerHeight,radius:parseFloat(s.borderTopLeftRadius),selected:window.getSelection()?.toString(),foc:document.activeElement?.id,anim:s.animationName};});
       assert.ok(geom.left>=10&&geom.bottom<=844&&geom.radius>=23,JSON.stringify(geom));
       assert.equal(geom.foc,'trackSheetTitle');assert.equal(geom.selected,'');
       assert.match(geom.anim,/track-sheet-in/);
       if(engine==='WebKit'&&width===390&&process.env.MUSIC_SHEET_SHOTS)await pg.screenshot({path:path.join(process.env.MUSIC_SHEET_SHOTS,'Parca_Menusu_024.png'),animations:'disabled'});
       await sheet.getByRole('button',{name:'Cihazdan sil',exact:true}).click();
       await remove.waitFor({state:'visible'});
       await remove.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
       const val=await remove.evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {x:(r.left+r.right)/2,y:(r.top+r.bottom)/2,top:r.top,radius:parseFloat(s.borderTopLeftRadius),h:innerHeight,w:innerWidth,foc:document.activeElement?.id,anim:s.animationName};});
       assert.ok(Math.abs(val.x-val.w/2)<4&&Math.abs(val.y-val.h/2)<7&&val.top>40,JSON.stringify(val));
       assert.ok(val.radius>=23);
       assert.equal(val.foc,'removeDownloadTitle');
       assert.match(val.anim,/remove-dialog-in/);
       assert.match(await remove.innerText(),/çalma listelerinde ve favorilerde kalır/);
       if(engine==='WebKit'&&width===390&&process.env.MUSIC_SHEET_SHOTS)await pg.screenshot({path:path.join(process.env.MUSIC_SHEET_SHOTS,'Silme_Onayi_024.png'),animations:'disabled'});
       await remove.getByRole('button',{name:'Vazgeç',exact:true}).click();
       await remove.waitFor({state:'hidden'});
     }
   }finally{await pg.close();}
 });
 await test(engine,'Normal indirme yedeği çağırmıyor; yavaş dosya ve boş bekleme yedeğe geçiyor',async()=>{
   const result=await p.evaluate(async()=>{
     const src=window.fetch, cases=['fast','trickle','no-headers','backup-fails','offline'], out=[];
     const policy={after:120,interval:60,minRate:96*1024,maxRemaining:220};
     try{
       for(const mode of cases){
         const calls=[],aborted=[];
         window.fetch=(url,{signal}={})=>{
           if(!String(url).includes('/companion/latest_version'))return src(url,{signal});
           const host=new URL(url).hostname.split('.')[0]; calls.push(host);
           const primary=host==='yt-comp1', length=12000;
           if(!primary&&mode==='backup-fails')return Promise.resolve(new Response('',{status:503}));
           const stream=(count,step,chunk)=>new Response(new ReadableStream({start(c){
             let sent=0,t;
             signal.addEventListener('abort',()=>{aborted.push(host);clearInterval(t);c.error(new DOMException('aborted','AbortError'));},{once:true});
             t=setInterval(()=>{c.enqueue(new Uint8Array(chunk));if(++sent===count){clearInterval(t);c.close();}},step);
           }}),{headers:{'content-type':'audio/mp4','content-length':String(count*chunk)}});
           if(primary&&(mode==='no-headers'||mode==='offline')) return new Promise((yes,no)=>{
             signal.addEventListener('abort',()=>{aborted.push(host);no(new DOMException('aborted','AbortError'));},{once:true});
           });
           if(!primary&&mode==='offline')return stream(12,45,1000);
           if(primary&&(mode==='trickle'||mode==='backup-fails'))return Promise.resolve(stream(10,45,1200));
           return Promise.resolve(stream(1,5,length));
         };
         if(mode==='offline')setTimeout(()=>dispatchEvent(new Event('offline')),185);
         // The real offline event also changes navigator.onLine; emulate both in this fixture.
         const originalOnline=Object.getOwnPropertyDescriptor(navigator,'onLine');
         let switched=false;
         const set=()=>{switched=true;};
         if(mode==='offline'){window.addEventListener('offline',set,{once:true}); Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>!switched});}
         try{
           const b=await fetchTrackAudio({id:'QASLOW_0001'},policy);
           await Promise.resolve();
           out.push({mode,calls,aborted,size:b?.size??0});
         }finally{if(mode==='offline'){if(originalOnline)Object.defineProperty(navigator,'onLine',originalOnline);else delete navigator.onLine;}window.removeEventListener('offline',set);}
       }
     }finally{window.fetch=src;}
     return out;
   });
   const [fast,trickle,waiting,fails,offline]=result;
   assert.deepEqual(fast.calls,['yt-comp1']);assert.equal(fast.size,12000);
   for(const row of [trickle,waiting]){
     assert.deepEqual(row.calls,['yt-comp1','yt-comp3']);assert.deepEqual(row.aborted,['yt-comp1']);assert.equal(row.size,12000);
   }
   assert.deepEqual(fails.calls,['yt-comp1','yt-comp3']);assert.deepEqual(fails.aborted,[]);assert.equal(fails.size,12000);
   assert.deepEqual(offline.calls,['yt-comp1','yt-comp3']);assert.deepEqual(offline.aborted.sort(),['yt-comp1','yt-comp3']);assert.equal(offline.size,0);
 });
 } finally{await c.close();await browser.close();}
}
const cp=require('node:child_process');
let legacyFiles=null;
async function upgrade(url){
 const browser=await pw.chromium.launch({headless:true,args:['--mute-audio'],executablePath:process.env.MUSIC_CHROME_PATH||undefined});
 const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const p=await c.newPage();p.setDefaultTimeout(6500);
 await c.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.fulfill({status:404,headers:head,body:''}));
 const legacyVersion=process.env.MUSIC_LEGACY_VERSION||'0.7.13';
 const legacyCache=process.env.MUSIC_LEGACY_CACHE||'muzik-pwa-v24';
 try{
  await test('Chrome','v'+legacyVersion+' → v0.7.32: çevrimdışı paket, kayıt ve favori korunuyor',async()=>{
   const ref=process.env.MUSIC_LEGACY_REF||'5d371223176f82493b65a171ab86b72c575510b6';
   legacyFiles=Object.fromEntries(['index.html','sw.js'].map(f=>[f,cp.execFileSync('git',['show',ref+':'+f],{cwd:root})]));
   await p.goto(url,{waitUntil:'domcontentloaded'});assert.ok((await p.locator('.ver-badge').innerText()).includes(legacyVersion));
   await wait(p,()=>!!navigator.serviceWorker.controller);
   assert.ok((await p.evaluate(()=>caches.keys())).includes(legacyCache));
   await p.locator('#fileAudioInput').setInputFiles(a);
   await wait(p,()=>document.querySelectorAll('#offlineDownloadsList .track-item').length===1);
   await p.evaluate(async()=>{const songs=await dbGetAllDownloads();await dbToggleFav(songs[0]);});
   legacyFiles=null;
   await p.evaluate(async()=>{window.qaOldController=navigator.serviceWorker.controller;const reg=await navigator.serviceWorker.ready;await reg.update();});
   let ready=false;
   for(let i=0;i<50&&!ready;i++){
     ready=await p.evaluate(async()=>{const keys=await caches.keys();if(!keys.includes('muzik-pwa-v43')||navigator.serviceWorker.controller===window.qaOldController||navigator.serviceWorker.controller?.state!=='activated')return false;const c=await caches.open('muzik-pwa-v43');return Boolean((await (await c.match('./index.html'))?.text())?.includes('v0.7.32 iOS'));});
     if(!ready)await p.waitForTimeout(150);
   }
   assert.ok(ready,'Yeni sürümün çevrimdışı paketi devreye girmedi');
   await c.setOffline(true);await p.reload({waitUntil:'domcontentloaded'});
   const current=await p.locator('.ver-badge').innerText();
   assert.match(current,/0\.7\.32/,'Çevrimdışı açılan sürüm: '+current);
   await tab(p,'tabLibrary');await wait(p,()=>document.querySelector('#favCount')?.textContent.trim()==='1 parça');
   await tab(p,'tabDownloads');await p.locator('#offlineDownloadsList .track-item').filter({hasText:'Ton A'}).click();
   await wait(p,()=>{const x=document.querySelector('#coreAudio');return !x.paused&&x.currentTime>.1&&x.src.startsWith('blob:');});
  });
 }finally{legacyFiles=null;await c.close();await browser.close();}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;try{const values=process.env.MUSIC_UPGRADE_ONLY==='1'?[]:await Promise.allSettled([run('Chrome',origin),run('WebKit',origin)]);for(const r of values)if(r.status==='rejected'){console.error(r.reason);process.exitCode=1;}await upgrade(origin);console.log('SUMMARY',result.filter(r=>r.pass).length+'/'+result.length);if(result.some(r=>!r.pass))process.exitCode=1;if(process.env.MUSIC_TEST_RESULT)fs.writeFileSync(process.env.MUSIC_TEST_RESULT,JSON.stringify(result,null,2));}finally{server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
