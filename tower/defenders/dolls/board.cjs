// 对比图：冒险者和守方人形并排，头像加七个动作帧。写 out/court/compare.png（3 倍）和 compare-1x.png。
//   node defenders/dolls/board.cjs [输出目录]   给了目录就再拷一份过去
const fs=require('node:fs'),path=require('node:path')
const {PNG}=require('pngjs')
const P=require('../../paths.cjs')
const {rig,jobs}=require('../../battle/proof.cjs')
const order=[['idle',0],['walk',2],['attack',2],['attack',4],['hurt',2],['down',3],['cheer',3]]
const GEAR={skeleton:'novice',shade:'scythe',lich:'priest',doppel:'noble',succubus:'mage',manticore:'mage',hero_knight:'knight',bat:'novice'}
const looks=[...jobs.map((kind,f)=>rig.identity({kind,id:f+1},0)),...rig.defenders.map(id=>rig.defender(id,GEAR[id]))]
function sheet(scale){
  const W=48*scale,R=54*scale
  const png=new PNG({width:W*(order.length+1),height:R*looks.length})
  png.data.fill(Buffer.from('342f4aff','hex'))
  looks.forEach((l,row)=>{
    const cells=[rig.portrait(l,true),...order.map(([c,i])=>rig.render(l,c,i).pixels)]
    cells.forEach((p,col)=>{
      const n=p.length/4,top=R-scale*n/48
      for(let j=0;j<n;j++)if(p[4*j+3])for(let a=0;a<scale;a++)for(let b=0;b<scale;b++)
        png.data.set(p.subarray(4*j,4*j+4),4*((row*R+top+scale*(j/48|0)+a)*png.width+W*col+scale*(j%48)+b))
    })
  })
  return PNG.sync.write(png)
}
const out=P.out('court')
const files={'compare.png':sheet(3),'compare-1x.png':sheet(1)}
for(const [name,data] of Object.entries(files)){
  fs.writeFileSync(path.join(out,name),data)
  if(process.argv[2]){fs.mkdirSync(process.argv[2],{recursive:true});fs.writeFileSync(path.join(process.argv[2],name),data)}
}
console.log(`对比图：${path.join(out,'compare.png')}（${looks.length} 人，头像加 ${order.length} 帧）`)
