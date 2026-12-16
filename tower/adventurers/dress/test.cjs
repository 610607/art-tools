const {pack,views,base,render,poses,tones,references,cast,out,ids,publish}=require('./catalog.cjs')
const fs=require('node:fs'),assert=require('node:assert/strict'),{PNG}=require('pngjs')
const {inspect}=require('../duo/heads.cjs')
publish()
const catalog=require(out+'/catalog.json')
const {components}=require('./seams.cjs')
const report={connectedPortraits:0,sets:0,crossBatchSets:0,frames:0,samples:0,heads:[]}
const all=Array.from({length:2304},(_,j)=>j)
// 只查冒险者用得到的肤色（守方的骨白、幽影、霜骨在 defenders/dolls/test.cjs 里查）
const skins=[...new Set(cast.map(c=>c.tone))].sort((a,b)=>a-b)
const rgba=img=>new Uint32Array(img.buffer,img.byteOffset,2304)
const png=f=>PNG.sync.read(fs.readFileSync(out+'/'+f))
function tile(sheet,row,col){
  const data=Buffer.alloc(9216)
  for(let y=0;y<48;y++){
    const pos=4*((48*row+y)*sheet.width+col*48)
    sheet.data.copy(data,y*192,pos,pos+192)
  }
  return data
}
const actions=png('actions.png')
for(const [i,c] of cast.entries())for(const [j,pose] of catalog.frames.entries())
 assert.deepEqual(tile(actions,i,j),Buffer.from(render('doll',{...base(i),pose})))
for(const v of views){
 const file=catalog.files[v],atlas=png(file.atlas)
 assert.equal(atlas.width,cast.length*48)
 assert.equal(atlas.height,file.rows.length*48)
 for(const [face,p] of pack[v].entries()){
  const ref=references[v][face]
  assert.equal(ref.id,cast[face].id)
  assert.deepEqual(Buffer.from(render(v,base(face))).subarray(0,192*ref.rows),ref.full.subarray(0,192*ref.rows))
  assert.deepEqual(Buffer.from(render(v,{...base(face),mode:'head'})),ref.head)
  const bounds=inspect(j=>p.visage[4*j+3]||p.fill[4*j+3],48,48)
  report.heads.push({v,id:ref.id,...bounds})
  for(const [r,slot] of file.rows.entries())assert.deepEqual(tile(atlas,r,face),p[slot]||Buffer.alloc(9216))
  const protect=all.filter(i=>p.safe[i*4+3])
  // 六人批（新流程）的五官保护区只有一类，都记在 iris
  for(const k of p.batch>=2?['iris']:['iris','far','nose','lip']){
   assert(ref.hits[k].length)
   for(const i of ref.hits[k])assert(protect.includes(i))
  }
  for(const skin of skins){
   const naked=rgba(render(v,{...base(face),skin,mode:'head'}))
   for(const hair of [-1,...ids])for(const dress of ids)for(const jewel of [-1,5]){
    const opt={face,hair,dress,jewel,skin}
    if(v==='bust'){
     report.sets++
     if([hair,dress,jewel].some(k=>k>=0&&pack[v][k].batch!==p.batch))report.crossBatchSets++
    }
    assert.deepEqual(rgba(render(v,{...opt,mode:'head'})),naked)
    for(const [pose,bones] of Object.entries(poses)){
     if(v==='bust'&&bones.stride)continue
     const trace=[]
     const result=rgba(render(v,{...opt,pose},(j,k)=>trace[j]=k))
     const shift=bones.head[0]+48*bones.head[1]
     for(const i of protect){
      assert.equal(trace[i+shift],'visage')
      assert.equal(result[i+shift],naked[i])
      report.samples++
     }
     const near=j=>[j,j-1,j+1,j-48,j+48].some(i=>trace[i]==='visage'||trace[i]==='fill')
     // 带六人批部件的组合按图层量（头发盖住也算接上）：脖子或领口挨着头，不留空格
     const fresh=[face,hair,dress].some(k=>k>=0&&pack[v][k].batch>=2)
     const d=pack[v][dress],skull=j=>p.visage[4*(j-shift)+3]||p.fill[4*(j-shift)+3]
     const touch=j=>{for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)if(j%48+a>=0&&j%48+a<48&&skull(j+a+48*b))return true;return false}
     assert(fresh?all.some(j=>(d.peg[j*4+3]||d.cloth[j*4+3])&&touch(j)):all.some(j=>d.peg[j*4+3]&&near(j)),'neck '+JSON.stringify({v,pose,...opt}))
     assert(trace.includes('cloth'))
     if(v==='bust'&&skin===skins[0]){
      assert.equal(components(i=>result[i]!==0).length,1,'detached pixel '+JSON.stringify({...opt,pose}))
      report.connectedPortraits++
     }
     assert.equal(trace.includes('jewel'),jewel>=0)
     if(v==='doll')assert(!all.some(i=>trace[i]&&(i<48||i>=47*48||i%48===0||i%48===47)),'clipped '+JSON.stringify({pose,...opt}))
     report.frames++
    }
   }
  }
 }
}
// 十二张脸 × 六种肤色 × 十三种发型（含无发）× 十二套衣装 × 戴不戴耳环
assert.equal(report.sets,cast.length*skins.length*(cast.length+1)*cast.length*2)
assert.equal(report.frames,report.sets*8)
fs.writeFileSync(out+'/checks.json',JSON.stringify(report,null,2))
console.log(report.sets,report.crossBatchSets,report.frames,report.samples)
