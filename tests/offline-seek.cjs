/* Offline IndexedDB media entry point: no actual sound reaches the computer output. */
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
let localMediaOnWire=0;
let fixture;
const fixturePath=process.env.MUSIC_SEEK_MP4;
if(fixturePath)fixture=fs.readFileSync(fixturePath);
else{
  const rate=8000,samples=420*rate;
  fixture=Buffer.alloc(44+samples*2);
  fixture.write('RIFF');fixture.writeUInt32LE(fixture.length-8,4);fixture.write('WAVEfmt ',8);fixture.writeUInt32LE(16,16);
  fixture.writeUInt16LE(1,20);fixture.writeUInt16LE(1,22);fixture.writeUInt32LE(rate,24);fixture.writeUInt32LE(rate*2,28);
  fixture.writeUInt16LE(2,32);fixture.writeUInt16LE(16,34);fixture.write('data',36);fixture.writeUInt32LE(samples*2,40);
  for(let i=0;i<samples;i++){
    const amp=i>=355*rate?24000:1800, freq=i>=355*rate?625:250;
    fixture.writeInt16LE(Math.round(amp*Math.sin(i/rate*freq*2*Math.PI)),44+i*2);
  }
}
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'};
const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://localhost');
  if(u.pathname==='/__local_audio__'){localMediaOnWire++;return res.writeHead(404).end();}
  if(u.pathname==='/seek-fixture')return res.writeHead(200,{'Content-Type':fixturePath?'audio/mp4':'audio/wav'}).end(fixture);
  const file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
  try {res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'}).end(fs.readFileSync(file));}
  catch{res.writeHead(404).end();}
});
const options={viewport:{width:390,height:844},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'};
async function run(engine,origin){
  const browser=await (engine==='Chromium'?pw.chromium.launch({headless:true,args:['--mute-audio'],executablePath:process.env.MUSIC_CHROME_PATH||undefined}):pw.webkit.launch({headless:true,executablePath:process.env.MUSIC_WEBKIT_PATH||undefined}));
  const context=await browser.newContext(options);
  const p=await context.newPage();
  try{
    await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await p.goto(origin,{waitUntil:'load'});
    await p.waitForFunction(()=>db&&localRangeController&&localRangeController===navigator.serviceWorker.controller);
    const results=await p.evaluate(async()=>{
      const media=await fetch('/seek-fixture').then(r=>r.blob());
      if(!await dbSaveOfflineTrack({id:'https://youtu.be/RANGEQA0001',title:'7 dakikalık test sesi'},media))throw Error('Unable to seed fixture');
      await refreshDownloadedIds();
      const url=localRangeMediaUrl('https://youtu.be/RANGEQA0001');
      const cases=[];
      for(const value of ['bytes=0-1','bytes=-5','bytes=1048576-1048591','bytes=99999999-']){
        const r=await fetch(url,{headers:{Range:value}}); cases.push([r.status,r.headers.get('Content-Range'),(await r.arrayBuffer()).byteLength]);
      }
      return {size:media.size,cases};
    });
    assert.deepEqual(results.cases,[[206,'bytes 0-1/'+results.size,2],[206,'bytes '+(results.size-5)+'-'+(results.size-1)+'/'+results.size,5],
      [206,'bytes 1048576-1048591/'+results.size,16],[416,'bytes */'+results.size,0]]);
    const supportsMonitor=await p.evaluate(()=>typeof (window.AudioContext||window.webkitAudioContext)==='function');
    if(!supportsMonitor) {
      assert.equal(localMediaOnWire,0);
      console.log(JSON.stringify({engine,byteRangePassed:true,requestsThatHitOrigin:localMediaOnWire,audioSignal:'unverified: this browser build has no AudioContext'}));
      return;
    }
    await p.evaluate(()=>{const qa=document.createElement('button');qa.id='qaSilent';qa.style.cssText='position:fixed;top:75px;left:50px;z-index:100000';qa.textContent='Silent audio signal monitor';document.body.append(qa);
      qa.onclick=()=>{
        const AC=window.AudioContext||window.webkitAudioContext;
        const ctx=new AC(), src=ctx.createMediaElementSource(audio), analyser=ctx.createAnalyser(), mute=ctx.createGain();
        mute.gain.value=0;src.connect(analyser);analyser.connect(mute);mute.connect(ctx.destination);
        window.qaAudio={ctx,analyser};ctx.resume();
      };
    });
    await p.locator('#qaSilent').click();
    await p.waitForFunction(()=>window.qaAudio?.ctx.state==='running');
    await context.setOffline(true);
    await p.locator('.tab-item[data-tab=tabDownloads]').click();
    await p.locator('#offlineDownloadsList .track-item').filter({hasText:'7 dakikalık test sesi'}).click();
    await p.waitForFunction(()=>audio.currentTime>.15&&!audio.paused,null,{timeout:12000});
    assert.match(await p.evaluate(()=>audio.currentSrc),/__local_audio__/);
    async function signal(){
      return p.evaluate(async()=>{
        const {analyser,ctx}=qaAudio;await ctx.resume();
        const values=new Float32Array(analyser.fftSize);
        let peak=0;
        for(let i=0;i<12;i++){
          analyser.getFloatTimeDomainData(values);
          peak=Math.max(peak,Math.sqrt(values.reduce((acc,n)=>acc+n*n,0)/values.length));
          await new Promise(resolve=>setTimeout(resolve,32));
        }
        return peak;
      });
    }
    const early=await signal();
    await p.locator('#miniExpand').click();
    await p.evaluate(()=>{scrubberInput.value=360/420*100;scrubberInput.dispatchEvent(new Event('input'));scrubberInput.dispatchEvent(new Event('change'));});
    await p.waitForFunction(()=>audio.currentTime>=359.5&&audio.currentTime<365&&!audio.paused&&!audio.seeking,null,{timeout:12000});
    const late=await signal();
    assert.ok(early>.01&&late>early*3,JSON.stringify({early,late}));
    await p.evaluate(()=>audio.pause());
    await p.evaluate(()=>{scrubberInput.value=30/420*100;scrubberInput.dispatchEvent(new Event('input'));scrubberInput.dispatchEvent(new Event('change'));});
    await p.waitForFunction(()=>audio.paused&&!audio.seeking&&Math.abs(audio.currentTime-30)<1);
    assert.equal(localMediaOnWire,0);
    console.log(JSON.stringify({engine,offline:true,seek:360,earlyRms:early,lateRms:late,requestsThatHitOrigin:localMediaOnWire}));
  }catch(error){ console.error(engine,await p.evaluate(()=>({src:audio.currentSrc,time:audio.currentTime,paused:audio.paused,ready:audio.readyState,error:audio.error?.message,state:window.qaAudio?.ctx.state,log:DBG_LINES.filter(s=>s.includes('SES')).slice(-18)}))); throw error; }finally{await context.close();await browser.close();}
}
(async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  try{for(const engine of (process.env.MUSIC_SEEK_ENGINE?[process.env.MUSIC_SEEK_ENGINE]:['Chromium','WebKit']))await run(engine,origin);}
  finally{server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
