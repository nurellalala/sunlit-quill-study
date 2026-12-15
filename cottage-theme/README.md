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
| `wallpapers/` | `letter.png` (wreath, "slow mornings", for the lock screen), `meadow.png` (wildflowers, for the home screen), `twilight.png` (moonlit garden, for dark mode). 1440×3200 |
| `icons/garden/` | 22 icons on pastel tiles with stitched borders, 512×512 |
| `icons/linen/` | the same icons on cream linen tiles |
| `icons/night/` | the same icons on deep sage, for dark mode |
| `keyboard/` | keyboard backgrounds: `garden`, `linen`, `twilight` (1440×1000) |
| `previews/` | mock-ups of the home screen, lock screen, quick panel, Settings and keyboard, plus an icon sheet |

## What this covers: panel, keyboard and apps

| Part | Covered? | How |
|---|---|---|
| Lock screen and home screen | ✅ | wallpapers |
| App icons | ✅ | Theme Park → Icon, or a launcher |
| Quick panel | ✅ colours | Theme Park → Theme, and for more control Good Lock **QuickStar** |
| Keyboard | ✅ | Gboard with your own image, or Theme Park's keyboard colours on Samsung Keyboard |
| Samsung's own apps (Settings, Phone, Messages, Contacts…) | ✅ colours | Theme Park → Theme |
| Other apps (WhatsApp, Instagram, TikTok…) | ❌ | Samsung themes can't change them; set their own dark/light mode instead |

A paid theme from the Galaxy Store can go further (custom backgrounds inside apps, the Always On Display, sounds). Publishing one needs a Samsung theme-designer account and Galaxy Themes Studio.

## Setup

### 1. Wallpapers
Open a wallpaper in Gallery, tap **⋮ → Set as wallpaper**, then choose Lock screen or Home screen.
Suggested: `letter` on the lock screen and `meadow` on the home screen, or `twilight` on both for dark mode.

### 2. Panel, keyboard and Samsung apps: Good Lock → Theme Park
1. Install **Good Lock** from the Galaxy Store. Then, under its *Make up* tab, install **Theme Park**.
2. Theme Park → **Theme → Create new** → pick `meadow.png` (or `twilight.png` for dark).
3. It suggests colours from the picture. Tap each section and set these:

| Section | Light (meadow) | Dark (twilight) |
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

### 4. Keyboard with a picture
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

Everything is drawn by `build.cjs`: the flowers (`makeBotany`), the wallpapers (`wpMeadow`, `wpLetter`, `wpTwilight`), the icon line art (`G`) and the colours (`C`, `ICONS`). Rebuild with:

```bash
node cottage-theme/build.cjs
```
