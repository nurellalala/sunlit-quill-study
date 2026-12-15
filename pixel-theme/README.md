# Pixel theme for a Galaxy phone

A retro pixel-art theme: two wallpapers and 22 app icons, in light and dark.

![Light icons](out/previews/preview-light-icons.png)
![Dark icons](out/previews/preview-dark-icons.png)
![All icons](out/previews/icon-sheet.png)

## What's in `out/`

| Folder | Files |
|---|---|
| `wallpapers/` | `night.png` (moon, mountains, cabin) and `sunset.png` (retro sun over the sea), 1440×3200, sharp pixels, fits Galaxy S and A phones |
| `icons/light/` | 22 colourful icons, 512×512 PNG |
| `icons/dark/` | the same 22 icons on dark tiles |
| `previews/` | mock-ups of the lock and home screens, and an icon sheet |

Icons: Phone, Messages, Camera, Gallery, Settings, Clock, Calendar, Contacts, Internet/Chrome, Play Store, Music/Spotify, Samsung Notes, Email/Gmail, Maps, Calculator, My Files, Weather, YouTube, WhatsApp, Books/Quran, Samsung Health, Game Launcher.

## Get the files onto your phone

1. On your phone, open this repository on github.com and switch to the `claude/peaceful-hawking-pgayti` branch.
2. Open `pixel-theme/out/...`, tap a picture, then use the download button (⤓). It saves to *Downloads*, which Gallery shows.
   Or download the whole repo as a ZIP (*Code → Download ZIP*) and open it in *My Files*.

## 1. Wallpapers (no extra app needed)

1. Open *Gallery* and the wallpaper.
2. Tap **⋮ → Set as wallpaper**, then pick **Lock screen**, **Home screen** or both.
3. Suggested: **sunset** on the lock screen and **night** on the home screen. In the light mock-up they are swapped.
4. *Settings → Wallpaper and style → Color palette* picks colours from the wallpaper for menus and quick settings. Purple or orange works well.

## 2. Icons with Good Lock Theme Park (Samsung's own tool)

1. Install **Good Lock** from the Galaxy Store. It isn't offered in every country; if you can't find it, use the launcher method below.
2. In Good Lock, open the **Make up** tab, then install **Theme Park**.
3. In Theme Park, open **Icon → Create new**.
4. Tap an app, then choose its picture from Gallery. Pick the matching icon from `icons/light` or `icons/dark`. Repeat for each app.
5. Save, then **Apply**.

The menus may be named a little differently depending on your One UI version.

Theme Park's **Theme** tab can also build a full colour theme from the wallpaper: *Create new*, pick `night.png` or `sunset.png`, and choose the colours.

## 3. Without Good Lock: a launcher

Launchers such as Nova Launcher or Smart Launcher (Play Store) let you long-press an app, choose **Edit**, tap its icon and pick a picture from Gallery.

## Colours

| | | | |
|---|---|---|---|
| Night `#1d1838` | Indigo `#2f2a5a` | Violet `#4b3f86` | Lavender `#7a5aa8` |
| Pink `#c26fa8` | Coral `#f08a7a` | Orange `#ffb36b` | Yellow `#ffe08a` |
| Cream `#fff6d6` | Teal `#6fd3c4` | Green `#3d7a3f` | Red `#d9504a` |

## Change it and rebuild

Everything is drawn by `build.cjs`: the wallpapers pixel by pixel, the icons from small text grids (`GLYPHS`, where `x` is the icon colour and `a` the accent colour) and the tile colours in `ICONS`. Change those, then run:

```bash
node pixel-theme/build.cjs
```

The wallpapers and icons only need Node. The preview pictures also need Playwright.

## Selling it in the Galaxy Store

A theme sold in the Galaxy Store has to be built in **Galaxy Themes Studio**, which needs an approved Samsung theme-designer account. These pictures can be imported there as they are.
