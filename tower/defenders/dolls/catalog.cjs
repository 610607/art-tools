// 十一人的换装目录：六名冒险者加守方人形第一批。头、发型、衣装三个槽互相能换。
// 直接跑：出 out/court/all/ 下的 catalog.json、bust-parts.png（成品包用）和几张总览图。
module.exports=require('../../adventurers/dress/catalog.cjs').make(true)
if(require.main===module)module.exports.publish()
