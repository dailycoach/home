(() => {
 'use strict';
 const details=[...document.querySelectorAll('.detail-view')];
 if(!details.length)return;
 let scheduled=false;
 function update(){
  scheduled=false;
  for(const v of details){
   if(v.hidden)continue;
   const dock=v.querySelector('[data-service-dock]');
   if(!dock)continue;
   const hero=v.querySelector('.hero-action'),ending=v.querySelector('.detail-end'),aside=v.querySelector('.detail-aside');
   const end=ending.getBoundingClientRect(),side=aside.getBoundingClientRect();
   const finishing=(end.top<innerHeight&&end.bottom>0)||(side.top<innerHeight&&side.bottom>0);
   const show=!v.hidden&&innerWidth<=760&&hero.getBoundingClientRect().bottom<0&&!finishing&&v.getBoundingClientRect().bottom>80;
   if(dock.hidden===show)dock.hidden=!show;
  }
 }
 function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(update)}}
 addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule,{passive:true});
 addEventListener('hashchange',schedule);addEventListener('popstate',schedule);
 const m=new MutationObserver(schedule);details.forEach(v=>m.observe(v,{attributes:true,attributeFilter:['hidden']}));
 schedule();
})();
