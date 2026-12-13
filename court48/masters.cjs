// 母图不进仓库（#635、#642）。npm 脚本都经这里：
//   node masters.cjs <脚本名>   跑 `npm run <脚本名>:run`。母图不齐时只跳过要母图的步骤（layers.cjs step），
//                               用 layers/ 里提交的图层接着跑后面的，最后列出跳过了哪几步。
//   node masters.cjs            只检查、还原母图。
//   node masters.cjs export <目录>   把母图按原路径拷出去，准备传 Drive。
// 母图缺了而环境变量 COURT48_MASTERS 指向 Drive /game/art/library/masters 在本机的那份，先还原再跑。
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {spawnSync}=require('node:child_process')
const P=require('./paths.cjs')
const root=P.repo
const list=fs.readFileSync(path.join(__dirname,'masters.sha256'),'utf8').trim().split('\n')
  .map(line=>line.trim().match(/^([0-9a-f]{64})\s+\*?(.+)$/)).map(m=>({sha:m[1],file:m[2]}))
const missing=()=>list.filter(m=>!fs.existsSync(path.join(root,m.file)))
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')

// COURT48_MASTERS 指到 Drive /game/art/library/masters 在本机的那份（里面是 court48/…，和仓库里的路径一样）。
// 也认直接指到 court48/ 那一层，或旧的 masters.tar。
function source(env){
  if(fs.existsSync(env)&&fs.statSync(env).isDirectory()){
    for(const base of [env,path.dirname(env)])
      if(list.every(m=>fs.existsSync(path.join(base,m.file))))return {dir:base}
    return {tar:path.join(env,'masters.tar')}
  }
  return {tar:env}
}
function restore(){
  const env=P.masters
  if(!env)return false
  const from=source(env)
  if(from.dir){
    console.log(`从 ${from.dir} 还原母图`)
    for(const m of list){
      const to=path.join(root,m.file)
      fs.mkdirSync(path.dirname(to),{recursive:true})
      fs.copyFileSync(path.join(from.dir,m.file),to)
    }
  }else{
    if(!fs.existsSync(from.tar)){console.error(`COURT48_MASTERS 指的地方母图不齐，也没有 masters.tar：${env}`);process.exit(1)}
    console.log(`从 ${from.tar} 还原母图`)
    const r=spawnSync('tar',['xf',from.tar,'-C',root],{stdio:'inherit'})
    if(r.status!==0){console.error('tar 解包失败');process.exit(1)}
  }
  const bad=list.filter(m=>!fs.existsSync(path.join(root,m.file))||hash(path.join(root,m.file))!==m.sha)
  if(bad.length){console.error('还原后校验不对：\n  '+bad.map(m=>m.file).join('\n  '));process.exit(1)}
  return true
}

// node masters.cjs export <目录>：把清单里的母图按原路径拷到 <目录>/court48/…，核对校验值。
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

const script=process.argv[2]
const lack=missing()
const noMasters=lack.length&&!restore()
if(!script){
  console.log(noMasters?`没有母图（缺 ${lack.length}/${list.length} 张）。`:`母图齐了（${list.length} 张）。`)
  process.exit(0)
}
// 没母图时照样跑：要母图的步骤（package.json 里经 layers.cjs step 的）各自跳过，用 layers/ 里提交的图层，
// 其余步骤照常跑。跳过了哪几步最后列出来。
// 套着跑的（npm run 里又 npm run）记进外层的那份，由最外层列出来
const outer=!!process.env.COURT48_SKIPPED
const skipped=noMasters&&(process.env.COURT48_SKIPPED||path.join(require('node:os').tmpdir(),`court48-skipped-${process.pid}.txt`))
if(skipped&&!outer)fs.writeFileSync(skipped,'')
const env=skipped?{...process.env,COURT48_SKIPPED:skipped}:process.env
const npm=process.env.npm_execpath
const r=npm?spawnSync(process.execPath,[npm,'run',script+':run'],{stdio:'inherit',env})
  :spawnSync('npm',['run',script+':run'],{stdio:'inherit',env,shell:process.platform==='win32'})
if(skipped&&!outer){
  const steps=[...new Set(fs.readFileSync(skipped,'utf8').split('\n').filter(Boolean))]
  fs.rmSync(skipped)
  console.log(`\n没有母图（缺 ${lack.length}/${list.length} 张）：${script} 跳过了 ${steps.length} 步要母图的，用 layers/ 里的图层：`)
  for(const s of steps)console.log('  '+s)
  console.log('要重出这几步：把 COURT48_MASTERS 设成 Google Drive /game/art/library/masters 在本机的那份再跑。')
}
process.exit(r.status??1)
