// 整只出图的检查：成品包里的 beasts.png、beasts.json 和刚出的一致；每帧不透明度只有 0 和 255、
// 四边留一格、脚底在 ground 行、不超过色板数、只有一块（没有飘着的碎点）。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {PNG}=require('pngjs')
const P=require('../../paths.cjs')
const config=require('./beasts.json')
const out=P.out('beasts')
const meta=JSON.parse(fs.readFileSync(path.join(out,'beasts.json')))
const sheet=PNG.sync.read(fs.readFileSync(path.join(out,'beasts.png')))
assert.deepEqual(JSON.parse(fs.readFileSync(P.dist('beasts.json'))),meta,'dist/beasts.json 过期了：node run.cjs --publish')
assert(PNG.sync.read(fs.readFileSync(P.dist('beasts.png'))).data.equals(sheet.data),'dist/beasts.png 过期了：node run.cjs --publish')
const [W,H]=meta.cell
assert.deepEqual(meta.cell,config.cell)
assert.deepEqual(meta.beasts.map(b=>b.id),config.beasts.map(b=>b.id))
let frames=0
for(const beast of meta.beasts){
  const colors=new Set()
  beast.poses.forEach((pose,k)=>{
    const name=beast.id+' '+pose,on=[]
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const i=4*((beast.row*H+y)*sheet.width+k*W+x),a=sheet.data[i+3]
      assert(a===0||a===255,name+' 有半透明')
      if(!a)continue
      assert(x>0&&y>0&&x<W-1&&y<H-1,name+' 贴边')
      colors.add(sheet.data.readUInt32BE(i)>>>8)
      on.push(y*W+x)
    }
    assert(on.length>400,name+' 是空的')
    assert.equal(Math.max(...on.map(i=>i/W|0)),config.ground+1,name+' 脚底不在地面行')
    // 连成一块
    const todo=new Set(on),group=[on[0]];todo.delete(on[0])
    for(const i of group)for(const d of [-W,W,-1,1])if(todo.delete(i+d))group.push(i+d)
    assert.equal(todo.size,0,name+' 有飘着的碎块')
    const single=PNG.sync.read(fs.readFileSync(path.join(out,beast.id+'-'+pose+'.png')))
    for(let y=0;y<H;y++)assert(single.data.subarray(4*y*W,4*(y+1)*W).equals(sheet.data.subarray(4*((beast.row*H+y)*sheet.width+k*W),4*((beast.row*H+y)*sheet.width+(k+1)*W))),name+' 和单帧图不一致')
    frames++
  })
  assert(colors.size<=config.colors+1,`${beast.id} 用了 ${colors.size} 色`)
  assert.equal(beast.colors,colors.size)
}
console.log(`整只出图 ${meta.beasts.length} 只 ${frames} 帧，检查通过`)
