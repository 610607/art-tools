// 头像图集：单张的（portraits/bake.cjs）加用部件拼的守方人形（out/court/all 的胸像），并成一张图和一份表。
//   node portraits/atlas.cjs            出 out/portraits/portraits.png、portraits.json，和 dist/ 里的核对
//   node portraits/atlas.cjs --publish  写进成品包 dist/portraits.png、dist/portraits.json
// 表里 key 是“谁.形态”（tower 的 id；形态 base 是原样，其余是 tower 里最终形态的 id）。图都朝右，守方由游戏镜像。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {PNG}=require('pngjs')
const P=require('../paths.cjs')
const config=require('./portraits.json')
const out=P.out('portraits'),COLS=8
fs.mkdirSync(out,{recursive:true})
const read=f=>PNG.sync.read(fs.readFileSync(f))
// 部件拼的近眼就是取样坐标（28, 22）
const list=[...config.parts.map(p=>({...p,eye:[28,22],how:'parts',file:path.join(P.out('court/all'),p.from+'-bust.png')})),
  ...config.singles.map(p=>({...p,how:'single',file:path.join(out,p.key+'.png')}))]
assert.equal(new Set(list.map(p=>p.key)).size,list.length,'key 重了')
const sheet=new PNG({width:COLS*48,height:Math.ceil(list.length/COLS)*48})
const tiles={}
list.forEach((p,n)=>{
  const img=read(p.file)
  assert(img.width===48&&img.height===48,p.key)
  PNG.bitblt(img,sheet,0,0,48,48,n%COLS*48,Math.floor(n/COLS)*48)
  tiles[p.key]={at:n,name:p.name,side:p.side,how:p.how,eye:p.eye}
})
const data={size:48,cols:COLS,facing:'right',note:'key 是“谁.形态”。图都朝右；守方由游戏左右镜像成朝左。',tiles}
const png=PNG.sync.write(sheet),json=JSON.stringify(data,null,1)+'\n'
fs.writeFileSync(path.join(out,'portraits.png'),png)
fs.writeFileSync(path.join(out,'portraits.json'),json)
if(process.argv.includes('--publish')){
  fs.writeFileSync(P.dist('portraits.png'),png)
  fs.writeFileSync(P.dist('portraits.json'),json)
}else{
  assert.deepEqual(read(P.dist('portraits.png')).data,sheet.data,'dist/portraits.png 不是最新的，跑 node run.cjs --publish')
  assert.equal(fs.readFileSync(P.dist('portraits.json'),'utf8').replace(/\r\n/g,'\n'),json,'dist/portraits.json 不是最新的')
}
console.log(`头像图集 ${list.length} 张（部件拼 ${config.parts.length}，单张 ${config.singles.length}）`)
