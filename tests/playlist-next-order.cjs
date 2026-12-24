/* Playlist playback order: next/previous (in-app, lock screen, ended) stay inside the opened playlist and wrap. */
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{
  const route=new URL(req.url,'http://localhost').pathname;
  const file=path.join(root,route==='/'?'index.html':route);
  if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
  const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'};
  fs.readFile(file,(e,bytes)=>e?res.writeHead(404).end():res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream'}).end(bytes));
});
const state=p=>p.evaluate(()=>({title:activePlaylist[activeTrackIndex]?.title,index:activeTrackIndex,queue:activePlaylist.map(t=>t.title),media:navigator.mediaSession.metadata?.title}));
async function settle(p){await p.waitForTimeout(450);await p.evaluate(()=>{const d=document.getElementById('onlinePlayerFallback');if(d&&d.open)d.close();}).catch(()=>{});}
async function lockAction(p,name){await p.evaluate(a=>{coreAudio.currentTime=0;window.qaMedia[a]();},name);await settle(p);}
async function run(engine,origin){
  const browser=await (engine==='Chrome'
    ?pw.chromium.launch({headless:true,args:['--mute-audio'],executablePath:process.env.MUSIC_CHROME_PATH||undefined})
    :pw.webkit.launch({headless:true,executablePath:process.env.MUSIC_WEBKIT_PATH||undefined}));
  try{
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    await context.route('**/*',r=>{
      const url=r.request().url();
      if(url.startsWith(origin+'/'))return r.continue();
      if(new URL(url).pathname.endsWith('/stats'))return r.fulfill({json:{ok:true},headers:{'access-control-allow-origin':'*'}});
      return r.abort();
    });
    await context.addInitScript(()=>{
      document.addEventListener('play',e=>{if(e.target instanceof HTMLMediaElement)e.target.muted=true;},true);
      window.qaMedia={};
      const ms=navigator.mediaSession;
      if(ms){const orig=ms.setActionHandler.bind(ms);ms.setActionHandler=(a,h)=>{window.qaMedia[a]=h;return orig(a,h);};}
    });
    const p=await context.newPage();
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.goto(origin);
    await p.waitForFunction(()=>!!db);
    await p.evaluate(async()=>{
      const wav=new ArrayBuffer(44+16000*120),d=new DataView(wav);
      for(const [i,v] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])for(let j=0;j<v.length;j++)d.setUint8(i+j,v.charCodeAt(j));
      for(const [i,v] of [[4,wav.byteLength-8],[16,16],[24,8000],[28,16000],[40,wav.byteLength-44]])d.setUint32(i,v,true);
      for(const [i,v] of [[20,1],[22,1],[32,2],[34,16]])d.setUint16(i,v,true);
      const blob=new Blob([wav],{type:'audio/wav'});
      const main=['QAPLO000001','QAPLO000002','QAPLO000003','QAPLO000001','QAPLO000004']
        .map((id,i)=>({id,title:['Bir','İki','Üç','Bir (tekrar)','Dört'][i],artist:'QA'}));
      // Legacy rows that only carry videoId have no id at all.
      const legacy=[{videoId:'QAPLG000001',title:'Eski Bir',artist:'QA'},{id:'QAPLG000002',title:'Eski İki',artist:'QA'},
        {videoId:'QAPLG000003',title:'Eski Üç',artist:'QA'},{id:'QAPLG000004',title:'Eski Dört',artist:'QA'}];
      const other=['Başka A','Başka B','Başka C'].map((title,i)=>({id:'QAPLX00000'+(i+1),title,artist:'QA'}));
      await dbSavePlaylist('QA sıra',main);
      await dbSavePlaylist('QA eski',legacy);
      await dbSavePlaylist('QA başka',other);
      for(const t of [...main,...legacy,...other])await dbSaveOfflineTrack({...t,id:t.id||t.videoId},blob);
      await refreshDownloadedIds();
    });
    await p.reload();
    await p.waitForFunction(()=>!!db);
    await p.waitForTimeout(800);
    const tab=id=>p.locator('.tab-item[data-tab="'+id+'"]').click();
    const openList=async name=>{
      await tab('tabLibrary');
      await p.locator('.custom-playlist-card').filter({hasText:name}).first().click();
      await p.waitForTimeout(700);
    };
    const rows=p.locator('#libraryTracksList .track-item');

    // 1) Duplicate song inside the playlist: tapping the second copy must start that row, not the first copy.
    await openList('QA sıra');
    const order=['Bir','İki','Üç','Bir (tekrar)','Dört'];
    assert.deepEqual(await p.locator('#libraryTracksList .track-primary-title').allTextContents(),order);
    await rows.nth(3).locator('.track-primary-title').click();await settle(p);
    let s=await state(p);
    assert.equal(s.title,'Bir (tekrar)','tapping the duplicate row starts that row');
    assert.equal(s.index,3);
    assert.deepEqual(s.queue,order);

    // 2) Lock-screen next steps through the playlist and wraps to its first track.
    const lockNext=[];
    for(let i=0;i<6;i++){await lockAction(p,'nexttrack');s=await state(p);lockNext.push(s.title);assert.deepEqual(s.queue,order);}
    assert.deepEqual(lockNext,['Dört','Bir','İki','Üç','Bir (tekrar)','Dört']);

    // 3) Lock-screen previous stays inside the playlist and wraps from the first to the last track.
    await openList('QA sıra');
    await rows.nth(0).locator('.track-primary-title').click();await settle(p);
    assert.equal((await state(p)).title,'Bir');
    const lockPrev=[];
    for(let i=0;i<6;i++){await lockAction(p,'previoustrack');s=await state(p);lockPrev.push(s.title);assert.deepEqual(s.queue,order);}
    assert.deepEqual(lockPrev,['Dört','Bir (tekrar)','Üç','İki','Bir','Dört']);

    // 4) In-app next/previous buttons use the same playlist queue.
    await openList('QA sıra');
    await rows.nth(1).locator('.track-primary-title').click();await settle(p);
    assert.equal((await state(p)).title,'İki');
    const appNext=[];
    for(let i=0;i<5;i++){await p.evaluate(()=>{coreAudio.currentTime=0;nextTrack();});await settle(p);appNext.push((await state(p)).title);}
    assert.deepEqual(appNext,['Üç','Bir (tekrar)','Dört','Bir','İki']);
    const appPrev=[];
    for(let i=0;i<3;i++){await p.evaluate(()=>{coreAudio.currentTime=0;prevTrack();});await settle(p);appPrev.push((await state(p)).title);}
    assert.deepEqual(appPrev,['Bir','Dört','Bir (tekrar)']);

    // 5) Natural end advances in playlist order and wraps.
    await openList('QA sıra');
    await rows.nth(3).locator('.track-primary-title').click();await settle(p);
    const endedSeq=[];
    for(let i=0;i<3;i++){await p.evaluate(()=>coreAudio.dispatchEvent(new Event('ended')));await settle(p);endedSeq.push((await state(p)).title);}
    assert.deepEqual(endedSeq,['Dört','Bir','İki']);

    // 6) Opening another playlist and playing from it switches the queue to that playlist only.
    await openList('QA başka');
    await rows.nth(2).locator('.track-primary-title').click();await settle(p);
    s=await state(p);assert.equal(s.title,'Başka C');assert.deepEqual(s.queue,['Başka A','Başka B','Başka C']);
    const otherSeq=[];
    for(let i=0;i<3;i++){await lockAction(p,'nexttrack');otherSeq.push((await state(p)).title);}
    assert.deepEqual(otherSeq,['Başka A','Başka B','Başka C']);

    // 7) Legacy playlist entries without an id: tapping a row starts that row and next follows the list.
    await openList('QA eski');
    const legacyOrder=['Eski Bir','Eski İki','Eski Üç','Eski Dört'];
    assert.deepEqual(await p.locator('#libraryTracksList .track-primary-title').allTextContents(),legacyOrder);
    await rows.nth(2).locator('.track-primary-title').click();await settle(p);
    s=await state(p);assert.equal(s.title,'Eski Üç','tapping a legacy row without id starts that row');
    const legacySeq=[];
    for(let i=0;i<4;i++){await lockAction(p,'nexttrack');s=await state(p);legacySeq.push(s.title);assert.deepEqual(s.queue,legacyOrder);}
    assert.deepEqual(legacySeq,['Eski Dört','Eski Bir','Eski İki','Eski Üç']);

    // 8) Lock-screen previous/next handlers stay registered (v0.7.31 fix).
    const handlers=await p.evaluate(()=>({next:typeof window.qaMedia.nexttrack,prev:typeof window.qaMedia.previoustrack}));
    assert.deepEqual(handlers,{next:'function',prev:'function'});
    assert.deepEqual(errors,[]);
    console.log(engine+': playlist next/previous order, wrap-around, duplicate and legacy rows, lock-screen handlers PASS');
  }finally{await browser.close();}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));try{
  const origin='http://127.0.0.1:'+server.address().port;
  for(const engine of (process.env.MUSIC_ENGINES||'Chrome,WebKit').split(','))await run(engine,origin);
}finally{server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
