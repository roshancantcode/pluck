// Pluck native messaging host. One process per download; closing stdin cancels it.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const VIDEO = ['best', '2160', '1440', '1080', '720', '480', '360'];
const AUDIO = { best: '0', 192: '192K', 128: '128K' };
// Stock Windows players cannot open HEVC (TikTok's 720p), so use it only when nothing else exists.
const PLAYABLE = "[vcodec!~=?'^(h265|hevc|hev1|hvc1)']";

function buildArgs({ url, kind, quality }, cfg, tmp, cookieFile) {
  const u = new URL(url);
  if (!/^https?:$/.test(u.protocol)) throw new Error('Only http and https links are supported.');
  const args = [
    '--ignore-config', '--no-playlist', '--newline', '--progress', '--encoding', 'utf-8',
    '--js-runtimes', `node:${process.execPath}`,
    '--ffmpeg-location', cfg.ffmpeg,
    '--windows-filenames', '-N', '4', '-P', cfg.downloads, '-P', `temp:${tmp}`,
    '--progress-template', 'download:@P %(progress.downloaded_bytes)s %(progress.total_bytes,progress.total_bytes_estimate)s %(progress.speed)s %(progress.eta)s %(info.vcodec)s',
    '--progress-template', 'postprocess:@X',
    '--print', 'before_dl:@T %(title)j',
    '--print', 'after_move:@F %(.{filepath,resolution})j',
  ];
  // Instagram carousels are one post with several videos. Anywhere else, take the first item only.
  if (!/(^|\.)instagram\.com$/.test(u.hostname)) args.push('-I', '1');
  if (cookieFile) args.push('--cookies', cookieFile);

  if (kind === 'mp3') {
    if (!Object.hasOwn(AUDIO, quality)) throw new Error('Unknown audio quality.');
    args.push('-f', 'ba/b', '-x', '--audio-format', 'mp3', '--audio-quality', AUDIO[quality],
      '--embed-thumbnail', '--embed-metadata',
      '-o', `%(title).100B [%(id)s] ${quality === 'best' ? 'best' : quality + 'k'}.%(ext)s`);
  } else if (kind === 'mp4') {
    if (!VIDEO.includes(quality)) throw new Error('Unknown video quality.');
    // "res" sorts by the shorter side, so 1080 also means 1080 for vertical video.
    const res = quality === 'best' ? 'res' : `res:${quality}`;
    args.push('-f', `bv*${PLAYABLE}+ba/b${PLAYABLE}/bv*+ba/b`, '-S', `${res},fps,vcodec:h264,acodec:aac`,
      '--merge-output-format', 'mp4', '--remux-video', 'mp4',
      '-o', '%(title).100B [%(id)s] %(resolution)s.%(ext)s');
  } else throw new Error('Unknown format.');

  return [...args, '--', u.href];
}

function cookieText(cookies) {
  const clean = (s) => String(s).replace(/[\t\r\n]/g, '');
  return '# Netscape HTTP Cookie File\n' + cookies.map((c) => [
    (c.httpOnly ? '#HttpOnly_' : '') + clean(c.domain), c.hostOnly ? 'FALSE' : 'TRUE', clean(c.path),
    c.secure ? 'TRUE' : 'FALSE', Math.floor(c.expirationDate || 0), clean(c.name), clean(c.value),
  ].join('\t')).join('\n') + '\n';
}

function parseLine(line) {
  const tag = line.slice(0, 2);
  const rest = line.slice(3);
  if (tag === '@P') {
    const [done, total, speed, eta, vcodec] = rest.split(' ');
    const n = (v) => (Number.isFinite(+v) ? +v : null);
    return {
      type: 'progress', stage: vcodec === 'none' ? 'audio' : 'video',
      percent: n(total) ? Math.min(100, (n(done) / n(total)) * 100) : null, speed: n(speed), eta: n(eta),
    };
  }
  if (tag === '@X') return { type: 'progress', stage: 'processing', percent: 100 };
  if (tag === '@T') return { type: 'title', title: JSON.parse(rest) };
  if (tag === '@F') return { type: 'file', ...JSON.parse(rest) };
  return null;
}

const needsLogin = (err) => /cookies|log ?in\b|sign ?in|empty media response|private/i.test(err);

// Chrome frames every message as a 4-byte little-endian length plus UTF-8 JSON.
function encode(msg) {
  const body = Buffer.from(JSON.stringify(msg));
  const head = Buffer.alloc(4);
  head.writeUInt32LE(body.length);
  return Buffer.concat([head, body]);
}

function decoder(onMessage) {
  let buf = Buffer.alloc(0);
  return (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 4 && buf.length >= 4 + buf.readUInt32LE(0)) {
      const end = 4 + buf.readUInt32LE(0);
      const msg = JSON.parse(buf.subarray(4, end));
      buf = buf.subarray(end);
      onMessage(msg);
    }
  };
}

function main() {
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
  const send = (msg) => process.stdout.write(encode(msg));
  let child = null;
  let tmp = null;

  const cleanTmp = () => {
    if (tmp) fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
    tmp = null;
  };

  function download(msg) {
    if (child) throw new Error('This helper is already busy.');
    // Partial files live here, so a cancelled download leaves nothing in Downloads.
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pluck-'));
    let cookieFile;
    if (msg.cookies?.length) {
      cookieFile = path.join(tmp, 'cookies.txt');
      fs.writeFileSync(cookieFile, cookieText(msg.cookies));
    }
    const files = [];
    let stderr = '';
    let rest = '';
    const onLine = (line) => {
      const m = parseLine(line.trim());
      if (m?.type === 'file') files.push(m);
      else if (m) send(m);
    };
    child = spawn(cfg.ytdlp, buildArgs(msg, cfg, tmp, cookieFile), { windowsHide: true });
    child.stdout.setEncoding('utf8').on('data', (d) => {
      const lines = (rest + d).split(/\r?\n/);
      rest = lines.pop();
      lines.forEach(onLine);
    });
    child.stderr.setEncoding('utf8').on('data', (d) => { stderr = (stderr + d).slice(-8000); });
    child.on('error', (e) => { stderr += `ERROR: ${e.message}`; });
    child.on('close', (code) => {
      child = null;
      cleanTmp();
      if (rest) onLine(rest);
      if (code === 0 && files.length) {
        return send({ type: 'done', path: files[0].filepath, resolution: files[0].resolution, count: files.length });
      }
      const line = stderr.split('\n').filter((l) => l.startsWith('ERROR')).pop();
      const error = (line || 'ERROR: No downloadable media found.').replace(/^ERROR:\s*/, '').trim().slice(0, 400);
      send({ type: 'error', error, login: needsLogin(error) });
    });
  }

  function run(args) {
    const r = spawnSync(cfg.ytdlp, args, { encoding: 'utf8', windowsHide: true });
    if (r.status !== 0) throw new Error((r.stderr || r.error?.message || 'yt-dlp failed').trim().slice(0, 300));
    return r.stdout.trim();
  }

  function handle(msg) {
    if (msg.cmd === 'download') download(msg);
    else if (msg.cmd === 'version') send({ type: 'version', version: run(['--ignore-config', '--version']) });
    else if (msg.cmd === 'update') {
      run(['--ignore-config', '-U']);
      send({ type: 'version', version: run(['--ignore-config', '--version']) });
    } else if (msg.cmd === 'reveal') {
      const file = path.resolve(String(msg.path));
      if (!file.startsWith(path.resolve(cfg.downloads) + path.sep) || !fs.existsSync(file)) throw new Error('File was moved or deleted.');
      spawn('explorer.exe', [`/select,"${file}"`], { windowsVerbatimArguments: true, detached: true, stdio: 'ignore' }).unref();
      send({ type: 'ok' });
    }
  }

  process.stdin.on('data', decoder((msg) => {
    try { handle(msg); } catch (e) { cleanTmp(); send({ type: 'error', error: e.message }); }
  }));
  process.stdin.on('end', () => {
    // yt-dlp.exe starts children (itself, ffmpeg), so kill the whole tree.
    if (child) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
    cleanTmp();
    process.exit(0);
  });
}

if (require.main === module) main();
module.exports = { buildArgs, cookieText, parseLine, needsLogin, encode, decoder };
