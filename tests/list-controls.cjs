/* Focused list order + shuffle regression using muted real browser contexts. */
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
const titles=(p,id)=>p.locator(id+' .track-primary-title').allTextContents();
const selected=p=>p.evaluate(()=>activePlaylist[activeTrackIndex]?.title);
const queue=p=>p.evaluate(()=>activePlaylist.map(t=>t.title));
const setTab=(p,id)=>p.locator('.tab-item[data-tab="'+id+'"]').click();
const controls=(p,id)=>p.locator('[data-list-controls="'+id+'"]');
const custom='#libraryTracksList',downloads='#offlineDownloadsList';
async function run(engine,origin){
  const chrome=engine==='Chrome';
  const browser=await (chrome?pw.chromium.launch({headless:true,args:['--mute-audio'],executablePath:process.env.MUSIC_CHROME_PATH||undefined}):
    pw.webkit.launch({headless:true,executablePath:process.env.MUSIC_WEBKIT_PATH||undefined}));
  try{
    const context=await browser.newContext({viewport:{width:320,height:620},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    let implicitPlaylistCalls=0;
    await context.route('**/*',r=>{
      const request=r.request().url();
      if(request.startsWith(origin+'/'))return r.continue();
      const remote=new URL(request);
      if(remote.pathname.endsWith('/stats'))return r.fulfill({json:{ok:true},headers:{'access-control-allow-origin':'*'}});
      if(remote.pathname.includes('/playlists/')){
        implicitPlaylistCalls++;
        return r.fulfill({json:{title:'Yabancı',videoCount:1,videos:[{videoId:'QAFIX_A0001',title:'QA',author:'QA'}]},headers:{'access-control-allow-origin':'*'}});
      }
      return r.abort();
    });
    await context.addInitScript(()=>document.addEventListener('play',e=>{if(e.target instanceof HTMLMediaElement)e.target.muted=true;},true));
    const p=await context.newPage();
    await p.goto(origin);
    await p.waitForFunction(()=>!!db);
    await p.waitForTimeout(2400);
    assert.equal(implicitPlaylistCalls,0);
    assert.deepEqual(await p.evaluate(()=>dbGetAllPlaylists()),[]);
    assert.deepEqual(await queue(p),[]);
    assert.match(await p.locator('#homeFeedList').getAttribute('aria-label'),/Genel başlangıç seçkisi/);
    await p.evaluate(async()=>{
      const original=Date.now;
      const [z,a,m]=[
        {id:'z-list-local',title:'Zaman',artist:'QA'},
        {id:'a-list-local',title:'Ardıç',artist:'QA'},
        {id:'m-list-local',title:'Mavi',artist:'QA'}];
      const wav=new ArrayBuffer(44+16000*12), d=new DataView(wav);
      for(const [i,v] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])for(let j=0;j<v.length;j++)d.setUint8(i+j,v.charCodeAt(j));
      for(const [i,v] of [[4,wav.byteLength-8],[16,16],[24,8000],[28,16000],[40,wav.byteLength-44]])d.setUint32(i,v,true);
      for(const [i,v] of [[20,1],[22,1],[32,2],[34,16]])d.setUint16(i,v,true);
      for(let i=44;i<wav.byteLength;i+=2)d.setInt16(i,Math.round(1000*Math.sin(i*.173)),true);
      const blob=new Blob([wav],{type:'audio/wav'});
      try{
        Date.now=()=>1000;
        if(!await dbSavePlaylist('QA sıralama',[z,a]))throw Error('Could not save playlist');
        if(!await dbSaveOfflineTrack(a,blob))throw Error('Could not download A');
        if(!await dbToggleFav(a))throw Error('Could not favorite A');
        Date.now=()=>4000;
        if((await editPlaylistTrack('QA sıralama',m,'add'))!=='ok')throw Error('Could not add M');
        if(!await dbSaveOfflineTrack(z,blob))throw Error('Could not download Z');
        if(!await dbToggleFav(z))throw Error('Could not favorite Z');
        Date.now=()=>7000;
        // Sync refresh must not overwrite per-track addition timestamps.
        if(!await dbSavePlaylist('QA sıralama',[z,a,m]))throw Error('Could not refresh playlist');
      }finally{Date.now=original;}
      await refreshDownloadedIds();
    });
    await setTab(p,'tabLibrary');
    await p.getByRole('button',{name:/^QA sıralama/}).click();
    await p.locator(custom+' [data-track-id="m-list-local"]').waitFor();
    assert.deepEqual(await titles(p,custom),['Zaman','Ardıç','Mavi']);
    const toolbar=controls(p,'library'), select=toolbar.locator('select');
    const layout=await toolbar.evaluate(el=>{
      const r=el.getBoundingClientRect(),b=el.querySelector('button').getBoundingClientRect();
      const s=el.querySelector('select').getBoundingClientRect();
      return {fits:r.left>=0&&r.right<=innerWidth,hits:b.height>=43.9&&s.height>=43.9,right:s.right<=innerWidth};
    });
    assert.deepEqual(layout,{fits:true,hits:true,right:true});
    for(const [order,expected] of [
      ['az',['Ardıç','Mavi','Zaman']],['za',['Zaman','Mavi','Ardıç']],
      ['newest',['Mavi','Zaman','Ardıç']],['oldest',['Zaman','Ardıç','Mavi']]]){
      await select.selectOption(order);
      assert.deepEqual(await titles(p,custom),expected);
    }
    await select.selectOption('az');
    await p.locator(custom+' [data-track-id="a-list-local"]').click();
    assert.equal(await selected(p),'Ardıç');
    assert.deepEqual(await queue(p),['Ardıç','Mavi','Zaman']);
    await select.selectOption('za');
    assert.equal(await selected(p),'Ardıç');
    assert.deepEqual(await queue(p),['Zaman','Mavi','Ardıç']);
    assert.deepEqual(await p.evaluate(async()=>(await dbGetAllPlaylists()).find(x=>x.name==='QA sıralama').tracks.map(t=>[t.title,t.listAddedAt])),[
      ['Zaman',1000],['Ardıç',1000],['Mavi',4000]]);
    await context.setOffline(true);
    try {
      await toolbar.getByRole('button',{name:'Karışık çal'}).click();
      const local=await queue(p);
      assert.equal(local.length,2);
      assert.deepEqual([...local].sort(),['Ardıç','Zaman']);
      assert.ok(local.includes(await selected(p)));
    }finally{await context.setOffline(false);}
    await p.getByRole('button',{name:/Favoriler/}).first().click();
    await p.waitForFunction(()=>document.querySelector('#libraryTracksList [data-track-id="z-list-local"]')&&
      !document.querySelector('#libraryTracksList [data-track-id="m-list-local"]'));

    await select.selectOption('newest');
    assert.deepEqual(await titles(p,custom),['Zaman','Ardıç']);
    await p.getByRole('button',{name:/^QA sıralama/}).click();
    await p.locator(custom+' [data-track-id="m-list-local"]').waitFor();
    assert.equal(await select.inputValue(),'za');
    await setTab(p,'tabDownloads');
    await p.locator(downloads+' [data-track-id="z-list-local"]').waitFor();
    const dlToolbar=controls(p,'downloads');
    await dlToolbar.locator('select').selectOption('newest');
    assert.deepEqual(await titles(p,downloads),['Zaman','Ardıç']);
    await dlToolbar.locator('select').selectOption('oldest');
    assert.deepEqual(await titles(p,downloads),['Ardıç','Zaman']);
    await dlToolbar.getByRole('button',{name:'Karışık çal'}).click();
    assert.deepEqual((await queue(p)).sort(),['Ardıç','Zaman']);
    // Simulate an older installation's existing local copy, without any network sync.
    await p.evaluate(async()=>{
      localStorage.setItem('favYtName','Yabancı');
      if(!await dbSavePlaylist('Yabancı',[{id:'a-list-local',title:'Ardıç',artist:'QA'}]))throw Error('Could not seed legacy list');
    });
    await p.reload();
    await p.waitForFunction(()=>!!db);
    assert.deepEqual((await p.evaluate(()=>dbGetAllPlaylists())).map(x=>x.name).sort(),['QA sıralama','Yabancı']);
    await setTab(p,'tabLibrary');
    const card=p.locator('.custom-playlist-card').filter({hasText:'Yabancı'});
    const menu=p.locator('#playlistActionsDialog'), confirm=p.locator('#confirmPlaylistDialog');
    await card.waitFor();
    const press={pointerId:42,pointerType:'touch',isPrimary:true,clientX:20,clientY:20};
    // A translating finger should scroll, not open the list action menu.
    await card.dispatchEvent('pointerdown',press);
    await card.dispatchEvent('pointermove',{...press,clientY:40});
    await p.waitForTimeout(550);
    assert.equal(await menu.evaluate(x=>x.open),false);
    await card.dispatchEvent('pointerdown',press);
    await menu.waitFor();
    await card.dispatchEvent('pointerup',press);
    await card.dispatchEvent('click',{detail:1});
    assert.equal(await p.locator('#currentViewPlaylistTitle').textContent(),'Favoriler');
    async function centered(dialog){
      for(const [w,h] of [[320,568],[375,667],[667,320]]){
        await p.setViewportSize({width:w,height:h});
        await dialog.evaluate(el=>Promise.all(el.getAnimations().map(x=>x.finished.catch(()=>{}))));
        const stats=await dialog.evaluate(d=>{
          const r=d.getBoundingClientRect();
          return {x:Math.abs(innerWidth/2-(r.left+r.right)/2),y:Math.abs(innerHeight/2-(r.top+r.bottom)/2),left:r.left,top:r.top};
        });
        assert.ok(stats.x<2&&stats.y<2&&stats.left>=14&&stats.top>=14,JSON.stringify(stats));
      }
      await p.setViewportSize({width:320,height:620});
    }
    await centered(menu);
    await menu.getByRole('button',{name:'Listeyi sil'}).click();
    await confirm.waitFor();
    await centered(confirm);
    await confirm.getByRole('button',{name:'Vazgeç'}).click();
    await confirm.waitFor({state:'hidden'});
    assert.ok((await p.evaluate(()=>dbGetAllPlaylists())).some(x=>x.name==='Yabancı'));
    assert.deepEqual(await p.evaluate(async()=>Promise.all([deleteCustomPlaylist('Favoriler'),deleteCustomPlaylist('Tüm İndirilenler')])),[false,false]);
    await p.getByRole('button',{name:'Liste işlemleri: Yabancı'}).click();
    await menu.getByRole('button',{name:'Listeyi sil'}).click();
    await confirm.getByRole('button',{name:'Listeyi sil'}).click();
    await confirm.waitFor({state:'hidden'});
    await card.waitFor({state:'detached'});
    const retained=await p.evaluate(async()=>({
      lists:(await dbGetAllPlaylists()).map(x=>x.name),
      download:(await dbGetTrack('a-list-local'))?.blob?.size||0,
      favorited:await dbCheckFav('a-list-local')
    }));
    assert.deepEqual(retained.lists,['QA sıralama']);
    assert.ok(retained.download>0);
    assert.equal(retained.favorited,true);
    await p.reload();
    await p.waitForFunction(()=>!!db);
    await p.waitForTimeout(2400);
    assert.equal(implicitPlaylistCalls,0);
    assert.deepEqual((await p.evaluate(()=>dbGetAllPlaylists())).map(x=>x.name),['QA sıralama']);
    console.log(engine+': list controls, clean startup, centered responsive long-press and confirmation, cancel and delete isolation PASS');
  }finally{await browser.close();}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));try{
  const origin='http://127.0.0.1:'+server.address().port;await run('Chrome',origin);await run('WebKit',origin);
}finally{server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
