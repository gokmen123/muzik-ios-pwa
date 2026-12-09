/* Portrait and landscape layout smoke; no audible playback and no external requests. */
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const screens=[[320,568],[375,667],[390,844],[393,852],[430,932],[440,956],[568,320],[667,375],[844,390],[956,440]];
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');const file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!file.startsWith(root+path.sep))return res.writeHead(404).end();try{res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(fs.readFileSync(file));}catch{res.end();}});
async function run(engine,origin) {
  const b=await (engine==='Chrome'?pw.chromium:pw.webkit).launch(engine==='Chrome'?{headless:true,args:['--mute-audio'],executablePath:process.env.MUSIC_CHROME_PATH||undefined}:{headless:true,executablePath:process.env.MUSIC_WEBKIT_PATH||undefined});
  try {
    const c=await b.newContext({isMobile:true,hasTouch:true,reducedMotion:'reduce',viewport:{width:375,height:667},serviceWorkers:'block'});
    await c.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
    const p=await c.newPage();
    const fits=async(select,what)=>{
      const data=await p.locator(select).evaluate(e=>{
        const r=e.getBoundingClientRect();
        return {left:r.left,right:r.right,width:r.width,height:r.height,w:innerWidth,doc:document.documentElement.scrollWidth};
      });
      assert.ok(data.width>0&&data.height>0&&data.left>=-1&&data.right<=data.w+1&&data.doc<=data.w+1,what+' '+JSON.stringify(data));
    };
    await p.goto(origin,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>!!db);
    for(const [width,height] of screens){
      await p.setViewportSize({width,height});
      for(const tab of ['tabHome','tabSearch','tabLibrary','tabDownloads']){
        await p.evaluate(tab=>switchNavTab(tab),tab);
        await fits('#'+tab,`${engine} ${width}×${height} ${tab}`);
        await fits('[data-tab="'+tab+'"]',`${engine} ${width}×${height} ${tab} navigation`);
      }
      await p.evaluate(()=>{
        const item={id:'test-layout',title:'Çok uzun bir müzik başlığı ve sanatçı adı küçük ekranda taşmamalı',artist:'Çok uzun gerçekçi sanatçı adı'};
        activePlaylist=[item];activeTrackIndex=0;_updateTrackUI(item);openFullPlayer();
      });
      await fits('#fullPlayer',`${engine} ${width}×${height} full player`);
      await p.locator('#mainToggle').scrollIntoViewIfNeeded();
      await fits('#mainToggle',`${engine} ${width}×${height} play`);
      await p.locator('#scrubberInput').scrollIntoViewIfNeeded();
      await fits('#scrubberInput',`${engine} ${width}×${height} seek`);
      await p.evaluate(()=>closeFullPlayer());
      await p.locator('#appearanceOpen').click();
      const close=p.locator('#appearanceClose');
      await close.scrollIntoViewIfNeeded();
      await fits('#appearanceDialog',`${engine} ${width}×${height} themes`);
      await close.click();
    }
    console.log(engine+': '+screens.length+' viewports × home, search, library, downloads, player and themes');
  } finally {await b.close();}
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));try{for(const engine of ['Chrome','WebKit'])await run(engine,'http://127.0.0.1:'+server.address().port);}finally{server.close();}})().catch(e=>{console.error(e);process.exitCode=1;});