// 路径都从这里取，脚本里不写 ../../web/ 这类相对路径，也不靠当前目录。
//   repo     美术仓库根
//   court    court48 流程根
//   out()    输出目录 court48/out/…
//   masters  母图来源（环境变量 COURT48_MASTERS，见 masters.cjs），没设是 null
//   dist()   成品包 court48/dist/…（发给游戏的图、运行脚本和数据，带清单；游戏按提交号来取）
// 美术不读写游戏仓库：要游戏的东西（层主名单）由游戏导出一份提交到这里（party/leaders.json）。
const path=require('node:path')
const court=__dirname
const repo=path.dirname(court)
const masters=process.env.COURT48_MASTERS?path.resolve(process.env.COURT48_MASTERS):null
const out=(...p)=>path.join(court,'out',...p)
const dist=(...p)=>path.join(court,'dist',...p)

module.exports={repo,court,out,masters,dist}
