// 路径都从这里取，脚本里不写 ../../web/ 这类相对路径，也不靠当前目录。
//   repo     美术仓库根
//   court    court48 流程根
//   out()    输出目录 court48/out/…
//   masters  母图来源（环境变量 COURT48_MASTERS，见 masters.cjs），没设是 null
//   tower()  游戏仓库根（环境变量 TOWER_ROOT；没设时按老接法找：美术仓库签在游戏仓库的 art-draft/ 下）
//   web()    游戏仓库的 web/…
// 用到游戏仓库时才去找它，找不到就报错说清楚怎么设。
const fs=require('node:fs'),path=require('node:path')
const court=__dirname
const repo=path.dirname(court)
const masters=process.env.COURT48_MASTERS?path.resolve(process.env.COURT48_MASTERS):null
const out=(...p)=>path.join(court,'out',...p)

let towerRoot
function findTower(){
  if(towerRoot)return towerRoot
  const env=process.env.TOWER_ROOT
  const dir=env?path.resolve(env):path.dirname(repo)
  if(!fs.existsSync(path.join(dir,'web/build.py'))||!fs.existsSync(path.join(dir,'content/tower.json'))){
    console.error(env
      ?`TOWER_ROOT 指的不是 tower 仓库（找不到 web/build.py 或 content/tower.json）：${dir}`
      :`找不到 tower 仓库。把环境变量 TOWER_ROOT 设成 610607/dungeon-tower 签出的目录（现在按默认找的是 ${dir}）。`)
    process.exit(1)
  }
  return towerRoot=dir
}
const tower=(...p)=>path.join(findTower(),...p)
const web=(...p)=>tower('web',...p)

module.exports={repo,court,out,masters,tower,web}
