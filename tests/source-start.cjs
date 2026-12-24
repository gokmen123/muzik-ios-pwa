/* Deterministic HTMLMediaElement startup regression in both Chromium and WebKit. */
const http=require('node:http'), fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const project=path.join(__dirname,'..');
const server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://127.0.0.1').pathname;
  if(file.startsWith('/qa-media/')){res.writeHead(404).end();return;}
  if(!['/','/index.html','/appearance.js','/appearance.css'].includes(file)){res.writeHead(404).end();return;}
  res.setHeader('content-type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8');
  res.end(fs.readFileSync(path.join(project,file==='/'?'index.html':file.slice(1))));
});

async function fixture(c,origin,mode){
  const p=await c.newPage();
  await p.goto(origin,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>!!db);
  await p.evaluate(mode=>{
    const elem=document.getElementById('coreAudio'), requests=[];
    let time=0, ready=0, buffer=0, paused=true, failed=null, jobs=[];
    window.qaSourceRequests=requests;
    const property=(key,get,set)=>Object.defineProperty(elem,key,{configurable:true,get,set});
    property('currentTime',()=>time,v=>{time=v;});
    property('readyState',()=>ready);
    property('duration',()=>ready?180:NaN);
    property('buffered',()=>({length:buffer?1:0,start:()=>0,end:()=>buffer}));
    property('paused',()=>paused);
    property('error',()=>failed);
    elem.pause=()=>{paused=true;};
    elem.load=()=>{jobs.forEach(clearTimeout);jobs=[];time=0;ready=0;buffer=0;failed=null;paused=true;};
    const dispatch=e=>elem.dispatchEvent(new Event(e));
    const later=(t,f)=>jobs.push(setTimeout(f,t));
    const metadata=()=>{ready=1;dispatch('loadedmetadata');};
    const bufferMore=s=>{ready=3;buffer=s;dispatch('progress');};
    const begin=()=>{paused=false;dispatch('playing');};
    const advance=()=>{time+=0.4;dispatch('timeupdate');};
    const fast=()=>later(80,()=>{metadata();bufferMore(10);begin();advance();});
    elem.play=()=>{
      const u=new URL(elem.src), video=u.searchParams.get('id'), host=u.searchParams.get('host');
      requests.push({video,host,t:Math.round(performance.now())});
      if(mode==='delayed'){
        if(host==='yt-comp1'){
          later(3550,metadata);
          later(4950,()=>bufferMore(5));
          later(5520,()=>{begin();advance();});
        }else fast();
      }else if(mode==='flat'){
        if(host==='yt-comp1'){
          later(170,()=>{metadata();bufferMore(5);begin();});
          // A browser can emit progress repeatedly without buffers or the clock changing.
          for(let i=1;i<=6;i++)later(i*750,()=>dispatch('progress'));
        }else fast();
      }else if(mode==='hard-limit'){
        if(host==='yt-comp1'){
          later(3450,metadata);
          [3900,4800,5700,6600,7500].forEach((t,i)=>later(t,()=>bufferMore(1+i)));
        }else fast();
      }else if(mode==='fail'){
        later(50,()=>{failed={code:4};dispatch('error');});
      }else if(mode==='blocked'){
        if(requests.length===1){later(50,()=>{failed={code:4};dispatch('error');});return Promise.resolve();}
        if(requests.length===2){window.qaTapRequired=true;return Promise.reject(new DOMException('Tap required','NotAllowedError'));}
        fast();
      }else if(mode==='next'&&video==='QASTREAM002'){fast();}
      return Promise.resolve();
    };
    buildStreamUrl=(id,host)=>location.origin+'/qa-media/stream?id='+id+'&host='+new URL(host).hostname.split('.')[0];
    preloadNext=()=>{};
    activePlaylist=[{id:'QASTREAM001',title:'Test bir'},{id:'QASTREAM002',title:'Test iki'}];
    document.getElementById('miniPlayer').style.display='flex';
  },mode);
  return p;
}

const isFallback=p=>p.locator('#onlinePlayerFallback').evaluate(el=>el.open);
const gets=p=>p.evaluate(()=>window.qaSourceRequests);
const progress=p=>p.waitForFunction(()=>audio.currentTime>.25,null,{timeout:10500});
const start=p=>p.locator('#miniBtnPlay').click();

async function verify(engine,origin){
  const browser=await (engine==='Chrome'
    ?pw.chromium.launch({headless:true,args:['--mute-audio'],executablePath:process.env.MUSIC_CHROME_PATH||undefined})
    :pw.webkit.launch({headless:true,executablePath:process.env.MUSIC_WEBKIT_PATH||undefined}));
  const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  await c.addInitScript(()=>document.addEventListener('play',e=>{if(e.target instanceof HTMLMediaElement)e.target.muted=true;},true));
  await c.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.fulfill({status:404,body:''}));
  try{
    for(const mode of ['delayed','flat','hard-limit','fail','blocked','next']){
      const p=await fixture(c,origin,mode), time=performance.now();
      await start(p);
      if(mode==='delayed'){
        await progress(p);
        assert.deepEqual((await gets(p)).map(x=>x.host),['yt-comp1']);
        assert.ok(!await isFallback(p));
        assert.ok(performance.now()-time>4500);
      }else if(mode==='flat'||mode==='hard-limit'){
        await progress(p);
        const tries=await gets(p);
        assert.deepEqual(tries.map(x=>x.host),['yt-comp1','yt-comp3']);
        const elapsed=tries[1].t-tries[0].t;
        if(mode==='flat')assert.ok(elapsed>=4400&&elapsed<5500,String(elapsed));
        else assert.ok(elapsed>=7800&&elapsed<9000,String(elapsed));
        assert.ok(!await isFallback(p));
      }else if(mode==='fail'){
        await p.waitForFunction(()=>document.getElementById('onlinePlayerFallback').open);
        assert.deepEqual((await gets(p)).map(x=>x.host),['yt-comp1','yt-comp3','yt-comp2','yt-comp5','yt-comp4','yt-comp6','yt']);
        assert.ok(performance.now()-time<3000);
      }else if(mode==='blocked'){
        await p.waitForFunction(()=>window.qaTapRequired&&qaSourceRequests.length===2);
        assert.ok(!await isFallback(p));
        await start(p);await progress(p);
        assert.deepEqual((await gets(p)).map(x=>x.host),['yt-comp1','yt-comp3','yt-comp3']);
        assert.ok(!await isFallback(p));
      }else{
        await p.waitForTimeout(900);
        // Advance the real app queue rather than waiting for the old startup timer.
        await p.evaluate(()=>nextTrack());
        await progress(p); await p.waitForTimeout(4200);
        assert.deepEqual((await gets(p)).map(x=>x.video),['QASTREAM001','QASTREAM002']);
        assert.ok(!await isFallback(p));
      }
      console.log(JSON.stringify({engine,mode,ms:Math.round(performance.now()-time),pass:true}));
      await p.close();
    }
  }finally{await c.close();await browser.close();}
}
(async()=>{await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 try { await Promise.allSettled(['Chrome','WebKit'].map(x=>verify(x,'http://127.0.0.1:'+server.address().port))).then(states=>{
   for(const r of states)if(r.status==='rejected'){console.error(r.reason);process.exitCode=1;}
 }); }finally{server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
