// 校验值清单（*.sha256，一行“sha256  路径”）的读和核对，两条线共用。
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const sha=buf=>crypto.createHash('sha256').update(buf).digest('hex')
const shaFile=file=>sha(fs.readFileSync(file))
// 读清单：[{sha, file}]，file 原样（相对谁由调用的人定）
const list=file=>fs.readFileSync(file,'utf8').trim().split(/\r?\n/).filter(Boolean)
  .map(line=>line.trim().match(/^([0-9a-f]{64})\s+\*?(.+)$/)).map(m=>({sha:m[1],file:m[2]}))
// 核对清单里每个文件（相对 base，默认清单所在目录），不对就抛错，错误里带文件名
function verify(file,base=path.dirname(file)){
  for(const m of list(file)){
    const got=shaFile(path.join(base,m.file))
    if(got!==m.sha)throw new Error(`${m.file} 和 ${path.basename(file)} 里的校验值不一致`)
  }
}
module.exports={sha,shaFile,list,verify}
