// 成品包 dist/：发给游戏的图、运行脚本和数据，带清单 dist/manifest.sha256（路径相对 dist/）。
// dist/ 的目录和 tower 的 web/ 一样，tower 按提交号取：拷进它的 web/，核对清单（tower 的 playtest/art.js）。
//   node aurora/battle/release.cjs --write   把运行脚本和数据拷进 dist/，重写清单
//   node aurora/battle/release.cjs           核对：拷贝和源一致、包里的文件和清单一致（自动检查跑这个）
// 图由出图脚本直接写进 dist/（publish.cjs、party/bake.cjs、party/court.cjs、treasury/bake.cjs、beasts/bake.cjs、portraits/atlas.cjs 的 --write / --publish）；
// scenes.png、scenes.json 由 ../barista/cards.py --publish 写。
// 只用 Node 自带模块，不用 npm ci，也不要母图。
const fs=require('node:fs'),path=require('node:path')
const P=require('../paths.cjs')
const MANIFEST='manifest.sha256'
// 游戏运行要的脚本和数据：美术仓库里的源 → dist/ 下的位置
const RUNTIME=[
  ...['motion/standard.js','motion/skeleton.js','motion/rig.js',
    'battle/adapter.js','battle/portraits.js','battle/link.js',
    'battle/stage.js','battle/stage.css',
    'adventurers/duo/assemble.cjs','adventurers/dress/dresser.js',
    'defenders/party/people.json','defenders/treasury/layout.json','defenders/treasury/talents.json',
  ].map(src=>({src,copy:'company48/'+path.basename(src)})),
  {src:'defenders/party/party48.js',copy:'party48.js'},
  {src:'defenders/party/party-layer.js',copy:'party-layer.js'},
  {src:'defenders/party/leaders.json',copy:'leaders.json'},
]
// 出图脚本写的图和数据
const ARTIFACTS=[
  'company48/catalog.json','company48/bust-parts.png','company48/library.json.gz',
  'party48.png','wardrobe48.png','faces48.png','treasury.png','hall.png','battle.png',
  'beasts.png','beasts.json','portraits.png','portraits.json',
  'scenes.png','scenes.json',
]
const TEXT=/\.(js|cjs|css|json)$/
// 文本按 LF 算，Windows 上签出成 CRLF 也一样
const load=file=>{
  const data=fs.readFileSync(file)
  return TEXT.test(file)?Buffer.from(data.toString('utf8').replace(/\r\n/g,'\n')):data
}
const sha=file=>require('../lib/sums.cjs').sha(load(file))
const files=()=>[...ARTIFACTS,...RUNTIME.map(r=>r.copy)].sort()
const src=r=>path.join(P.court,r.src)

if(process.argv.includes('--write')){
  for(const r of RUNTIME){
    fs.mkdirSync(path.dirname(P.dist(r.copy)),{recursive:true})
    fs.writeFileSync(P.dist(r.copy),load(src(r)))
  }
  fs.writeFileSync(P.dist(MANIFEST),files().map(f=>`${sha(P.dist(f))}  ${f}\n`).join(''))
  console.log(`已拷 ${RUNTIME.length} 个运行文件，清单记了 ${files().length} 个文件：dist/${MANIFEST}`)
  process.exit(0)
}

const problems=[]
const listed=new Map(fs.readFileSync(P.dist(MANIFEST),'utf8').trim().split('\n')
  .map(line=>line.match(/^([0-9a-f]{64})  (.+)$/)).map(m=>[m[2],m[1]]))
for(const f of files()){
  if(!fs.existsSync(P.dist(f))){problems.push(`缺 dist/${f}`);continue}
  if(!listed.has(f))problems.push(`清单里没有 ${f}`)
  else if(listed.get(f)!==sha(P.dist(f)))problems.push(`dist/${f} 和清单不一致`)
}
for(const f of listed.keys())if(!files().includes(f))problems.push(`清单里多了 ${f}`)
const extra=fs.readdirSync(P.dist(),{recursive:true}).map(f=>f.split(path.sep).join('/'))
  .filter(f=>fs.statSync(P.dist(f)).isFile()&&f!==MANIFEST&&!files().includes(f))
for(const f of extra)problems.push(`dist/ 里多了 ${f}`)
for(const r of RUNTIME)
  if(fs.existsSync(P.dist(r.copy))&&sha(src(r))!==sha(P.dist(r.copy)))problems.push(`${r.src} 改了还没进 dist/${r.copy}`)
if(problems.length){
  console.error('成品包对不上：\n  '+problems.join('\n  '))
  console.error('有意改的：在 tower 跑 npm run release（拷运行文件、重写清单）后一起提交。')
  process.exit(1)
}
console.log(`成品包核对通过：${files().length} 个文件。`)
