// Bake the mist into a static texture. Only the compositor moves it during playback.
import { writeFileSync } from 'node:fs'
const w=1920,h=1200, pixels=Buffer.alloc(w*h*3)
let seed=371
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const table=Float32Array.from({length:65536},()=>random()-.5)
const at=(x,y)=>table[(x&255)+((y&255)<<8)]
const mix=(a,b,t)=>a+(b-a)*t
const clamp=t=>Math.max(0,Math.min(1,t))
function smooth(t){t=clamp(t);return t*t*(3-2*t)}
function noise(x,y){
 let i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j)
 return mix(mix(at(i,j),at(i+1,j),u),mix(at(i,j+1),at(i+1,j+1),u),v)
}
function mist(x,y){
 let r=0,a=.52
 for(let i=0;i<7;i++){r+=noise(x,y)*a;[x,y]=[x*1.84-y*.73,x*.73+y*1.84];a*=.61}
 return r
}
for(let j=0;j<h;j++)for(let i=0;i<w;i++){
 let x=i/w,y=j/h,u=x-.5,v=y-.34
 let n=mist(x*4,y*4),t=y+u*.56+Math.sin(x*6)*.065+n*.12
 let streak=mist(x*4,t*19),cloud=mist(x*9+n,t*10)
 let light=Math.exp(-u*u*12-v*v*8)
 let edge=smooth((t-.15)*1.65),white=Math.exp(-Math.pow((t-.295)*10,2))
 let frost=clamp(light*.9+white*(.24+streak*.42)+cloud*.23+streak*.14+n*.31)
 let grain=(random()-.5)*6
 for(let c=0;c<3;c++){
 let sky=mix([151,187,255][c],[109,102,242][c],smooth(x*1.2))
 sky=mix(sky,[35,66,194][c],edge*.8)
 sky=mix(sky,[218,235,255][c],clamp((.38-y)*1.7))
 sky=mix(sky,[255,243,248][c],clamp(1.2-x*2.4)*white*.48)
 sky=mix(sky,[245,249,255][c],frost)
 pixels[(j*w+i)*3+c]=Math.round(Math.min(255,Math.max(0,sky+grain)))
 }
}
writeFileSync('sky.ppm',Buffer.concat([Buffer.from('P6\n'+w+' '+h+'\n255\n'),pixels]))
