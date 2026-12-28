const HOST = 'com.pluck.host';
const $ = (id) => document.getElementById(id);
const QUALITY = {
  mp4: [['best', 'Best'], ['2160', '4K'], ['1440', '1440'], ['1080', '1080'], ['720', '720'], ['480', '480'], ['360', '360']],
  mp3: [['best', 'Best'], ['192', '192k'], ['128', '128k']],
};
let media = null;
let prefs = { kind: 'mp4', mp4: 'best', mp3: 'best', login: false };

const clock = (s) => {
  s = Math.round(s);
  const p = (n) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`;
};
const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text ?? '' });
const native = (msg) => chrome.runtime.sendNativeMessage(HOST, msg);

function drawQuality() {
  $('quality').replaceChildren($('quality').firstElementChild, ...QUALITY[prefs.kind].map(([value, text]) => {
    const label = el('label');
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'quality', value, checked: prefs[prefs.kind] === value });
    label.append(input, el('span', '', text));
    return label;
  }));
}

async function findMedia() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, injectImmediately: true, files: ['resolve.js'] });
    media = result;
  } catch { /* browser pages and the web store cannot be read */ }
  if (!media?.url) {
    $('title').textContent = media ? 'Open or play a video first' : 'This page has no media to save';
    return;
  }
  $('title').textContent = media.title;
  $('tag').textContent = media.tag;
  $('tag').hidden = false;
  $('duration').textContent = media.duration ? clock(media.duration) : '';
  if (media.thumb) $('thumb').style.backgroundImage = `url(${JSON.stringify(media.thumb)})`;
  $('go').disabled = false;
}

async function checkHelper() {
  try {
    const { version } = await native({ cmd: 'version' });
    $('update').textContent = version;
    $('update').hidden = false;
  } catch (e) {
    $('setup').hidden = false;
    $('setup-error').textContent = e.message;
  }
}

function describe(j) {
  if (j.state === 'error') return j.needsLogin ? `Login needed. Turn on "Use my login" and retry. ${j.error}` : j.error;
  if (j.state === 'done') return ['Saved', j.kind.toUpperCase(), j.kind === 'mp4' && j.resolution, j.count > 1 && `${j.count} files`].filter(Boolean).join('  ');
  return [j.stage, j.percent != null && `${Math.floor(j.percent)}%`, j.speed && `${(j.speed / 1e6).toFixed(1)} MB/s`, j.eta != null && clock(j.eta)].filter(Boolean).join('  ');
}

function drawJobs(jobs = []) {
  const rows = $('jobs');
  // Reuse rows so buttons keep focus and the bar animates between updates.
  const old = new Map([...rows.children].map((li) => [li.dataset.id, li]));
  const next = jobs.map((j) => {
    let li = old.get(j.id);
    if (!li || li.className !== j.state) {
      li = el('li', j.state);
      li.dataset.id = j.id;
      const acts = el('div', 'acts');
      const button = (text, onclick) => acts.append(Object.assign(el('button', 'quiet', text), { type: 'button', onclick }));
      if (j.state === 'done') {
        button('Show', async () => {
          const r = await native({ cmd: 'reveal', path: j.path }).catch((e) => ({ error: e.message }));
          if (r.error) li.querySelector('.state').textContent = r.error;
        });
      }
      if (j.state === 'error') {
        button('Retry', () => {
          chrome.runtime.sendMessage({ cmd: 'remove', id: j.id });
          chrome.runtime.sendMessage({ ...j, cmd: 'start', login: prefs.login });
        });
      }
      button(j.state === 'active' ? 'Cancel' : 'Clear', () => chrome.runtime.sendMessage({ cmd: 'remove', id: j.id }));
      li.append(el('span', 'name'), el('span', 'state mono'), acts);
      if (j.state === 'active') {
        const bar = el('div', 'bar');
        bar.append(el('i'));
        li.append(bar);
      }
    }
    const name = li.querySelector('.name');
    name.textContent = name.title = j.title;
    li.querySelector('.state').textContent = describe(j);
    const fill = li.querySelector('.bar i');
    if (fill) fill.style.transform = `scaleX(${(j.percent || 0) / 100})`;
    return li;
  });
  if (next.length !== rows.children.length || next.some((li, i) => li !== rows.children[i])) rows.replaceChildren(...next);
}

$('form').addEventListener('change', (e) => {
  if (e.target.name === 'kind') {
    prefs.kind = e.target.value;
    drawQuality();
  } else if (e.target.name === 'quality') prefs[prefs.kind] = e.target.value;
  else prefs.login = $('login').checked;
  chrome.storage.local.set({ prefs });
});
$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const { url, title, tag } = media;
  chrome.runtime.sendMessage({ cmd: 'start', url, title, tag, kind: prefs.kind, quality: prefs[prefs.kind], login: prefs.login });
});
$('update').addEventListener('click', async () => {
  const b = $('update');
  b.disabled = true;
  b.textContent = 'updating';
  const r = await native({ cmd: 'update' }).catch((e) => ({ error: e.message }));
  b.textContent = r.version || 'update failed';
  b.title = r.error || 'Update yt-dlp';
  b.disabled = false;
});
chrome.storage.session.onChanged.addListener((c) => c.jobs && drawJobs(c.jobs.newValue));

(async () => {
  prefs = { ...prefs, ...(await chrome.storage.local.get('prefs')).prefs };
  document.querySelector(`[name=kind][value=${prefs.kind}]`).checked = true;
  $('login').checked = prefs.login;
  drawQuality();
  drawJobs((await chrome.storage.session.get('jobs')).jobs);
  findMedia();
  checkHelper();
})();
