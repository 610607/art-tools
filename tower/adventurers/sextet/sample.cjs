// 冒险者六人批：和守方人形同一套取样（defenders/dolls/sample.cjs），用这个目录的 registry.json、rig.json、source/。
// 直接跑：出候选图 out/sextet/candidates.png 和打分 out/sextet/ranks.json。
module.exports=require('../../defenders/dolls/sample.cjs').make(__dirname,'sextet')
if(require.main===module)module.exports.scan()
