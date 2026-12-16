const P=require('../../paths.cjs')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {PNG}=require('pngjs')
const compose=require('../duo/assemble.cjs')
// make(false)：十二名冒险者（out/company，换装页和它的检查用）：四人批、双人批、六人批（adventurers/sextet）。
// make(true)：加上守方人形那一批（defenders/dolls，out/court/all），战斗小人和成品包用这一份。
// 冒险者排在前面，守方接在最后：游戏按“不是守方的有几个”轮来客。
function make(wide){
const out=P.out(wide?'court/all':'company')
const read=(dir,file)=>PNG.sync.read(fs.readFileSync(path.join(dir,file))).data
const source=d=>path.resolve(P.out('company'),d)
const batches=[source('../expedition'),source('../studio'),P.out('sextet'),...(wide?[P.out('court')]:[])]
const manifests=batches.map(dir=>JSON.parse(fs.readFileSync(dir+'/manifest.json')))
const {poses}=manifests[0]
assert.deepEqual(manifests[0].tones,manifests[1].tones)
// 肤色表全流程一份（defenders/dolls/layers.cjs）：冒险者四种，守方三种，六人批加的接在后面
const tones=manifests[2].tones
assert.deepEqual(tones.slice(0,manifests[0].tones.length),manifests[0].tones)
if(wide)assert.deepEqual(manifests[3].tones,tones)
assert.deepEqual(poses,manifests[1].poses)
const cast=[...manifests[0].cast,
 {id:'mira',name:'弥拉',job:'制图师',hair:'月牙短发',dress:'星纹斗篷',tone:0},
 {id:'suri',name:'苏梨',job:'寻宝家',hair:'头巾卷发',dress:'寻宝短衣',tone:2,earring:true},
 ...manifests[2].cast,
 ...(wide?manifests[3].cast:[])]
const views=['bust','doll']
const base=face=>({face,hair:face,dress:face,skin:cast[face].tone,jewel:cast[face].earring?5:-1,pose:'idle',mode:'all'})
const pack={},references={}
for(const view of views){
  references[view]=[]
  pack[view]=manifests.flatMap((manifest,batch)=>manifest.views[view].map(info=>{
    const who=cast.find(p=>p.id===info.id)
    const part={tone:who.tone,doll:view==='doll',batch}
    for(const key of ['back','front','shade','side','occlusion','fill','visage','safe','cloth','arms','jewel','peg']){
      for(const slot of [key,key+'Index']){
        const file=info.files[slot]
        if(!file&&slot!==key)continue
        part[slot]=file?read(batches[batch],file):Buffer.alloc(9216)
      }
    }
    // 头像规格：胸像的身体要铺到底边（第 47 行）。取样时差了一两行的（伊凡、莱雅、奥马），把最后一行往下补齐。
    let last=47
    if(view==='bust'){
      const layers=Object.values(part).filter(v=>Buffer.isBuffer(v))
      const drawn=['cloth','back','front','side','arms','peg'].map(k=>part[k])
      while(last>0&&!drawn.some(d=>{for(let x=0;x<48;x++)if(d[4*(last*48+x)+3])return true}))last--
      assert(last>=44,'胸像离底边太远：'+who.id)
      // 头发的图层只补到第 46 行：换给取样坐标低一格的人戴时要往下挪一格，第 47 行会出画布
      const hair=new Set(['back','shade','shadeIndex','front','side','occlusion'].map(k=>part[k]))
      for(let y=last+1;y<48;y++)for(const d of layers)if(y<47||!hair.has(d))d.copy(d,4*y*48,4*last*48,4*(last+1)*48)
    }
    const readRef=post=>read(batches[batch],view+'/'+who.id+post+'.png')
    // rows：原胸像画到第几行为止，补出来的行不和原图比
    references[view].push({id:info.id,full:readRef(''),head:readRef('-head'),hits:info.hits,rows:last+1})
    return part
  }))
}
// Positions of the shared eye line in the two registrations. Apply a single
// integer translation to all hair layers and their masks, never to the face.
const collarEdits=pack.bust.map(require("./seams.cjs").assignCollar)
// 六人批、守方那批和四人批用同一套取样坐标
const A=wide?4:3
const anchor={bust:Array.from({length:A},(_,b)=>b===1?[27,23]:[28,22]),doll:Array.from({length:A},()=>[26,16])}
const dresser=require('./dresser.js')
const render=dresser(pack,tones,poses,anchor,compose)
function grid(name,cells,cols,scale=1,bg){
  const width=48*scale*cols,height=48*scale*Math.ceil(cells.length/cols)
  const data=Buffer.alloc(width*height*4)
  if(bg)data.fill(Buffer.from(bg,'hex'))
  for(const [i,img] of cells.entries())for(let j=0;j<2304;j++){
    if(!img[4*j+3])continue
    const x=(i%cols*48+j%48)*scale,y=((i/cols|0)*48+(j/48|0))*scale
    for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++)
      data.set(img.subarray(4*j,4*j+4),4*(x+dx+width*(y+dy)))
  }
  fs.writeFileSync(out+'/'+name+'.png',PNG.sync.write({width,height,data}))
}
const ids=cast.map((_,i)=>i),N=ids.length
function publish(){
  const frames=['idle','left','idle','right','rise','nod']
  const files={}
  for(const v of views){
    fs.mkdirSync(out,{recursive:true})
    const all=ids.map(i=>render(v,base(i)))
    grid(v,all,N)
    grid(v+'-heads',ids.map(i=>render(v,{...base(i),mode:'head'})),N)
    grid(v+'-swap',ids.flatMap(face=>ids.map(hair=>render(v,{...base(face),hair,dress:(hair+2)%N,jewel:-1}))),N,3,'393650ff')
    for(const i of ids){
      const name=cast[i].id
      grid(name+'-'+v,[all[i]],1)
      grid(name+'-'+v+'-head',[render(v,{...base(i),mode:'head'})],1)
    }
    files[v]={}
    const keys=[...new Set(pack[v].flatMap(p=>Object.keys(p).filter(k=>Buffer.isBuffer(p[k])&&(!k.endsWith('Index')||p[k].some(Boolean)))))]
    grid(v+'-parts',keys.flatMap(k=>pack[v].map(p=>p[k]||Buffer.alloc(9216))),N)
    files[v]={atlas:v+'-parts.png',rows:keys}
  }
  grid('actions',ids.flatMap(i=>frames.map(pose=>render('doll',{...base(i),pose}))),frames.length)
  fs.writeFileSync(out+'/catalog.json',JSON.stringify({cast,poses,tones,anchor,files,frames,collarEdits,size:48,batches:pack.bust.map(p=>p.batch)},null,2))
}
return {pack,cast,views,base,render,poses,tones,anchor,references,dresser,out,grid,ids,publish,compose}
}
module.exports=Object.assign(make(false),{make})
if(require.main===module)module.exports.publish()
