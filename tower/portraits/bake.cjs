// 头像（胸像 48×48）里单张出的那些：非人形部下、兽形层主、觉醒形态。规格见 portraits/README.md。
//   node portraits/bake.cjs    出 out/portraits/<key>.png
// 做法：
//   1 母图一张 2×2 四只，每只一格。取样走 lib/sample.cjs（母图底是透明的，按透明度去底）。
//     一格正好对 48 格；portraits.json 里每只可以写横移、纵移（格数）和格距倍数（大于 1 画得小一点）。
//   2 颜色收进冒险者的范围：色相不动，饱和度中位超了整张等比压，亮度中位或最亮一成超了整张等比压暗。
//   3 轮廓上不够深的格子压向描边色（底边被裁掉的不算）。
const fs=require('node:fs'),path=require('node:path')
const P=require('../paths.cjs')
const {png,read,save,sample}=require('../lib/sample.cjs')
const config=require('./portraits.json')
require('../lib/sums.cjs').verify(path.join(__dirname,'sources.sha256'))
const out=P.out('portraits')
fs.mkdirSync(out,{recursive:true})
const INK=[...Buffer.from(config.ink,'hex')]
const {lum50,lum90,sat50}=config.range
const lum=(r,g,b)=>(.299*r+.587*g+.114*b)/255
function hsv(r,g,b){
  r/=255;g/=255;b/=255
  const v=Math.max(r,g,b),d=v-Math.min(r,g,b)
  let h=0
  if(d)h=v===r?((g-b)/d+6)%6:v===g?(b-r)/d+2:(r-g)/d+4
  return [h,v?d/v:0,v]
}
function rgb(h,s,v){
  const f=n=>{const k=(n+h)%6;return Math.round(255*(v-v*s*Math.max(0,Math.min(k,4-k,1))))}
  return [f(5),f(3),f(1)]
}
const at=(a,q)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(q*s.length))]}
function tame(img,hi=lum50[1]){
  const cells=[]
  for(let i=0;i<2304;i++)if(img.data[4*i+3])cells.push([i,hsv(img.data[4*i],img.data[4*i+1],img.data[4*i+2])])
  const note=[]
  const s=at(cells.map(c=>c[1][1]),.5)
  if(s>sat50[1]){for(const c of cells)c[1][1]*=sat50[1]/s;note.push(`饱和度 ${s.toFixed(2)}→${sat50[1]}`)}
  const ls=cells.map(c=>lum(...rgb(...c[1])))
  const k=Math.min(1,hi/at(ls,.5),lum90/at(ls,.9))
  if(k<1){for(const c of cells)c[1][2]*=k;note.push(`亮度 ×${k.toFixed(2)}`)}
  for(const [i,c] of cells)img.data.set(rgb(...c),4*i)
  return note
}
function outline(img){
  const on=(x,y)=>x>=0&&y>=0&&x<48&&y<48&&img.data[4*(y*48+x)+3]>0
  for(let y=0;y<47;y++)for(let x=0;x<48;x++){
    if(!on(x,y)||(on(x+1,y)&&on(x-1,y)&&on(x,y+1)&&on(x,y-1)))continue
    const i=4*(y*48+x),d=img.data
    if(lum(d[i],d[i+1],d[i+2])<=.2)continue
    for(let c=0;c<3;c++)d[i+c]=Math.round(d[i+c]*.2+INK[c]*.8)
  }
}
const sheets={},log={}
for(const one of config.singles){
  const p=sheets[one.sheet]??=read(path.join(__dirname,'source',one.sheet+'.png'))
  const H=p.width/2,k=one.k??1,W=48/k
  const img=sample(p,[one.cell%2*H,Math.floor(one.cell/2)*H,H,H],W,W,{x:(one.dx??0)+(48-W)/2,y:(one.dy??0)+48-W,alpha:true,canvas:png(48,48)})
  // 母图画成朝左的翻过来：图集里一律朝右
  if(one.flip)for(let y=0;y<48;y++)for(let x=0;x<24;x++){
    const a=4*(y*48+x),b=4*(y*48+47-x),t=Buffer.from(img.data.subarray(a,a+4))
    img.data.copy(img.data,a,b,b+4);t.copy(img.data,b)
  }
  log[one.key]=tame(img,one.lum50)
  outline(img)
  save(path.join(out,one.key+'.png'),img)
}
fs.writeFileSync(path.join(out,'tame.json'),JSON.stringify(log,null,1)+'\n')
console.log(`单张头像 ${config.singles.length} 张：${out}`)
