# Pluck

A small Chrome extension that saves the video you are watching as **MP4 or MP3**.

Built for YouTube, YouTube Shorts, Instagram Reels and TikTok. It also works on most other sites
[yt-dlp supports](https://github.com/yt-dlp/yt-dlp/blob/master/supportedsites.md).

- MP4 from 360p to 4K, or the best available
- MP3 at best, 192k or 128k, with cover art and tags
- Finds the playing video, also while you scroll a feed
- Downloads continue when the popup closes, with progress, cancel and retry
- Light and dark themes
- No ads, no tracking, no server: everything runs on your PC

## Requirements

- Windows 10 or 11
- Chrome, Brave, Edge or another Chromium browser, version 116 or newer
- [Node.js](https://nodejs.org), [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [FFmpeg](https://ffmpeg.org).
  The installer adds any that are missing, using winget.

## Install

Pluck has two parts: the extension, and a small helper that does the downloading. You need both.

### 1. Get the files

Click **Code > Download ZIP** at the top of this page and extract it, or clone it:

```powershell
git clone https://github.com/roshancantcode/pluck.git
```

Put the folder somewhere permanent. The browser loads Pluck from there, so don't delete it afterwards.

### 2. Install the helper

Open the folder that contains `install.ps1`. Right-click an empty area, choose **Open in Terminal**, and run:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

Wait for `Helper ready`. It needs no admin rights itself, but Windows may ask for approval if winget has to install something.

### 3. Load the extension

1. Open `chrome://extensions` (`brave://extensions` or `edge://extensions` also work).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and pick the `extension` folder inside the Pluck folder.
4. Optional: click the puzzle icon in the toolbar and pin Pluck.

## Use

1. Play a video.
2. Click the Pluck icon, or press `Alt+Shift+D`.
3. Pick MP4 or MP3 and a quality, then click **Download**.

Files are saved to your Downloads folder. Click **Show** to open the folder.
If a video doesn't come in the quality you picked, you get the closest one available.

**Use my login** is off by default. Turn it on for videos that need an account, such as some Instagram reels.
Heavy use with an account can get it flagged by the site.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Helper not connected" | Run `install.ps1` again, then reopen the popup. Also do this after moving the folder or upgrading FFmpeg. |
| A site stopped working | Click the version number at the top right of the popup to update yt-dlp. |
| "Login needed" | Sign in to the site in your browser, turn on **Use my login** and click **Retry**. |
| "Open or play a video first" | Start the video, or open its own page, then open Pluck again. |
| A 1440p or 4K file won't play | YouTube uses VP9 or AV1 at those sizes. Try [VLC](https://www.videolan.org), or pick 1080. |
| TikTok quality is lower than expected | TikTok's 720p is often HEVC, which many Windows PCs can't play. Pluck picks H.264 when there is one. |

DRM-protected services such as Netflix and Spotify do not work.

## Privacy

- Pluck collects nothing and has no server.
- The popup asks the page which video is playing. The link goes to the helper on your PC, which runs yt-dlp.
- With **Use my login** on, and only if the site refuses the normal request, that site's cookies are passed to the
  local helper. They are written to a temporary file for yt-dlp and deleted afterwards.

## Update

Download the new version over the old folder (or run `git pull`), run `install.ps1` again, then click the reload
icon on Pluck in `chrome://extensions`.

## Uninstall

Remove Pluck in `chrome://extensions`, then run:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1 -Uninstall
```

## For developers

Plain JavaScript, no build step and no packages.

| File | Job |
|---|---|
| `extension/resolve.js` | Finds the playing video and its link |
| `extension/popup.*` | The popup |
| `extension/background.js` | Runs downloads and keeps their state |
| `host/host.js` | Native messaging helper that runs yt-dlp |
| `install.ps1` | Registers the helper |

Run the checks with `node test.js`.

## Fair use

Download only what you own or have permission to save. Most sites restrict downloading in their terms.
Pluck is not affiliated with YouTube, Instagram or TikTok.

# Roshan Randi