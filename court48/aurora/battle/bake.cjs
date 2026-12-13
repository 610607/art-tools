const P=require('../../paths.cjs')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const {PNG}=require('pngjs')
const {cast,render,base,ids,pack,tones}=require('../company/catalog.cjs')
const split=require('../../fitting/motion/limbs.cjs')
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
  return b
}
function makeNative(){
  const roster=require('../../party/people.json')
  return require('../../party/party48.js')(roster,PNG.sync.read(fs.readFileSync(P.dist('party48.png'))).data)
}
function makeRig(art,base=makeNative()){
  const roster=require("../../party/people.json")
  const {solve}=require('../../fitting/motion/skeleton.js')
  const {paint48}=require('../../fitting/motion/rig.js')
  const {compose,dresser}=require('../company/catalog.cjs')
  const portraits=require('./portraits.js')(PNG.sync.read(fs.readFileSync(P.out('company/bust-parts.png'))).data,
    require('../../out/company/catalog.json'),dresser,compose)
  return require('./adapter.js')(base,roster,art,solve,paint48,portraits)
}
function bake(motion){
  const {gear,poses,items,clips,capes,accessories}=motion
  const heads=ids.flatMap(f=>ids.map(h=>head(f,h)))
  const clothes=ids.flatMap(f=>ids.map(d=>suit(f,d)))
  const hats=['jade-pin','jade-cap'].map(id=>accessories[id])
  assert(hats.every(Boolean))
  const safe=ids.map(f=>['doll','bust'].map(v=>extract(pack[v][f].safe).map(([x,y])=>48*y+x)))
  const data={heads,clothes,capes,items,poses,clips,gear,hats,safe,cast}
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
  const {read,boxes}=require('../../lib/sample.cjs')
  const {pieces,get}=require('../../fitting/motion/parts.cjs')
  const {compile}=require('../../fitting/motion/compile.cjs')
  const {sampleParts}=require('../../fitting/motion/head-kit.cjs')
  const {mounts,rest}=require('../../fitting/motion/standard.js')
  const config=require('../../fitting/motion/attachments/jade.json')
  const request=require('../../fitting/motion/attachments/jade-request.json')
  const src=read(P.court+'/fitting/motion/attachments/'+request.output)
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
  return {...compile(pieces([],true),true),accessories}
}
// 两步：--motion 从母图（jade.png、wings.png）取动作、披风和饰品，写 motion.json（采样后的图层）；
// 不带参数读 motion.json 组装 library.json。没有母图时 motion.json 从 layers/ 还原。
if(require.main===module){
  if(process.argv.includes('--motion'))fs.writeFileSync(out+'/motion.json',JSON.stringify(equipment()))
  else bake(JSON.parse(fs.readFileSync(out+'/motion.json')))
}
module.exports={out,bake,makeRig,makeNative}
