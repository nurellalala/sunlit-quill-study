# cottage · a vintage phone theme

Pressed flowers, linen paper, sage and dusty rose, for a Galaxy phone.

![Day](out/previews/preview-day.png)
![Night](out/previews/preview-night.png)
![Quick panel, Settings, keyboard](out/previews/system-day.png)
![Quick panel, Settings, keyboard at night](out/previews/system-night.png)
![Icons](out/previews/icon-sheet.png)

## What's included

| Folder | Files |
|---|---|
| `wallpapers/` | `cottage.png` (painted cottage in a meadow, for the home screen), `journal.png` (scrapbook page with a polaroid, lace doily, stamp and ticket, for the lock screen), `cottage-night.png` (the cottage by moonlight with fireflies, for dark mode). 1440×3200 |
| `icons/garden/` | 22 illustrated icons (rotary phone, pocket watch, teacup, gramophone, flower basket…) on pastel gingham tiles with lace edges, 512×512 |
| `icons/linen/` | the same icons on cream linen tiles |
| `icons/night/` | the same icons on deep sage with a gold edge, for dark mode |
| `widgets/` | `quote.png` (wide, 4×2), `photo.png`, `todo.png` and `night.png` (square, 2×2) |
| `keyboard/` | keyboard backgrounds: `garden` (gingham and wildflowers), `linen` (lace doily), `twilight` (moon and fireflies), 1440×1000 |
| `previews/` | mock-ups of the lock and home screens, quick panel, Settings and keyboard, plus a sheet of every icon and widget |

## What this covers: panel, keyboard and apps

| Part | Covered? | How |
|---|---|---|
| Lock screen and home screen | ✅ | wallpapers |
| App icons | ✅ | Theme Park → Icon, or a launcher |
| Widgets | ✅ | photo widget with the images in `widgets/` |
| Quick panel | ✅ colours | Theme Park → Theme, and for more control Good Lock **QuickStar** |
| Keyboard | ✅ | Gboard with your own image, or Theme Park's keyboard colours on Samsung Keyboard |
| Samsung's own apps (Settings, Phone, Messages, Contacts…) | ✅ colours | Theme Park → Theme |
| Other apps (WhatsApp, Instagram, TikTok…) | ❌ | Samsung themes can't change them; set their own dark/light mode instead |

A paid theme from the Galaxy Store can go further (custom backgrounds inside apps, the Always On Display, sounds). Publishing one needs a Samsung theme-designer account and Galaxy Themes Studio.

## Setup

### 1. Wallpapers
Open a wallpaper in Gallery, tap **⋮ → Set as wallpaper**, then choose Lock screen or Home screen.
Suggested: `journal` on the lock screen and `cottage` on the home screen, or `cottage-night` on both for dark mode.

### 2. Panel, keyboard and Samsung apps: Good Lock → Theme Park
1. Install **Good Lock** from the Galaxy Store. Then, under its *Make up* tab, install **Theme Park**.
2. Theme Park → **Theme → Create new** → pick `cottage.png` (or `cottage-night.png` for dark).
3. It suggests colours from the picture. Tap each section and set these:

| Section | Light (cottage) | Dark (cottage-night) |
|---|---|---|
| Main / accent colour | Sage `#9caf88` | Sage `#9caf88` |
| Background | Linen `#f3ece0` | Moss night `#1f271d` |
| Cards / surfaces | Cream `#fffaf0` | `#2a3427` |
| Text | Ink `#4a3b30` | Paper `#e9dfcc` |
| Quick panel tiles: on / off | `#9caf88` / `#e9dfcc` | `#9caf88` / `#3a4636` |
| Keyboard keys / background | `#fffaf0` / `#e9dfcc` | `#2a3427` / `#1f271d` |
| Highlight (sliders, switches) | Dusty rose `#d4a5a5` or Sage | Sage |

4. **Save → Apply.** The menu names change a little between One UI versions.
5. Optional: Good Lock **QuickStar** sets how see-through the quick panel is, and which icons show in the status bar.

### 3. Icons
Theme Park → **Icon → Create new** → tap an app → pick its picture from `icons/garden`, `icons/linen` or `icons/night` → **Apply**.
No Good Lock? Use a launcher like Nova Launcher: long-press an app, then **Edit → icon → Gallery**.

### 4. Widgets
Long-press an empty spot on the home screen → **Widgets** → **Gallery** (the photo widget; its name differs between One UI versions) → choose a size → pick an image from `widgets/`.
Use the wide size (4×2) for `quote.png` and the square size (2×2) for the others. Any photo-widget app from the Play Store works too.
The layout in the preview, from top to bottom: quote widget, a row of 4 icons, then the photo widget next to 4 icons, then another row of icons.

### 5. Keyboard with a picture
**Gboard** (Play Store) → Settings → **Theme → My image (+)** → pick a file from `keyboard/` → move it into place → turn *key borders* on.
Samsung Keyboard can't take your own picture. It uses the Theme Park colours from step 2 instead.

## Make more pieces with AI

Paste these into Midjourney, DALL·E, Ideogram or Leonardo.

**Wallpaper**
```
cottagecore vintage phone wallpaper, pressed wildflowers on aged linen paper, daisies, lavender, fern, small wild roses, delicate ink line illustration with soft watercolor fills slightly off-register, sage green, dusty rose, butter yellow and cream palette, paper grain texture, botanical journal aesthetic, lots of empty space at the top, calm and airy, vertical 9:20
```
Other scenes (put one in place of the start of the prompt above): `a teacup and an open book on a lace tablecloth by a window` · `a little stone cottage with a climbing rose arch` · `a wicker basket of strawberries and wildflowers on a picnic blanket` · `a vintage envelope sealed with wax and tied with dried lavender`

**Icon** (change the part in [brackets])
```
cottagecore app icon of a [teapot], hand-drawn ink line art with a soft watercolor fill, on a rounded square pastel [sage green] tile with a dashed stitched border, linen paper texture, vintage botanical style, centered, flat, no text, plain background
```

**Keyboard**
```
cottagecore keyboard background, wide 3:2, faint pressed flowers and fern leaves around the edges, aged linen paper, cream and sage, very soft and low contrast so the keys stay readable
```

Midjourney: add `--ar 9:20 --style raw` for wallpapers and `--ar 1:1` for icons. Use the same `--seed` for every icon so they match.
Negative prompt: `photo, 3D, glossy, neon, harsh contrast, text, watermark, clutter`

## Change it

Everything is drawn by `build.cjs`: the flowers (`makeBotany`), the painted landscape (`landscape`, `cottage`), the scrapbook lock screen (`journal`), the widgets (`widget`), the icon illustrations (`ICON`), the tile colours (`TILE`) and the palette (`C`, `MAT`). The script fonts (Dancing Script, Caveat) are in `fonts/` under the SIL Open Font License. Rebuild with:

```bash
node cottage-theme/build.cjs
```
