// 头像按规格查一遍（portraits/README.md）：画布、去底、分量、铺到底边、亮度和饱和度、轮廓。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {PNG}=require('pngjs')
const P=require('../paths.cjs')
const config=require('./portraits.json')
const {tiles,cols}=JSON.parse(fs.readFileSync(path.join(P.out('portraits'),'portraits.json')))
const sheet=PNG.sync.read(fs.readFileSync(path.join(P.out('portraits'),'portraits.png')))
const {lum50,lum90,sat50,area,bottom,edge,eye}=config.range
const q=(a,f)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(f*s.length))]}
const problems=[]
for(const [key,t] of Object.entries(tiles)){
  const X=t.at%cols*48,Y=Math.floor(t.at/cols)*48
  const px=(x,y)=>{const i=4*((Y+y)*sheet.width+X+x);return sheet.data.subarray(i,i+4)}
  const on=(x,y)=>x>=0&&y>=0&&x<48&&y<48&&px(x,y)[3]>0
  const lums=[],sats=[];let n=0,rim=0,dark=0,floor=0
  for(let y=0;y<48;y++)for(let x=0;x<48;x++){
    const [r,g,b,a]=px(x,y)
    assert(a===0||a===255,key+' 有半透明格')
    if(!a)continue
    n++
    const l=(.299*r+.587*g+.114*b)/255,v=Math.max(r,g,b)
    lums.push(l);sats.push(v?(v-Math.min(r,g,b))/v:0)
    if(y>=46)floor+=y===46||y===47?.5:0
    if(y<47&&x>0&&x<47&&y>0&&!(on(x+1,y)&&on(x-1,y)&&on(x,y+1)&&on(x,y-1))){rim++;if(l<.2)dark++}
  }
  const bad=m=>problems.push(key+'（'+t.name+'）'+m)
  // 朝向：图集里一律朝右，近眼要在右半边。近眼是逐张看着标的，标错边、母图画反了都在这里拦住
  const [ex,ey]=t.eye||[]
  if(ex==null)bad('没标近眼')
  else if(ex<eye[0][0]||ex>eye[0][1]||ey<eye[1][0]||ey>eye[1][1])bad(`近眼在 (${ex}, ${ey})，不在第 ${eye[0][0]}–${eye[0][1]} 列、第 ${eye[1][0]}–${eye[1][1]} 行：朝向不对或者没放正`)
  else if(!on(ex,ey))bad('标的近眼落在空格上')
  if(n<area[0]||n>area[1])bad(`占 ${n} 格，不在 ${area[0]}–${area[1]}`)
  if(floor<bottom)bad(`最下两行平均只有 ${floor} 格，没铺到底边`)
  if(dark/rim<edge)bad(`轮廓深色只有 ${(100*dark/rim).toFixed(0)}%`)
  // 用部件拼的照冒险者原样，不卡颜色；单张的要收进冒险者的范围
  if(t.how==='single'){
    if(q(lums,.5)>((config.singles.find(s=>s.key===key)||{}).lum50||lum50[1])+.02)bad(`亮度中位 ${q(lums,.5).toFixed(2)}`)
    if(q(lums,.9)>lum90+.02)bad(`最亮一成 ${q(lums,.9).toFixed(2)}`)
    if(q(sats,.5)>sat50[1]+.02)bad(`饱和度中位 ${q(sats,.5).toFixed(2)}`)
  }
}
if(problems.length){console.error(problems.join('\n'));process.exit(1)}
console.log(`头像 ${Object.keys(tiles).length} 张，按规格检查通过`)
