// 母图不进仓库（#635、#642）。
//   node masters.cjs            检查、还原母图（run.cjs 开跑前先调它）。
//   node masters.cjs export <目录>   把母图按原路径拷出去，准备传 Drive。
// 母图缺了而环境变量 TOWER_MASTERS 指向 Drive /game/art/library/masters 在本机的那份，先还原再跑。
const fs=require('node:fs'),path=require('node:path')
const sums=require('./lib/sums.cjs')
const {spawnSync}=require('node:child_process')
const P=require('./paths.cjs')
const root=P.repo
const list=sums.list(path.join(__dirname,'masters.sha256'))
const missing=()=>list.filter(m=>!fs.existsSync(path.join(root,m.file)))
const hash=sums.shaFile

// TOWER_MASTERS（旧名 COURT48_MASTERS 也认）指到 Drive /game/art/library/masters 在本机的那份（里面是 tower/…，和仓库里的路径一样）。
// 也认直接指到 tower/ 那一层、改名前的旧目录（court48/…，见 OLD），或 masters.tar。
// 改名前的目录（2026-12-13 第 6 步）：Drive 上还没换成新目录时照样能取。新路径前缀 → 旧路径前缀。
const OLD=[['tower/adventurers/duo','court48/aurora/studio'],['tower/adventurers/quartet','court48/aurora/expedition'],
  ['tower/adventurers/dress','court48/aurora/company'],['tower/battle','court48/aurora/battle'],['tower/adventurers','court48/aurora'],
  ['tower/motion','court48/fitting/motion'],['tower/defenders','court48'],['tower','court48']]
const old=file=>{for(const [a,b] of OLD)if(file.startsWith(a+'/'))return b+file.slice(a.length);return file}
// 在 base 下找一张母图：新路径，或改名前的旧路径
const find=(base,file)=>[file,old(file)].map(f=>path.join(base,f)).find(f=>fs.existsSync(f))
function source(env){
  if(fs.existsSync(env)&&fs.statSync(env).isDirectory()){
    for(const base of [env,path.dirname(env)])
      if(list.every(m=>find(base,m.file)))return {dir:base}
    return {tar:path.join(env,'masters.tar')}
  }
  return {tar:env}
}
function restore(){
  const env=P.masters
  if(!env)return false
  let from=source(env)
  if(from.tar){
    if(!fs.existsSync(from.tar)){console.error(`TOWER_MASTERS 指的地方母图不齐，也没有 masters.tar：${env}`);process.exit(1)}
    const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tower-masters-'))
    const r=spawnSync('tar',['xf',from.tar,'-C',tmp],{stdio:'inherit'})
    if(r.status!==0){console.error('tar 解包失败');process.exit(1)}
    console.log(`从 ${from.tar} 还原母图`)
    from={dir:tmp,tmp:true}
  }else console.log(`从 ${from.dir} 还原母图`)
  for(const m of list){
    const src=find(from.dir,m.file),to=path.join(root,m.file)
    if(!src){console.error(`母图不齐，缺 ${m.file}`);process.exit(1)}
    fs.mkdirSync(path.dirname(to),{recursive:true})
    fs.copyFileSync(src,to)
  }
  if(from.tmp)fs.rmSync(from.dir,{recursive:true,force:true})
  const bad=list.filter(m=>!fs.existsSync(path.join(root,m.file))||hash(path.join(root,m.file))!==m.sha)
  if(bad.length){console.error('还原后校验不对：\n  '+bad.map(m=>m.file).join('\n  '));process.exit(1)}
  return true
}

// node masters.cjs export <目录>：把清单里的母图按原路径拷到 <目录>/tower/…，核对校验值。
// <目录> 用 Drive /game/art/library/masters 在本机的那份，拷完它自己同步上去。
if(process.argv[2]==='export'){
  const out=process.argv[3]
  if(!out){console.error('用法：node masters.cjs export <目录>');process.exit(1)}
  const bad=list.filter(m=>!fs.existsSync(path.join(root,m.file))||hash(path.join(root,m.file))!==m.sha)
  if(bad.length){console.error('这几张和 masters.sha256 对不上，先更新清单：\n  '+bad.map(m=>m.file).join('\n  '));process.exit(1)}
  for(const m of list){
    const to=path.join(out,m.file)
    fs.mkdirSync(path.dirname(to),{recursive:true})
    fs.copyFileSync(path.join(root,m.file),to)
  }
  console.log(`已拷 ${list.length} 张到 ${out}`)
  process.exit(0)
}

if(process.argv[2]){console.error('跑流程用 node run.cjs（或 npm run <名字>），这里只管母图：node masters.cjs、node masters.cjs export <目录>。');process.exit(1)}
const lack=missing()
const noMasters=lack.length&&!restore()
console.log(noMasters?`没有母图（缺 ${lack.length}/${list.length} 张），要母图的步骤用 layers/ 里的图层。`:`母图齐了（${list.length} 张）。`)
