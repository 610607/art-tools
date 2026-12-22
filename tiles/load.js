// 读齐数据表
module.exports = () => { const set = {}; for (const n of ['terrains', 'fences', 'objects', 'plots', 'regions']) set[n] = require(`./${n}.json`); set.at = require('./atlas.json'); return set; };
