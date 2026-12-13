const P=require('../../paths.cjs')
const fs=require('node:fs')
const {PNG}=require('pngjs')
const {out,makeNative,makeRig}=require('./bake.cjs')
const art=JSON.parse(fs.readFileSync(out+'/library.json'))
const base=makeNative(),rig=makeRig(art,base)
const jobs=require('./looks.cjs')
const order=[['idle',0],['walk',2],['attack',2],['attack',4],['hurt',2],['down',3],['cheer',3]]
const w=144*8
const sheet=new PNG({width:w,height:144*6})
sheet.data.fill(Buffer.from('342f4aff','hex'))
const looks=[]
for(const [f,kind] of jobs.entries()){
 const l=rig.identity({kind,id:f+1},0)
 l.hat=['none','pin','cap'][f%3];l.cape=['none','moon','court'][f%3]
 looks.push(l)
 const poses=[rig.portrait(l,true),...order.map(([c,i])=>rig.render(l,c,i).pixels)]
 poses.forEach((p,col)=>{
  for(let j=0;j<2304;j++)if(p[4*j+3])for(let a=0;a<3;a++)for(let b=0;b<3;b++)
   sheet.data.set(p.subarray(4*j,4*j+4),4*((f*144+3*(j/48|0)+a)*w+144*col+3*(j%48)+b))
 })
}
fs.writeFileSync(out+'/proof.png',PNG.sync.write(sheet))
module.exports={rig,base,art,jobs}
if(require.main===module)require('./loops.cjs')(out,rig,looks,art.clips)
