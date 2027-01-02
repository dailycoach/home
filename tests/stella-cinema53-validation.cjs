
const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const url='http://127.0.0.1:8765/Stella/';
const titles=['하나의 알아차림이 별이 됩니다.','일상의 순간들이 모입니다.','서로 닮은 별들이 이어집니다.','그렇게 당신만의 우주가 만들어집니다.'];
const cin='dialog.cinema53[open]';
async function opened(page){await page.goto(url,{waitUntil:'domcontentloaded'});await page.locator(cin).waitFor({state:'visible',timeout:15000});}
async function verify(engine,device){
 const b=await engine.launch({headless:true});
 const c=await b.newContext({...devices[device]});
 await c.addInitScript(()=>{window.__cinFrames=[];window.__cinTransition=[];const capture=()=>{for(const [key,el] of [['fade-out',document.querySelector('.cinLeaving54')],['handoff',document.querySelector('html[data-stella-cinema-handoff="1"]')],['record',document.querySelector('dialog.ql[open] #quickBody')]])if(el&&!window.__cinTransition.includes(key))window.__cinTransition.push(key)};new MutationObserver(capture).observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['class','open','data-stella-cinema-handoff']});const old=CanvasRenderingContext2D.prototype.clearRect;CanvasRenderingContext2D.prototype.clearRect=function(...args){if(this.canvas.closest('.cinSky53'))window.__cinFrames.push(performance.now());return old.apply(this,args)}});
 const p=await c.newPage(), errors=[];p.on('pageerror',e=>errors.push(String(e)));
 const prefix=device.replace(/\s/g,'-');
 await opened(p);
 let imgs=[],composite=device==='iPhone 13',opacities=[];if(composite)await p.locator('.cinComposed53').waitFor({state:'attached',timeout:5000});
 for(let j=0;j<titles.length;j++){
  await p.getByRole('heading',{name:titles[j],exact:true}).waitFor({state:'visible',timeout:16000});
  if(j>0)await p.waitForTimeout(j===3?3400:250);else await p.waitForTimeout(1100);
  const dims=await p.locator('.cinSky53 > canvas').evaluate(el=>({w:el.width,h:el.height,cw:el.clientWidth,ch:el.clientHeight,data:el.toDataURL().slice(0,15000)}));
  assert.ok(dims.w>0&&dims.h>0&&dims.cw>0&&dims.ch>0);assert.ok(dims.w/dims.cw<=1.26);
  if(composite){opacities.push(await p.locator('.cinComposed53').evaluate(el=>Array.from(el.querySelectorAll('canvas')).map(x=>Number(getComputedStyle(x).opacity))));}else imgs.push(dims.data);
  await p.screenshot({path:'cinema53-screens/'+prefix+'-'+j+'.png'});
  console.log('STAGE',device,j,dims.w,dims.h);
 }
 if(composite){assert.equal(await p.locator('.cinComposed53 canvas').count(),8);assert.ok(opacities[0][7]<.05&&opacities[3][7]>.98,'compositor did not reveal final galaxy');assert.ok(new Set(opacities.map(x=>JSON.stringify(x))).size>=3,'compositor timeline did not progress');console.log('COMPOSITOR_METRICS',device,JSON.stringify(opacities));}else assert.ok(new Set(imgs).size>=3,'canvas did not change across stages');
 const perf=await p.evaluate(()=>window.__cinFrames.slice());
 const elapsed=(perf.at(-1)-perf[0])/1000, fps=(perf.length-1)/elapsed;
 console.log('FRAME_METRICS',device,JSON.stringify({frames:perf.length,seconds:elapsed,fps:Math.round(fps*10)/10}));
 if(composite)assert.ok(perf.length<=12,'composite path repeatedly rendered');else assert.ok(perf.length>=150 && fps>=12,'low frame count');
 await p.waitForTimeout(450);assert.equal((await p.evaluate(()=>window.__cinFrames.length)),perf.length,'animation kept drawing after finish');if(composite)assert.equal(await p.locator('.cinFinal53').count(),1);
 // All stars are illustrative. Create exactly one real note using the UI.
 await p.getByRole('button',{name:'첫 번째 별 기록하기',exact:true}).click();
 await p.locator('#quickBody').waitFor({state:'visible',timeout:10000});
 assert.equal(await p.locator(cin).count(),0); const transition=await p.evaluate(()=>window.__cinTransition.slice());assert.deepEqual(transition,['fade-out','handoff','record']);console.log('HANDOFF',device,JSON.stringify(transition));await p.screenshot({path:'cinema53-screens/'+prefix+'-record.png'});
 const note='STELLA cinema53 regression #검수 '+prefix;
 await p.locator('#quickBody').fill(note);
 await p.getByRole('button',{name:'별로 남기기',exact:true}).click();
 await p.locator('#quickBody').waitFor({state:'hidden',timeout:15000});
 await p.reload({waitUntil:'domcontentloaded'});
 await p.getByRole('button',{name:'기록장',exact:true}).click();
 await p.getByText(note,{exact:false}).first().waitFor({state:'visible',timeout:10000});
 assert.equal(await p.locator(cin).count(),0);
 // Remove only the introduction preference. Existing record still blocks auto-onboarding.
 await p.evaluate(()=>localStorage.removeItem('stella.ui.welcome.v1'));
 await p.reload({waitUntil:'domcontentloaded'});
 await p.getByRole('button',{name:'기록장',exact:true}).waitFor({state:'visible',timeout:10000});
 await p.waitForTimeout(1500);assert.equal(await p.locator(cin).count(),0);
 // Existing user can choose replay. It must never create sample journal entries.
 await p.locator('.portMenu').click();
 await p.getByRole('button',{name:'별의 탄생 다시 보기',exact:true}).click();
 await p.locator(cin).waitFor();
 await p.getByRole('button',{name:'건너뛰기',exact:true}).click();
 await p.getByRole('heading',{name:titles[3],exact:true}).waitFor();
 await p.getByRole('button',{name:'한 줄 기록하기',exact:true}).waitFor({state:'visible'});
 await p.getByRole('button',{name:'먼저 둘러보기',exact:true}).click();
 await p.reload({waitUntil:'domcontentloaded'});
 await p.getByRole('button',{name:'기록장',exact:true}).click();
 await p.getByText(note,{exact:false}).first().waitFor({state:'visible',timeout:10000});
 assert.equal(await p.locator(cin).count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS',device,'four-stage H5 renderer, record/save/reload, existing user suppression, replay/skip');
 await c.close();
 const reduced=await b.newContext({...devices[device],reducedMotion:'reduce'}),rp=await reduced.newPage();
 await opened(rp);
 await rp.getByRole('heading',{name:titles[3],exact:true}).waitFor({timeout:4000});
 await rp.getByRole('button',{name:'먼저 둘러보기',exact:true}).click();
 await rp.reload({waitUntil:'domcontentloaded'});
 await rp.getByRole('button',{name:'기록장',exact:true}).waitFor({state:'visible',timeout:10000});
 assert.equal(await rp.locator(cin).count(),0);
 console.log('PASS',device,'reduced motion and first visit preference');
 await reduced.close();await b.close();
}
(async()=>{fs.mkdirSync('cinema53-screens',{recursive:true});await verify(chromium,'Pixel 7');await verify(webkit,'iPhone 13')})().catch(e=>{console.error(e);process.exit(1)});
