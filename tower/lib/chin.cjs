// 自动收下巴（#10）：48 格全身图里，3/4 侧脸缩小后下巴常是平的、脸前沿一根直竖线。
// 出图后按规则把脸最下面几行逐行往回收，收掉的格子填脸外那一格的颜色，新边外侧和下巴底下补深色描边。
// 认脸：有嘴的标定（faces/regions.json 的全身坐标）就从嘴上方的肤色起，按颜色相近往外长，深肤色也认得出；
// 没有标定的按固定肤色阈值；全盔、胡子、兜帽这类标成字符串的跳过。
const N=48
const OUT=[10,4,8,255]

function make(png){
 const d=png.data,w=png.width
 const at=(x,y)=>4*(y*w+x)
 const get=(x,y)=>Array.from(d.subarray(at(x,y),at(x,y)+4))
 const set=(x,y,c)=>d.set(c,at(x,y))
 return {get,set}
}
const warm=([r,g,b,a])=>a>0&&r>=g-6&&g>=b-6&&r-b>=8
const fixedSkin=([r,g,b,a])=>a>0&&r>=215&&g>=165&&b>=135&&r>=g&&g>=b&&r-b>=12&&r-b<=95
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const light=([r,g,b])=>(r+2*g+b)/4

// 找脸：返回格子集合（'x,y'）。hint 是嘴的 [x,y,宽]。
function face(img,hint){
 const {get}=img
 let isSkin
 if(hint){
  // 嘴上一两行的暖色当肤色样本，取最亮的几种，避开嘴线和描边。
  const seeds=[]
  for(let y=hint[1]-3;y<=hint[1]-1;y++)for(let x=hint[0]-1;x<=hint[0]+hint[2];x++){
   if(x<0||y<0||x>=N||y>=N)continue
   const c=get(x,y)
   if(warm(c))seeds.push(c)
  }
  if(seeds.length<2)return null
  seeds.sort((a,b)=>light(b)-light(a))
  const ramp=seeds.slice(0,Math.max(2,Math.ceil(seeds.length/2)))
  const dark=Math.min(...ramp.map(light))
  isSkin=c=>warm(c)&&ramp.some(s=>dist(c,s)<=58)&&light(c)>=dark-38
 }else isSkin=fixedSkin
 const ok=(x,y)=>y>=6&&y<=32&&isSkin(get(x,y))
 const seen=new Set();let best=[]
 for(let y=6;y<=32;y++)for(let x=0;x<N;x++){
  if(seen.has(x+','+y)||!ok(x,y))continue
  const comp=[],q=[[x,y]];seen.add(x+','+y)
  while(q.length){
   const [a,b]=q.pop();comp.push([a,b])
   for(const [c,e] of [[a+1,b],[a-1,b],[a,b+1],[a,b-1]]){
    const k=c+','+e
    if(c>=0&&e>=0&&c<N&&e<N&&!seen.has(k)&&ok(c,e)){seen.add(k);q.push([c,e])}
   }
  }
  // 有标定时取盖住嘴上方的那块，否则取最大的一块。
  const hit=hint&&comp.some(([a,b])=>b>=hint[1]-3&&b<hint[1]&&a>=hint[0]-1&&a<=hint[0]+hint[2])
  if(hit){best=comp;break}
  if(comp.length>best.length)best=comp
 }
 if(best.length<25)return null
 return {cells:new Set(best.map(([x,y])=>x+','+y)),isSkin}
}

// rows：收几行；每往下一行多收 step 格。返回改了几格，认不出脸返回 null。
function taper(png,hint,{rows=4,step=1}={}){
 if(typeof hint==='string')return null
 const img=make(png),{get,set}=img
 const f=face(img,hint)
 if(!f)return null
 const {cells,isSkin}=f
 const byRow={}
 for(const k of cells){const [x,y]=k.split(',').map(Number);(byRow[y]??=[]).push(x)}
 const ys=Object.keys(byRow).map(Number)
 const C=Math.max(...ys)
 const R={};for(const y of ys)R[y]=Math.max(...byRow[y])
 const Rmax=Math.max(...ys.filter(y=>y>=C-6).map(y=>R[y]))
 let changed=0
 for(let k=0;k<rows;k++){
  const y=C-k
  if(R[y]==null)continue
  let lim=Rmax-(rows-1-k)*step
  // 脸中间的五官（嘴、眼角）不切：收到它右边一格为止。
  const left=Math.min(...byRow[y])
  for(let x=left;x<=R[y];x++)if(!cells.has(x+','+y)&&get(x,y)[3]>0)lim=Math.max(lim,x+1)
  if(hint&&y===hint[1])lim=Math.max(lim,hint[0]+hint[2])
  const beyond=R[y]+1<N?get(R[y]+1,y):[0,0,0,0]
  for(let x=lim+1;x<=R[y];x++)if(cells.has(x+','+y)){set(x,y,beyond);cells.delete(x+','+y);changed++}
  const e=lim+1
  if(e<N&&e<=R[y]+1&&!isSkin(get(e,y))&&get(e,y)[3]>0)set(e,y,OUT)
  else if(e<N&&e<=R[y]&&get(e,y)[3]===0)set(e,y,OUT)
 }
 // 下巴底下补描边。
 for(const k of cells){
  const [x,y]=k.split(',').map(Number)
  if(y!==C||C+1>=N)continue
  const c=get(x,C+1)
  if(c[3]>0&&!isSkin(c)&&c[0]+c[1]+c[2]>120)set(x,C+1,OUT)
 }
 return changed
}

module.exports={taper,face}

// 纸娃娃图集（每列一个职业，前几行是各变体的全身）整张收下巴，返回新图集，原图不动。
// 标定取 faces/regions.json 的全身那组：数组是嘴线 [x,y,宽]，牙列取前三项；
// 'approved'（三人定稿）按固定肤色认；其余字符串（全盔、胡子、兜帽）跳过。
const CHIN={rows:4,step:1}
function chinSheet(sheet,people,regions,opts=CHIN){
 const {PNG}=require('pngjs')
 const out=new PNG({width:sheet.width,height:sheet.height})
 sheet.data.copy(out.data)
 const log={}
 people.forEach(([id,,,,names],col)=>names.forEach((_,row)=>{
  const key=row?id+'-'+row:id,r=regions[key]
  const hint=Array.isArray(r)?r[1]:r?.cells?r.cells[1].slice(0,3).map(Math.floor):r==='approved'?null:r
  const cell=new PNG({width:48,height:48})
  PNG.bitblt(out,cell,48*col,48*row,48,48,0,0)
  log[key]=taper(cell,hint,opts)
  PNG.bitblt(cell,out,0,0,48,48,48*col,48*row)
 }))
 return Object.assign(out,{chin:log})
}
module.exports.chinSheet=chinSheet
module.exports.CHIN=CHIN
