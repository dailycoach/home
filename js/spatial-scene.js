/* DAILYCOACHING 3D media engine: procedural perspective mesh, no network or external runtime. */
(() => {
  'use strict';
  const root=document.documentElement;
  const hero=document.querySelector('.hero'), photo=hero?.querySelector('.hero-picture');
  const canvas=hero?.querySelector('.dc-scene-canvas');
  const toggle=document.querySelector('#motion-toggle');
  const toggleLabel=toggle?.querySelector('.motion-label');
  if(!hero||!photo||!canvas||!toggle||!toggleLabel)return;
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const fine=matchMedia('(hover:hover) and (pointer:fine) and (min-width:761px)');
  const saveData=()=>navigator.connection?.saveData===true;
  const readPrefs=()=>({reduce:matchMedia('(prefers-reduced-motion: reduce)').matches,fine:matchMedia('(hover:hover) and (pointer:fine) and (min-width:761px)').matches,save:saveData()});
  let prefs=readPrefs(),prefsTimer=0;
  function syncPrefs(force=false){
    const next=readPrefs();
    if(force||next.reduce!==prefs.reduce||next.fine!==prefs.fine||next.save!==prefs.save){prefs=next;applyState()}
  }
  function watchPrefs(){
    clearInterval(prefsTimer);prefsTimer=0;
    if(!document.hidden)prefsTimer=setInterval(()=>syncPrefs(),1000);
  }
  let userMotion=true, scene=null, visible=true, initializing=false, lost=false, observer=null;
  const cards=[...document.querySelectorAll('.gate')];
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const enabled=()=>userMotion&&!prefs.reduce&&!prefs.save;
  const activeScene=()=>enabled()&&prefs.fine&&!document.hidden&&visible&&hero.clientWidth>0&&hero.clientHeight>0;
  // CSS geometry is independently available if the GPU is unavailable.
  function applyState(){
    const on=enabled();
    root.classList.toggle('dc-motion-on',on);
    toggle.hidden=false;toggle.disabled=prefs.reduce||prefs.save;
    toggle.dataset.enabled=String(on);toggle.removeAttribute('aria-pressed');
    toggleLabel.textContent=prefs.reduce?'모션 감소':prefs.save?'데이터 절약':on?'모션 끄기':'모션 켜기';
    toggle.setAttribute('aria-label',prefs.reduce?'시스템 모션 감소 설정 사용 중':prefs.save?'데이터 절약 모드 사용 중':on?'모션 끄기':'모션 켜기');
    if(!on||!prefs.fine){hero.classList.remove('dc-scene-ready');scene?.stop();canvas.dataset.engine=prefs.reduce?'static-reduced-motion':prefs.save?'static-save-data':!on?'static-user':'static-touch';}
    else if(lost){canvas.dataset.engine='static-context-lost'}
    else if(scene){if(scene.ready)hero.classList.add('dc-scene-ready');scene.wake()}
    else startScene();
    if(!on||!prefs.fine)for(const card of cards)resetCard(card);
    if(on&&!observer&&'IntersectionObserver'in window){
      observer=new IntersectionObserver(entries=>{
        for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('dc-enter');observer.unobserve(entry.target)}
      },{threshold:.08});
      for(const card of cards)observer.observe(card);
    }
    if(!on&&observer){observer.disconnect();observer=null}
  }
  toggle.addEventListener('click',()=>{prefs=readPrefs();if(!prefs.reduce&&!prefs.save)userMotion=!userMotion;applyState()});
  const prefChange=()=>syncPrefs(true);
  if(reduce.addEventListener)reduce.addEventListener('change',prefChange);else reduce.addListener?.(prefChange);
  if(fine.addEventListener)fine.addEventListener('change',prefChange);else fine.addListener?.(prefChange);
  navigator.connection?.addEventListener?.('change',prefChange);
  window.addEventListener('focus',prefChange);
  window.addEventListener('pageshow',prefChange);
  watchPrefs();
  function resetCard(card){
    card.classList.remove('dc-card-tracking');
    for(const [p,v] of [['--dc-rx','0deg'],['--dc-ry','0deg'],['--dc-card-x','0%'],['--dc-card-y','0%']])card.style.setProperty(p,v);
  }
  for(const card of cards){
    card.addEventListener('pointermove',e=>{
      if(!enabled()||!prefs.fine||e.pointerType==='touch')return;
      const b=card.getBoundingClientRect();
      const x=clamp((e.clientX-b.left)/b.width,0,1),y=clamp((e.clientY-b.top)/b.height,0,1);
      card.classList.add('dc-card-tracking');
      card.style.setProperty('--dc-rx',((.5-y)*8).toFixed(2)+'deg');
      card.style.setProperty('--dc-ry',((x-.5)*8).toFixed(2)+'deg');
      card.style.setProperty('--dc-card-x',((x-.5)*-3).toFixed(2)+'%');
      card.style.setProperty('--dc-card-y',((y-.5)*-3).toFixed(2)+'%');
      card.style.setProperty('--dc-spot-x',(x*100).toFixed(1)+'%');
      card.style.setProperty('--dc-spot-y',(y*100).toFixed(1)+'%');
    });
    card.addEventListener('pointerleave',()=>resetCard(card));
    card.addEventListener('pointercancel',()=>resetCard(card));
    card.addEventListener('blur',()=>resetCard(card));
  }
  if('IntersectionObserver'in window){
    const io=new IntersectionObserver(entries=>{
      visible=entries[0].isIntersecting;
      if(visible){scene?.wake();if(enabled()&&prefs.fine&&!scene)startScene()}
      else scene?.stop();
    },{threshold:.01});
    io.observe(hero);
  }
  document.addEventListener('visibilitychange',()=>{watchPrefs();if(document.hidden)scene?.stop();else{syncPrefs(true);if(activeScene())scene?.wake()}});
  function startScene(){
    if(initializing||scene||lost||!activeScene())return;
    initializing=true;
    const ready=()=>{
      initializing=false;
      if(!activeScene()||lost||scene)return;
      try{
        scene=createWebGLScene();
        if(!scene){canvas.dataset.engine='static-webgl-unavailable';return}
        scene.wake();
      }catch{
        hero.classList.remove('dc-scene-ready');canvas.dataset.engine='static-webgl-unavailable';scene=null;
      }
    };
    if(photo.complete){if(photo.naturalWidth)ready();else{initializing=false;canvas.dataset.engine='static-image-error'}}
    else photo.addEventListener('load',ready,{once:true});
  }
  function createWebGLScene(){
    const gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:true,stencil:false,preserveDrawingBuffer:false,powerPreference:'low-power'});
    if(!gl)return null;
    let program,texture,vbo,ibo,raf=0,ready=false,disposed=false,dirty=true;
    const vs=`
      attribute vec2 aUV;
      uniform vec4 uCrop;
      uniform mediump vec3 uCamera;
      varying vec2 vUV;
      void main(){
        vUV=aUV;
        // Camera-aligned depth field: doorway is further than the near walls/floor.
        float opening=smoothstep(.660,.728,aUV.x)*(1.0-smoothstep(.870,.905,aUV.x));
        opening*=1.0-smoothstep(.730,.815,aUV.y);
        
        float floorMix=smoothstep(.78,.99,aUV.y);
        float horizon=1.0-smoothstep(.74,.96,aUV.y);
        float depth=mix(2.9,6.45,opening*horizon);
        depth=mix(depth,2.18,floorMix);
        vec2 ndc=vec2((aUV.x-uCrop.x)*2.0/uCrop.z-1.0,1.0-(aUV.y-uCrop.y)*2.0/uCrop.w);
        // The original photograph projects correctly at the rest camera.
        // Displacement changes perspective because every vertex has a distinct Z.
        vec2 p=ndc*depth*1.063+uCamera.xy;
        float w=depth-uCamera.z;
        gl_Position=vec4(p,w*1.01-.20,w);
      }`;
    const fs=`
      precision mediump float;
      varying vec2 vUV;
      uniform sampler2D uPhoto;
      uniform mediump vec3 uCamera;
      void main(){
        vec3 photo=texture2D(uPhoto,vUV).rgb;
        vec2 source=vec2(.792,.485)+uCamera.xy*vec2(.08,-.08);
        vec2 ray=(vUV-source)*vec2(1.65,1.);
        float bloom=exp(-dot(ray,ray)*12.);
        float glint=exp(-abs(ray.y)*105.)*exp(-abs(ray.x)*3.);
        vec3 light=vec3(1.,.68,.30)*(bloom*(.12+uCamera.z*.26)+.045*glint);
        gl_FragColor=vec4(photo+(1.-photo)*light,1.);
      }
    `;
    function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);throw Error('shader');}return s}
    const v=shader(gl.VERTEX_SHADER,vs),f=shader(gl.FRAGMENT_SHADER,fs);
    program=gl.createProgram();gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);gl.deleteShader(v);gl.deleteShader(f);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return null}
    gl.useProgram(program);
    const cols=80,rows=48,vertices=[],indices=[];
    for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++)vertices.push(x/cols,y/rows);
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const a=y*(cols+1)+x,b=a+cols+1;indices.push(a,b,a+1,a+1,b,b+1)}
    vbo=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    const a=gl.getAttribLocation(program,'aUV');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
    ibo=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    texture=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,photo);
    gl.uniform1i(gl.getUniformLocation(program,'uPhoto'),0);
    const uCrop=gl.getUniformLocation(program,'uCrop'),uCamera=gl.getUniformLocation(program,'uCamera');
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(.04,.06,.07,1);
    if(gl.getError()!==gl.NO_ERROR)return null;
    let target=[0,0,0], current=[0,0,0], last=0, frames=0, crop=[0,0,1,1];
    function resize(){
      const w=hero.clientWidth,h=hero.clientHeight;if(!w||!h)return;
      const dpr=Math.min(devicePixelRatio||1,1.5,Math.sqrt(2800000/(w*h)));
      canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));
      gl.viewport(0,0,canvas.width,canvas.height);
      const ar=w/h,iar=photo.naturalWidth/photo.naturalHeight;
      const cw=Math.min(1,ar/iar),ch=Math.min(1,iar/ar);
      crop=[(1-cw)*.68,(1-ch)*.5,cw,ch];dirty=true;
      wake();
    }
    function stop(){if(raf)cancelAnimationFrame(raf);raf=0;last=0}
    function wake(){if(!disposed&&activeScene()&&!raf)raf=requestAnimationFrame(draw)}
    let entrance=0;
    function draw(now){
      raf=0;
      if(disposed||!activeScene()||gl.isContextLost())return;
      const dt=last?Math.min(48,now-last):16;last=now;
      const lerp=1-Math.exp(-dt/100);
      let remaining=0;
      for(let i=0;i<3;i++){current[i]+=(target[i]-current[i])*lerp;remaining+=Math.abs(target[i]-current[i])}
      if(remaining<.0007){current=[...target]}
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      if(!entrance)entrance=now;
      const ease=Math.pow(Math.max(0,1-(now-entrance)/1800),3);
      gl.uniform4fv(uCrop,crop);
      gl.uniform3f(uCamera,current[0]+.019*ease,current[1],current[2]+.13*ease);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
      if(!ready&&gl.getError()!==gl.NO_ERROR){disposed=true;stop();hero.classList.remove('dc-scene-ready');canvas.dataset.engine='static-render-error';return}
      frames++;
      if(!ready)ready=true;canvas.dataset.engine='webgl-depth-mesh';hero.classList.add('dc-scene-ready');
      canvas.dataset.frames=String(frames);
      dirty=false;
      if(remaining>.0007||ease>.0003)wake();else last=0;
    }
    function setScroll(){
      const b=hero.getBoundingClientRect();
      target[2]=clamp(-b.top/Math.max(1,b.height),0,1)*.115;
      if(activeScene())wake();
    }
    function pointer(e){
      if(!activeScene()||e.pointerType==='touch')return;
      const b=hero.getBoundingClientRect(),x=clamp((e.clientX-b.left)/b.width,0,1),y=clamp((e.clientY-b.top)/b.height,0,1);
      target[0]=(.5-x)*.208;target[1]=(y-.5)*.16;
      hero.style.setProperty('--dc-light-x',(75+(x-.5)*9)+'%');hero.style.setProperty('--dc-light-y',(48+(y-.5)*10)+'%');
      wake();
    }
    function leave(){target[0]=0;target[1]=0;wake()}
    hero.addEventListener('pointermove',pointer,{passive:true});hero.addEventListener('pointerleave',leave,{passive:true});
    window.addEventListener('scroll',setScroll,{passive:true});
    window.addEventListener('resize',resize,{passive:true});
    const resizeObserver='ResizeObserver'in window?new ResizeObserver(resize):null;resizeObserver?.observe(hero);
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault();lost=true;disposed=true;stop();hero.classList.remove('dc-scene-ready');canvas.dataset.engine='static-context-lost';
      hero.removeEventListener('pointermove',pointer);hero.removeEventListener('pointerleave',leave);
      window.removeEventListener('scroll',setScroll);window.removeEventListener('resize',resize);resizeObserver?.disconnect();
      scene=null;
    },{once:true});
    resize();setScroll();
    return {wake,stop,get ready(){return ready}};
  }
  applyState();
})();
