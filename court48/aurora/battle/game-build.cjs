// 用 tower 的 web/build.py 打一份试看页（--company：读美术源和 out/company，写 out/company/battle/game.html）。
// build.py 认的美术目录是 tower 仓库里的 art-draft/court48，所以美术仓库得签在那里（或链接过去）。
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process')
const P=require('../../paths.cjs')
const linked=P.tower('art-draft/court48')
if(!fs.existsSync(linked)||fs.realpathSync(linked)!==fs.realpathSync(P.court)){
  console.error(`tower 的 build.py --company 只读 ${linked}，那里不是这份美术仓库。`)
  console.error(`把美术仓库签到 tower 的 art-draft/ 下，或者 ln -s ${P.repo} ${path.dirname(linked)}`)
  process.exit(1)
}
const r=spawnSync('python3',[P.web('build.py'),'--company'],{stdio:'inherit'})
process.exit(r.status??1)
