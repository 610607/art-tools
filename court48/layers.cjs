// 采样后的 48 格图层（#第 2 步）：要母图的步骤（切图、采样、压色）出的图，后面的组装、换装、动作、打包只读它们。
// 这些图提交在 layers/ 下（路径和 court48 里一样），清单 layers/manifest.sha256，哪一步出哪些图记在 layers/steps.json。
//
//   node layers.cjs step <脚本> [参数]   run.cjs 里要母图的步骤（masters: true）都经这里：
//                                       有母图就照常跑，跑完核对它出的图层和仓库里的一致；
//                                       没母图就不跑，把它的图层从 layers/ 拷回原处，记下跳过了哪一步。
//   node layers.cjs restore              把全部图层拷回原处（自动检查用）。
//   node layers.cjs save                 有意改了出图以后：把现在的图层拷进 layers/，重写清单。
//   node layers.cjs check                核对 layers/ 和清单对得上。
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {spawnSync}=require('node:child_process')
const P=require('./paths.cjs')
const dir=path.join(P.court,'layers')
const steps=JSON.parse(fs.readFileSync(path.join(dir,'steps.json'),'utf8'))
const MANIFEST=path.join(dir,'manifest.sha256')
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const all=()=>[...new Set(Object.values(steps).flat())].sort()
const at=file=>path.join(P.court,file)
const kept=file=>path.join(dir,file)

// 母图齐不齐：和 masters.cjs 用同一份清单
const masters=fs.readFileSync(path.join(P.court,'masters.sha256'),'utf8').trim().split('\n')
  .map(line=>line.trim().split(/\s+\*?/)[1])
const haveMasters=()=>masters.every(f=>fs.existsSync(path.join(P.repo,f)))

function listed(){
  if(!fs.existsSync(MANIFEST))return new Map()
  return new Map(fs.readFileSync(MANIFEST,'utf8').trim().split('\n').filter(Boolean)
    .map(line=>line.match(/^([0-9a-f]{64})  (.+)$/)).map(m=>[m[2],m[1]]))
}
function copy(files){
  for(const f of files){
    fs.mkdirSync(path.dirname(at(f)),{recursive:true})
    fs.copyFileSync(kept(f),at(f))
  }
}
function check(){
  const want=listed(),problems=[]
  for(const f of all()){
    if(!want.has(f))problems.push(`清单里没有 ${f}`)
    else if(!fs.existsSync(kept(f)))problems.push(`缺 layers/${f}`)
    else if(sha(kept(f))!==want.get(f))problems.push(`layers/${f} 和清单不一致`)
  }
  for(const f of want.keys())if(!all().includes(f))problems.push(`清单里多了 ${f}`)
  return problems
}
function fail(title,problems){
  console.error(title+'\n  '+problems.slice(0,20).join('\n  ')+(problems.length>20?`\n  ……共 ${problems.length} 处`:''))
  process.exit(1)
}

const [cmd,...rest]=process.argv.slice(2)
if(cmd==='step'){
  // 发布用的 --publish / --write 不改出的图层，按不带它们的步骤认
  const key=rest.filter(a=>a!=='--publish'&&a!=='--write').join(' ')
  const files=steps[key]||[]
  if(haveMasters()){
    const r=spawnSync(process.execPath,[path.join(P.court,rest[0]),...rest.slice(1)],{stdio:'inherit',cwd:P.court})
    if(r.status!==0)process.exit(r.status??1)
    const want=listed()
    const changed=files.filter(f=>!fs.existsSync(at(f))||sha(at(f))!==want.get(f))
    if(changed.length)fail(`${key} 出的图层和 layers/ 里的不一样（有意改的：node layers.cjs save 后一起提交）：`,changed)
  }else{
    const problems=check()
    if(problems.length)fail('layers/ 和清单对不上：',problems)
    copy(files)
    const line=`跳过 ${key}（要母图）${files.length?`，用 layers/ 里的 ${files.length} 张图层`:''}`
    console.log(line)
    if(process.env.COURT48_SKIPPED)fs.appendFileSync(process.env.COURT48_SKIPPED,key+'\n')
  }
}else if(cmd==='restore'){
  const problems=check()
  if(problems.length)fail('layers/ 和清单对不上：',problems)
  copy(all())
  console.log(`图层已拷回：${all().length} 个文件。`)
}else if(cmd==='save'){
  if(!haveMasters()){console.error('没有母图，图层是从 layers/ 拷出来的，不能存回去。');process.exit(1)}
  const missing=all().filter(f=>!fs.existsSync(at(f)))
  if(missing.length)fail('这些图层还没出，先跑 npm run verify:game 和 npm run workshop:battle：',missing)
  // 清掉不再列着的旧图层
  const keep=new Set([...all(),'steps.json','manifest.sha256'])
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)])
  for(const f of walk(dir))if(!keep.has(path.relative(dir,f).split(path.sep).join('/')))fs.rmSync(f)
  for(const f of all()){
    fs.mkdirSync(path.dirname(kept(f)),{recursive:true})
    fs.copyFileSync(at(f),kept(f))
  }
  fs.writeFileSync(MANIFEST,all().map(f=>`${sha(kept(f))}  ${f}\n`).join(''))
  console.log(`已存 ${all().length} 张图层到 layers/，清单重写了。`)
}else if(cmd==='check'){
  const problems=check()
  if(problems.length)fail('layers/ 和清单对不上：',problems)
  console.log(`图层核对通过：${all().length} 个文件。`)
}else{
  console.error('用法：node layers.cjs step <脚本> [参数] | restore | save | check')
  process.exit(1)
}
