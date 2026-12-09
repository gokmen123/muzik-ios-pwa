/* Run with npm-installed Playwright, or set PLAYWRIGHT_MODULE to playwright-core. */
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(process.env.MUSIC_TEST_ROOT||path.join(__dirname,'..'));
const wav=(tone)=>{const rate=8000,n=rate*12,b=Buffer.alloc(44+n*2);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)b.writeInt16LE(Math.round(1800*Math.sin(i/rate*tone*2*Math.PI)),44+i*2);return b;};
const file=(name,tone)=>({name,mimeType:'audio/wav',buffer:wav(tone)});
const a=file('Test - Ton A.wav',330),b=file('Test - Ton B.wav',440);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.wav':'audio/wav'};
const server=http.createServer((req,res)=>{
  try{let x=new URL(req.url,'http://localhost').pathname;if(x==='/')x='/index.html';const f=path.resolve(root,'.'+x);if(!f.startsWith(root+path.sep))throw Error('Outside test checkout');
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
 const browser=await (engine==='Chrome'?pw.chromium.launch({headless:true,executablePath:process.env.MUSIC_CHROME_PATH||undefined}):pw.webkit.launch({headless:true}));
 const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:'block'});
 const p=await c.newPage();p.setDefaultTimeout(5500);
 const id='QA_T00NE_A1';let searchCalls=0;let waitForSlowStart;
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
   if(u.pathname.includes('/playlists/'))return r.fulfill({headers:head,json:{title:'QA Açık Liste',videoCount:1,videos:[{videoId:id,title:'QA Parça',author:'QA',lengthSeconds:12}]}});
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
 await test(engine,'Görünüm ve 12 tasarım yüklendi',async()=>{await wait(p,()=>document.querySelectorAll('[data-appearance-layout]').length===12);assert.match(await p.locator('.ver-badge').innerText(),/0\.7\.17/);});
 await test(engine,'Geç cevap veren eski arama yeni sonucu ezmiyor',async()=>{
   await tab(p,'tabSearch');const waiting=new Promise(resolve=>{waitForSlowStart=resolve;});
   await submit(p,'ilk');await Promise.race([waiting,new Promise((_,j)=>setTimeout(()=>j(Error('İlk istek başlamadı')),5000))]);
   await submit(p,'son');await wait(p,()=>document.querySelector('#searchResultsList')?.innerText.includes('son sonuç'));await p.waitForTimeout(750);
   assert.match(await p.locator('#searchResultsList').innerText(),/son sonuç/);
 });
 await test(engine,'Google hesabı bağlanmış gibi gösterilmiyor',async()=>{
   await p.locator('#headerYtBtn').click();
   await p.getByRole('button',{name:'Google Girişi',exact:true}).click();
   await p.locator('.btn-google-sign').click();
   await wait(p,()=>document.body.innerText.includes('şu anda etkin değil')||document.body.innerText.includes('bu sürümde etkin değil'));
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
   await tab(p,'tabLibrary');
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
     return {title:m?.title,artist:m?.artist,art:m?.artwork?.map(a=>a.src),actions:Object.keys(qaMediaActions)};
   });
   assert.equal(x.title,'Kilit test');assert.equal(x.artist,'QA');assert.ok(x.art[0].endsWith('/icons/cover2.png'));assert.ok(x.art[1].endsWith('/icons/apple-touch-icon.png'));
   assert.deepEqual(x.actions.sort(),['nexttrack','pause','play','previoustrack','seekto']);
 });
 if(engine==='Chrome')await test(engine,'Sistem komutları canlı ses öğesinde duraklat, devam, sar ve parça değiştiriyor',async()=>{
   await tab(p,'tabDownloads');await p.locator('#offlineDownloadsList .track-item').filter({hasText:'Ton A'}).click();
   await wait(p,()=>{const a=document.querySelector('#coreAudio');return !a.paused&&a.currentTime>.1&&navigator.mediaSession.metadata?.title==='Ton A';});
   await p.evaluate(()=>qaMediaActions.pause());await wait(p,()=>document.querySelector('#coreAudio').paused&&navigator.mediaSession.playbackState==='paused');
   await p.evaluate(()=>qaMediaActions.seekto({seekTime:4}));await wait(p,()=>Math.abs(document.querySelector('#coreAudio').currentTime-4)<.5);
   await p.evaluate(()=>qaMediaActions.play());await wait(p,()=>document.querySelector('#coreAudio').currentTime>4.1&&navigator.mediaSession.playbackState==='playing');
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
 } finally{await c.close();await browser.close();}
}
const cp=require('node:child_process');
let legacyFiles=null;
async function upgrade(url){
 const browser=await pw.chromium.launch({headless:true,executablePath:process.env.MUSIC_CHROME_PATH||undefined});
 const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const p=await c.newPage();p.setDefaultTimeout(6500);
 await c.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.fulfill({status:404,headers:head,body:''}));
 try{
  await test('Chrome','v0.7.13 → v0.7.17: çevrimdışı paket, kayıt ve favori korunuyor',async()=>{
   const ref=process.env.MUSIC_LEGACY_REF||'5d371223176f82493b65a171ab86b72c575510b6';
   legacyFiles=Object.fromEntries(['index.html','sw.js'].map(f=>[f,cp.execFileSync('git',['show',ref+':'+f],{cwd:root})]));
   await p.goto(url,{waitUntil:'domcontentloaded'});assert.match(await p.locator('.ver-badge').innerText(),/0\.7\.13/);
   await wait(p,()=>!!navigator.serviceWorker.controller);
   assert.ok((await p.evaluate(()=>caches.keys())).includes('muzik-pwa-v24'));
   await p.locator('#fileAudioInput').setInputFiles(a);
   await wait(p,()=>document.querySelectorAll('#offlineDownloadsList .track-item').length===1);
   await p.evaluate(async()=>{const songs=await dbGetAllDownloads();await dbToggleFav(songs[0]);});
   legacyFiles=null;
   await p.evaluate(async()=>{window.qaOldController=navigator.serviceWorker.controller;const reg=await navigator.serviceWorker.ready;await reg.update();});
   let ready=false;
   for(let i=0;i<50&&!ready;i++){
     ready=await p.evaluate(async()=>{const keys=await caches.keys();if(!keys.includes('muzik-pwa-v28')||navigator.serviceWorker.controller===window.qaOldController||navigator.serviceWorker.controller?.state!=='activated')return false;const c=await caches.open('muzik-pwa-v28');return Boolean((await (await c.match('./index.html'))?.text())?.includes('v0.7.17 iOS'));});
     if(!ready)await p.waitForTimeout(150);
   }
   assert.ok(ready,'Yeni sürümün çevrimdışı paketi devreye girmedi');
   await c.setOffline(true);await p.reload({waitUntil:'domcontentloaded'});
   const current=await p.locator('.ver-badge').innerText();
   assert.match(current,/0\.7\.17/,'Çevrimdışı açılan sürüm: '+current);
   await tab(p,'tabLibrary');await wait(p,()=>document.querySelector('#favCount')?.textContent.trim()==='1 parça');
   await tab(p,'tabDownloads');await p.locator('#offlineDownloadsList .track-item').filter({hasText:'Ton A'}).click();
   await wait(p,()=>{const x=document.querySelector('#coreAudio');return !x.paused&&x.currentTime>.1&&x.src.startsWith('blob:');});
  });
 }finally{legacyFiles=null;await c.close();await browser.close();}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;try{const values=process.env.MUSIC_UPGRADE_ONLY==='1'?[]:await Promise.allSettled([run('Chrome',origin),run('WebKit',origin)]);for(const r of values)if(r.status==='rejected'){console.error(r.reason);process.exitCode=1;}await upgrade(origin);console.log('SUMMARY',result.filter(r=>r.pass).length+'/'+result.length);if(result.some(r=>!r.pass))process.exitCode=1;if(process.env.MUSIC_TEST_RESULT)fs.writeFileSync(process.env.MUSIC_TEST_RESULT,JSON.stringify(result,null,2));}finally{server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
