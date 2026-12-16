// 一条命令跑美术流程：按步骤表走，输入没变的步骤跳过。
//
//   node run.cjs                  从头跑全部步骤（没变的跳过）
//   node run.cjs <目标>           只跑这个目标要的步骤，目标见下面 TARGETS（旧的 npm run 名字都在）
//   node run.cjs --from <步骤>    从这一步起往后都重跑（含这一步），前面的照常按有没有变决定
//   node run.cjs --force          全部重跑，不看记录
//   node run.cjs --publish        出成品包：要发布的步骤带上 --publish / --write，最后重写 dist/ 的清单
//   node run.cjs --list           列出步骤和目标
//
// 母图：先经 masters.cjs 还原（环境变量 TOWER_MASTERS）。没母图时要母图的步骤（下表 masters: true）
// 经 layers.cjs step 用 layers/ 里提交的图层，最后列出跳过了哪几步。
// 跳过：每一步跑的时候经 run-trace.cjs 记下读写了仓库里哪些文件，存在 out/run-state.json。
// 下次读的文件、写出的文件、命令、有没有母图都没变，就跳过。起了浏览器的步骤看不全它读什么，每次都跑。
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process')
const P=require('./paths.cjs')

// 步骤表。顺序就是跑的顺序，后面的步骤只读前面步骤的输出。
//   id       步骤名        run   脚本和参数（从 tower/ 跑）
//   masters  要母图（经 layers.cjs step）          publish  --publish 时追加的参数
const STEPS=[
  // 守方：层主、部下、小怪、道具图标
  {id:'prompt',run:'defenders/prompt.cjs check',masters:true},
  {id:'build',run:'defenders/build.cjs',masters:true},
  {id:'volume',run:'defenders/faces/volume.cjs',masters:true},
  {id:'gallery',run:'defenders/gallery.cjs'},
  {id:'qa-assets',run:'defenders/qa.cjs --assets'},
  {id:'qa',run:'defenders/qa.cjs'},
  {id:'party-bake',run:'defenders/party/bake.cjs',masters:true,publish:'--publish'},
  {id:'party-studio',run:'defenders/party/studio.cjs'},
  {id:'party-export',run:'defenders/party/export.cjs'},
  {id:'faces-bake',run:'defenders/faces/bake.cjs',masters:true},
  {id:'faces-review',run:'defenders/faces/review.cjs'},
  {id:'faces-selected',run:'defenders/faces/selected.cjs',publish:'--publish'},
  {id:'treasury',run:'defenders/treasury/bake.cjs',masters:true,publish:'--publish'},
  {id:'court',run:'defenders/party/court.cjs',masters:true,publish:'--publish'},
  // 冒险者：双人批（studio）、四人批（expedition）、六人批（sextet），合并换装（company）
  {id:'studio-candidates',run:'adventurers/duo/candidates.cjs',masters:true},
  {id:'studio-test',run:'adventurers/duo/test.cjs',masters:true},
  {id:'studio-check',run:'adventurers/duo/check.cjs',masters:true},
  {id:'studio-page',run:'adventurers/duo/page.cjs',masters:true},
  {id:'studio-browser',run:'adventurers/duo/browser.cjs',masters:true},
  {id:'expedition-sample',run:'adventurers/quartet/sample.cjs',masters:true},
  {id:'expedition-test',run:'adventurers/quartet/test.cjs',masters:true},
  {id:'expedition-sheet',run:'adventurers/quartet/sheet.cjs',masters:true},
  {id:'expedition-page',run:'adventurers/quartet/page.cjs',masters:true},
  {id:'expedition-browser',run:'adventurers/quartet/browser.cjs',masters:true},
  {id:'company-sample',run:'adventurers/quartet/sample.cjs --company',masters:true},
  {id:'company-layers',run:'adventurers/quartet/test.cjs --company',masters:true},
  // 冒险者六人批（骑士、牧师、弓手、商人、贵族、赏金猎人）：取样和分层照守方人形那套
  {id:'sextet-sample',run:'adventurers/sextet/sample.cjs',masters:true},
  {id:'sextet-layers',run:'adventurers/sextet/layers.cjs',masters:true},
  {id:'company-test',run:'adventurers/dress/test.cjs'},
  {id:'company-page',run:'adventurers/dress/page.cjs'},
  {id:'company-browser',run:'adventurers/dress/browser.cjs'},
  // 守方人形进纸娃娃（第一批：骷髅兵、死神、巫妖、幻术师、魅魔）：取样、图层、带守方的全目录
  {id:'court-sample',run:'defenders/dolls/sample.cjs',masters:true},
  {id:'court-layers',run:'defenders/dolls/layers.cjs',masters:true},
  {id:'court-catalog',run:'defenders/dolls/catalog.cjs'},
  // 头像（胸像 48×48）：单张的取样，和部件拼的守方人形并成图集，按规格检查
  {id:'portraits',run:'portraits/bake.cjs',masters:true},
  {id:'portraits-atlas',run:'portraits/atlas.cjs',publish:'--publish'},
  {id:'portraits-test',run:'portraits/test.cjs'},
  // 非人形守方整只出图（鼠王）
  {id:'beasts',run:'defenders/beasts/bake.cjs',masters:true,publish:'--publish'},
  {id:'beasts-test',run:'defenders/beasts/test.cjs'},
  // 战斗小人：动作、烘焙、复核、发布
  {id:'motion',run:'battle/bake.cjs --motion',masters:true},
  {id:'battle-bake',run:'battle/bake.cjs'},
  {id:'battle-proof',run:'battle/proof.cjs'},
  {id:'battle-test',run:'battle/test.cjs'},
  {id:'battle-publish',run:'battle/publish.cjs',publish:'--write'},
  // 守方人形的组合检查（和冒险者互换头、发型、衣装、手持）、动作质检、对比图
  {id:'court-test',run:'defenders/dolls/test.cjs'},
  {id:'court-board',run:'defenders/dolls/board.cjs'},
  // 纸娃娃渲染器的检查
  {id:'party-test',run:'defenders/party/test.cjs'},
  {id:'party-test-court',run:'defenders/party/test-court.cjs'},
  {id:'party-test-fit',run:'defenders/party/test-fit.cjs'},
  {id:'party-test-web',run:'defenders/party/test-web.cjs'},
  // 成品包 dist/ 和清单对得上（--publish 时重写清单）
  {id:'release',run:'battle/release.cjs',publish:'--write'},
]

// 目标：旧的 npm run 名字照旧能用，各自跑哪几步（按上表顺序）。
const T={}
T.verify=['prompt']
T.build=['prompt','build','volume','gallery']
T.test=[...T.build,'qa-assets']
T['test:gallery']=['qa']
T.party=[...T.build,'party-bake','party-studio','party-export','faces-bake','faces-review']
T['verify:game']=[...T.party,'qa-assets','faces-selected','treasury','court']
T['test:party']=['party-test','party-test-court','party-test-fit','party-test-web']
T['workshop:studio']=['studio-candidates','studio-test','studio-check','studio-page']
T['test:studio']=[...T['workshop:studio'],'studio-browser']
T['workshop:expedition']=['expedition-sample','expedition-test','expedition-sheet','expedition-page']
T['test:expedition']=[...T['workshop:expedition'],'expedition-browser']
T['workshop:company']=[...T['workshop:studio'],...T['workshop:expedition'],'company-sample','company-layers','sextet-sample','sextet-layers','company-test','company-page']
T['test:company']=[...T['workshop:company'],'company-browser']
T['workshop:court']=['court-sample','court-layers','court-catalog']
T.beasts=['beasts','beasts-test']
T.portraits=[...T['workshop:company'],...T['workshop:court'],'portraits','portraits-atlas','portraits-test']
T['battle:build']=['motion','battle-bake','battle-proof']
T['workshop:battle']=[...T['workshop:company'],...T['workshop:court'],...T['battle:build']]
T['test:battle']=[...T['workshop:battle'],'battle-test','battle-publish']
T['test:court']=[...T['workshop:battle'],'court-test','court-board']
T['publish:battle']=[...T['test:battle'],'release']
T.all=STEPS.map(s=>s.id)
const TARGETS=T

// ---- 参数 ----
const argv=process.argv.slice(2)
const flag=name=>{const i=argv.indexOf(name);if(i<0)return false;argv.splice(i,1);return true}
const opt=name=>{const i=argv.indexOf(name);if(i<0)return null;const v=argv[i+1];argv.splice(i,2);return v}
const force=flag('--force'),publish=flag('--publish'),list=flag('--list')
const from=opt('--from')
const target=argv[0]||'all'
if(list){
  for(const s of STEPS)console.log(`${s.id.padEnd(20)}${s.masters?'母图 ':'     '}${s.run}${s.publish?`  （发布时 ${s.publish}）`:''}`)
  console.log('\n目标：'+Object.keys(TARGETS).join('、'))
  process.exit(0)
}
if(!TARGETS[target]){console.error(`没有目标 ${target}。node run.cjs --list 看有哪些。`);process.exit(1)}
if(from&&!STEPS.some(s=>s.id===from)){console.error(`没有步骤 ${from}。node run.cjs --list 看有哪些。`);process.exit(1)}
// --publish 出成品包：带上目标里要发布的步骤，最后一定核对并重写清单
const want=new Set(TARGETS[target])
if(publish)want.add('release')
const steps=STEPS.filter(s=>want.has(s.id))

// ---- 母图 ----
const r0=spawnSync(process.execPath,[path.join(P.court,'masters.cjs')],{stdio:'inherit',cwd:P.court})
if(r0.status!==0)process.exit(r0.status??1)
const masterList=fs.readFileSync(path.join(P.court,'masters.sha256'),'utf8').trim().split('\n').map(l=>l.trim().split(/\s+\*?/)[1])
const haveMasters=masterList.every(f=>fs.existsSync(path.join(P.repo,f)))

// ---- 记录 ----
const STATE=P.out('run-state.json')
const state=fs.existsSync(STATE)?JSON.parse(fs.readFileSync(STATE,'utf8')):{}
const saveState=()=>{fs.mkdirSync(path.dirname(STATE),{recursive:true});fs.writeFileSync(STATE,JSON.stringify(state,null,1)+'\n')}
const {sha}=require('./lib/sums.cjs')
const lock=fs.existsSync(path.join(P.court,'package-lock.json'))?sha(fs.readFileSync(path.join(P.court,'package-lock.json'))):''
// 一个文件现在的指纹：内容的 sha256；目录是排好序的文件名；没有是 '-'
function print(file,dir){
  try{
    const st=fs.statSync(file)
    if(st.isDirectory())return 'd:'+sha(fs.readdirSync(file).sort().join('\n'))
    return dir?'-':sha(fs.readFileSync(file))
  }catch{return '-'}
}
const inRepo=f=>f.startsWith(P.repo+path.sep)&&!f.includes(path.sep+'node_modules'+path.sep)
const rel=f=>path.relative(P.repo,f)
const keyOf=(s,args)=>sha(JSON.stringify([args,haveMasters,lock,process.version]))
function fresh(s,args){
  const rec=state[s.id]
  if(!rec||rec.key!==keyOf(s,args)||rec.always)return false
  for(const [f,h] of Object.entries(rec.reads))if(print(path.join(P.repo,f),h.startsWith('d:'))!==h)return false
  for(const [f,h] of Object.entries(rec.writes))if(print(path.join(P.repo,f))!==h)return false
  return true
}

// ---- 跑 ----
const skipped=path.join(os.tmpdir(),`tower-skipped-${process.pid}.txt`)
fs.writeFileSync(skipped,'')
const preload=path.join(P.court,'run-trace.cjs')
const started=Date.now()
let ran=0,reused=0,reached=!from
const times=[]
for(const s of steps){
  if(s.id===from)reached=true
  const args=[...s.run.split(' '),...(publish&&s.publish?[s.publish]:[])]
  if(!force&&!(from&&reached)&&fresh(s,args)){reused++;console.log(`= ${s.id}（没变，跳过）`);continue}
  console.log(`> ${s.id}：node ${args.join(' ')}`)
  const log=path.join(os.tmpdir(),`tower-trace-${process.pid}-${s.id}.log`)
  fs.writeFileSync(log,'')
  const env={...process.env,TOWER_SKIPPED:skipped,TOWER_TRACE:log,
    NODE_OPTIONS:[process.env.NODE_OPTIONS,`--require=${JSON.stringify(preload).slice(1,-1)}`].filter(Boolean).join(' ')}
  const cmd=s.masters?[path.join(P.court,'layers.cjs'),'step',...args]:[path.join(P.court,args[0]),...args.slice(1)]
  const t=Date.now()
  const r=spawnSync(process.execPath,cmd,{stdio:'inherit',cwd:P.court,env})
  ran++
  const lines=fs.readFileSync(log,'utf8').split('\n').filter(Boolean).map(l=>l.split('\t'))
  fs.rmSync(log)
  if(r.status!==0){
    delete state[s.id];saveState()
    console.error(`\n${s.id} 没过（${((Date.now()-t)/1000).toFixed(1)} 秒）。修好后 node run.cjs ${target==='all'?'':target+' '}--from ${s.id}`)
    process.exit(r.status??1)
  }
  // 记下读写：写过的文件不算输入；起了浏览器等外部程序、或用了 playwright 的，看不全，下次照跑
  const writes=new Set(lines.filter(([op,f])=>op==='w'&&inRepo(f)).map(([,f])=>f))
  const reads=new Map()
  let always=lines.some(([op])=>op==='x')||lines.some(([,f])=>/node_modules[\\/](playwright|playwright-core)[\\/]/.test(f||''))
  for(const [op,f] of lines)if((op==='r'||op==='d')&&inRepo(f)&&!writes.has(f)&&f!==STATE)reads.set(rel(f),op==='d')
  state[s.id]={key:keyOf(s,args),always,
    reads:Object.fromEntries([...reads].sort().map(([f,d])=>[f,print(path.join(P.repo,f),d)])),
    writes:Object.fromEntries([...writes].sort().map(f=>[rel(f),print(f)]))}
  saveState()
  times.push([s.id,(Date.now()-t)/1000])
}
if(process.env.TOWER_TIMES)for(const [id,sec] of times.sort((a,b)=>b[1]-a[1]))console.log(`${sec.toFixed(1).padStart(6)} 秒  ${id}`)
const skip=[...new Set(fs.readFileSync(skipped,'utf8').split('\n').filter(Boolean))]
fs.rmSync(skipped)
console.log(`\n${target}：跑了 ${ran} 步，没变跳过 ${reused} 步，用时 ${((Date.now()-started)/1000).toFixed(1)} 秒。`)
if(skip.length){
  console.log(`没有母图，${skip.length} 步要母图的没跑，用 layers/ 里的图层：`)
  for(const k of skip)console.log('  '+k)
  console.log('要重出这几步：把 TOWER_MASTERS 设成 Google Drive /game/art/library/masters 在本机的那份再跑。')
}
