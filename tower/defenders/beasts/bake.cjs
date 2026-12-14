// 非人形守方整只出图（鼠王起）：关键姿势母图 → 同一缩放采样 → 角色色板 → 外描边。
//   node defenders/beasts/bake.cjs            出 out/beasts/<id>-<姿势>.png、beasts.png、beasts.json
//   node defenders/beasts/bake.cjs --publish  再写进成品包 dist/beasts.png、dist/beasts.json
// 做法：
//   1 一只一张母图，几个姿势各占一格。每格找出角色的范围；格距 = 待机帧的高 ÷ 目标格数，各姿势共用（同一缩放）。
//   2 每帧脚底对齐 ground 那一行，左右居中。采样和纸娃娃一样：每格 5×5 个点，去底，按亮度取第 36 百分位的原色。
//   3 色板从待机帧取（lib/palette.cjs，最多 colors 色），其余姿势压到同一份色板，换帧不闪色。
//   4 最后沿轮廓外侧补一圈描边色。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {PNG}=require('pngjs')
const P=require('../../paths.cjs')
const {reduce}=require('../../lib/palette.cjs')
const config=require('./beasts.json')
require('../../lib/sums.cjs').verify(path.join(__dirname,'sources.sha256'))
const out=P.out('beasts')
fs.mkdirSync(out,{recursive:true})
const [W,H]=config.cell,INK=[...Buffer.from(config.outline,'hex'),255]
function key(p,x,y){
  if(x<0||y<0||x>=p.width||y>=p.height)return
  const i=(x+y*p.width)*4,d=p.data,r=d[i],g=d[i+1],b=d[i+2]
  if(d[i+3]<200)return
  if(r>182&&b>196&&g<.30*Math.min(r,b)&&Math.abs(r-b)<82)return
  if(Math.min(r,b)>150&&Math.abs(r-b)<40&&(r+b)/2-g>90)return
  return [r,g,b,.299*r+.587*g+.114*b]
}
// 一格里角色的范围：整行、整列上够多的实心像素才算，免得半透明的碎边把范围撑大
function bounds(p,x0,y0,w,h){
  const rows=new Array(h).fill(0),cols=new Array(w).fill(0)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(key(p,x0+x,y0+y)){rows[y]++;cols[x]++}
  const first=a=>a.findIndex(n=>n>=6),last=a=>a.length-1-[...a].reverse().findIndex(n=>n>=6)
  return {left:x0+first(cols),right:x0+last(cols),top:y0+first(rows),bottom:y0+last(rows)}
}
function frame(p,box,pitch,[x0,y0,w,h]){
  const img=new PNG({width:W,height:H})
  const cx=(box.left+box.right+1)/2,left=cx-pitch*W/2,top=box.bottom+1-pitch*(config.ground+1)
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const pixels=[]
    for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
      // 只取这个姿势自己那一格，不取到隔壁姿势
      const u=Math.floor(left+(x+.5+a/7)*pitch),v=Math.floor(top+(y+.5+b/7)*pitch)
      const c=u>=x0&&v>=y0&&u<x0+w&&v<y0+h&&key(p,u,v)
      if(c)pixels.push(c)
    }
    if(pixels.length<13)continue
    const c=pixels.sort((a,b)=>a[3]-b[3])[Math.floor(.36*pixels.length)]
    img.data.set([c[0],c[1],c[2],255],4*(y*W+x))
  }
  return img
}
// 十格以内的孤块（须子、碎边）去掉
function despeckle(img){
  const on=i=>img.data[4*i+3]>0,seen=new Uint8Array(W*H)
  for(let s=0;s<W*H;s++){
    if(!on(s)||seen[s])continue
    const group=[s];seen[s]=1
    for(const i of group)for(const d of [-W,W,-1,1]){
      const j=i+d
      if(j<0||j>=W*H||Math.abs(i%W-j%W)>1||!on(j)||seen[j])continue
      seen[j]=1;group.push(j)
    }
    if(group.length<=10)for(const i of group)img.data.fill(0,4*i,4*i+4)
  }
}
function outline(img){
  const on=(x,y)=>x>=0&&y>=0&&x<W&&y<H&&img.data[4*(y*W+x)+3]>0
  const edge=[]
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)
    if(!on(x,y)&&(on(x+1,y)||on(x-1,y)||on(x,y+1)||on(x,y-1)))edge.push(4*(y*W+x))
  for(const k of edge)img.data.set(INK,k)
}
const meta={cell:[W,H],pivot:[W/2,config.ground+2],facing:'right',beasts:[]}
const rows=[]
for(const beast of config.beasts){
  const p=PNG.sync.read(fs.readFileSync(path.join(__dirname,'source',beast.source+'.png')))
  const [cols,lines]=beast.grid,cw=Math.floor(p.width/cols),ch=Math.floor(p.height/lines)
  const cells=beast.poses.map((_,k)=>[k%cols*cw,Math.floor(k/cols)*ch,cw,ch])
  const boxes=cells.map(c=>bounds(p,...c))
  const pitch=(boxes[0].bottom+1-boxes[0].top)/beast.height
  const frames=boxes.map((box,k)=>frame(p,box,pitch,cells[k]))
  frames.forEach(despeckle)
  // 色板：待机帧定，其余姿势用同一份
  const palette=reduce([frames[0]],config.colors)
  reduce(frames.slice(1),config.colors,palette)
  frames.forEach(outline)
  frames.forEach((img,k)=>{
    const name=beast.id+'-'+beast.poses[k]
    // 四边留一格，脚底描边落在 ground 下一行
    for(let i=0;i<W*H;i++)if(img.data[4*i+3]){
      const x=i%W,y=i/W|0
      assert(x>0&&x<W-1&&y>0&&y<H-1,`${name} 贴到格子边了（${x},${y}）：调小 height 或加大 cell`)
      assert(y<=config.ground+1,`${name} 落到地面以下了`)
    }
    fs.writeFileSync(path.join(out,name+'.png'),PNG.sync.write(img))
  })
  meta.beasts.push({id:beast.id,name:beast.name,group:beast.group,row:rows.length,poses:beast.poses,colors:palette.length+1})
  rows.push(frames)
}
const sheet=new PNG({width:W*Math.max(...rows.map(r=>r.length)),height:H*rows.length})
rows.forEach((frames,r)=>frames.forEach((img,k)=>PNG.bitblt(img,sheet,0,0,W,H,k*W,r*H)))
const files={'beasts.png':PNG.sync.write(sheet),'beasts.json':JSON.stringify(meta,null,1)+'\n'}
for(const [name,data] of Object.entries(files)){
  fs.writeFileSync(path.join(out,name),data)
  if(process.argv.includes('--publish'))fs.writeFileSync(P.dist(name),data)
}
console.log(`整只出图：${meta.beasts.map(b=>`${b.name} ${b.poses.length} 帧 ${b.colors} 色`).join('、')}，每帧 ${W}×${H}`)
