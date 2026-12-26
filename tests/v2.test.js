// ポイ活ナビ2(v2/)のミッションデータの検査
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root, 'v2/missions.js'), 'utf8') + ';this.MISSIONS = MISSIONS; this.PHASES = PHASES;', ctx);
const { MISSIONS, PHASES } = ctx;
let checks = 0;
const test = (name, fn) => { try { fn(); checks++; } catch (e) { console.error('FAIL ' + name); throw e; } };
const imgExists = n => fs.existsSync(path.join(root, 'img', n + '.jpg'));
const inBounds = ([x, y, w, h], at) => assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 590 && y + h <= 1280, at + ' rect ' + JSON.stringify([x, y, w, h]));
const plain = v => String(v || '').replace(/<[^>]+>/g, '');

test('mission ids are unique and every phase is known', () => {
  const ids = MISSIONS.map(m => m.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const m of MISSIONS) assert.ok(PHASES.some(p => p.id === m.phase), m.id);
});

test('every step is valid and uses existing images', () => {
  for (const m of MISSIONS) {
    assert.ok(m.title && m.steps.length, m.id);
    m.steps.forEach((s, i) => {
      const at = `${m.id}:${i + 1}`;
      assert.ok(['tap', 'look', 'scroll', 'ask', 'open', 'point'].includes(s.type), at + ' type');
      assert.ok(s.text, at + ' text');
      // 見るだけでわかるように: 指示は2行(40字)まで、補足は1〜2行(40字)まで、注意は2行まで
      assert.ok(plain(s.text).length <= 40, at + ' text too long: ' + s.text);
      if (s.sub) assert.ok(plain(s.sub).length <= 40, at + ' sub too long: ' + s.sub);
      if (s.warn) assert.ok(s.warn.split('\n').length <= 2, at + ' warn lines');
      for (const n of [s.img, s.after].filter(Boolean)) assert.ok(imgExists(n), at + ' missing img ' + n);
      if (s.type === 'tap') { inBounds(s.rect, at); (s.traps || []).forEach(t => { inBounds(t.rect, at); assert.ok(t.msg, at); }); }
      if (s.type === 'look') { assert.ok(s.marks.length, at); s.marks.forEach(r => inBounds(r, at)); }
      if (s.type === 'scroll') {
        const [name, count] = s.seq;
        for (let k = 1; k <= count; k++) assert.ok(fs.existsSync(path.join(root, 'img/seq', `${name}-${String(k).padStart(2, '0')}.jpg`)), at + ' missing seq ' + k);
        assert.ok(s.target || s.goal, at + ' scroll needs target or goal');
        if (s.target) {
          assert.equal(s.target.ys.length, count, at + ' ys length');
          assert.ok(s.target.ys[count - 1] != null, at + ' target visible at the end');
          s.target.ys.forEach(y => y != null && inBounds([s.target.rect[0], y, s.target.rect[2], s.target.rect[3]], at));
        }
        if (s.goal) { assert.equal(s.goal.ys.length, count, at + ' goal ys length'); assert.ok(s.goal.ys.some(y => y != null), at); }
      }
      if (s.type === 'ask') {
        assert.ok(s.choices.length >= 2, at);
        for (const c of s.choices) {
          assert.ok(/^[⭕❌] /.test(c.label), at + ' choice needs ⭕/❌: ' + c.label);
          assert.ok(['next', 'end', 'back'].includes(c.go), at + ' go');
          if (c.go === 'back') assert.ok(m.steps.slice(0, i).some(t => t.type === 'open'), at + ' back needs an earlier open');
          if (c.say) assert.ok(c.title, at + ' say needs title');
        }
        assert.ok(s.choices.some(c => c.go === 'next'), at + ' needs a way forward');
      }
      if (s.type === 'open') assert.match(s.url, /^https:\/\//, at);
      if (s.type === 'point') assert.ok(s.icon, at);
      if (s.android?.rect) inBounds(s.android.rect, at);
    });
  }
});

test('both iPhone and Android have their own preparation', () => {
  assert.ok(MISSIONS.some(m => m.phase === 'prep' && m.device === 'iphone'));
  assert.ok(MISSIONS.some(m => m.phase === 'prep' && m.device === 'android'));
});

console.log(checks + ' v2 checks passed');
