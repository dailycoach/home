const assert=require('node:assert/strict');
const {chromium,webkit,devices}=require('playwright');
const fs=require('node:fs');
const url='http://127.0.0.1:8765/Stella/';
async function verify(engine,device){
 const browser=await engine.launch({headless:true}), files=new Map(), errors=[];
 const getFiles=a=>{if(!files.has(a))files.set(a,[]);return files.get(a)};
 function processUpload(account,raw,ct){
  const list=getFiles(account),boundary=ct.split('boundary=')[1],sep=Buffer.from('\r\n--'+boundary);
  const first=raw.indexOf(Buffer.from('\r\n\r\n'))+4,metaEnd=raw.indexOf(sep,first),meta=JSON.parse(raw.subarray(first,metaEnd).toString());
  const contentStart=raw.indexOf(Buffer.from('\r\n\r\n'),metaEnd)+4,contentEnd=raw.indexOf(sep,contentStart),data=raw.subarray(contentStart,contentEnd);
  assert.deepEqual(meta.parents,['appDataFolder']);const item={id:String(list.length+1),name:meta.name,version:'1',size:String(data.length),createdTime:'2027-01-02T12:00:00Z',data};list.push(item);
  console.log('UPLOAD',device,account,data.subarray(0,8).toString(),data.length);const {data:omit,...o}=item;return o;
 }
 async function mock(route){
  const req=route.request(),u=new URL(req.url()),account=(req.headers().authorization||'Bearer userA').split(' ').at(-1),list=getFiles(account);
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,OPTIONS'};
  const out=(data,status=200)=>route.fulfill(Buffer.isBuffer(data)?{status,headers,body:data,contentType:'application/octet-stream'}:{status,headers,json:data});
  if(req.method()==='OPTIONS')return out({});
  if(u.pathname.includes('/userinfo'))return out({sub:account,email:account+'@example.test',email_verified:true});
  if(u.pathname==='/drive/v3/files')return out({files:list.map(({data,...x})=>x)});
  if(u.pathname.startsWith('/drive/v3/files/')){const z=list.find(x=>x.id===u.pathname.split('/').at(-1));return out(z?.data||{},z?200:404)}
  if(u.pathname==='/upload/drive/v3/files'){
   return out(processUpload(account,req.postDataBuffer(),req.headers()['content-type']));

  }
  console.log('UNKNOWN',req.method(),u.pathname);return out({},404)
 }
 async function open(account,note){
  const context=await browser.newContext({...devices[device],reducedMotion:'reduce',serviceWorkers:'block'});
  await context.addInitScript(account=>{window.open=url=>{const nonce=url.split('#')[1],ch=new BroadcastChannel('stella-login-'+nonce);setTimeout(()=>{ch.postMessage({nonce,token:account});ch.close()},50);return null}},account);
  // WebKit's Playwright route does not expose a Blob-backed request body.
  // Read the exact multipart Blob before transmission; verify the same bytes in the mock.
  if(device==='iPhone 13'){
   await context.exposeBinding('stellaTestUpload',(_,auth,body,ct)=>{assert.equal(auth,'Bearer '+account);return processUpload(account,Buffer.from(body),ct)});
   await context.addInitScript(()=>{const original=window.fetch;window.fetch=async function(url,init){if(String(url).includes('https://www.googleapis.com/upload/drive/v3/files?')&&init?.body instanceof Blob){const bytes=Array.from(new Uint8Array(await init.body.arrayBuffer()));const result=await window.stellaTestUpload(init.headers.Authorization,bytes,init.headers['Content-Type']);return new Response(JSON.stringify(result),{status:200,headers:{'Content-Type':'application/json'}})}return original.call(this,url,init)}});
  }
  await context.route('https://www.googleapis.com/**',mock);const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(url,{waitUntil:'domcontentloaded'});
  if(note){await page.getByRole('button',{name:'첫 번째 별 기록하기',exact:true}).click({timeout:15000});await page.locator('#quickBody').fill(note);await page.getByRole('button',{name:'별로 남기기',exact:true}).click();await page.locator('#quickBody').waitFor({state:'hidden',timeout:10000})}
  else await page.getByRole('button',{name:'먼저 둘러보기',exact:true}).click({timeout:15000});
  assert.equal(await page.locator('#stellaInstallPrompt').count(),0); return {context,page};
 }
 async function login(page){
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.locator('.portMenu').click({timeout:15000});
  await page.getByRole('region',{name:'설정'}).getByRole('button',{name:'백업과 복원',exact:true}).click({timeout:15000});
  await page.getByRole('heading',{name:'백업과 복원',exact:true}).waitFor({timeout:15000});
  if(!await page.getByRole('button',{name:'Google로 로그인',exact:true}).isVisible())await page.locator('.stToggle').click();
  await page.getByRole('button',{name:'Google로 로그인',exact:true}).click({timeout:10000});
  await page.getByRole('button',{name:'기록 비교하기',exact:true}).waitFor({timeout:12000});
  assert.equal(await page.locator('#stellaInstallPrompt').count(),0);
 }
 async function complete(page,expectInstall=true){
  await page.getByRole('button',{name:'기록 비교하기',exact:true}).click();
  await page.locator('.stPlan').waitFor({timeout:15000});
  for(const box of await page.locator('.stPlan input[type=checkbox]').all())await box.check();
  await page.getByRole('button',{name:'확인하고 동기화',exact:true}).click();
  await page.getByText('연결을 종료했습니다.',{exact:false}).waitFor({timeout:20000});
  await page.getByRole('button',{name:'닫기',exact:true}).click();
  if(expectInstall){
   await page.locator('#stellaInstallPrompt[open]').waitFor({timeout:10000});
   await page.screenshot({path:'cinema53-screens/'+device.replace(' ','-')+'-install.png'});
   if(device==='iPhone 13'){
    await page.getByRole('button',{name:'설치 방법 보기',exact:true}).click();
    await page.getByText('Safari에서 STELLA를 열고',{exact:false}).waitFor();
    await page.getByRole('button',{name:'확인',exact:true}).click();
   }else await page.getByRole('button',{name:'나중에',exact:true}).click();
   await page.locator('#stellaInstallPrompt').waitFor({state:'detached'});
   console.log('PASS',device,'install offer only after completed Drive sync');
  }else{await page.waitForTimeout(1000);assert.equal(await page.locator('#stellaInstallPrompt').count(),0)}

 }
 async function recorded(page,note){
  await page.goto(url,{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'기록장',exact:true}).click({timeout:15000});await page.getByText(note,{exact:false}).first().waitFor({timeout:10000})
 }
 try{
  const manifest=await (await fetch(url+'manifest.webmanifest')).json();assert.equal(manifest.start_url,'/Stella/');assert.equal(manifest.scope,'/Stella/');assert.equal(manifest.display,'standalone');
  for(const icon of manifest.icons)assert.equal((await fetch(new URL(icon.src,url))).status,200);
  const worker=await browser.newContext({...devices[device],reducedMotion:'reduce'});const workerPage=await worker.newPage();await workerPage.goto(url,{waitUntil:'domcontentloaded'});
  const workerScope=await workerPage.evaluate(async()=>{return await Promise.race([navigator.serviceWorker.ready.then(r=>r.scope),new Promise(r=>setTimeout(()=>r('TIMEOUT'),15000))])});
  assert.ok(workerScope.endsWith('/Stella/'),workerScope);console.log('PASS',device,'manifest/icons and service worker scope');await worker.close();
  const note='QA 별 기록 — 원본 유지',legacy='QA 암호 백업 — 변경 금지';
  let a=await open('userA',note);
  await login(a.page);assert.equal(await a.page.locator('.stBody input[type=password]').count(),0);await a.page.screenshot({path:'cinema53-screens/'+device.replace(' ','-')+'-account.png'});
  await complete(a.page);assert.equal(getFiles('userA')[0].data.subarray(0,8).toString(),'STELLA02');
  await recorded(a.page,note);
  await a.page.goto(url,{waitUntil:'domcontentloaded'});await a.page.locator('.portMenu').click();await a.page.getByRole('button',{name:'앱으로 설치',exact:true}).waitFor({timeout:10000});
  console.log('PASS',device,'install menu persists after reload');
  assert.equal(await a.page.locator('#stellaInstallPrompt').count(),0);
  
  let a2=await open('userA');await login(a2.page);assert.equal(await a2.page.locator('.stBody input[type=password]').count(),0);await complete(a2.page);assert.equal(getFiles('userA').length,1);await recorded(a2.page,note);console.log('PASS',device,'account-only backup and second-device restoration');
  let e=await open('userB',legacy);await login(e.page);await e.page.getByText('별도 보관 암호 사용',{exact:true}).click();
  for(const input of await e.page.locator('.stBody input[type=password]').all())await input.fill('local-testing-only-passphrase');
  assert.equal(await e.page.locator('.stBody input[type=password]').count(),2);
  await complete(e.page);const old=Buffer.from(getFiles('userB')[0].data);assert.equal(old.subarray(0,8).toString(),'STELLA01');
  await login(e.page);assert.equal(await e.page.locator('.stBody input[type=password]').count(),1);
  await e.page.getByText('별도 보관 암호 사용',{exact:true}).click();
  assert.equal(await e.page.locator('.stBody input[type=password]').count(),1);
  await e.page.locator('.stBody input[type=password]').fill('wrong-password');await e.page.getByRole('button',{name:'기록 비교하기',exact:true}).click();await e.page.getByRole('alert').filter({hasText:'암호가 맞지 않거나'}).waitFor({timeout:15000});assert.equal(getFiles('userB').length,1);
  await e.page.locator('.stBody input[type=password]').fill('local-testing-only-passphrase');await complete(e.page,false);assert.equal(getFiles('userB').length,2);assert.deepEqual(getFiles('userB')[0].data,old);assert.equal(getFiles('userB')[1].data.subarray(0,8).toString(),'STELLA02');
  let e2=await open('userB');await login(e2.page);assert.equal(await e2.page.locator('.stBody input[type=password]').count(),0);await complete(e2.page);await recorded(e2.page,legacy);
  console.log('PASS',device,'legacy encrypted creation, wrong-password safety, explicit migration, original intact, second-device restore');
  assert.deepEqual(errors,[]);
 }catch(err){for(const c of browser.contexts())for(const p of c.pages()){console.log('DEBUG',p.url(),(await p.locator('body').innerText().catch(()=>'' )).slice(0,2000));}throw err}finally{await browser.close()}
}
(async()=>{fs.mkdirSync('cinema53-screens',{recursive:true});await verify(chromium,'Pixel 7');await verify(webkit,'iPhone 13')})().catch(e=>{console.error(e);process.exit(1)});
