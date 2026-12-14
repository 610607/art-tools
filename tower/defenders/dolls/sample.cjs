// 守方人形进纸娃娃（第一批）：从胸像、无发、后发、衣装母图取 48 格。
// 采样照 adventurers/quartet/sample.cjs：每格 5×5 个点，去底，按亮度取第 36 百分位的原色。
// 和冒险者不同的地方：每人的格距按“近眼到下巴”折算（头一样大）；脸和头发靠胸像、无发图逐格对比分开（layers.cjs）。
// make(目录, 输出名)：别的批次（冒险者六人批 adventurers/sextet）用同一套取样，各有各的 registry.json、rig.json、source/。
// 直接跑：出候选图 out/court/candidates.png 和打分 out/court/ranks.json（每人每个视图 8×8 个偏移，前 8 名）。
const fs=require('node:fs'),path=require('node:path')
const {PNG}=require('pngjs')
const P=require('../../paths.cjs')
function make(root,name){
const registry=require(path.join(root,'registry.json')),rig=require(path.join(root,'rig.json'))
const out=P.out(name)
const source=name=>path.join(root,'source',name+'.png')
require('../../lib/sums.cjs').verify(path.join(root,'sources.sha256'))
const cast=registry.cast.map(c=>{
  const r=rig[c.id]
  return {...c,...r,face:r.face==='skull'?r.skull:r.face}
})
const plates={}
const plate=name=>plates[name]??=PNG.sync.read(fs.readFileSync(source(name)))
// 一个点：透明或洋红底返回空。cell 为 null 时是衣装图（整张的坐标），否则是胸像图里第 cell 格内的坐标。
function point(name,cell,x,y){
  const p=plate(name)
  x=Math.floor(x);y=Math.floor(y)
  if(cell==null){if(x<0||y<0||x>=p.width||y>=p.height)return}
  else{
    if(x<0||y<0||x>=627||y>=627)return
    x+=cell%2*627;y+=(cell>>1)*627
  }
  const i=(x+y*p.width)*4,d=p.data,r=d[i],g=d[i+1],b=d[i+2]
  if(d[i+3]<128)return
  if(r>182&&b>196&&g<.30*Math.min(r,b)&&Math.abs(r-b)<82)return
  // 不透明洋红底的图，边上有一圈洋红和浅色混出来的粉边，也当底
  if(Math.min(r,b)>150&&Math.abs(r-b)<40&&(r+b)/2-g>90)return
  return [r,g,b,255,0,0,.299*r+.587*g+.114*b]
}
function sample(name,cell,x,y,w,h=w,q=.36){
  const pixels=[]
  for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
    const c=point(name,cell,x+w*a/7,y+h*b/7)
    if(c)pixels.push(c)
  }
  if(pixels.length<12)return
  return pixels.sort((a,b)=>a[6]-b[6])[Math.floor(q*pixels.length)]
}
// 一个视图的网格。doll 是战斗小人里的头（近眼在第 26.5 列、15.5 行），bust 是 48 格头像（29 列、22.25 行），和冒险者同一套。
function grid(view,who,dx=0,dy=0){
  const doll=view==='doll',pitch=(doll?20.6:14.25)*(who.chin-who.iris[1])/176
  return {view,pitch,dx,dy,left:who.iris[0]-pitch*((doll?26.5:29)+dx/8),top:who.iris[1]-pitch*((doll?15.5:22.25)+dy/8)}
}
const ids=Array.from({length:2304},(_,j)=>j)
// 第 j 格在胸像母图里的位置
const at=(g,j)=>[g.left+(j%48+.5)*g.pitch,g.top+((j/48|0)+.5)*g.pitch]
// kind：bust 胸像、under 无发、rear 后发。三张图同一套坐标。
function get(g,who,j,kind='bust'){
  const [x,y]=at(g,j)
  const c=sample(kind+'-'+who.sheet,who.cell,x,y,g.pitch)
  if(c){c[4]=x;c[5]=y}
  return c
}
const save=(name,data,width=48,height=width)=>{
  const file=path.join(out,name+'.png')
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,PNG.sync.write({data,width,height}))
}
// 候选打分：近眼、远眼框里有深有亮，嘴（牙）那一带有连着的深色横线，偏移越小越好。
function candidate(view,who,dx,dy){
  const g=grid(view,who,dx,dy)
  const cells=(x0,y0,x1,y1)=>ids.map(j=>[j,at(g,j)]).filter(([,[x,y]])=>x>=x0&&x<=x1&&y>=y0&&y<=y1).map(([j])=>get(g,who,j)).filter(Boolean)
  let score=-.22*(dx*dx+dy*dy)
  for(const [[ex,ey],w] of [[who.iris,18],[who.far,13]]){
    const ys=cells(ex-w,ey-20,ex+w,ey+20).map(c=>c[6])
    score+=10*(Math.min(255,...ys)<60)+8*(Math.max(0,...ys)>205)
  }
  if(who.lip){
    const dark=new Set(ids.filter(j=>{const [x,y]=at(g,j);const c=x>=who.lip[0]&&x<=who.lip[2]&&y>=who.lip[1]&&y<=who.lip[3]&&get(g,who,j);return c&&c[6]<150}))
    score+=20*[...dark].some(j=>[j+1,j-47,j+49].some(k=>dark.has(k)))-2*Math.abs(dark.size-3)*(view==='doll')
  }
  return {g,score:+score.toFixed(2)}
}
function scan(){
  const ranks={},steps=8
  const sheet=new PNG({width:8*144,height:cast.length*2*144})
  sheet.data.fill(Buffer.from('38344dff','hex'))
  for(const [v,view] of ['bust','doll'].entries()){
    ranks[view]=cast.map((who,n)=>{
      const all=Array.from({length:steps*steps},(_,k)=>candidate(view,who,k%steps-4,Math.floor(k/steps)-4)).sort((a,b)=>b.score-a.score)
      all.slice(0,8).forEach(({g},k)=>{
        for(const j of ids){
          const c=get(g,who,j)
          if(!c)continue
          const x=k*144+3*(j%48),y=(v*cast.length+n)*144+3*(j/48|0)
          for(let a=0;a<3;a++)for(let b=0;b<3;b++)sheet.data.set(c.slice(0,4),4*((y+a)*sheet.width+x+b))
        }
      })
      return all.map(({g,score})=>({dx:g.dx,dy:g.dy,score}))
    })
  }
  save('candidates',sheet.data,sheet.width,sheet.height)
  fs.writeFileSync(path.join(out,'ranks.json'),JSON.stringify(ranks))
  for(const view of ['bust','doll'])for(const [n,who] of cast.entries())
    console.log(view,who.id,ranks[view][n].slice(0,8).map(r=>`${r.dx},${r.dy}:${r.score}`).join('  '))
}
return {cast,registry,grid,get,at,point,sample,save,out,ids,plate,scan,root}
}
module.exports={make}
if(require.main===module)make(__dirname,'court').scan()
