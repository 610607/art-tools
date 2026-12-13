// 起浏览器：两条线的复核页检查共用。环境变量 CHROME 指定 Chromium，不设用 Playwright 自带的。
// Playwright 不在 package.json 里，要另装（见仓库 README）。
async function launch(options={}){
  const {chromium}=require('playwright')
  return chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:['--no-sandbox'],...options})
}
module.exports={launch}
