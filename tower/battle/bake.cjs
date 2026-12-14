const P=require('../paths.cjs')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const {PNG}=require('pngjs')
// 全部人的目录：十二名冒险者加守方人形（defenders/dolls）
const CATALOG='../defenders/dolls/catalog.cjs'
const {cast,render,base,ids,pack,tones,out:catalogOut}=require(CATALOG)
const split=require('../motion/limbs.cjs')
const out=P.out('company/battle')
fs.mkdirSync(out,{recursive:true})
function extract(image,mask=()=>true){
  const pixels=[]
  const src=Buffer.from(image)
  for(let i=0;i<2304;i++)if(src[i*4+3]&&mask(i))pixels.push([i%48,i/48|0,src.readUInt32BE(i*4)])
  return pixels
}
function head(face,hair){
  const t=[]
  const img=render('doll',{...base(face),hair,mode:'wig'},(i,k)=>t[i]=k)
  const h={id:cast[face].id,group:'company',hair:extract(img,i=>t[i]==='back'),
    face:extract(img,i=>t[i]&&t[i]!=='back'),fringe:[],throat:[]}
  // 脸这一层里属于头发的格子（刘海、鬓角）记第四项 1，换发色（#12）只换这些。
  for(const p of h.face)if(['front','side'].includes(t[p[0]+48*p[1]]))p.push(1)
  return h
}
function suit(face,dress){
  const p=pack.doll[dress],tile=new PNG({width:48,height:48})
  // Rebuild the complete torso before covering it with a head. The hidden
  // portion of the throat must also follow the wearer's palette.
  for(const slot of ['cloth','arms','peg']){
    const layer=p[slot],shade=p[slot+'Index']
    for(let i=0;i<2304;i++){
      const offset=i*4
      if(!layer[offset+3])continue
      const tone=cast[face].tone
      const dyed=shade?.[offset+3] && (tone!==p.tone || slot!=='cloth')
      const pixel=dyed?[...tones[tone][shade[offset]/35],255]:layer.subarray(offset,offset+4)
      tile.data.set(pixel,offset+192)
    }
  }
  const b=split({layer:tile,id:cast[dress].id},extract(tile.data))
  delete b.icon
  // 四肢色阶（守方那批、冒险者六人批，目录里带 sheet 的）：腿不再跟袖子一个色，取这套衣服大腿那一段的颜色；
  // 目录里写了 limbs 的照写的来：色阶（5 个十六进制色，描边在前），或 "skin" 用穿着者的肤色。
  if(cast[dress].sheet){
    const limbs=cast[dress].limbs||{}
    const skin=()=>[b.sleeve[0],...[2,3,4,6].map(k=>Buffer.from([...tones[cast[face].tone][k],255]).readUInt32BE(0))]
    const ramp=v=>v==='skin'?skin():v.map(h=>parseInt(h+'ff',16))
    if(limbs.arm)b.sleeve=ramp(limbs.arm)
    b.leg=limbs.leg?ramp(limbs.leg):split.thigh(tile,b)
  }
  return b
}
function makeNative(){
  const roster=require('../defenders/party/people.json')
  return require('../defenders/party/party48.js')(roster,PNG.sync.read(fs.readFileSync(P.dist('party48.png'))).data)
}
function makeRig(art,base=makeNative()){
  const roster=require("../defenders/party/people.json")
  const {solve}=require('../motion/skeleton.js')
  const {paint48}=require('../motion/rig.js')
  const {compose,dresser}=require(CATALOG)
  const portraits=require('./portraits.js')(PNG.sync.read(fs.readFileSync(catalogOut+'/bust-parts.png')).data,
    JSON.parse(fs.readFileSync(catalogOut+'/catalog.json')),dresser,compose)
  return require('./adapter.js')(base,roster,art,solve,paint48,portraits)
}
function bake(motion){
  const {gear,poses,items,clips,capes,accessories}=motion
  // 守方的头、发型、衣装不进冒险者衣柜（设计者 2026-12-14），反过来也不穿：只烘同一边的组合，
  // 另一边的位置留空（下标照旧是 脸×人数+发型或衣装）。
  const kin=(a,b)=>(cast[a].group==='court')===(cast[b].group==='court')
  const heads=ids.flatMap(f=>ids.map(h=>kin(f,h)?head(f,h):null))
  const clothes=ids.flatMap(f=>ids.map(d=>kin(f,d)?suit(f,d):null))
  const hats=['jade-pin','jade-cap'].map(id=>accessories[id])
  assert(hats.every(Boolean))
  const safe=ids.map(f=>['doll','bust'].map(v=>extract(pack[v][f].safe).map(([x,y])=>48*y+x)))
  const ramps=require('./ramps.json')
  const data={heads,clothes,capes,items,poses,clips,gear,hats,safe,cast,ramps}
  const overlays=require('./overlays.cjs')
  if(fs.existsSync(overlays.root)){
    const edits=overlays.compile(overlays.root,makeRig(data))
    if(Object.keys(edits).length)data.overlays=edits
  }
  fs.writeFileSync(out+'/library.json',JSON.stringify(data))
  return data
}
// Share only the motion tracks, capes and ornaments. The two historical
// character kits and their intermediate out/g images are not build inputs.
function equipment(){
  const {read,boxes}=require('../lib/sample.cjs')
  const {pieces,get}=require('../motion/parts.cjs')
  const {compile}=require('../motion/compile.cjs')
  const {sampleParts}=require('../motion/head-kit.cjs')
  const {mounts,rest}=require('../motion/standard.js')
  const config=require('../motion/attachments/jade.json')
  const request=require('../motion/attachments/jade-request.json')
  const src=read(P.court+'/motion/attachments/'+request.output)
  const rects=boxes(src,config.rows,config.cols)
  const slots=config.order.filter(Boolean)
  const layers=sampleParts(src,rects,config,config.cells,slots)
  const accessories={}
  for(const slot of ['pin','cap']){
    const [x,y,w,h]=config.cells[slot],joint=mounts[slot],[bx,by]=rest[joint]
    const owner=config.owner,id=owner+'-'+slot,layer=layers[slots.indexOf(slot)]
    const pixels=[]
    for(let v=0;v<h;v++)for(let u=0;u<w;u++){
      const c=get(layer,u,v)
      if(c&255)pixels.push([u,v,c])
    }
    accessories[id]={id,owner,slot,joint,offset:[x-bx,y-by],w,h,pixels}
  }
  const motion={...compile(pieces([],true),true),accessories}
  extras(motion)
  return motion
}
// 职业以外的手持（第 10 种起）：图从第一卷的装备母图取，九个角度和职业手持同一套取法（defenders/party/bake.cjs），
// 握点对 [24,24]；动作借一条现成的轨迹。配置在 battle/extras.json。
function extras(motion){
  const {read,boxes,sample}=require('../lib/sample.cjs')
  const {reduce}=require('../lib/palette.cjs')
  const angles=[-28,0,18,34,55,76,96,118,143]
  for(const e of require('./extras.json').items){
    const pic=read(P.court+'/'+e.source),box=boxes(pic)[e.cell]
    const [w,h,x,y]=e.fit
    const tiles=angles.map(deg=>{
      const a=deg*Math.PI/180,cs=Math.cos(a),sn=Math.sin(a)
      return sample(pic,box,w,h,{angle:a,x:24-w*x*cs+h*y*sn,y:24-w*x*sn-h*y*cs,focus:.3,contrast:1.17})
    })
    reduce(tiles,40)
    motion.gear.push(tiles.map(t=>{
      const pixels=extract(t.data).map(([u,v,c])=>[u-24,v-24,c])
      return {pixels,right:Math.max(...pixels.map(p=>p[0])),bottom:Math.max(...pixels.map(p=>p[1]))}
    }))
    const from=motion.items.findIndex(i=>i.track===e.track)
    assert(from>0,'没有这条动作轨迹：'+e.track)
    motion.poses.push(motion.poses[from])
    motion.items.push({id:e.id,name:e.name,track:e.track})
  }
}
// 两步：--motion 从母图（jade.png、wings.png）取动作、披风和饰品，写 motion.json（采样后的图层）；
// 不带参数读 motion.json 组装 library.json。没有母图时 motion.json 从 layers/ 还原。
if(require.main===module){
  if(process.argv.includes('--motion'))fs.writeFileSync(out+'/motion.json',JSON.stringify(equipment()))
  else bake(JSON.parse(fs.readFileSync(out+'/motion.json')))
}
module.exports={out,bake,makeRig,makeNative}
