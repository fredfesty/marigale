// Pictures of places: node tools/look.mjs outDir [stage:where ...]   where = 0..1 of the leg
import { open } from './shot.mjs';
const [out, ...L] = process.argv.slice(2), g = await open({ query: 'test=1&dev=1&q=' + (process.env.Q || 'high'), w: +(process.env.W || 960), h: +(process.env.H || 540) }); console.log('load', g.load);
for (const a of L) { const [st, f, n = 40, o = ''] = a.split(':'); try { const t = Date.now(); await g.eval(`MG.go('${st}',${f},'${process.env.MODE || 'round'}')`); const t1 = Date.now(); console.log(a, JSON.stringify(await g.eval(`MG.run(${n},${o ? `{orbit:{${o.replace(/=/g, ':')}}}` : 'undefined'})`)), t1 - t, Date.now() - t1); await g.shot(`${out}/${st}_${f}${o ? 'o' : ''}.jpg`); } catch (e) { console.log(a, e.message.slice(0, 600)); } }
const l = [...new Set(g.logs.filter(l => !/ReadPixels/.test(l)))]; if (l.length) console.log(l.slice(0, 8).join('\n').slice(0, 2500)); g.close(); setTimeout(() => process.exit(0), 500);
