import {engine} from './scan.js'
// All weights and the WASM module are immutable, same-origin downloads.
// Only the decoded pixels cross the UI/worker boundary.
async function asset(name){
 const response=await fetch(new URL('./'+name+'.bin',import.meta.url),{credentials:'same-origin',redirect:'error'})
 if(!response.ok)throw Error('asset')
 const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
 return new Uint8Array(await new Response(stream).arrayBuffer())
}
let recognition
self.onmessage=async({data:{id,img}})=>{
 const notify=status=>self.postMessage({id,status})
 try{
   if(!recognition)recognition=engine(asset,notify)
   const run=await recognition
   self.postMessage({id,result:await run(img,notify)})
 }catch(e){self.postMessage({id,error:e.message==='complex'?'complex':'unavailable'})}
}
