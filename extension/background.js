// Owns the downloads so they keep running after the popup closes.
// An open native port keeps this worker alive. The popup reads jobs from storage.session.
const HOST = 'com.pluck.host';
const LOGIN_SITES = ['youtube.com', 'instagram.com', 'tiktok.com'];
const KEEP = 8;

const ports = new Map();
let jobs = [];

const ready = chrome.storage.session.get('jobs').then(({ jobs: saved = [] }) => {
  jobs = saved.map((j) => (j.state === 'active' ? { ...j, state: 'error', error: 'Interrupted. Start it again.' } : j));
  save();
});

function save() {
  chrome.storage.session.set({ jobs });
  const active = jobs.filter((j) => j.state === 'active');
  const text = !active.length ? '' : active.length > 1 ? String(active.length) : `${Math.round(active[0].percent || 0)}%`;
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: '#111111' });
}

async function siteCookies(url) {
  const host = new URL(url).hostname;
  const domain = LOGIN_SITES.find((d) => host === d || host.endsWith('.' + d));
  return domain ? chrome.cookies.getAll({ domain }) : [];
}

function start({ url, kind, quality, title, tag, login }) {
  const job = { id: crypto.randomUUID(), url, kind, quality, title, tag, state: 'active', stage: 'starting', percent: null };
  const request = { cmd: 'download', url, kind, quality };
  const port = chrome.runtime.connectNative(HOST);
  let usedLogin = false;
  jobs = [job, ...jobs].filter((j, i) => i < KEEP || j.state === 'active');
  ports.set(job.id, port);

  const finish = (patch) => {
    Object.assign(job, patch);
    ports.delete(job.id);
    port.disconnect();
    save();
  };

  port.onMessage.addListener(async (m) => {
    if (m.type === 'progress') Object.assign(job, { stage: m.stage, percent: m.percent, speed: m.speed, eta: m.eta });
    else if (m.type === 'title') job.title = m.title || job.title;
    else if (m.type === 'done') return finish({ state: 'done', path: m.path, resolution: m.resolution, count: m.count });
    else if (m.type === 'error') {
      // Cookies are sent only when the site refused the anonymous request and the user allowed it.
      const cookies = m.login && login && !usedLogin ? await siteCookies(url) : [];
      if (!ports.has(job.id)) return;
      if (!cookies.length) return finish({ state: 'error', error: m.error, needsLogin: m.login && !login });
      usedLogin = true;
      job.stage = 'signing in';
      port.postMessage({ ...request, cookies });
    }
    save();
  });
  port.onDisconnect.addListener(() => {
    const reason = chrome.runtime.lastError?.message;
    if (ports.delete(job.id)) {
      Object.assign(job, { state: 'error', error: reason || 'The helper stopped.' });
      save();
    }
  });
  port.postMessage(request);
  save();
}

chrome.runtime.onMessage.addListener((msg) => {
  ready.then(() => {
    if (msg.cmd === 'start') return start(msg);
    if (msg.cmd === 'remove') {
      ports.get(msg.id)?.disconnect();
      ports.delete(msg.id);
      jobs = jobs.filter((j) => j.id !== msg.id);
      save();
    }
  });
});
