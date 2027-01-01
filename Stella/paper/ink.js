// Candidates only. A mark changes the saved text styling only after a tap.
// Ignore the paper's full-width rules and thin boundaries of the page.
export function inkMarks({width:w,height:h,data},rect){
 const {x,y,slope,w:width,h:height}=rect
 const stride=Math.max(1,Math.floor(height/65))
 const px=Math.ceil((width+.7*height)/stride),py=Math.ceil(1.98*height/stride)
 const mask=new Uint8Array(px*py)
 if(width<height*1.2||width<16)return []
 let underline=false,circle=false
 for(let j=0;j<py;j++){
   const v=(j/py-.5)*1.98
   let start=-1,gap=0
   for(let i=0;i<px;i++){
      const t=i*stride-.35*height,u=Math.round(x+t),b=Math.round(y+t*slope+v*height)
      if(b<0||b>=h||u<0||u>=w)continue
      const k=(b*w+u)*4,r=data[k],g=data[k+1],blue=data[k+2]
      const hi=Math.max(r,g,blue),lo=Math.min(r,g,blue)
      const colored=hi-lo>64&&hi>95&&lo<172
      if(colored)mask[j*px+i]=1
      if(v<.40||v>.86)continue
      if(colored||hi<110){
        if(start<0)start=i
        gap=0
      }else if(start>=0&&++gap>=3){
        if(start>0&&(i-start-gap)*stride>Math.max(height*1.4,width*.21))underline=true
        start=-1;gap=0
      }
   }
 }
 // Connected coloured ink with a hollow centre spanning both sides of the baseline.
 const q=new Int32Array(px*py)
 for(let n=0;n<mask.length&&!circle;n++)if(mask[n]){
   let l=px,r=0,a=py,b=0,count=1
   q[0]=n;mask[n]=0
   for(let j=0;j<count;j++){
     const p=q[j],u=p%px,v=p/px|0
     l=Math.min(l,u);r=Math.max(r,u);a=Math.min(a,v);b=Math.max(b,v)
     for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
       if(u+dx<0||u+dx>=px)continue
       const next=p+dx+dy*px
       if(mask[next]){q[count++]=next;mask[next]=0}
     }
   }
   if(a>py*.29||b<py*.7||r-l<.6*py||count>(r-l)*(b-a)*.42)continue
   let left=false,right=false,high=false,low=false
   for(let j=0;j<count;j++){
     const u=(q[j]%px-l)/(r-l),v=((q[j]/px|0)-a)/(b-a)
     if(Math.abs(v-.5)<.25){if(u<.13)left=true;if(u>.87)right=true}
     if(Math.abs(u-.5)<.25){if(v<.13)high=true;if(v>.87)low=true}
   }
   circle=left&&right&&high&&low
 }
 return circle?['동그라미']:underline?['밑줄']:[]
}
