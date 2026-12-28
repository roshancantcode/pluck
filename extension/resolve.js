// Injected into the page. Finds the video being watched and the link that identifies it.
// The value of the last expression goes back to the popup.
(() => {
  const area = (v) => {
    const r = v.getBoundingClientRect();
    const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
    const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
    return w > 0 && h > 0 ? w * h : 0;
  };
  // Playing beats paused, then the biggest one on screen wins.
  const score = (v) => area(v) * (v.paused ? 1 : 100);
  const video = [...document.querySelectorAll('video')].filter(area).sort((a, b) => score(b) - score(a))[0];

  // Walk up from the video to the first link that matches, without leaving its own post.
  const linkNear = (selector) => {
    if (!video) return null;
    const post = video.closest('article');
    for (let n = video.parentElement; n; n = n.parentElement) {
      if (!post && n.querySelectorAll('video').length > 1) return null;
      const a = n.querySelector(selector);
      if (a) return a.href;
      if (n === post) return null;
    }
    return null;
  };

  const site = location.hostname.replace(/^www\.|^m\./, '');
  const is = (d) => site === d || site.endsWith('.' + d);
  const here = location.href;
  let tag = site;
  let url = null;
  let id = '';
  let thumb = '';

  if (is('youtube.com')) {
    const re = /[?&]v=([\w-]{11})|\/(?:shorts|live|embed)\/([\w-]{11})/;
    const link = re.test(here) ? here : linkNear('a[href*="/watch?v="], a[href*="/shorts/"]');
    const m = link?.match(re);
    tag = link?.includes('/shorts/') ? 'Shorts' : 'YouTube';
    if (m) {
      id = m[1] || m[2];
      url = `https://www.youtube.com/watch?v=${id}`;
      thumb = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
    }
  } else if (is('instagram.com')) {
    const re = /\/(p|reels?|tv)\/(?!audio\/)([\w-]+)/;
    const story = here.match(/\/stories\/[\w.]+\/(\d+)/);
    const link = re.test(here) ? here : linkNear('a[href*="/reel/"], a[href*="/p/"]');
    const m = link?.match(re);
    tag = story ? 'Story' : m?.[1] === 'p' ? 'Instagram' : 'Reel';
    if (story) [url, id] = [here, story[1]];
    else if (m) [url, id] = [`https://www.instagram.com/${m[1] === 'p' ? 'p' : 'reel'}/${m[2]}/`, m[2]];
  } else if (is('tiktok.com')) {
    const re = /@([\w.-]*)\/video\/(\d+)/;
    const m = here.match(re) || linkNear('a[href*="/video/"]')?.match(re);
    tag = 'TikTok';
    id = m?.[2] || video?.closest('[id^="xgwrapper"]')?.id.match(/\d{15,}/)?.[0] || '';
    if (id) url = `https://www.tiktok.com/@${m?.[1] || '_'}/video/${id}`;
  } else if (/^https?:/.test(here)) {
    url = here;
  }

  if (video?.readyState >= 2 && !thumb) {
    try {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = Math.round((160 * video.videoHeight) / video.videoWidth) || 90;
      c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
      thumb = c.toDataURL('image/jpeg', 0.7);
    } catch { /* cross-origin video: no preview frame */ }
  }

  const name = document.title.replace(/^\(\d+\+?\)\s*/, '').replace(/\s+[-|•]\s+(YouTube( Music)?|TikTok|Instagram)$/, '').trim();
  const generic = !name || /^(youtube|instagram|tiktok\b.*)$/i.test(name);
  const ad = document.querySelector('#movie_player.ad-showing');
  return {
    url, tag, thumb,
    title: generic ? `${tag} ${id}`.trim() : name,
    duration: !ad && Number.isFinite(video?.duration) ? video.duration : null,
  };
})();
