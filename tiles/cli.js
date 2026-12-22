// node tiles/cli.js random <地区> <种子> [出.json]     随机拼一张，写成地图 JSON
// node tiles/cli.js draw <地图.json> <出.png> [放大]    照地图 JSON 出图（读写 PNG 用 python3 + pillow）
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const F = require('./format.js'), G = require('./gen.js'), R = require('./render.js'), load = require('./load.js');
const set = load(), [cmd, a, b, c] = process.argv.slice(2);
if (cmd === 'random') {
  const m = G.generate({ region: a || 'village', seed: +b || 1, plots: [3, 3] }, set), text = F.pretty(F.stringify(m, set));
  c ? fs.writeFileSync(c, text) : process.stdout.write(text);
} else if (cmd === 'draw') {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'tiles-')), py = (code, ...args) => execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\n' + code, ...args.map(String)]);
  py('open(sys.argv[2],"wb").write(Image.open(sys.argv[1]).convert("RGBA").tobytes())', path.join(__dirname, 'atlas.png'), T + '/atlas');
  const o = R.render(F.parse(JSON.parse(fs.readFileSync(a, 'utf8')), set), { data: fs.readFileSync(T + '/atlas'), width: 1024, at: set.at }, set);
  fs.writeFileSync(T + '/out', o.data);
  py('w,h,z=map(int,sys.argv[3:6])\ni=Image.frombytes("RGBA",(w,h),open(sys.argv[1],"rb").read())\ni.resize((w*z,h*z),0).save(sys.argv[2])', T + '/out', b, o.width, o.height, c || 1);
  fs.rmSync(T, { recursive: true });
} else { console.error('用法见文件开头'); process.exit(1); }
