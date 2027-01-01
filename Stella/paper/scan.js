import {inkMarks} from './ink.js'
import {InferenceSession,Tensor,env} from './runtime.js'
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi))

// Read the character list packaged in RapidOCR's pinned Korean model.
// CTC reserves index 0 for a blank and adds a trailing space token.
export function alphabet(bytes){
 const at=bytes.length-47451
 const list=new TextDecoder().decode(bytes.subarray(at)).trimEnd().split('\n')
 if(list.length!==11945||list[0]!=='ᄀ')throw Error('dictionary')
 return ['',...list,' ']
}
export function decode({dims,data},letters){
 const [,steps,n]=dims
 if(letters.length!==n)throw Error('alphabet')
 let last=0,text='',sum=0,count=0
 for(let i=0;i<steps*n;i+=n){
   let k=0
   for(let j=1;j<n;j++)if(data[i+j]>data[i+k])k=j
   if(k&&k!==last){
      text+=letters[k]
      sum+=data[i+k];count++
   }
   last=k
 }
 return {text:text.normalize('NFC').trim(),score:count?sum/count:0}
}

function regions(map,w,h){
 const area=w*h,bits=new Uint8Array(area),q=new Int32Array(area)
 for(let i=0;i<area;i++)bits[i]=map[i]>.28?1:0
 const boxes=[]
 for(let i=0;i<area;i++)if(bits[i]){
   let left=w,right=0,top=h,bottom=0,n=1,sum=0,sx=0,sy=0,xx=0,xy=0
   q[0]=i;bits[i]=0
   for(let j=0;j<n;j++){
     const p=q[j],x=p%w,y=(p/w)|0
     sum+=map[p];sx+=x;sy+=y;xx+=x*x;xy+=x*y
     left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
     if(x>0&&bits[p-1]){q[n++]=p-1;bits[p-1]=0}
     if(x<w-1&&bits[p+1]){q[n++]=p+1;bits[p+1]=0}
     if(bits[p-w]){q[n++]=p-w;bits[p-w]=0}
     if(bits[p+w]){q[n++]=p+w;bits[p+w]=0}
   }
   if(n<12||right-left<3||bottom-top<2||sum/n<.42)continue
   const slope=right-left>1.9*(bottom-top)?clamp((n*xy-sx*sy)/(n*xx-sx*sx),-.36,.36):0
   const cx=sx/n,cy=sy/n
   let a=h,b=-h
   for(let j=0;j<n;j++){
      const p=q[j],v=((p/w)|0)-(p%w-cx)*slope
      a=Math.min(a,v);b=Math.max(b,v)
   }
   const height=b-a+1
   boxes.push({left,right,cx,cy,middle:(b+a)/2,slope,height})
   if(boxes.length>640)throw Error('complex')
 }
 return boxes.sort((a,b)=>a.cy-b.cy||a.left-b.left)
}

// Neighbouring words on one baseline are read together, even when the
// detector produced disconnected regions. Never flatten two distinct rows.
function lanes(parts){
 const rows=[]
 for(const p of parts){
   const row=rows.find(group=>group.some(k=>{
     const gap=Math.max(k.left-p.right,p.left-k.right)
     const delta=Math.abs(p.middle-k.middle-(p.cx-k.cx)*(p.slope+k.slope)/2)
     return gap<Math.max(k.height,p.height)*4&&gap>-Math.min(p.height,k.height)&&
       delta<Math.max(k.height,p.height)*.68&&(Math.max(k.right,p.right)-Math.min(k.left,p.left))<Math.max(k.height,p.height)*42
   }))
   if(row)row.push(p)
   else rows.push([p])
 }
 const lines=rows.map(parts=>{
   parts.sort((a,b)=>a.left-b.left)
   const p=parts[0],last=parts.at(-1)
   const height=parts.map(a=>a.height).sort((a,b)=>a-b)[Math.floor(parts.length/2)]
   const slope=last.cx-p.cx>height?clamp((last.middle-p.middle)/(last.cx-p.cx),-.32,.32):p.slope
   const left=p.left-.64*height,right=last.right+.64*height
   const y=p.middle+slope*(left-p.cx)
   return {x:left,y,slope,w:right-left,h:height*2,cy:(p.cy+last.cy)/2}
 })
 return lines.sort((a,b)=>Math.abs(a.cy-b.cy)<Math.min(a.h,b.h)*.27?a.x-b.x:a.cy-b.cy)
}
function sample(img,x,y,ch){
 const {width:w,height:h,data}=img
 x=clamp(x,0,w-1.001);y=clamp(y,0,h-1.001)
 const l=x|0,t=y|0,dx=x-l,dy=y-t,i=(t*w+l)*4+ch,k=i+w*4
 return (1-dy)*((1-dx)*data[i]+dx*data[i+4])+dy*((1-dx)*data[k]+dx*data[k+4])
}
function feed(img,w,h,rect){
 const area=w*h,t=new Float32Array(area*3)
 const width=rect?Math.min(w,Math.round(h*rect.w/rect.h)):w
 const scaleX=(rect?rect.w:img.width)/width,scaleY=(rect?rect.h:img.height)/h
 const mean=[.485,.456,.406],sd=[.229,.224,.225]
 for(let j=0;j<h;j++)for(let i=0;i<width;i++){
   const x=(i+.5)*scaleX-.5,y=(j+.5)*scaleY-.5
   const u=rect?rect.x+x:x,v=rect?rect.y+rect.slope*x-rect.h/2+y:y
   for(let k=0;k<3;k++){
     const value=sample(img,u,v,2-k)/255
     t[k*area+j*w+i]=rect?value*2-1:(value-mean[k])/sd[k]
   }
 }
 return new Tensor('float32',t,[1,3,h,w])
}
async function pass(session,tensor){
 const output=await session.run({[session.inputNames[0]]:tensor})
 return output[session.outputNames[0]]
}
export async function engine(asset,progress){
 env.wasm.numThreads=1
 env.wasm.proxy=false
 env.wasm.wasmPaths={mjs:new URL('./module.js',import.meta.url).href}
 env.wasm.wasmBinary=await asset('engine')
 env.logLevel='error'
 const open=bytes=>InferenceSession.create(bytes,{executionProviders:['wasm'],enableCpuMemArena:false,enableMemPattern:false})
 const detector=await open(await asset('detect'))
 progress('글자를 준비하고 있어요')
 const bytes=await asset('korean')
 const letters=alphabet(bytes),recognizer=await open(bytes)
 return async(img,notify=()=>{})=>{
   const {width,height}=img
   const scale=Math.min(1.7,960/Math.max(width,height))
   const w=Math.max(32,Math.round(width*scale/32)*32),h=Math.max(32,Math.round(height*scale/32)*32)
   notify('글이 있는 줄을 찾고 있어요')
   const output=await pass(detector,feed(img,w,h))
   const boxes=lanes(regions(output.data,w,h))
   if(!boxes.length&&width/height>2.8)boxes.push({x:0,y:h/2,w,h,slope:0})
   const lines=[]
   const sx=width/w,sy=height/h
   for(const b of boxes.slice(0,64)){
     notify((lines.length+1)+' / '+Math.min(64,boxes.length)+'줄 읽는 중')
     const rect={x:b.x*sx,y:b.y*sy,w:b.w*sx,h:b.h*sy,slope:b.slope*sy/sx}
     const tw=clamp(Math.ceil((48*rect.w/rect.h)/32)*32,96,1472)
     const guess=decode(await pass(recognizer,feed(img,tw,48,rect)),letters)
     lines.push({...guess,rect,flags:inkMarks(img,rect)})
   }
   return {lines:lines.filter(l=>l.text&&l.score>.27),limited:boxes.length>64}
 }
}
