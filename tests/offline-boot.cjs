'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const pw = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const scope = '/muzik-ios-pwa/';
const baseline = process.env.MUSIC_BOOT_BASELINE;
const types = {'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css','.json':'application/manifest+json','.png':'image/png'};
const trackId = 'offlineBoot';
let stalled = false, disconnected = false, held = 0;
function content(file) {
  if (baseline) {
    const result = spawnSync('git',['show', baseline + ':' + file],{cwd:root});
    if(result.status !== 0) throw Error('Missing baseline asset');
    return result.stdout;
  }
  return fs.readFileSync(path.join(root,file));
}
const server = http.createServer((req,res)=>{
  const pathname = new URL(req.url,'http://localhost').pathname;
  if (disconnected) return req.socket.destroy();
  if (pathname === scope+'blocking-image.png' || (stalled && pathname === scope)) {
    held++;
    res.on('close',()=>held--);
    return; // no headers: a connection that hangs rather than failing
  }
  if (!pathname.startsWith(scope) || pathname === scope+'icons/cover5.jpg') return res.writeHead(404).end();
  const file = pathname.slice(scope.length)||'index.html';
  if (!/^(?:[a-zA-Z0-9_-]+\/)?[a-zA-Z0-9._-]+$/.test(file)) return res.writeHead(404).end();
  try {
    let body = content(file);
    if (file==='index.html' && req.url.includes('install=1')) {
      body = String(body).replace('<body>','<body><img alt="" src="blocking-image.png" width="1" height="1">');
    }
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(body);
  } catch {res.writeHead(404).end();}
});
async function run(engine,origin) {
  const browser = engine==='Chrome'
    ? await pw.chromium.launch({args:['--mute-audio'],executablePath:process.env.MUSIC_CHROME_PATH})
    : await pw.webkit.launch({executablePath:process.env.MUSIC_WEBKIT_PATH});
  const context = await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:375,height:667},
    userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1'});
  try {
    await context.addInitScript(()=>{Object.defineProperty(navigator,'standalone',{value:true});});
    await context.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
    const page = await context.newPage();
    await page.goto(origin+scope+'?install=1',{waitUntil:'domcontentloaded'});
    if(baseline){
      await page.waitForTimeout(3500);
      assert.ok(held>0);
      assert.equal(await page.evaluate(()=>!!navigator.serviceWorker.controller), false);
      await context.setOffline(true);
      await page.close();
      const cold=await context.newPage();
      await assert.rejects(cold.goto(origin+scope,{timeout:5000}));
      console.log(JSON.stringify({engine, baseline, didNotInstallBeforeLoad:true, coldOfflineFailed:true}));
      return;
    }
    await page.waitForSelector('#offlineStartStatus[data-state=ready]',{state:'attached',timeout:10000});
    assert.ok(held>0,'worker must be ready before the initial document load completes');
    const wav = fs.readFileSync(path.join(root,'audio','track2.wav'));
    await page.evaluate(async ({trackId,data})=>{
      if(!await dbSaveOfflineTrack({id:trackId,title:'Offline Boot Fixture',artist:'QA',duration:'0:25'},new Blob([Uint8Array.from(data)],{type:'audio/wav'})))throw Error('Unable to seed offline track');
    },{trackId,data:[...wav.subarray(0,441044)]});
    await page.close(); // fresh document, retained installed PWA storage
    disconnected=true;
    if(engine==='Chrome') await context.setOffline(true);
    const cold = await context.newPage();
    const start = Date.now();
    const response=await cold.goto(origin+scope,{waitUntil:'domcontentloaded',timeout:6000});
    assert.equal(response.status(),200);
    await cold.waitForSelector('#offlineStartStatus[data-state=ready]',{state:'attached',timeout:4000});
    if(engine==='Chrome') assert.equal(await cold.evaluate(()=>navigator.onLine),false);
    await cold.locator('.tab-item[data-tab=tabDownloads]').click();
    await cold.locator('#offlineDownloadsList .track-item').filter({hasText:'Offline Boot Fixture'}).waitFor();
    const bytes=await cold.evaluate(async(trackId)=>{
      const url=localRangeMediaUrl(trackId);
      const r=await fetch(url,{headers:{Range:'bytes=0-3'}});
      return [r.status,await r.text()];
    },trackId);
    assert.deepEqual(bytes,[206,'RIFF']);
    const coldMs=Date.now()-start;
    await context.setOffline(false);
    disconnected=false;
    stalled=true;
    const pending=Date.now();
    const fallback=await cold.goto(origin+scope+'?airplane=1',{waitUntil:'domcontentloaded',timeout:5500});
    assert.equal(fallback.status(),200);
    assert.match(await cold.locator('.ver-badge').textContent(),/0\.7\.29/);
    const stalledMs=Date.now()-pending;
    const direct=await cold.goto(origin+scope+'index.html',{waitUntil:'domcontentloaded'});
    assert.equal(direct.status(),200);
    console.log(JSON.stringify({engine,earlyRegistration:true,missingCoverDidNotBlock:true,coldMs,savedTrack:true,offlineAudioRange:true,stalledMs}));
  } finally {stalled=false; disconnected=false; await context.close(); await browser.close();}
}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{for(const engine of (process.env.MUSIC_BOOT_ENGINE?[process.env.MUSIC_BOOT_ENGINE]:['Chrome','WebKit'])) await run(engine,'http://127.0.0.1:'+server.address().port);}
  finally{server.closeAllConnections();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
