# Pluck

A small Chrome extension that saves the video you are watching as MP4 or MP3.
Built for YouTube, Shorts, Instagram Reels and TikTok. It also works on most other sites
[yt-dlp supports](https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md).

- MP4 from 360p to 4K, or the best available
- MP3 at best, 192k or 128k, with cover art and tags
- Finds the playing video, also in a scrolling feed
- Downloads continue when the popup closes
- No server, no tracking, no build step

## Install (Windows)

1. Run the installer. It finds or installs Node.js, yt-dlp and FFmpeg through winget, then registers the helper for your user.

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\install.ps1
   ```

2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the `extension` folder.

Works in Chrome, Brave, Edge and Chromium. Shortcut: `Alt+Shift+D`.
If you move this folder or upgrade FFmpeg, run the installer again.

## How it works

The popup asks the page which video is playing. The background worker sends its link to
`host/host.js` over Chrome Native Messaging, and the helper runs yt-dlp and FFmpeg on your PC.

**Use my login** is off by default. When on, and only if a site refuses the anonymous request,
that site's cookies go to the local helper, are written to a temporary file for yt-dlp, and are deleted afterwards.

## Good to know

- 1440p and 4K on YouTube are VP9 or AV1. Older players may not open them.
- TikTok's 720p is often HEVC, which stock Windows cannot play, so Pluck picks H.264 when there is one.
- When a site stops working, click the version number in the popup to update yt-dlp.
- DRM-protected services such as Netflix and Spotify do not work.
- Save only what you own or have permission to save.

## Test

```
node test.js
```

## Uninstall

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Uninstall
```
