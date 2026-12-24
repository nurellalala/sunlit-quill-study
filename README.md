# nurel’s nook

*study desk & book studio*

![The desk](docs/desk.png)

A single-page app for studying and writing at a cosy painted desk. It combines:

- **The desk.** A painted desk picture (the bundled study desk, or your own) that comes alive:
  - **The clock** shows the Pomodoro timer on its blank face: click to start or pause.
  - **The laptop** shows your manuscript, a course or today's calendar and classes on its screen, warped to the screen's angle. The manuscript tab shows the end of your latest chapter as it looks in the Book Studio: its paragraphs, italics, centred lines and the book's Page style.
  - **The lamp** cycles *warm → focus → off*.
  - **The cat** naps on the desk. Click it and it wakes up, yawns and stretches, stands, and **walks** across the desk to another napping spot. The walk is a four-step cycle that faces the way it's going. It sits and purrs for a moment, then curls up and dozes off again. Its poses are in `assets/desk/cat-*.webp`. On the study desk it has six spots: the notes by the mug, the open notebook, the papers by the pens, the book pile, the green book by the clock and the laptop keyboard. On your own picture it walks along the desk, away from the laptop screen. It stays where it went, even after a reload. You choose its napping spots yourself in *Settings → Background → Adjust spots*: the pink cat is its home spot, and the faded numbered cats are the other places it walks to. Drag them, resize them with the corner dot, remove one with **×**, or add more with **+ Add a nap spot**, on the study desk or on your own picture. *Reset* brings back the default spots. To place things precisely, zoom in with **+ / −** above the picture, Ctrl + scroll or a two-finger pinch (up to 500%), drag an empty part of the picture to move around, and press **Fit** to see it all again.
  - **The notebook** opens the quick-note scratchpad, and **the mug** steams.
  - **Ambience.** Dust motes drift through the lamplight. Optional procedural ambience plays rain, room tone and the odd page turn.
  - **Clean desk** (on by default, `P` or the eye button toggles it): the desk shows no buttons, just the clock with your Pomodoro time. Move the mouse to the top edge (or tap it on a phone) and the top bar slides in. Laptop tabs appear when you hover the laptop. Reminder banners still show.
- **Pomodoro & writing sprints.** Presets of 25/5, 50/10 and 90/20, or custom minutes, with long breaks every N sessions, a session counter and a brass chime. When a focus session or sprint ends, the break starts by itself (switch it off in the timer drawer); starting the next focus session by itself after a break is a separate switch, off unless you turn it on. **Session goal** (in the timer drawer: Off, 2, 4, 6, 8 or your own number): when that many focus sessions are done today, the timer stops, even with auto-start on, and offers a long break or *Keep going*; the counter shows *2 / 4 today*. **Pop out** (in the timer drawer) opens a small timer window that stays on top of your other apps in Chrome or Edge on a computer (elsewhere it's a small separate window): time with a progress ring, start/pause, reset, skip, Focus/Short/Long, today's sessions and the song that's playing. It's the same timer, so the main window and the pop-out follow each other. Below the timer, **Today** turns it into a small dashboard. It shows time studied today, split by subject, with a *Studying* menu to switch subject. It lists today's classes (*now* or *in 20 min*), tasks due in the next three days or overdue, which you can tick off right there, and the next dates on your calendar with countdowns. The *Today* arrow folds it away, leaving just the timer. Sprint mode counts the words you type in the manuscript editor and logs them to the book. Starting, pausing or resetting the timer while you write keeps the manuscript where you scrolled it.
- **Study time** (Courses → *Study time*). Under *Studying* in the timer drawer, pick the course you're working on (or *General*); it lists the current semester's courses (all courses when no semester is current). Every focus session is added to that course, and the desk clock shows it (*Focus · PSY 230*). The Study time tab shows one bar per day for a month, or one per month for a year, with arrows to look back. Each bar is split into your courses' colours, and the legend gives each course's total for that period. Hover over a bar for that day's breakdown. You also see your total, daily average, best day and study days, and *Show as list* gives a table with a column for each course. Each course page shows *studied this month*. A session you stop early or skip still counts the minutes you did (one minute or more). Breaks and writing sprints don't count. Sessions from before this update are shown as *General*.
- **Book Studio.** Opens on **your bookshelf**: every book stands as a spine on a painted wooden shelf with gold edging, little flowers at its ends, and a carved wooden post holding up the end of the row (a painted cloth spine with gold bands and flowers, its title down the middle, a little thicker as it grows, and a gold line at the foot showing how far the draft is; pick the spine design under the cover in the book's Overview). Point at a spine to pull it out and see its cover, words and progress; click it to open the book, and *‹ Bookshelf* at the top takes you back. Book projects with title, tagline, synopsis (with **bold**, *italic* and underline: the B / I / U buttons above it, or Ctrl+B / Ctrl+I / Ctrl+U), cover upload, status, word goal and progress, genres as tidy bubbles (type one and press Enter or comma), a chapter-based manuscript and a 14-day word chart.
  - **Progress bars** (books on the shelf, the book's word count, a course's tasks) fill in when you open them, light up dots at 25 / 50 / 75%, and show the percentage. Hover one (or tab to it) for the numbers: words left and the next milestone for a book, tasks left for a course. At 100% the bar glows with a ✓. The timer drawer's bar has the same moving shine.
  - **Manuscript formatting.** A toolbar with a **text size** menu (Small, Normal, Large, Larger, Huge: select text first, or pick one and type), **bold**, *italic*, underline, strikethrough, headings, quotes, lists, scene breaks (✦), **em dash — and en dash –** (buttons, or type two hyphens -- for —, and a hyphen with a space on each side for –; Ctrl+Z turns it back; also in the synopsis), align left/centre/right/justify, and **left-to-right / right-to-left** paragraphs for Arabic. Arabic text uses the *Amiri* font. Pasting from Word or Google Docs keeps bold, italics and paragraphs and drops the rest. Word counts and sprints count the text only. **A− / 100% / A+** zooms the whole page for easier reading (kept on this device; your text sizes stay as they are). **Page** (first button on the toolbar) sets the look of every chapter of the book at once, with no need to select text: text size (Small / Normal / Large), alignment (Left / Center / Right / Justified), line spacing (Tight / Normal / Loose) and paragraphs (space between, or the first line indented like a printed novel). Words you sized or aligned yourself keep it; *Clear word sizes in this chapter* hands them back to the page style. The size menu on the toolbar names the page size (e.g. *Small (page)*) and offers sizes around it. Text pasted from Word or Google Docs takes the page style too (centred and right-aligned lines keep theirs). The writing page fills the window under the toolbar and scrolls on its own, so the toolbar stays in view. On a wide screen the chapter title, toolbar and page stay pinned while you scroll the chapter list, and a long list has a second **New chapter** button at the bottom.
  - **Compile** (under the chapter list) puts the finished manuscript together as one file: **PDF** (opens the print window; choose *Save as PDF*), **Word (.doc)** (opens in Word, Google Docs and LibreOffice), **E-book (.epub)** (Apple Books, Google Play Books, Kobo, Calibre, and Kindle through *Send to Kindle*; your cover picture becomes its cover, with a clickable contents list and the book's title, author, synopsis and genre filled in) or **plain text**. Choose a title page (title, tagline and your author name), a table of contents, chapter titles, each chapter on a new page, the font (book serif, Times New Roman or sans) and A4 or Letter paper, and tick which chapters to include. Text size, alignment, line spacing and indents follow the book's *Page* style. Your choices are remembered for each book.
  - **Characters.** Role, traits, relationships, quote and aesthetic, plus a plot twist that is blurred as a spoiler until you click it. Rearrange characters by dragging a card by its dotted grip (left of the name, works with a finger too) or with the ‹ › arrows on the card.
- **Playlists** (its own section in the top bar). A **record shelf**: every playlist is a cover with a record peeking out that spins while it plays. The cover is your own picture if you upload one; otherwise a Spotify / SoundCloud / YouTube-video link's own artwork (fetched once while online and kept for offline), otherwise the book's cover picture, otherwise a drawn sleeve (moon, arched window, the book's name and the playlist title) in the book's colour or the mood's (gold and green for *Nasheed*, blue for *Rainy*…). Two tabs: **Study** and **Book Soundtracks**: *All books* puts every soundtrack on one shelf with a tag for its book (tap the tag to see just that book); *Group by* can split the shelf by book, mood, character or chapter. Tap a cover to open its page: **Play all**, **Shuffle**, the song list (drag the ⋮⋮ handle to reorder), **Add songs** (upload several audio files at once, which work offline, or paste Spotify / YouTube / .mp3 links), edit, change cover.
  - **Now-playing bar** at the bottom of every section: play/pause, previous, next, shuffle, repeat (playlist / one song / off) and a progress bar you can tap to jump. Music keeps playing while you move around the app, and phone lock-screen and headphone buttons work for uploaded songs. Spotify / YouTube / SoundCloud links play in a small player docked in the bar, which also stays open between sections; the bar's play/pause button and focus music control it too (when online; if the service's player script can't load, press play inside the player). In clean-desk mode the bar slides away and the music keeps going. Songs from your list keep going one after another in a background browser tab or behind another app: Spotify and YouTube songs load into the same docked player, which the browser lets keep playing, and while such a list plays the app plays a 20 Hz hum far below hearing, so the browser does not slow the app down between songs. Pressing next on a Spotify song keeps asking Spotify to play until the new song really starts (its player sometimes ignores the first try). Closing and reopening the app (or refreshing) brings back the song you were on, paused, ready to start again from 0:00.
  - **One song list per playlist.** A playlist made from a Spotify link opens with **Paste from Spotify** ready, so you can bring its songs into the list. Until it has songs of its own, *Play Spotify playlist* plays the whole playlist from Spotify in the player bar; once it has songs, only *Play all* and *Shuffle* are shown.
  - **Paste from Spotify** (*Add songs → Paste from Spotify*): in the Spotify app on a computer, open the playlist, click a song, press Ctrl+A then Ctrl+C (⌘ on Mac), and paste. Every song becomes a song in your own list ), so you get Play all, shuffle, reordering, the queue and focus music with them, and the next song starts by itself when one ends. YouTube and SoundCloud links (one per line) work too.
  - **Song names**: the app looks each song's title up from its link while online (Spotify's own lookup first, then the open noembed.com one, because Spotify sometimes blocks web pages from asking). Spotify never gives the artist that way. If the Spotify app copied named links, title and artist come straight from the paste. Anything still missing shows as *Song 1, Song 2…* with a *Look them up again* link; tap the pencil on a song to type its title and artist yourself.
  - **Full Spotify player (Spotify Premium)**: the small Spotify player that sits in the page can wait until you come back to the tab before starting the next song. On a playlist page, *Use the full Spotify player* signs in to Spotify once more for permission to play (your Spotify developer app needs *Web Playback SDK* ticked next to *Web API* in its settings), and then Spotify songs play through Spotify's own player inside the app (Spotify's Web Playback SDK). The sound comes from the page itself, so songs keep following one another in a background tab. The bar then works as it does for uploaded songs: progress bar you can tap to jump, time, shuffle and repeat. The Spotify app doesn't need to be open. After reopening the app it starts the same song again from 0:00; when focus music comes back after a break it carries on from the same second; on the playlist page the button says *Resume* then (tap song 1 to start over). If Spotify refuses (no Premium, the SDK not ticked, an unsupported browser), the app goes back to the small player by itself and the playlist page shows Spotify's reason with a *Try again* button. The web version only.
  - **Connect Spotify** (for artists and whole playlists): *Get artists from Spotify* under the song list (or *Import the whole playlist from Spotify* in the paste box) walks you through a one-time setup. At developer.spotify.com/dashboard, create an app, add the redirect URI the app shows (`https://nurellalala.github.io/sunlit-quill-study/` on the web version), tick *Web API*, and paste its Client ID. After a Spotify sign-in, every Spotify song gets its title and artist, and a playlist link can be imported in one go. The sign-in stays in this browser only (it isn't part of the Drive backup). It works in the web version, not in the desktop file. A new Spotify app is in development mode, so only your own Spotify account (and any you add under *User Management*) can sign in to it. Spotify's own editorial playlists can't be imported by new apps; your own playlists can.
  - **Queue** (the ☰ button in the bar): for your own songs it lists *Now playing*, *Up next* and what comes after a repeat, in shuffle order if shuffle is on; tap a song to jump to it. For a Spotify / SoundCloud list it opens the docked player tall, showing that service's own track list; for YouTube, use the list button inside its player. (The app can't read the songs of a Spotify list itself: that would need a Spotify developer login.)
  - **Focus music**: pick a playlist (on the Study tab or in the timer drawer) and it starts when a focus session or writing sprint starts, pauses on breaks and carries on from the same song and second when the next focus starts. Switching to a different playlist yourself (its ▶ or *Play all*) always starts it from song 1, at 0:00 (even after closing the bar or reopening the app), for uploaded songs and for Spotify / YouTube / SoundCloud lists. Your first new study playlist is chosen automatically, and if you start a focus session with focus music off, the app says once where to turn it on. Starting the timer during a break stays quiet.
- **Calendar & Important Dates.**
  - Month and week views with markers for each category. Click a day to see or add items.
  - **Colours**: a date or task that belongs to a course uses the course's colour (the same as its folder; changing the folder's colour in Folders changes the course's too). Google calendars named after a course (e.g. a calendar called *MAT530*) take that course's colour as well, and so does any Google event whose title has a course's code or full name in it (*MAT560 Lecture*, *Test 1 — Discrete Maths*), so classes, tests and finals match the colour set in Courses. Other dates use their type's colour. The colour key under the calendar lists only what's on show that month or week, grouped as *Courses*, *Dates*, *Breaks* and *Other*.
  - **Hijri dates**: each day shows its Hijri date in the corner (the month's name on the 1st, e.g. *1 Rejab*), the title shows the Hijri months on screen (*Jamadilakhir – Rejab 1448 H*), and the day list shows the full Hijri date. It uses the browser's Umm al-Qura calendar with Malay month names. Because moon sighting in Malaysia can start a month a day earlier or later, the small *Hijri* menu under the title shifts it by one or two days, or turns it off.
  - **Islamic days** are marked from the Hijri dates (☾ in green): Awal Muharram, Hari Asyura, Maulidur Rasul, Israk dan Mikraj, Nisfu Syaaban, Awal Ramadan, Nuzul Al-Quran, Hari Raya Aidilfitri, Hari Arafah and Hari Raya Aidiladha. They move with the Hijri adjustment, and a day already in a Google holidays calendar isn't shown twice.
  - **Haid & qada'** (a card beside the calendar). Tap *Period started today* and *Period ended today* (or log past periods with their dates under *Log & details*). The card shows which day of your period it is, or when the next one is due (from your average cycle and length once two are logged), and the calendar marks period days with a small rose drop (dotted for expected days). Every period day that falls in Ramadan is counted as a fast to replace: the card shows **qada' fasts left**, and *+ Qada' done today* (or any date in the details) logs one done, paying off the oldest Ramadan first. In the details each Ramadan has − and + to correct its count (a period that ended before Subuh, or days missed while ill or travelling), and *Add year* adds an older Ramadan. Before Ramadan the card says how many of its days your period may fall on, so you know what to finish first. The arrow folds the card away. It stays on your device and in backups. **Send period days to Google Calendar** (under *Log & details*, off unless you turn it on) puts your logged periods in the *nurel’s nook* Google calendar as private all-day events called 🌸, shown as free and with no reminders; an ongoing period grows a day at each sync, and turning the switch off removes them on the next sync. Expected days and qada' counts stay in the app. Anyone you share the nook calendar with can see those events.
  - **Sending to Google Calendar**: your dates, course tasks (☐, ✓ when done) and weekly classes go to their own **nurel’s nook** calendar in your Google account, made on the first sync, so you can show or hide them in Google Calendar on their own. **One calendar per course, in its exact colour**: each course gets its own Google calendar, *nook · MAT560* and so on, coloured exactly like the course in the app, holding that course's classes, tasks and dates. Phones show a calendar's own colour exactly (Samsung Calendar can only show 11 colours for single events, but any colour for a calendar), so the colours match everywhere. Renaming or recolouring a course updates its calendar; deleting a course (or emptying it) removes its calendar; dates moved to another course move calendars. Everything else (breaks, period days, dates without a course) stays in *nurel’s nook*, in the closest of Google's 11 classic colours; **Exact colours for dates without a course** (Settings → Google) uses Google's event labels there instead, which only the Google Calendar website and app show. The course calendars are found again from another computer. A new calendar may need ticking once in Samsung Calendar's calendar list. Google events you colour with a custom colour in Google show that colour here too. Changing a course's colour recolours its events in Google on the next sync. Classes repeat weekly between their semester's start and end dates (a semester without dates doesn't send its classes). Changing something in the app updates it in Google and deleting it deletes it there. Dates that older versions put in your main calendar are moved over. **Automatic sync** (Settings → Google, on by default): changes go a few seconds after you make them and Google's events are fetched every half hour while Google's sign-in is fresh (an hour after connecting or syncing); after that the app asks at most once a day with a *Sync now* button. The first sync after this change asks Google for one more permission, *Make secondary calendars*.
  - **Google Calendar sync brings in every calendar ticked in Google Calendar** (your own, course calendars, birthdays, *Holidays in Malaysia*…), from two months back to eight months ahead, each in its Google colour, with one legend entry per calendar. The first sync after this change asks Google for the extra permission *See all your calendars*.
  - **Deleting a course or book deletes its dates too** (its classes, tasks, exams and deadlines; for a book, its characters and dates). Hours studied for a deleted course still count as general study. Leftovers from courses or books deleted earlier are cleared when the app opens.
  - **Start and end times**: an event can have a time range (*Time: 8:00 to 10:00*); it shows as *8:00–10:00* on the calendar, in the day list, the tracker, course pages and on the laptop. The end time is optional (a deadline can just have 23:59). Tick **All day** for a date with no set time; it shows as *All day* in the day list. Google sync, Google events and imported `.ics` events keep the end time.
  - **Events over several days** (a trip, exam week, a retreat): set *Last day* in the event editor and it's drawn as one connected bar across the days, wrapping to the next week, with *day n of m* on it, in the month view, the week view and the agenda. Google events and imported `.ics` events that span days show the same way.
  - The Important Date Tracker shows live countdown badges (*Today*, *Tomorrow*, *N days*, *overdue*), tags (*Course Deadline*, *Exam*, *Book Milestone*, *Personal*), checkboxes and filters.
  - **Reminder lead times** per date: *On the day*, *1 day*, *3 days*, *1 week* before, or custom hours/days. Reminders use **Web Notifications** when allowed. Otherwise, or as well, they appear as an in-app banner. Each reminder fires once.
- **Class schedule** (Courses → *Schedule*). A weekly timetable: add a class with its course, days, start and end time, type (lecture, tutorial, lab, seminar, halaqah…) and room. Click an empty spot in a day to add a class at that time, or a class to edit it. **Cancelled or online classes**: click a class and, under *On <date> only*, choose *Cancelled* or *Online* (with that day's meeting link and a note); the week arrows above the timetable let you mark next week's too. A cancelled class can get a **replacement class**: tick *Replacement class* and set its date, times, room or online link; it shows on that day in the timetable (marked *Replacement*), on the laptop and in the Today pop-out, the cancelled one says *Cancelled → (date)*, and in Google Calendar it's its own event, *(replacement)*. A class that is always online gets *Always online* and its meeting link. Cancelled classes are struck through on the timetable, the laptop and the Today pop-out, and online ones say *online* (with the link in the pop-out). In Google Calendar a cancelled week is taken out of the weekly series and an online week becomes its own event with the link. Only classes of the semester you're in show: a semester's classes run between its dates, or, without dates, while it's the current semester. **Breaks**: in a semester's edit form (the pencil), add **Holiday**, **Mid-semester break** and **Study break** with their dates (and a name if you like). No classes show on those days, in the timetable, on the laptop, in the Today pop-out or in Google Calendar (the weekly series skips them). From the study break on, classes stop for good: on the calendar a course's Google events show only if they look like a final paper (*final*, *exam*, *peperiksaan*, *paper*, *kertas*). During a holiday or mid-sem break a course's lectures and tutorials are hidden but tests, quizzes and deadlines still show. Breaks are drawn as striped bars on the calendar, and go to the *nurel’s nook* Google calendar as all-day events in their colours (shown as free), so they appear in Google Calendar and on your phone too. **Take my Google class events off during breaks** (Settings → Google, off unless you turn it on) does the same in Google itself for classes in your own Google calendars (for example a calendar per course, like *MAT560*): on break days, and from the study break on except finals, those class sessions are cancelled in Google, so Samsung Calendar and the Google Calendar app on your phone follow. Only single sessions of repeating events in calendars you can edit are cancelled, never a whole series; tests and deadlines are kept. Each one is remembered, and moving or removing a break, or switching this off, brings it back at the next sync. Subscribed calendars you can't edit are only hidden in the nook. Today is highlighted with a red *now* line, the next class is shown at the top, each course page lists its class times, and today's classes appear on the laptop.
- **Courses** (its own tab). The front page, **All courses**, groups your courses by **semester**. Each semester is a row of course cards that scrolls sideways, with tasks done, the next deadline and the time studied this month. Use **+ Semester** to add one (dates are optional; with dates, the semester you're in becomes current by itself). Drag a card to another semester or along its row, or pick a semester in the course's edit form. The arrows reorder semesters, the pencil renames one, and *Set as current* marks the one you're in. Deleting a semester keeps its courses under *Not in a semester*. The pills at the top show the current semester's courses. Pick a course to see one page with everything for it: tasks done and the next deadline, a task list with due dates, **Exams & deadlines** (they appear on the calendar and get reminders), and the course's **Files**. Click any file to open it: PDFs, images, text, audio and video preview right there, and everything has a Download button. The ⛶ button (or **F**, or double-clicking a picture) shows a PDF, picture, video or text file **full screen**; Esc goes back. Upload with the button or by dropping files on the Files card, or add a link. **Sort** the files by *Name* (A → Z, with numbers in order so *Week 2* comes before *Week 10*), *Date added*, *Type* or *Size*; the small arrow beside it flips the order. Folders uses the same sort, and the app remembers your choice.
- **Course & Book Folders.** Every course and every book gets its own folder automatically, and you can add custom folders. You can upload any file (stored in **IndexedDB**), add links and write notes. You can preview images, PDFs, text, audio and video, search, filter by type, move and rename. Drag and drop is supported.
- **Background.** The default is the painted **Study desk** (`assets/bg/study-desk.webp`): a desk by a window over a city at night, with a lamp, a laptop, a round gold clock, an iced coffee, books and an open notebook. The timer sits in the gold clock, the laptop screen shows the app, the cat naps on the notes by the mug (or the open notebook, the papers by the pens, the book pile, the green book by the clock or the laptop keyboard), and the lamp, notebook and mug are clickable. In *Settings → Background* you can **upload your own desk picture**. It is used exactly like the study desk (no extra desk items are drawn on top), as long as it has an **empty clock face**, an **empty laptop screen** and a **lamp**: the app finds them by itself (`js/detect.js`) and puts the timer on the clock, the laptop view on the screen and the light switch on the lamp. If something is missed or a little off, **Adjust spots** lets you drag the clock, the screen's four corners, the lamp, the cat, and optionally a notebook and a mug onto the picture. Uploads are stored in IndexedDB and included in backups. *Show* picks which part of the image stays visible.
- **Glass look.** Every panel and card is frosted glass over your desk picture, in light and dark mode (`css/glass.css`).
- **Light and dark.** *Settings → Appearance* has **Light**, **Dark** and **Match my device**, and the sun/moon button in the top bar switches instantly. Both follow the colours of your picture.
- **Text size.** *Settings → Appearance → Text size*: Small, Normal, Large, Larger or Largest. Everything grows except the desk picture and the top bar. The desktop file, the phone and the browser each remember their own size.
- **Colours from your picture.** With **Match app colours to the picture** on (the default), the app picks up to five colours from the picture and recolours the menus, panels, cards, text and buttons to match, so a green picture gives a green theme (`js/theme.js`). **Soft / Rich / Vivid** sets how strongly. **Button colour** sets the colour of buttons, tabs and highlights on its own: *Auto* follows the picture, or tap one of the picture's colours, a preset (brass, rose, lavender, evening blue, teal, sage, terracotta), **+** for any colour (type a code or use its dropper), or *Pick from screen* (Chrome and Edge) to take a colour straight from the desk. The colour keeps the lightness you pick, and text on dark buttons turns white. While you pick, the blur clears and the settings window fades so the whole desk is visible. **Keep in view** (Top / Middle / Bottom) picks which part of the picture stays visible when the screen is a different shape from it. The swatches show the app colours and the colours found in the picture.
- **Backups.** *Settings → Export backup* saves everything, including uploaded files, to a single JSON file. *Import* restores it.
- **Start fresh.** *Settings → Start fresh* removes every book, playlist, song, course, class, date, folder and file (the examples included) so you can fill the app with your own. Settings stay: background, colours, light/dark, text size, timer lengths and Google set-up. *Erase all data and settings* resets everything.
- **Google Calendar & Google Drive** (optional, *Settings → Google Calendar & Drive*). Calendar and Drive connect **separately, so each can use a different Google account** (for example a student account's calendar and a personal account's Drive; *Use another account* switches). *Sync calendar* copies your dates to that Google Calendar (with their reminders, updated on each sync) and shows your Google events in the app's calendar. *Back up to Drive* saves the full backup in the app's private Drive folder, and *Restore from Drive* brings it back. **Daily automatic backup** (on by default; switch in the same Settings section): once a day, while the app is open on its web address, the backup is saved to the Drive account you connected. If Google's one-hour sign-in has run out, the app asks once that day with a *Back up now* button (one click). The desktop file can't sign in to Google, so it doesn't back up automatically. The app's Google Client ID is built in, so every browser and phone is ready: just press Connect. Without it, *Download dates as .ics* gives a file that Google Calendar, Apple Calendar or Outlook can import.
- **Import from Google Calendar, no sign-in** (*Import .ics* on the Calendar page, or in Settings). In Google Calendar on a computer, open ⚙ *Settings → Import & export → Export*; it downloads a `.zip`. Choose that `.zip` (or any `.ics` file) in the app. Events from the last 30 days up to a year ahead are added, with repeating events expanded, Google reminders kept, and exams, deadlines and classes recognised from their titles. Importing again only adds new dates. This works in the desktop file and offline too.
- **Fonts.** Playfair Display and Amiri (for Arabic) are the main fonts. They are stored in the app (`assets/fonts/`), so they work offline and on the desktop file.
- **Updates itself.** The web version (and the installed app) checks for a new version when you open it, when you come back to it, and every 30 minutes, and switches to it by itself, waiting while you type or music plays (or tap *Update now*). The saved desktop file does not update: download it again for new features.
- **Phone app.** Hosted on `https://`, the app can be added to a phone's home screen and opened full screen like an app. It keeps working offline after the first visit (a service worker saves every file, fonts included).

All data stays in your browser (`localStorage` for data, `IndexedDB` for files). There is no server and no account. Google is only contacted if you connect it.

---

## Save it to your desktop

**`desktop/nurels-nook.html`** is the whole app in one file (scripts, styles and pictures inside). Download it, put it on your Desktop (or anywhere), and double-click to open it in Chrome, Edge or Firefox. Nothing to install.

- Your books, dates and files are saved in that browser, for that file. Keep the file in the same place and open it with the same browser so it finds your data again.
- It is a separate copy from the one at `http://localhost:5173`: move your data across with *Settings → Export backup* there and *Import backup* in the desktop file.
- Everything works offline, fonts included.
- YouTube won't play inside a page opened as a file, so in the desktop file YouTube links show an *Open in YouTube* button instead. Spotify plays inside it; log into Spotify in the same browser for full songs (otherwise Spotify plays 30-second previews).
- Google Calendar and Drive sign-in only work from a web address (Google doesn't allow it from a file). On the desktop file, bring your Google dates in with *Import .ics* (Google Calendar → *Settings → Import & export → Export*), send dates out with *Download dates as .ics*, and use *Export backup* for backups.
- To rebuild it after changing the code: `npm install` then `npm run build:desktop` (writes `dist-desktop/nurels-nook.html`).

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

`npm run build` creates a static `dist/` folder with Vite (with relative paths, so it works in any folder), which you can host anywhere (GitHub Pages, Netlify, etc.). It includes the offline service worker (`sw.js`, made from `pwa/sw.js`) and the home-screen icons and manifest (`public/`).

## Put it on your phone

1. Host the `dist/` folder on any `https://` address (for example GitHub Pages: push `dist/` to a `gh-pages` branch and turn on Pages for it).
2. Open that address on your phone once while online.
3. **iPhone (Safari):** Share → *Add to Home Screen*. **Android (Chrome):** ⋮ → *Install app* (or *Add to Home screen*).
4. Open it from the home screen. It runs full screen and works offline. When you are online it picks up new versions by itself.

> **Old lamp icon on an installed app?** Apps installed before the cat icon keep the old picture until the browser checks again. The icon files now have new names (`public/icons/cat-*.png`), so Chrome and Edge offer to update the icon the next time the app opens while online. If it still shows the lamp, uninstall the app (right-click the shortcut → *Uninstall*, or in the app: ⋮ → *Uninstall*) and install it again from the web address.

The phone keeps its own copy of your data. Move data between devices with *Export backup* / *Import backup*, or *Back up to Drive* / *Restore from Drive*. To use Google sign-in from the phone address, add that address to your Client ID's *Authorized JavaScript origins*.

> **Notifications:** browsers only allow notifications on `https://` or `http://localhost`. Click **Enable reminders** on the Calendar page (or use Settings) and accept the permission prompt. If you decline, reminders still show as in-app banners while the tab is open. Browsers cannot deliver reminders while the tab is closed; doing that would need a push server.

### Connecting Google (Calendar + Drive)

Google only lets a web page use your Calendar and Drive through a *Client ID* that you create once:

1. Open <https://console.cloud.google.com/> and create a project (any name).
2. In **APIs & Services → Library**, enable **Google Calendar API** and **Google Drive API**.
3. In **OAuth consent screen**, choose *External*, fill in an app name and your email, and add **every Gmail you'll connect** (the Calendar one and the Drive one) under **Test users**.
4. In **Credentials → Create credentials → OAuth client ID**, choose *Web application*. Under **Authorized JavaScript origins** add the address you open the app at, for example `http://localhost:5173` or your GitHub Pages address.
5. The web version already has its Client ID built in (`DEFAULT_CLIENT_ID` in `js/google.js`); to use a different one, paste it under *Settings → Google Calendar & Drive → Client ID*. Then press **Connect Calendar** and **Connect Drive** and pick an account for each. One Client ID works for all your accounts.

The app asks for two permissions: *see and edit events on your calendars* (to add your dates and show your events) and *its own app data in Drive* (it cannot see your other Drive files). The sign-in lasts about an hour; press Connect again after that.

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Start/pause the timer (on the desk) |
| `T` | Open the Desk Clock drawer |
| `N` | Toggle the quick-note scratchpad |
| `L` | Cycle the lamp |
| `P` | Clean desk on/off (keep the top bar visible) |
| `1`–`6` | Desk · Book Studio · Playlists · Courses · Calendar · Folders |
| `Esc` | Close modal/drawer → back to desk |

---

## Project structure

```
sunlit-quill-study/
├── index.html          # shell: scene, HUD, view containers, toasts, modals
├── vite.config.js      # web/phone build (adds the offline service worker)
├── vite.desktop.config.js # single-file desktop build
├── pwa/sw.js           # offline service worker template
├── public/             # manifest + home-screen icons
├── desktop/nurels-nook.html # ready-made single-file app
├── assets/
│   ├── bg/study-desk.webp # the default painted desk picture
│   ├── desk/           # the cat (sleeping + awake, transparent WebP)
│   └── fonts/          # Playfair Display + Amiri (woff2, works offline)
├── css/
│   ├── fonts.css       # @font-face for the bundled fonts
│   ├── base.css        # design tokens, typography, buttons, forms, cards, modal, toast
│   ├── scene.css       # desk stage, clock face, cat, steam, laptop UI
│   ├── music.css       # Playlists shelf, playlist page, now-playing bar
│   ├── panels.css      # HUD, drawer, scratchpad, Studio, editor, Courses, schedule, Calendar, Folders
│   └── glass.css       # glassmorphism: frosted panels and cards in light and dark mode
└── js/
    ├── main.js         # entry: mounts everything, routing, keyboard shortcuts
    ├── store.js        # app state (localStorage), seed data, domain helpers, constants
    ├── db.js           # IndexedDB blob storage (uploads, covers, audio) + object URLs
    ├── router.js       # hash router: #/desk, #/studio/<tab>, #/music, #/courses/<courseId|schedule>, #/calendar, #/vault/<folderId>
    ├── ui.js           # toast(), modal(), confirmBox(), promptBox(), formData()
    ├── util.js         # dates, formatting, escaping, PRNG, download helpers
    ├── icons.js        # inline SVG icon set
    ├── audio.js        # Web Audio: chime, page turn, purr, meow, rain/room ambience
    ├── scene.js        # the desk stage: places the props on the picture's spots, dust, interactions
    ├── scene-art.js    # desk picture paths + SVG overlays (clock face, steam)
    ├── spots.js        # where the clock, screen, lamp, cat… sit on the picture
    ├── detect.js       # finds the blank clock face, blank screen and lamp in an uploaded picture
    ├── spot-editor.js  # Settings → Adjust spots (drag the spots onto the picture)
    ├── background.js   # which picture is shown (study desk / upload) + its theme
    ├── theme.js        # automatic colour theme read from the background picture
    ├── laptop.js       # quick-view portal on the desk laptop
    ├── scratchpad.js   # floating sticky-note scratchpad (file notes into folders)
    ├── hud.js          # top bar, timer drawer, settings & backup modal
    ├── timer.js        # Pomodoro + writing-sprint engine (timestamp-based, survives reloads)
    ├── reminders.js    # lead-time reminder engine + Notification API / banner fallback
    ├── backup.js       # JSON export/import including IndexedDB files
    ├── google.js       # Google sign-in, Calendar sync, Drive backup, .ics export
    ├── ics.js          # import .ics / Google Calendar export .zip (no sign-in)
    ├── studio.js       # Book Studio: overview, manuscript, characters
    ├── music.js        # Playlists section: record shelf, playlist page, add/reorder songs
    ├── spotify.js      # Spotify sign-in (your own Client ID): artists and playlist import
    ├── player.js       # the one music player: queue, shuffle, repeat, docked Spotify/YouTube player
    ├── nowplaying.js   # now-playing bar, queue + focus music (follows the Pomodoro)
    ├── popout.js       # pop-out Pomodoro window (Document Picture-in-Picture)
    ├── embedctl.js     # play/pause for docked Spotify/YouTube/SoundCloud players (their own player scripts)
    ├── embed.js        # Spotify/YouTube/SoundCloud links → players, playlist covers
    ├── editor.js       # manuscript formatting: toolbar, commands, clean paste
    ├── compile.js      # compile the manuscript to PDF (print), Word .doc, EPUB or plain text
    ├── epub.js         # EPUB 3 e-book builder (with a small zip writer) for Compile
    ├── courses.js      # Courses: per-course tasks, exams & deadlines, files (click to open)
    ├── schedule.js     # weekly class timetable
    ├── calendar.js     # month/week calendar, Important Date Tracker, course-date editor
    ├── coursematch.js  # which course a Google event belongs to, and the break rules for it
    ├── haid.js         # haid (period) log, predictions and Ramadan qada' fasts (calendar card)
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
- **Use a different default desk picture:** replace `assets/bg/study-desk.webp` (keep the clock face and laptop screen blank) and update `SCENE_SPOTS` in `js/spots.js` (the picture's pixel size, then each spot as fractions of the picture; raise `v` so spots adjusted by hand for the old picture are dropped) and the key `'scene:…'` in `bgKey` (`js/background.js`) so the colour theme is worked out again. The easiest way to get the numbers: upload the picture in Settings, fix anything in *Adjust spots*, and copy `settings.spots.custom` from `localStorage`.
- **Tune the detection:** `js/detect.js` joins neighbouring pixels of nearly the same colour into flat regions (outlines stop them), then picks the roundest light region as the clock, the largest four-cornered region as the screen, and the brightest light-under-a-shade spot as the lamp. The thresholds are at the top of each `find…` function.
- **Change the look:** the palette and fonts are CSS variables at the top of `css/base.css` (the automatic theme overrides the colours).
- **Add a new embed provider:** extend `toEmbed()` in `js/embed.js`.
- **Data migrations:** state is versioned (`state.version`). `merge()` in `store.js` fills in new default keys for old saves. Bump the version and transform old data there if you change shapes. (The storage key is still `sunlit-quill-study:v1`, the project's first name, so nothing is lost.)

## Browser support

The app targets current Chrome, Edge, Firefox and Safari. It uses `backdrop-filter`, `color-mix()`, `inert`, IndexedDB, Web Audio and the Notification API, and degrades gracefully where these are missing. Motion is reduced automatically when `prefers-reduced-motion` is set.
