// run.cjs 跑每一步时经 NODE_OPTIONS 预载：记下这一步读了、写了仓库里哪些文件，下次输入没变就跳过。
// 起了不是 node 的子进程（浏览器、tar）就记一笔“看不全”，这一步以后每次都跑。
// 只记，不改行为。日志一行一条：r/w/d/x、绝对路径。
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),cp=require('node:child_process')
const LOG=process.env.COURT48_TRACE
if(LOG){
  // 攒在内存里，退出时一次写（每次读都写盘会慢好几倍）；同一条只记一次
  const append=fs.appendFileSync.bind(fs)
  const seen=new Set()
  const log=(op,p)=>{
    try{
      if(p instanceof URL)p=p.pathname
      if(typeof p!=='string')return
      seen.add(op+'\t'+path.resolve(p))
    }catch{}
  }
  process.on('exit',()=>{if(seen.size)append(LOG,[...seen].join('\n')+'\n')})
  const wrap=(obj,name,op,at=0)=>{
    const f=obj[name]
    if(typeof f!=='function')return
    obj[name]=function(...a){log(op,a[at]);return f.apply(this,a)}
  }
  for(const [n,op] of [['readFileSync','r'],['readFile','r'],['createReadStream','r'],['readdirSync','d'],['readdir','d'],
    ['writeFileSync','w'],['writeFile','w'],['appendFileSync','w'],['createWriteStream','w'],['rmSync','w'],['unlinkSync','w']])wrap(fs,n,op)
  for(const [n,op] of [['readFile','r'],['readdir','d'],['writeFile','w'],['appendFile','w'],['rm','w'],['unlink','w']])wrap(fs.promises,n,op)
  const copy=fs.copyFileSync
  fs.copyFileSync=function(a,b,...r){log('r',a);log('w',b);return copy.call(this,a,b,...r)}
  const rename=fs.renameSync
  fs.renameSync=function(a,b){log('w',a);log('w',b);return rename.call(this,a,b)}
  for(const ext of ['.js','.json','.cjs']){
    const load=Module._extensions[ext]
    if(load)Module._extensions[ext]=function(m,file){log('r',file);return load.call(this,m,file)}
  }
  // 子进程：node 自己会带着这个预载接着记；别的程序（浏览器等）读什么看不见
  const node=cmd=>typeof cmd==='string'&&(cmd===process.execPath||path.basename(cmd)==='node')
  for(const n of ['spawn','spawnSync','execFile','execFileSync']){
    const f=cp[n]
    cp[n]=function(cmd,...a){if(!node(cmd))seen.add('x\t'+cmd);return f.call(this,cmd,...a)}
  }
  for(const n of ['exec','execSync']){
    const f=cp[n]
    cp[n]=function(cmd,...a){seen.add('x\t'+String(cmd).split(' ')[0]);return f.call(this,cmd,...a)}
  }
}
