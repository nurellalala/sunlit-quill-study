# lilac · a dreamy phone theme

Wisteria, lavender fields, lilac gingham and silver, for a Galaxy phone. Built from the cottage theme, so the setup steps are the same.

![Day](out/previews/preview-day.png)
![Night](out/previews/preview-night.png)
![Quick panel, Settings, keyboard](out/previews/system-day.png)
![Quick panel, Settings, keyboard at night](out/previews/system-night.png)
![Icons and widgets](out/previews/icon-sheet.png)

## What's included

| Folder | Files |
|---|---|
| `wallpapers/` | `cottage.png` (lilac cottage, lavender fields and a wisteria garland, for the home screen), `journal.png` (lilac scrapbook page, "lilac mornings & wisteria", for the lock screen), `cottage-night.png` (moonlit lavender fields, for dark mode). 1440×3200 |
| `icons/garden/` | 22 illustrated icons on lilac, pink and periwinkle gingham tiles with lace edges, 512×512 |
| `icons/linen/` | the same icons on pale lilac linen |
| `icons/night/` | the same icons on deep violet with a silver edge |
| `widgets/` | `quote.png` (4×2), `photo.png`, `todo.png`, `night.png` (2×2) |
| `keyboard/` | `garden`, `linen`, `twilight` keyboard backgrounds, 1440×1000 |

## Setup

Follow the steps in [`../cottage-theme/README.md`](../cottage-theme/README.md#setup) (wallpapers, Theme Park, icons, widgets, keyboard), using these files and these colours in Theme Park:

| Section | Light | Dark |
|---|---|---|
| Main / accent | Lilac `#b39ddb` (deeper: `#7e66a8`) | Lilac `#b39ddb` |
| Background | Lilac mist `#f6f1fa` | Deep violet `#1e1a2b` |
| Cards / surfaces | White lilac `#fdfbff` | `#2b2540` |
| Text | Plum ink `#3f3350` | Pale lilac `#ece6f5` |
| Quick panel tiles: on / off | `#7e66a8` / `#ece4f3` | `#7e66a8` / `#3a3352` |
| Keyboard keys / background | `#fdfbff` / `#ece4f3` | `#2b2540` / `#1e1a2b` |

Only Samsung's own apps and panels take these colours; apps like WhatsApp and Instagram keep their own look.

The panel mock-up shows plain line symbols because that's what Samsung's quick panel uses. Icon packs change app icons, not panel toggles.

## Change it

`build.cjs` is a copy of the cottage build with the lilac palette (`C`, `MAT`, `TILE`) and wisteria added (`wisteria`, `wisteriaTop`). Rebuild with:

```bash
node lilac-theme/build.cjs
```
