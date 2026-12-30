// Presses the left and right arrow of every picker on every screen with real events: node tools/arrows.mjs mouse|touch|keys
import { open } from './shot.mjs';
const mode = process.argv[2] || 'mouse', g = await open({ query: 'q=low', w: 800, h: 450 }), e = s => g.eval(s), nap = ms => new Promise(r => setTimeout(r, ms)); let bad = 0, n = 0;
if (mode === 'touch') await g.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await e(`(()=>{const u=MG.ui,p=u.pick;window.__p={};u.pick=function(id,x,y,w,h,l,o,i,q){__p[id]={x,y,w,h,l,i,n:o.length};return p.call(this,id,x,y,w,h,l,o,i,q)}})()`);
// headless Chrome refuses full screen after a synthetic key press, so there the test only follows the page's own requests
if (mode === 'keys') await e(`(()=>{let f=null;Object.defineProperty(document,'fullscreenElement',{get:()=>f});Element.prototype.requestFullscreen=function(){f=this;return Promise.resolve()};document.exitFullscreen=()=>{f=null;return Promise.resolve()}})()`);
const press = async (x, y) => { if (mode === 'touch') { await g.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await nap(60); await g.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await g.send('Input.dispatchMouseEvent', { type, x, y, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) }); };
const key = async k => { for (const type of ['rawKeyDown', 'keyUp']) await g.send('Input.dispatchKeyEvent', { type, code: k, key: k, windowsVirtualKeyCode: k === 'ArrowLeft' ? 37 : 39 }); };
const at = id => e(`(()=>{const r=__p[${JSON.stringify(id)}],c=MG.ui.c.getBoundingClientRect();return{...r,k:c.height/720,cx:c.left,cy:c.top}})()`);
for (const s of ['settings', 'setup', 'rounds', 'board']) {
  await e(`__p={};MG.toTitle();MG.goTo('${s}',{back:'title',bd:1})`); await nap(400); if (s === 'settings') await e(`MG.A.setVol('m',5);MG.A.setVol('s',5)`); await nap(250);
  for (const id of await e('Object.keys(__p)')) for (const d of [-1, -1, 1, 1]) {
    const a = await at(id), vol = id === 'm' || id === 's'; if (mode === 'keys') { await e(`MG.ui.focus=${JSON.stringify(id)}`); await key(d < 0 ? 'ArrowLeft' : 'ArrowRight'); } else await press(a.cx + (a.x + a.w * (.74 + d * .21)) * a.k, a.cy + (a.y + a.h / 2) * a.k);
    const want = vol ? Math.max(0, Math.min(a.n - 1, a.i + d)) : (a.i + d + a.n) % a.n; let b; for (let t = 0; t < 40; t++) { await nap(60); b = await at(id); if (b.i !== a.i) break; } await nap(150); b = await at(id); n++; const good = b.i === want; if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', s, a.l, d < 0 ? 'left' : 'right', a.i, 'to', b.i, good ? '' : 'wanted ' + want);
  }
}
console.log(mode, 'presses', n, 'failures', bad); g.close(); setTimeout(() => process.exit(bad ? 1 : 0), 300);
