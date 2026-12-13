const P=require('../paths.cjs');process.chdir(P.court)
const fs = require('node:fs')
const read = path => fs.readFileSync(path, 'utf8')
const image = file => fs.readFileSync('party/out/'+file+'.png').toString('base64')
const leaders = require('./leaders.json').leaders
const data = {leaders,roster:require('./people.json'), atlas:image('atlas'), portraits:image('portraits')}
fs.writeFileSync('party/out/index.html',read('party/studio.html')
  .replace('@@RIG@@',()=>read('party/party48.js'))
  .replace('@@SEQUENCE@@',()=>read('party/sequence.cjs'))
  .replace('@@DATA@@',()=>JSON.stringify(data)))
console.log('party/out/index.html')
