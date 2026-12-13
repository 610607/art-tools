// 纸娃娃复核页（party/out/index.html，node party/studio.cjs 出）的浏览器检查。
// 进游戏点一遍的那半在 tower 仓库的 playtest/art-party.js。
const P=require('../paths.cjs');process.chdir(P.court)
const fs=require('node:fs'),assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {PNG}=require('pngjs')
const output='party/out/'
async function exercise(browser,width){
  const mobile=width===390
  const p=await browser.newPage({viewport:{width,height:mobile?844:800},isMobile:mobile,hasTouch:mobile})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message.slice(0,140)))
  p.setDefaultTimeout(5000)
  const click=async selector=>mobile?p.tap(selector):p.click(selector)
  const load=async file=>{
    const path='http://localhost:8243/'+width+'/'+file.split('/').at(-2)+'/'
    const body=fs.readFileSync(file,'utf8')
    await p.route(path,r=>r.fulfill({contentType:'text/html',body}))
    await p.goto(path)
  }
  await load('party/out/index.html')
  await click('#faces button[value="2"]')
  await click('#roles button[value=lord]')
  await p.selectOption('#outfit','priest')
  await p.selectOption('#gear','hunter')
  await click('#step')
  await click('#flip')
  assert.equal(await p.locator('#moods,#strip,#follow').count(),0)
  const facePixels=()=>p.evaluate(()=>document.getElementById('closeup').toDataURL())
  const initial=await facePixels()
  for(const clip of ['hurt','down','cheer','walk']){
    await click('#clips button[value='+clip+']')
    assert.equal(await facePixels(),initial)
  }
  for(const id of ['head','json','png']){
    const pending=p.waitForEvent('download')
    await click('#'+id)
    const blob=fs.readFileSync(await (await pending).path())
    if(id==='json'){
      const card=JSON.parse(blob),{look48,rows}=card
      assert(!('expression' in card || 'expressions' in card))
      assert.equal(look48.variant,2)
      assert.equal(look48.role,'lord')
      assert.equal(look48.gear,'hunter')
      assert.equal(rows[2].frames[4].event,'release')
    }else{
      const image=PNG.sync.read(blob)
      assert.equal(image.width,id==='head'?48:384)
      assert.equal(image.height,id==='png'?288:48)
    }
  }
  await p.selectOption('#kind','merchant')
  assert(await p.isDisabled('#roles button[value=guard]'))
  await click('#roles button[value=captive]')
  assert(await p.isDisabled('#gear'))
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))

  assert.deepEqual(errors,[])
  console.log(width+' OK: studio page, clips, exports, roles')
  await p.close()
}
async function main(){
  const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']})
  try{for(const w of [390,1280])await exercise(b,w)}finally{await b.close()}
}
main().catch(e=>{console.error(e.stack.slice(0,1100));process.exitCode=1})
