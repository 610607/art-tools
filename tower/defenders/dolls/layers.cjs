// 守方人形的 48 格图层：和冒险者同一套图层名（adventurers/quartet/layers.cjs），换装、动作、头像都用现成的。
// 写 out/court/<视图>/<id>-<图层>.png 和 out/court/manifest.json。
//
// 一格归哪层（c 胸像、u 无发图、r 后发图在同一位置的取样）：
//   脸 visage    手标了 face 的在框里就是；没标的，无发图的头上 c 和 u 一样的是脸
//   头发        c 不是脸、也不是身体：盖在头上的进 front，盖在脖子和身体上的进 side，后面什么都没有的进 back；
//               r 补上被头挡住的那部分 back
//   无发头 fill  u 的头上不是脸的格子（换发型时露出来）
//   脖子 peg、衣服 cloth  头像视图取自 c、u；战斗小人取自衣装母图，和冒险者的衣装同一套坐标
//   safe        五官保护框里的脸：别人的发型盖不住
//   occlusion   这个发型遮不住头的地方：别人戴它时，无发头只在其余位置露出来
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const compose=require('../../adventurers/duo/assemble.cjs')
const {poses}=require('../../adventurers/duo/rig.cjs')
const guide=require('../../adventurers/guide.cjs')
const {components}=require('../../adventurers/dress/seams.cjs')
const hex=h=>Array.from(Buffer.from(h,'hex'))
// 肤色表全流程一份：冒险者四种、守方三种（defenders/dolls）、六人批加的（adventurers/sextet），下标不变只往后加。
const toneList=[...guide.tones,...require('./registry.json').tones,...require('../../adventurers/sextet/registry.json').tones]
const tones=toneList.map(t=>t.colors.map(hex))
// make(取样模块)：按那一批的 registry、rig、selection 出图层，写到它的输出目录。
function make(S){
const {cast,registry,grid,get,at,sample,save,out,ids}=S
const selection=require(path.join(S.root,'selection.json'))
const SUIT=[248,678,1106,1528]
function inside(p,x,y){
  let yes=false
  if(p)for(let i=0,j=p.length-2;i<p.length;j=i,i+=2)
    if((p[i+1]>y)!==(p[j+1]>y)&&x<(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1])+p[i])yes=!yes
  return yes
}
function below(points,x,y){
  for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],[c,d]=points[i]
    if(x<=c)return y>=b+(d-b)*(x-a)/(c-a)
  }
  return false
}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const SAME=64
const toneIndex=c=>[45,85,127,162,194,224,241].filter(q=>c[6]>q).length
// 战斗小人的衣装：横向每格 21.5、纵向每格 30.4（压成两头身），脖子单独取。
function outfit(who,j){
  const k=SUIT[who.suit],name='suits-'+who.sheet
  const x=k+(j%48-22)*21.5,y=119+((j/48|0)-22)*30.4
  if(Math.abs(x-k)>209)return
  if(y>=86&&y<=152&&Math.abs(x-k)<27){
    const peg=sample(name,null,k+(x-k)*.45,114+(y-87)*.51,8,10)
    if(peg)return ['peg',peg]
  }
  const c=sample(name,null,x,y,21.5,30.4)
  if(c)return ['cloth',c]
}
const KEYS=['front','side','back','visage','fill','cloth','peg','shade','safe','occlusion','direct','pegIndex']
function bake(view,who){
  const doll=view==='doll',[dx,dy]=selection[view][who.id]
  const g=grid(view,who,dx,dy)
  const dst={doll,tone:who.tone}
  for(const key of KEYS)dst[key]=Buffer.alloc(9216)
  const white=[255,255,255,255]
  const put=(j,key,c)=>{
    dst[key].set(c.slice(0,4),4*j)
    if(key==='peg'){const s=toneIndex(c)*35;dst.pegIndex.set([s,s,s,255],4*j)}
  }
  // 头部图层留边：头要跟着动作挪，战斗小人还要描边。出了这个范围的格子不要。
  const [x0,y0,x1,y1]=doll?[3,2,42,46]:[1,1,46,46]
  const cells=ids.map(j=>{
    const [x,y]=at(g,j),col=j%48,row=j/48|0,room=col>=x0&&col<=x1&&row>=y0&&row<=y1
    const u=get(g,who,j,'under')
    const headroom=room||(!doll&&below(who.collar,x,y))
    const c=headroom&&get(g,who,j),r=room&&get(g,who,j,'rear')
    const body=below(who.collar,x,y),head=!!u&&inside(who.skull,x,y)
    return {j,x,y,room,c,u:headroom&&u,r,body,head:headroom&&head,neck:headroom&&!!u&&!head&&!body,same:!!c&&!!u&&dist(c,u)<=SAME}
  })
  // 头发的颜色：身体上沿以上、无发图里什么都没有的地方，胸像里出现的颜色
  const hair=cells.filter(k=>k.c&&!k.u&&!k.body).map(k=>k.c)
  const hairy=c=>hair.some(h=>dist(h,c)<=28)
  const features=[]
  for(const k of cells){
    const {j,x,y,c,u,body,head,neck,same}=k,r=!who.bald&&k.r
    let slot=null
    if(c){
      // plain（骷髅兵）：框里全是脸。其余标了 face 的：框里和无发图一样的才是脸，不一样的是垂下来的头发、兜帽边。
      const face=who.face?inside(who.face,x,y)&&!body&&(who.plain||same):head&&same
      if(face)slot='visage'
      else if(body){
        if(!u)slot=r||hairy(c)?'back':'cloth'
        else slot=!same&&hairy(c)?'side':'cloth'
      }
      else if(head)slot='front'
      else if(neck)slot=same?'peg':'side'
      else slot='back'
      // 没头发的（骷髅兵）：不是脸的都归身体。头发不出留边的范围，出了的不要。
      if(who.bald&&['front','side','back'].includes(slot))slot=neck?'peg':'cloth'
      if(!k.room&&['front','side','back','visage'].includes(slot))slot=body&&u?'cloth':null
    }
    const safe=slot==='visage'&&x>=who.safe[0]&&y>=who.safe[1]&&x<=who.safe[2]&&y<=who.safe[3]
    if(safe){put(j,'safe',white);features.push(j)}
    if(slot==='visage')put(j,'visage',c)
    else if(head)put(j,'fill',u)
    if(['front','side','back'].includes(slot))put(j,slot,c)
    if(!slot||['cloth','peg','back'].includes(slot))put(j,'occlusion',white)
    if(r&&slot!=='back'&&(c||u))put(j,'back',r)
    if(doll){
      const item=outfit(who,j)
      if(item)put(j,...item)
    }else{
      if(neck)put(j,'peg',u)
      if(slot==='cloth')put(j,'cloth',body||!u?c:u)
      else if(body&&u&&slot)put(j,'cloth',u)
    }
    if(c&&(!doll||!['cloth','peg'].includes(slot)))put(j,'direct',c)
  }
  // 盖在身体上的头发里，一两格的孤点多半是两张图没对齐：头像里还给衣服，战斗小人里丢掉。
  const orphans=[]
  for(const g of components(i=>dst.side[4*i+3]))if(g.length<=2)for(const i of g){
    if(!doll&&!dst.cloth[4*i+3]){dst.side.copy(dst.cloth,4*i,4*i,4*i+4);orphans.push(i)}
    dst.side.fill(0,4*i,4*i+4)
    dst.occlusion.fill(255,4*i,4*i+4)
  }
  // 战斗小人的衣装：母图里离身体老远的几格碎点（星光、碎边）丢掉
  if(doll)for(const g of components(i=>dst.cloth[4*i+3]||dst.peg[4*i+3]))if(g.length<=4)for(const i of g)for(const key of ['cloth','peg','pegIndex'])dst[key].fill(0,4*i,4*i+4)
  // strict（冒险者六人批）：头像换给别人以后也要连成一块。
  //   脖子：头的轮廓标得略小时，下巴边上会剩几格算成脖子，换了脸就悬空。只留最大的一块。
  //   领口：自己的下巴把领口中间全挡住的（商人），换个小脸中间是空的。同一行两边都有衣服的空格补成脖子。
  //   脖子顶上再往上留两格。
  //   头发：和别的头发不相连的一两格，丢掉；盖在身体上的孤点不还给衣服。
  if(registry.strict&&!doll){
    const pegs=components(i=>dst.peg[4*i+3]).sort((a,b)=>b.length-a.length)
    for(const g of pegs.slice(1))for(const i of g)for(const key of ['peg','pegIndex'])dst[key].fill(0,4*i,4*i+4)
    const solid=i=>dst.peg[4*i+3]||dst.cloth[4*i+3]
    for(let y=26;y<=40;y++){
      const xs=[];for(let x=12;x<=42;x++)if(solid(48*y+x))xs.push(x)
      for(let x=xs[0];x<xs.at(-1);x++)if(!solid(48*y+x)){
        const shade=solid(48*(y+1)+x)&&!dst.peg[4*(48*(y+1)+x)+3]?2:3
        put(48*y+x,'peg',[...tones[who.tone][shade],255,0,0,[45,85,127,162,194,224,241][shade-1]+1])
      }
    }
    // 脖子往上多留两格（藏在头底下）：头跟着动作抬一格时不断开
    for(const i of ids.filter(i=>dst.peg[4*i+3]&&!dst.peg[4*(i-48)+3]))for(const up of [48,96])
      if(!solid(i-up)){dst.peg.copy(dst.peg,4*(i-up),4*i,4*i+4);dst.pegIndex.copy(dst.pegIndex,4*(i-up),4*i,4*i+4)}
    for(const g of components(i=>dst.front[4*i+3]||dst.side[4*i+3]||dst.back[4*i+3]))if(g.length<=2)for(const i of g){
      for(const key of ['front','side','back'])dst[key].fill(0,4*i,4*i+4)
      dst.occlusion.fill(255,4*i,4*i+4)
    }
    for(const i of orphans)if(![-49,-48,-47,-1,1,47,48,49].some(d=>Math.abs(i%48-(i+d)%48)<=1&&dst.cloth[4*(i+d)+3]&&!orphans.includes(i+d)))dst.cloth.fill(0,4*i,4*i+4)
  }
  assert(features.length>=6,who.id+' 的五官保护框里没有脸')
  const name=view+'/'+who.id,files={}
  for(const [slot,data] of Object.entries(dst))if(Buffer.isBuffer(data)&&data.some(Boolean)){
    save(name+'-'+slot,data)
    files[slot]=name+'-'+slot+'.png'
  }
  // hits 沿用冒险者清单的格式（四类五官的格子）；守方只有一类，都放进 iris。
  return {dst,info:{g,hits:{iris:features,far:[],nose:[],lip:[]},files,id:who.id}}
}
const manifest={cast:registry.cast,poses,tones,toneNames:toneList.map(t=>t.name),views:{}}
const pack={}
const base=n=>({face:n,skin:cast[n].tone,hair:n,dress:n,jewel:-1,pose:'idle',mode:'all'})
for(const v of ['bust','doll']){
  const baked=cast.map(who=>bake(v,who))
  pack[v]=baked.map(b=>b.dst)
  manifest.views[v]=baked.map(b=>b.info)
  for(const [n,{id}] of cast.entries()){
    for(const key of ['arms','jewel'])pack[v][n][key]=Buffer.alloc(9216)
    save(v+'/'+id,Buffer.from(compose(pack[v],tones,poses,base(n))))
    save(v+'/'+id+'-head',Buffer.from(compose(pack[v],tones,poses,{...base(n),mode:'head'})))
  }
}
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2))
console.log(`${registry.title||'守方人形'} ${cast.length} 人的图层已出：${out}`)
return {pack,manifest,base,tones}
}
module.exports={make,tones}
if(require.main===module)make(require('./sample.cjs').make(__dirname,'court'))
