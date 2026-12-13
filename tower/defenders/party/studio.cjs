const P=require('../../paths.cjs');process.chdir(P.court)
const fs = require('node:fs')
const read = path => fs.readFileSync(path, 'utf8')
const image = file => fs.readFileSync('defenders/party/out/'+file+'.png').toString('base64')
const leaders = require('./leaders.json').leaders
const data = {leaders,roster:require('./people.json'), atlas:image('atlas'), portraits:image('portraits')}
fs.writeFileSync('defenders/party/out/index.html',read('defenders/party/studio.html')
  .replace('@@RIG@@',()=>read('defenders/party/party48.js'))
  .replace('@@SEQUENCE@@',()=>read('defenders/party/sequence.cjs'))
  .replace('@@DATA@@',()=>JSON.stringify(data)))
console.log('defenders/party/out/index.html')
