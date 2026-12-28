// node test.js
const assert = require('assert');
const { buildArgs, cookieText, parseLine, needsLogin, encode, decoder } = require('./host/host.js');
const cfg = { ffmpeg: 'ffmpeg', downloads: 'D' };
const url = 'https://www.youtube.com/watch?v=jNQXAC9IVRw';

const v = buildArgs({ url, kind: 'mp4', quality: '1080' }, cfg, 'T');
assert(v.includes('res:1080,fps,vcodec:h264,acodec:aac'));
assert.deepStrictEqual(v.slice(-2), ['--', url]);
assert(v.includes('-I') && !buildArgs({ url: 'https://www.instagram.com/p/x/', kind: 'mp4', quality: 'best' }, cfg, 'T').includes('-I'));
assert(buildArgs({ url, kind: 'mp3', quality: '192' }, cfg, 'T').includes('192K'));
for (const bad of [{ url: 'file:///c:/x' }, { url: '--exec=calc' }, { quality: '1080;x' }, { kind: 'mp3', quality: 'toString' }, { kind: 'exe' }]) {
  assert.throws(() => buildArgs({ url, kind: 'mp4', quality: 'best', ...bad }, cfg, 'T'));
}

assert.strictEqual(parseLine('@P 50 200 1000.5 3 none').percent, 25);
assert.strictEqual(parseLine('@P 50 NA NA NA avc1').percent, null);
assert.strictEqual(parseLine('[download] noise'), null);
assert(needsLogin("Sign in to confirm you're not a bot") && !needsLogin('Video unavailable'));
assert(cookieText([{ domain: '.x.com', path: '/', name: 'a', value: 'b\n\tc', secure: true, httpOnly: true }])
  .endsWith('#HttpOnly_.x.com\tTRUE\t/\tTRUE\t0\ta\tbc\n'));

// Messages split at any byte still decode.
const got = [];
const feed = decoder((m) => got.push(m));
for (const b of Buffer.concat([encode({ a: 'é' }), encode({ b: 2 })])) feed(Buffer.from([b]));
assert.deepStrictEqual(got, [{ a: 'é' }, { b: 2 }]);
console.log('ok');
