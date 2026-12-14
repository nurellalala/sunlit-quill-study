# Sunlit Quill & Study

![The desk](docs/desk.png)

A single-page app for studying and writing at a desk in a grand library reading room. It combines:

- **The desk (first-person view).** A drawn reading room with curved balconies, thousands of book spines, stone columns, wrought-iron railings and distant green lamps. In the foreground is your table with interactive props:
  - **Green library lamp.** Click it to cycle *warm → focus → off*. Focus mode dims the hall and brightens the pool of light on the desk.
  - **Brass desk clock.** This is the Pomodoro timer: click to start or pause.
  - **Two library cats.** One is curled by the lamp and one lounges on the balcony. Both breathe, twitch their ears and react when clicked (they purr and meow, with synthesized sound).
  - **Notebook.** Click it to open the quick-note scratchpad.
  - **Coffee and papers.** The coffee steams and the papers flutter.
  - **Open laptop.** A quick view of your manuscript, a course folder or the calendar.
  - **Ambience.** Dust motes drift through the lamplight and sunbeams. Optional procedural ambience plays rain, room tone and the odd page turn.
  - **Clean desk** (on by default, `P` or the eye button toggles it): the desk shows no buttons, just the clock with your Pomodoro time. Move the mouse to the top edge (or tap it on a phone) and the top bar slides in. Laptop tabs appear when you hover the laptop. Reminder banners still show.
- **Pomodoro & writing sprints.** Presets of 25/5, 50/10 and 90/20, or custom minutes, with long breaks every N sessions, a session counter, a brass chime and auto-start. Sprint mode counts the words you type in the manuscript editor and logs them to the book.
- **Book Studio.** Book projects with title, tagline, synopsis, cover upload, status, word goal and progress, a chapter-based manuscript editor and a 14-day word chart.
  - **Characters.** Role, archetype, traits, relationships, quote and aesthetic, plus a plot twist that is blurred as a spoiler until you click it.
  - **Playlists.** Spotify, YouTube or SoundCloud embeds, or your own track lists (links or uploaded audio files). Filter by *Study Focus* or *Book Soundtrack*, and group by mood, character or chapter.
- **Calendar & Important Dates.**
  - Month and week views with markers for each category. Click a day to see or add items.
  - The Important Date Tracker shows live countdown badges (*Today*, *Tomorrow*, *N days*, *overdue*), tags (*Course Deadline*, *Exam*, *Book Milestone*, *Personal*), checkboxes and filters.
  - **Reminder lead times** per date: *On the day*, *1 day*, *3 days*, *1 week* before, or custom hours/days. Reminders use **Web Notifications** when allowed. Otherwise, or as well, they appear as an in-app banner. Each reminder fires once.
- **Courses** (its own tab). Pick a course from the pills at the top to see one page with everything for it: tasks done and the next deadline, a task list with due dates, **Exams & deadlines** (they appear on the calendar and get reminders), and the course's **Files**. Click any file to open it: PDFs, images, text, audio and video preview right there, and everything has a Download button. Upload with the button or by dropping files on the Files card, or add a link.
- **Course & Book Folders.** Every course and every book gets its own folder automatically, and you can add custom folders. You can upload any file (stored in **IndexedDB**), add links and write notes. You can preview images, PDFs, text, audio and video, search, filter by type, move and rename. Drag and drop is supported.
- **Background.** The default is the painted **Study desk** scene (`assets/bg/study-desk.webp`): the desk is part of the picture, and the timer sits on the painted clock, the laptop view on the painted screen, and the cat on the pink plan note. The lamp, notebook and mug are click spots. In *Settings → Background* you can also pick the *Painted library* (`assets/bg/library.webp`, with separate desk items; its balcony cat meows when clicked), the *Drawn library* (canvas), or *Upload image* to put your own picture behind the desk items. Uploads are stored in IndexedDB and included in backups. *Show* picks which part of the image stays visible. With **Match app colours to the picture** on (the default), the app reads the picture's main colours and recolours the menus, panels, cards and buttons to match, so a green picture gives a green theme (`js/theme.js`).
- **Backups.** *Settings → Export backup* saves everything, including uploaded files, to a single JSON file. *Import* restores it.

All data stays in your browser (`localStorage` for data, `IndexedDB` for files). There is no server and no account.

---

## Run it locally

The app is plain HTML, CSS and ES modules, so there is no build step. ES modules have to be served over HTTP; opening `index.html` with `file://` won't work. Pick one of these:

```bash
cd sunlit-quill-study
```

```bash
python3 -m http.server 5173
```

```bash
npx serve .
```

```bash
npm install && npm run dev
```

Then open <http://localhost:5173> (or the URL printed by your server).

`npm run build` creates a static `dist/` folder with Vite, which you can host anywhere (GitHub Pages, Netlify, etc.).

> **Notifications:** browsers only allow notifications on `https://` or `http://localhost`. Click **Enable reminders** on the Calendar page (or use Settings) and accept the permission prompt. If you decline, reminders still show as in-app banners while the tab is open. Browsers cannot deliver reminders while the tab is closed; doing that would need a push server.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Start/pause the timer (on the desk) |
| `T` | Open the Desk Clock drawer |
| `N` | Toggle the quick-note scratchpad |
| `L` | Cycle the lamp |
| `P` | Clean desk on/off (keep the top bar visible) |
| `1`–`5` | Desk · Book Studio · Courses · Calendar · Folders |
| `Esc` | Close modal/drawer → back to desk |

---

## Project structure

```
sunlit-quill-study/
├── index.html          # shell: scene, HUD, view containers, toasts, modals
├── favicon.svg
├── assets/
│   ├── bg/study-desk.webp # default scene: library + painted desk
│   ├── bg/library.webp # painted library wallpaper (used with the separate desk items)
│   └── desk/           # painted desk props (transparent WebP) + tabletop
├── css/
│   ├── base.css        # design tokens, typography, buttons, forms, cards, modal, toast
│   ├── scene.css       # library scene, desk prop positions, cat & lamp animations, laptop
│   └── panels.css      # HUD, drawer, scratchpad, Studio, Calendar, Folders, responsive
└── js/
    ├── main.js         # entry: mounts everything, routing, keyboard shortcuts
    ├── store.js        # app state (localStorage), seed data, domain helpers, constants
    ├── db.js           # IndexedDB blob storage (uploads, covers, audio) + object URLs
    ├── router.js       # tiny hash router: #/desk, #/studio/<tab>, #/courses/<courseId>, #/calendar, #/vault/<folderId>
    ├── ui.js           # toast(), modal(), confirmBox(), promptBox(), formData()
    ├── util.js         # dates, formatting, escaping, PRNG, download helpers
    ├── icons.js        # inline SVG icon set
    ├── audio.js        # Web Audio: chime, page turn, purr, meow, rain/room ambience
    ├── scene.js        # canvas library backdrop, dust motes, prop interactions, clock face
    ├── scene-art.js    # desk picture paths + SVG overlays (clock face, steam, balcony cat)
    ├── background.js   # which background is shown (painted / drawn / upload) + its theme
    ├── laptop.js       # quick-view portal on the desk laptop
    ├── scratchpad.js   # floating sticky-note scratchpad (file notes into folders)
    ├── hud.js          # top bar, timer drawer, settings & backup modal
    ├── timer.js        # Pomodoro + writing-sprint engine (timestamp-based, survives reloads)
    ├── reminders.js    # lead-time reminder engine + Notification API / banner fallback
    ├── backup.js       # JSON export/import including IndexedDB files
    ├── theme.js        # automatic colour theme read from the background picture
    ├── studio.js       # Book Studio: overview, manuscript, characters, playlists
    ├── courses.js      # Courses: per-course tasks, exams & deadlines, files (click to open)
    ├── calendar.js     # month/week calendar, Important Date Tracker, course-date editor
    └── vault.js        # course/book/custom folders and file management
```

### How the pieces talk

- **State.** `store.js` holds one state object. Call `update(fn)` to change it: the change is saved to `localStorage` and every `subscribe()`r is notified. Pass `{ silent: true }` for keystroke-level edits (the manuscript, the scratchpad) so the view isn't re-rendered while you type.
- **Views.** Each section exports `mount(el)`, which wires delegated event listeners once, and `render()`, which rebuilds its HTML. A view only re-renders while its route is active.
- **Files.** Binary data lives in IndexedDB under keys such as `file:<id>`, `cover:<bookId>` and `track:<trackId>`. Their metadata lives in `state.files`, `book.hasCover` and `track.hasAudio`.
- **Timer.** The timer stores an absolute `endAt` timestamp, so it stays accurate across reloads and background tabs. `onTick(fn)` feeds the clock face, the HUD and the drawer.
- **Reminders.** `reminders.js` runs every 30 s and whenever the tab becomes visible. Each `(event, date/time, lead)` key is logged in `state.reminderLog`, so a reminder fires only once. If you edit an event's date or time, its reminders are armed again. When several lead times have passed at once (for example, after the laptop was asleep), only the most recent one is shown.

---

## Extending it

- **Add an event category:** add an entry to `CATEGORIES` in `js/store.js` (label + colour). It appears automatically in the editor, the calendar and the legend.
- **Add a reminder preset:** add `{ v, u: 'd' | 'h', label }` to `LEAD_PRESETS` in `js/store.js`.
- **Add a tracker tag:** add it to `TAGS` in `js/store.js`. For a badge colour, add `.badge.tag-<firstword>` in `css/base.css`.
- **Add a new section/view:**
  1. Add `<section class="view" id="view-foo" data-view="foo">` to `index.html`.
  2. Create `js/foo.js` exporting `mountFoo(el)` and `render()`.
  3. Register it in `VIEWS` (`js/router.js`), `NAV` (`js/hud.js`) and `renderers` (`js/main.js`).
- **Add a desk prop:** put a transparent PNG/WebP in `assets/desk/`, add its path to `ART` in `js/scene-art.js`, place it in `initScene()` (`js/scene.js`) as a `.prop` with `left`/`bottom`/`width` set in `css/scene.css` (the *positions* block), then wire a click in `wireProps()`.
- **Swap the desk art:** replace any file in `assets/desk/` with your own picture of the same kind (transparent background). The clock face and laptop UI are overlaid by percentage on the blank dial/screen: if your clock or laptop is shaped differently, adjust `.clock-face` and `.lt-screen` in `css/scene.css`. The tabletop (`tabletop.webp`) is stretched to fill the desk. Pictures with a white background can be cut out with any background-remover before dropping them in.
- **Use a different study-desk picture:** replace `assets/bg/study-desk.webp` (keep the clock face and laptop screen blank). If its layout differs, adjust the percentages in the *Study-desk scene* block at the end of `css/scene.css` (`.stage > .clock`, `.laptop`, `.lamp`, `.notebook`, `.coffee`, `.desk-cat`) and `SCENE` (the picture's pixel size) in `js/scene.js`.
- **Change the default wallpaper:** replace `assets/bg/library.webp`. If it has a cat you want clickable, update `ART_CAT` in `js/scene.js` (its position as fractions of the picture).
- **Change the look:** the palette and fonts are CSS variables at the top of `css/base.css`. The library backdrop is drawn procedurally in `drawLibrary()`. Tweak `tiers`, `spineHues` or the column positions to restyle the hall.
- **Add a new embed provider:** extend `toEmbed()` in `js/studio.js`.
- **Data migrations:** state is versioned (`state.version`). `merge()` in `store.js` fills in new default keys for old saves. Bump the version and transform old data there if you change shapes.

## Browser support

The app targets current Chrome, Edge, Firefox and Safari. It uses `backdrop-filter`, `color-mix()`, `inert`, IndexedDB, Web Audio and the Notification API, and degrades gracefully where these are missing. Motion is reduced automatically when `prefers-reduced-motion` is set.
