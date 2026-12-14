// 守方人形的组合检查：和冒险者互换头、发型、衣装、手持都要画得出来。
//   node defenders/dolls/test.cjs          检查，动作质检对照 defenders/dolls/qc.json
//   node defenders/dolls/test.cjs --save   重记动作质检基线
// 1 目录层（头像和战斗小人两个视图）：十一张脸 × 十二种发型（含无发）× 十一套衣装 × 各姿势，
//   不出格、五官保护区不被盖、脖子或领口接得上头、身体在。
// 2 动作层：守方的脸 × 守方的发型 × 守方的衣装 × 十一种手持（空手、九种职业、幽月镰）× 全部动作帧，
//   画布 48×54、五官保护区原样、脖子那 3×3 格有东西。守方和冒险者的部件不互穿，要了就报错。
// 3 动作质检（battle/qc.cjs）：守方各人的头抖、颈错、浮起、脚滑、出框对照基线。
// 4 收下巴（lib/chin.cjs）：有人脸的两位（幻术师、魅魔）量一下规则会收几格，只报数不改图。
const assert=require('node:assert/strict'),path=require('node:path')
const {PNG}=require('pngjs')
const {pack,views,base,render,poses,cast,ids}=require('./catalog.cjs')
const {rig,art}=require('../../battle/proof.cjs')
const roster=require('../party/people.json')
const begin=performance.now()
const all=Array.from({length:2304},(_,j)=>j)
const rgba=img=>new Uint32Array(img.buffer,img.byteOffset,2304)
const court=ids.filter(i=>cast[i].group==='court')
assert.deepEqual(court.map(i=>cast[i].id),rig.defenders)
assert.deepEqual(rig.defenders,require('./registry.json').cast.map(c=>c.id))
const report={sets:0,frames:0,samples:0,motion:0}

// 1 目录层
for(const v of views)for(const face of ids){
  const p=pack[v][face]
  const protect=all.filter(i=>p.safe[i*4+3])
  assert(protect.length>=6,cast[face].id+' 没有五官保护区')
  const naked=rgba(render(v,{...base(face),mode:'head'}))
  for(const hair of [-1,...ids])for(const dress of ids){
    // 冒险者之间的组合在 adventurers/dress/test.cjs 里查，这里只查带守方部件的
    if(![face,hair,dress].some(k=>court.includes(k)))continue
    const opt={...base(face),hair,dress,jewel:-1}
    if(v==='bust')report.sets++
    for(const [pose,bones] of Object.entries(poses)){
      if(v==='bust'&&bones.stride)continue
      const trace=[]
      const result=rgba(render(v,{...opt,pose},(j,k)=>trace[j]=k))
      const shift=bones.head[0]+48*bones.head[1]
      for(const i of protect){
        assert.equal(trace[i+shift],'visage',`五官被盖住 ${JSON.stringify({v,pose,face,hair,dress})}`)
        assert.equal(result[i+shift],naked[i])
        report.samples++
      }
      // 脖子或领口（围巾、高领把脖子包住的）挨着头。按图层本身量，头发盖住也算接上了。
      const d=pack[v][dress],skull=j=>p.visage[4*(j-shift)+3]||p.fill[4*(j-shift)+3]
      // 各人头的后脑勺宽窄不一样，换衣装后脖子和头之间最多让 3 格（头发会盖住）
      const near=j=>{for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)if(j%48+a>=0&&j%48+a<48&&skull(j+a+48*b))return true;return false}
      assert(all.some(j=>(d.peg[j*4+3]||d.cloth[j*4+3])&&near(j)),'脖子没接上 '+JSON.stringify({v,pose,face,hair,dress}))
      assert(trace.includes('cloth'))
      if(v==='doll')assert(!all.some(i=>trace[i]&&(i<48||i>=47*48||i%48===0||i%48===47)),'出格 '+JSON.stringify({pose,face,hair,dress}))
      report.frames++
    }
  }
}

// 2 动作层
const tools=['none',...roster.map(r=>r[0]),...require('../../battle/extras.json').items.map(i=>i.id)]
const capes=['none','court','moon','sun','dusk','pine'],hats=['none','pin','cap']
for(const id of rig.defenders){
  const l=rig.defender(id,'none'),f=l.company
  assert.equal(rig.defender(id).gear,art.cast[f].gear||'none')
  assert.equal(art.cast[f].id,id)
  const origin=new Uint32Array(render('doll',{...base(f),mode:'head'}).buffer)
  for(const [h,hair] of art.cast.entries())for(const [d,dress] of art.cast.entries()){
    const o={...l,hair:hair.id,outfit:dress.id}
    // 冒险者的发型、衣装守方不穿：动作库里没有，要了就报错
    if(hair.group!=='court'||dress.group!=='court'){assert.throws(()=>rig.render(o,'idle',0),/do not mix/);continue}
    assert.deepEqual(rig.portrait(o),render('bust',{...base(f),hair:h,dress:d}))
    for(const [i,gear] of tools.entries()){
      const look={...o,gear,hat:hats[(h+d+i)%3],cape:capes[(h+f+i)%6]}
      for(const [clip,times] of Object.entries(art.clips))for(const frame of times.keys()){
        try{
          const {pixels,brow}=rig.render(look,clip,frame)
          assert.equal(pixels.length,48*54*4)
          const ink=new Uint32Array(pixels.buffer)
          // 倒地那一帧头横过来，保护区按转过去的位置对
          const at=(x,y)=>clip==='down'&&frame===3?1+y+48*(59-x):brow[0]-25+x+48*(brow[1]-15+y)
          for(const point of art.safe[f][0])assert.equal(ink[at(point%48,point/48|0)],origin[point])
          // 站着的帧：衣装的脖子那 3×3 格有东西。倒地那一帧各部件各转各的，不查。
          if(!(clip==='down'&&frame===3))for(let y=22;y<=24;y++)for(let x=21;x<=23;x++)assert(ink[at(x,y)],'脖子空了')
          report.motion++
        }catch(e){console.error({look,clip,frame});throw e}
      }
    }
  }
}

// 3 动作质检
const qc=require('../../battle/qc.cjs')
const looks=Object.fromEntries(rig.defenders.map(id=>[id,rig.defender(id,'none')]))
qc.check({rig,art,looks},{file:path.join(__dirname,'qc.json'),save:process.argv.includes('--save')})

// 4 收下巴：只量不改
const {taper}=require('../../lib/chin.cjs')
const chin={}
for(const id of ['doppel','succubus']){
  const {pixels}=rig.render(rig.defender(id),'idle',0)
  const cell=new PNG({width:48,height:48})
  cell.data.set(pixels.subarray(0,9216))
  chin[id]=taper(cell,null)
}
console.log('收下巴规则会动的格数（只量不改）：',chin)
console.log({...report,ms:Math.round(performance.now()-begin)})
