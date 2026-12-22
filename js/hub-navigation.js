(() => {
 'use strict';
 const modal=document.querySelector('#service-dialog'),source=document.querySelector('#directory-content');
 const dialogOutput=document.querySelector('#dialog-output'),search=document.querySelector('#service-search'),result=document.querySelector('#result-count');
 const empty=document.querySelector('#search-empty');let opener=null;
 const dec=()=>{try{return decodeURIComponent(location.hash.slice(1))}catch{return ''}};
 const views=[...document.querySelectorAll('[data-view]')],isPreview=document.body.dataset.preview==='true';
 let current=null;
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||navigator.connection?.saveData||document.querySelector('#motion-toggle')?.dataset.enabled==='false';
 function activate(){
   if(!isPreview)return;
   const hash=dec(),target=document.getElementById(hash);
   let which=hash===''||hash==='top'||hash==='gates'?'home':target?.closest('[data-view]')?.dataset.view;
   if(!which&&views.some(v=>v.dataset.view===hash))which=hash;
   if(!which){if(current===null)which='home';else return}
   const change=which!==current;current=which;
   for(const view of views){view.hidden=view.dataset.view!==which;view.classList.remove('dc-route-enter')}
   const active=views.find(v=>!v.hidden);
   if(change&&active){
      const skip=document.querySelector('.skip');if(skip){skip.href=which==='home'?'#gates':'#path-content-'+which;skip.textContent=which==='home'?'서비스로 바로가기':'본문 바로가기'}
      active.classList.add('dc-route-enter');
      if(which==='home')document.title='DAILYCOACHING — THE OPEN DOOR | G6';
      else document.title=active.querySelector('h1')?.textContent.trim()+' | DAILYCOACHING';
   }
   requestAnimationFrame(()=>{
     if(hash.startsWith('g-')&&target?.matches('details')) {target.open=true;target.scrollIntoView({block:'start',behavior:'instant'});target.querySelector('summary')?.focus({preventScroll:true})}
     else if(hash&&hash!=='top'&&hash!==which&&target&&!target.closest('[hidden]'))target.scrollIntoView({block:'start',behavior:'instant'});
     else if(change){window.scrollTo({top:0,behavior:'instant'});active?.querySelector('h1')?.focus({preventScroll:true})}
   });
 }
 if(isPreview){activate();window.addEventListener('hashchange',activate);window.addEventListener('popstate',activate)}
 else if(!document.querySelector('.hero')&&!reduced()){document.documentElement.classList.add('dc-motion-on');document.querySelector('.path-view')?.classList.add('dc-route-enter')}
 // Intent cards open their real accordion and focus it without hiding other content.
 document.querySelectorAll('[data-open-group]').forEach(a=>a.addEventListener('click',e=>{
   if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
   const group=document.getElementById(a.dataset.openGroup);if(!group)return;
   e.preventDefault();group.open=true;
   const hash='#'+group.id;
   if(location.hash!==hash)history.pushState(null,'',hash);
   group.scrollIntoView({block:'start',behavior:reduced()?'instant':'smooth'});
   group.querySelector('summary')?.focus({preventScroll:true});
 }));
 if(!isPreview&&dec().startsWith('g-')){
   const group=document.getElementById(dec());if(group?.matches('details')){group.open=true;requestAnimationFrame(()=>group.scrollIntoView({block:'start'}))}
 }
 if(!modal||!source||!dialogOutput||typeof modal.showModal!=='function')return;
 function populate(){if(!dialogOutput.childElementCount)dialogOutput.append(...[...source.children].map(el=>el.cloneNode(true)));}
 const norm=s=>String(s||'').normalize('NFC').toLocaleLowerCase().trim();
 const compact=s=>norm(s).replace(/[\s\-_.·/×|]+/g,'');
 const cho='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
 const initials=s=>[...s].map(c=>{let n=c.charCodeAt(0)-44032;return n>=0&&n<11172?cho[Math.floor(n/588)]:c}).join('');
 function filter(){
   const q=norm(search.value),words=q.split(/\s+/).filter(Boolean);let visible=0;
   dialogOutput.querySelectorAll('.dir-group').forEach(g=>{
     let n=0;
     g.querySelectorAll('.dir-item').forEach(item=>{
       const value=norm(item.dataset.search),cp=compact(value);
       const found=words.every(w=>{
         const c=compact(w);return value.includes(w)||cp.includes(c)||(/^[ㄱ-ㅎ]+$/.test(w)&&compact(initials(value)).includes(w));
       });
       item.hidden=!found;if(found){visible++;n++}
     });
     g.hidden=n===0;g.open=!!q&&n>0;
     const c=g.querySelector('.group-count');if(c)c.textContent=n+'개';
   });
   result.textContent=visible+'개 항목'+(q?' 검색됨':'');empty.hidden=visible>0;
 }
 document.querySelectorAll('[data-menu]').forEach(a=>a.addEventListener('click',e=>{
   if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
   e.preventDefault();opener=a;populate();modal.showModal();search.value='';filter();search.focus()
 }));
 document.querySelector('#menu-close')?.addEventListener('click',()=>modal.close());
 search.addEventListener('input',filter);
 search.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();modal.close()}});
 document.querySelectorAll('[data-quick-query]').forEach(b=>b.addEventListener('click',()=>{search.value=b.dataset.quickQuery;filter();search.focus()}));
 modal.addEventListener('close',()=>opener?.focus());
 modal.addEventListener('click',e=>{const a=e.target.closest('a[data-detail-link]');if(a&&isPreview&&a.getAttribute('href').startsWith('#')&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){opener=null;modal.close();}});
 modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}});
})();

// Anonymous, in-page signals only. No storage or network requests.
(() => {
 const report=(step,area)=>document.dispatchEvent(new CustomEvent('dc:journey',{detail:{step,area}}));
 const area=document.querySelector('.detail-hero')?'detail':document.querySelector('.path-hero')?'sector':document.querySelector('.hero')?'home':'guide';
 document.addEventListener('click',e=>{
  const a=e.target.closest?.('a[href]'); if(!a)return;
  if(a.matches('[data-gate]'))report('sector_open',area);
  else if(a.matches('.feature-link,[data-detail-link][href*="service/"]'))report('detail_open',area);
  else if(a.matches('[href*="/coach/#contact"],[href^="https://open.kakao.com/"]'))report('contact_open',area);
  else if(a.matches('[href^="https://smartstore.naver.com/"],[href="https://dailycoaching-cpdp-intake.dailycoaching.chatgpt.site/shop"]'))report('store_open',area);
  else if(a.matches('[href*="/apply/"][data-official-link]'))report('form_open',area);
  else if(a.matches('.detail-primary[target="_blank"],.feature-direct,.detail-option-link'))report('service_open',area);
 },true);
})();
