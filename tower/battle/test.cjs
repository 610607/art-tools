const assert=require('node:assert/strict')
const {rig,art,jobs,base:native}=require('./proof.cjs')
const roster=require('../defenders/party/people.json')
const {render,base}=require('../defenders/dolls/catalog.cjs')
// 九种职业手持，加职业以外的（幽月镰）
const tools=['none',...roster.map(r=>r[0]),...require('./extras.json').items.map(i=>i.id)]
const crew=c=>c.group!=='court'
const capes=['none','court','moon','sun','dusk','pine']
const hats=['none','pin','cap']
const begin=performance.now()
let count=0,portraits=0,events=0,mixed=0
for(const [n,[kind]] of roster.entries()){
 const v={kind,id:n+1}
 for(const [clip,times] of Object.entries(art.clips))for(const frame of times.keys()){
   const a=native.render(native.identity(v,1),clip,frame)
   const b=rig.render(rig.identity(v,1),clip,frame)
   assert.equal(a.ms,b.ms)
   assert.equal(a.event,b.event)
   events++
 }
}
for(const [f,kind] of jobs.entries()){
 const origin=render('doll',{...base(f),mode:'head'})
 const protectedInk=new Uint32Array(origin.buffer)
 const l=rig.identity({kind,id:f+1},1)
 assert.equal(l.company,f)
 for(const role of ['captive','guard']){
   const after=rig.uniform(rig.identity({kind,id:93,visitorId:f+1},1),role)
   // 商人、贵族不当守卫（party48.js 的 uniform 返回空）
   if(!after){assert(role==='guard'&&['merchant','noble'].includes(kind));continue}
   assert.equal(rig.face(l),rig.face(after))
   assert.deepEqual(rig.portrait(l),rig.portrait(after))
 }
 for(const [h,hair] of art.cast.entries())for(const [d,dress] of art.cast.entries()){
   const o={...l,hair:hair.id,outfit:dress.id}
   // 守方的发型、衣装不进冒险者衣柜：动作库里没有，要了就报错
   if(!crew(hair)||!crew(dress)){assert.throws(()=>rig.render(o,'idle',0),/do not mix/);mixed++;continue}
   const portrait=rig.portrait(o)
   assert.deepEqual(portrait,render('bust',{...base(f),hair:h,dress:d}))
   portraits++
   for(const [i,gear] of tools.entries()){
     const look={...o,gear,hat:hats[(h+d+i)%3],cape:capes[(h+f+i)%6]}
     const dressed=rig.portrait(look)
     for(const point of art.safe[f][1]){
       const k=point*4
       for(let n=0;n<4;n++)assert.equal(dressed[k+n],portrait[k+n])
     }
     for(const [clip,times] of Object.entries(art.clips))for(const frame of times.keys()){
       try{
         const {pixels,pivot,brow}=rig.render(look,clip,frame)
         assert.equal(pixels.length,48*54*4)
         assert(pivot.every(Number.isInteger))
         const at=(x,y)=>clip==='down'&&frame===3
           ? 1+y+48*(59-x) : brow[0]-25+x+48*(brow[1]-15+y)
         const ink=new Uint32Array(pixels.buffer)
         for(const point of art.safe[f][0])assert.equal(ink[at(point%48,point/48|0)],protectedInk[point])
         // The baked 3 x 3 peg is one row below the studio rest pose.
         // 六人批（f>=6）倒地那一帧各部件各转各的，和守方人形一样不查这一处
         if(f<6||!(clip==='down'&&frame===3))for(let y=22;y<=24;y++)for(let x=21;x<=23;x++)assert(ink[at(x,y)])
         count++
       }catch(e){console.error({look,clip,frame});throw e}
     }
   }
 }
}
console.log({portraits,events,count,mixed,ms:Math.round(performance.now()-begin)})

// 只给一套穿戴的一帧上色，源帧变化必须中止重建。
const fs=require('node:fs'),path=require('node:path')
const {PNG}=require('pngjs')
const overlays=require('./overlays.cjs')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tower-'))
try{
 const {makeRig}=require('./bake.cjs')
 const clean=makeRig({...art,overlays:null})
 const look=clean.identity({kind:jobs[0],id:1},0)
 const src=overlays.create(dir,clean,look,'walk',2)
 const img=new PNG({width:48,height:54})
 img.data.set([12,34,56,255])
 fs.writeFileSync(path.join(dir,'paint.png'),PNG.sync.write(img))
 const patched=makeRig({...art,overlays:overlays.compile(dir,clean)})
 const result=patched.render(look,'walk',2).pixels
 assert.deepEqual(patched.render(look,"walk",2,false).pixels,result)
 assert.deepEqual([...result.slice(0,4)],[12,34,56,255])
 assert.deepEqual(result.slice(4),src.slice(4))
 for(const [l,i] of [[look,1],[{...look,hat:'cap'},2]])
   assert.deepEqual(patched.render(l,'walk',i).pixels,clean.render(l,'walk',i).pixels)
 assert.throws(()=>overlays.compile(dir,patched),/覆盖层过期/)
}finally{fs.rmSync(dir,{recursive:true,force:true})}

const {parents,rest,mounts}=require('../motion/standard.js')
const {solve}=require('../motion/skeleton.js')
assert.deepEqual(mounts.cape,['nearShoulder','farShoulder'])
for(const side of ['near','far'])assert.equal(parents[side+'Hand'],side+'Elbow')
for(const side of ['rear','lead'])assert.equal(parents[side+'Foot'],side+'Knee')
const keys={}
for(const [clip,times] of Object.entries(art.clips)){
 keys[clip]=new Set()
 for(const frame of times.keys()){
   const {joints,key}=solve(art,{head:0,suit:0,item:0,cape:1},clip,frame)
   assert(key)
   keys[clip].add(key)
   for(const name of Object.keys(rest)){
     const {x,y}=joints[name]
     assert(Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<48&&y>=0&&y<54)
   }
   // 两段腿（#16）：膝盖在髋、踝连线上或往前（脸朝右），大腿和小腿差不超过 2 格。
   if(key!=='prone')for(const [side,leg] of ['rear','lead'].entries()){
     const k=joints[leg+'Knee'],{hip,ankle}=solve(art,{head:0,suit:0,item:0,cape:1},clip,frame).pixel.legs[side]
     const a=[hip,joints.pelvis.y],b=[joints[leg+'Foot'].x,ankle]
     const cross=(b[0]-a[0])*(k.y-a[1])-(b[1]-a[1])*(k.x-a[0])
     const d=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])
     assert(cross/d(a,b)<=.75,clip+frame+leg)
     assert(Math.abs(d(a,[k.x,k.y])-d([k.x,k.y],b))<=2,clip+frame+leg)
   }
   if(key==='prone')assert(joints.rearFoot.x-joints.brow.x>=28)
 }
}
assert.equal(keys.walk.size,4)
assert.equal(keys.idle.size,2)

// 动作数值质检（#8）：比 battle/qc.json 的基线差就失败。
{
 const qc=require('./qc.cjs')
 // 原版六人按职业对 battle/qc.json；六人批按 id 对 adventurers/sextet/qc.json（--save 时重记这一份）
 const now=qc.check({rig,art,jobs:jobs.slice(0,6)})
 const fresh=Object.fromEntries(jobs.slice(6).map((kind,n)=>[art.cast[n+6].id,rig.identity({kind,id:n+7},0)]))
 qc.check({rig,art,looks:fresh},{file:require('node:path').join(__dirname,'../adventurers/sextet/qc.json'),save:process.argv.includes('--save')})
 // 拦得住：头抖、出框变大，迈步和待机分不开，都要报。
 const k=jobs[0],worse=structuredClone(now)
 worse[k].idle.jitter+=2;worse[k].walk.edge+=1;worse[k].apart.walk-=5
 assert.equal(qc.compare(worse,now).bad.length,3)
 assert.equal(qc.compare(now,now).bad.length,0)
}

// 色阶换色（#12）：不换色时不受影响（上面全部对照照旧）；换色只动头发和衣服主色，描边不动；色阶名写错就报错。
{
 const l={...rig.identity({kind:jobs[1],id:2},0),gear:'none',cape:'none',hat:'none'}
 const t={...l,tint:{hair:'raven',cloth:'navy'}}
 assert.notEqual(rig.face(l),rig.face(t))
 assert.notEqual(rig.frameKey(l,'idle',0),rig.frameKey(t,'idle',0))
 for(const [clip,times] of Object.entries(art.clips))for(const i of times.keys()){
  const a=rig.render(l,clip,i).pixels,b=rig.render(t,clip,i).pixels
  let changed=0
  for(let k=0;k<a.length;k+=4){
   assert.equal(a[k+3],b[k+3])
   const same=a[k]===b[k]&&a[k+1]===b[k+1]&&a[k+2]===b[k+2]
   if(!same){changed++;assert((a[k]+2*a[k+1]+a[k+2])/4>=48,'描边被换了色')}
  }
  assert(changed>0,clip+i)
 }
 const p=rig.portrait(l,true),q=rig.portrait(t,true)
 assert.notDeepEqual(p,q)
 assert.deepEqual(rig.portrait({...l,tint:{}},true),p)
 assert.throws(()=>rig.render({...l,tint:{hair:'nope'}},'idle',0),/Unknown hair ramp/)
 for(const kind of ['hair','cloth'])for(const [id,r] of Object.entries(rig.ramps[kind]))
  assert(r.length>=4&&r.every(h=>/^#[0-9a-f]{6}$/.test(h)),kind+' '+id)
}
