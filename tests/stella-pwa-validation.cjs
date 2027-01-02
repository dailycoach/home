const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
const root='http://127.0.0.1:8765', url=root+'/Stella/';
async function fresh(page){
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#root > *').first().waitFor({state:'attached',timeout:15000});
 const later=page.getByRole('button',{name:'먼저 둘러보기',exact:true});
 await later.waitFor({state:'visible',timeout:3000}).catch(()=>{});
 if(await later.isVisible()){await later.click();await page.locator('dialog.welcome49[open]').waitFor({state:'hidden',timeout:10000})}
}
async function run(engine,device,mobile){
 const b=await engine.launch({headless:true});
 const c=await b.newContext({...devices[device]});
 const p=await c.newPage(); const errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 await fresh(p);
 assert.equal(await p.locator('#stellaInstallPrompt').count(),0);
 // Real notebook UI: write a new isolated test star, then reload and find it.
 const note='STELLA PWA regression 2027-01-02 #검수';
 await p.getByRole('button',{name:'한 줄 기록',exact:true}).click();
 await p.locator('#quickBody').fill(note);
 await p.getByRole('button',{name:'별로 남기기',exact:true}).click();
 await p.locator('#quickBody').waitFor({state:'hidden',timeout:15000});
 await p.reload({waitUntil:'domcontentloaded'});
 await p.getByRole('button',{name:'기록장',exact:true}).click();
 await p.getByText(/STELLA PWA regression 2027-01-02/).first().waitFor({state:'visible',timeout:10000});
 await fresh(p);
 // Guest, folder sync and stale/invalid Drive history cannot qualify.
 await p.evaluate(()=>{const a=window.StellaInstall;a.priorSync({last:{via:'folder',at:new Date().toISOString(),revision:1}},{revision:1});a.priorSync({last:{via:'drive',at:'bad',revision:1}},{revision:1});a.priorSync({last:{via:'drive',at:new Date().toISOString(),revision:1}},{revision:2});});
 await p.waitForTimeout(1100);assert.equal(await p.locator('#stellaInstallPrompt').count(),0);
 if(!mobile){
  await p.evaluate(()=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{window.__nativeCalled=true};e.userChoice=Promise.resolve({outcome:'accepted'});window.dispatchEvent(e)});
  assert.equal(await p.locator('#stellaInstallPrompt').count(),0);
 }
 // Simulate the verified sync completion signal; never log into a real user account in CI.
 await p.evaluate(()=>window.StellaInstall.priorSync({last:{via:'drive',at:new Date().toISOString(),revision:1}},{revision:1}));
 await p.locator('#stellaInstallPrompt[open]').waitFor({state:'visible',timeout:6000});
 if(mobile){
  await p.locator('[data-install-action]').click();
  await p.locator('.stellaInstallHelp').waitFor({state:'visible'});
  assert.match(await p.locator('.stellaInstallHelp').textContent(),/Safari.*홈 화면에 추가/);
  await p.locator('[data-install-later]').click();
  assert.equal(await p.locator('#stellaInstallPrompt').count(),0);
 }else{
  assert.equal(await p.locator('[data-install-action]').textContent(),'앱으로 설치');
  await p.locator('[data-install-action]').click();
  await p.waitForFunction(()=>window.__nativeCalled===true&&!document.querySelector('#stellaInstallPrompt'));
  assert.equal(await p.evaluate(()=>window.StellaInstall.isEligible()),false);
  await p.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration('/Stella/')),{},{timeout:10000});
 }
 const manifest=await c.request.get(root+'/Stella/manifest.webmanifest');
 assert.equal(manifest.status(),200);const m=await manifest.json();assert.equal(m.start_url,'/Stella/');assert.equal(m.display,'standalone');
 for(const icon of m.icons)assert.equal((await c.request.get(root+icon.src)).status(),200);
 // Known uppercase share path recovers via custom 404; original data remains on same origin.
 await p.goto(root+'/STELLA/');
 await p.waitForURL(url,{timeout:10000});
 await p.getByRole('button',{name:'기록장',exact:true}).click();
 await p.getByText(/STELLA PWA regression 2027-01-02/).first().waitFor({state:'visible',timeout:10000});
 await p.goto(root+'/Stella/?simulate_stella404=1',{waitUntil:'domcontentloaded'});
 await p.waitForURL(/\/Stella\/index\.html\?.*__stella_recovery=1/,{timeout:10000});
 await p.getByRole('button',{name:'기록장',exact:true}).click();
 await p.getByText(/STELLA PWA regression 2027-01-02/).first().waitFor({state:'visible',timeout:10000});
 assert.deepEqual(errors,[]);
 console.log('PASS: '+device+' real browser engine, local record save/reload/recovery, Google sync gating, install guide, manifest');
 await c.close();await b.close();
}
(async()=>{await run(chromium,'Pixel 7',false);await run(webkit,'iPhone 13',true)})().catch(e=>{console.error(e);process.exit(1)});
