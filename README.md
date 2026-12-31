# Inkhorn

A worldbuilding companion for people writing books or making games, made to look like a book printed around 1500 and coloured by hand. It keeps the characters, places, events, maps, family trees and drafts of a world in one volume on your own computer.

It works on Linux and Windows. There is no account, it never goes online, and your work is stored in ordinary folders you can copy.

![The title page of the example world](docs/title.webp)

| | |
|---|---|
| ![Timeline](docs/timeline.webp) | ![Map](docs/map.webp) |
| ![A character's page](docs/character.webp) | ![Manuscript](docs/manuscript.webp) |
| ![A stat sheet, in words and numbers](docs/sheet.webp) | ![A branching conversation](docs/tale.webp) |
| ![Relationships, by candlelight](docs/web.webp) | ![Everyone on one stat sheet](docs/compare.webp) |

## What is in it

**The world**
- Pages for characters, places, events, factions, creatures and peoples, objects, cultures, faiths, magic, lore and quests. Rename these, change their fields, or add sections of your own.
- Type `@` and a name to link one page to another. Each page shows where it is mentioned. Rename something and Inkhorn offers to change the name everywhere.
- Stat sheets, as exact or as loose as you like. A line can be a number, dots, a pool such as health, or a sum worked out from other lines; or it can just say “strong enough to demolish walls”. Start from one of nine sheets or make your own, set characters side by side, and roll dice from a line.
- Secrets, which stay out of exports unless you ask for them.

**Charts and maps**
- Timelines with as many lanes as you like, showing events, lifetimes and scenes. The same history also reads as written annals.
- Calendars you can shape: months, weekdays, leap days, moons, seasons and eras.
- A map maker: raise land, colour the ground, draw rivers, roads and borders, place mountains, woods and towns, letter it, pin places to their pages, mark regions and measure journeys. It can raise a whole land by chance, or start from a picture you already have.
- Maps through time: give a pin, border, road or label the years it lasted, then slide or play through the centuries and watch towns come and go.
- Relationship webs, family trees and pinboards.

**The book**
- A manuscript of parts, chapters and scenes, with index cards, an outline, a plot grid, kept versions, find and replace, word counts and a daily goal.
- Footnotes, which come out as real footnotes in Word and OpenDocument, and remarks in the margin, which are only for you. A sandglass times a stretch of writing and counts the words.
- Branching tales: conversations and choices for a game or a gamebook. Passages are joined by choices, which can depend on what the tale remembers. Play them through to test them.
- Appearances: who and what turns up in which chapter.
- Errata: a list of things that can't all be true, such as a deed signed by someone already dead, a parent younger than their child, someone in two places on one day, or a journey too quick for the map. It compares the dates, families, places and scenes you have written down. If something is meant to be odd, let it stand.

**The workshop**
- Your art and pictures, a sketchbook with layers, notes, invented languages with dictionaries, name suggestions, dice and random tables.

## Getting things in and out

| | Out | In |
|---|---|---|
| Text | PDF, Word (.docx), OpenDocument (.odt), EPUB, web page, Markdown, plain text | PDF, .docx, .odt, web page, Markdown, plain text |
| Pictures | in the format you added them; drawings as PNG | PNG, JPEG, WebP, GIF, AVIF, SVG, BMP |
| Maps | PNG picture, or `.inkmap` to edit elsewhere | `.inkmap`, or any picture |
| Charts, webs, trees, boards | PNG or SVG | |
| Branching tales | Ink script, Twine story (.twee), JSON for a game engine, numbered gamebook (any of the text formats), PNG or SVG | Twine (.twee, or a published .html story) |
| Entries, stat sheets, dictionaries | CSV | CSV |
| A whole world | one `.inkhorn` file | `.inkhorn` |

PDFs hold only where letters sit on a page, so bringing one in means working out the paragraphs and chapters again. This works well for ordinary prose, and less well for columns and tables. Scanned pages have no text to read.

## Installing

Download the installer for your computer. Nothing else is needed: everything Inkhorn uses comes inside it, and it never goes online.

| Computer | Download |
|---|---|
| Windows 10 or 11, 64-bit | [Inkhorn-Setup-Windows-x64.exe](https://github.com/resentfuldragon/inkhorn/releases/latest/download/Inkhorn-Setup-Windows-x64.exe) |
| Debian, Ubuntu, Linux Mint, 64-bit | [inkhorn-linux-amd64.deb](https://github.com/resentfuldragon/inkhorn/releases/latest/download/inkhorn-linux-amd64.deb) |
| Any other Linux, 64-bit (no installing) | [Inkhorn-Linux-x86_64.AppImage](https://github.com/resentfuldragon/inkhorn/releases/latest/download/Inkhorn-Linux-x86_64.AppImage) |

These links always give the newest version. The [releases page](https://github.com/resentfuldragon/inkhorn/releases/latest) also has a Windows `.zip` that runs without installing, a Linux `.tar.gz`, and `SHA256SUMS.txt` to check the downloads against.

**Windows**
1. Open `Inkhorn-Setup-Windows-x64.exe`.
2. The installer isn't signed yet, so Windows may show “Windows protected your PC”. Choose *More info*, then *Run anyway*.
3. Choose whether to install for yourself or everyone, and where. On the last page you can put a shortcut on the desktop and start Inkhorn.
4. Inkhorn is in the Start menu. To remove it, use *Settings → Apps → Installed apps → Inkhorn → Uninstall*. Your worlds are kept.

**Debian, Ubuntu and Mint**
1. Open `inkhorn-linux-amd64.deb` with the Software or Package installer, or in a terminal in the folder you downloaded it to run `sudo apt install ./inkhorn-linux-amd64.deb`.
2. Inkhorn is in the application menu (under Office). To remove it: `sudo apt remove inkhorn`.

**Other Linux, without installing**
1. Make the AppImage runnable: right-click it, *Properties → Permissions → Allow executing*, or run `chmod +x Inkhorn-Linux-x86_64.AppImage`.
2. Double-click it. If it says FUSE is missing, install `libfuse2` (`libfuse2t64` on Ubuntu 24.04 and later).
3. An AppImage doesn't add itself to the menu. For that, use the `.tar.gz` instead: unpack it and run `./install.sh` in the folder. It puts Inkhorn in your application menu without sudo; `~/.local/share/inkhorn/app/install.sh --uninstall` removes it.

## Where your work is

In `Documents/Inkhorn`, one folder to a world. Everything you change is saved within a second or so. A copy of the writing and records is set aside when you open a world and every six hours while it is open; go back to one under *Settings → Storage and copies*. To back up, copy the folder or export the world as one file.

Set the environment variable `INKHORN_LIBRARY` to use another folder, such as one on a memory stick.

| | |
|---|---|
| Ctrl K | find anything |
| Ctrl Z, Ctrl Shift Z | undo, redo |
| Alt ←, Alt → | back, forward |
| Ctrl +, Ctrl −, Ctrl 0 | larger, smaller, ordinary size |
| F9 | writing only, in the manuscript |
| F11 | full screen |

## Building it

You need [Node.js](https://nodejs.org) 24, or a late 22 (22.22.2 or after).

```
npm install
npm start             # build and run
npm run dev           # run with live reloading
npm test              # quick tests of the workings
npm run e2e           # drives the real program (after npm run build)
npm run dist:linux    # installers, in release/
npm run dist:win
```

The installers come out in `release/`. Build the Windows one on Windows, or let GitHub do both: every push and pull request builds the installers, installs them and tries them (see the *Actions* tab).

To make a release, raise `version` in `package.json`, add it to `CHANGELOG.md`, and push a tag to match, such as `git tag v0.3.1 && git push origin v0.3.1`. GitHub then builds and tests the installers again and publishes them on that release, where the links above find them. *Actions → Build → Run workflow* with a tag does the same for a tag that already exists.

To check what was published against `SHA256SUMS.txt`: `sha256sum -c SHA256SUMS.txt --ignore-missing` on Linux, or `Get-FileHash Inkhorn-Setup-Windows-x64.exe` in PowerShell.

It is written in TypeScript with Electron, React and TipTap. [CONTRIBUTING.md](CONTRIBUTING.md) says where things are, and [CHANGELOG.md](CHANGELOG.md) what has changed.

## Thanks

The pictures are real woodcuts, most of them from *The Ship of Fools* (Basel 1494, London 1509), with borders and ornaments from other printers of the time. They are out of copyright; [src/assets/cuts/SOURCES.md](src/assets/cuts/SOURCES.md) says where each came from.

The text is set in IM Fell, digitised by Igino Marini from the types Bishop Fell bought for Oxford in the 1670s, and the headings in Pirata One. EB Garamond, Courier Prime and Atkinson Hyperlegible are there for writing in, and UnifrakturCook for lettering maps.

## Licence

Inkhorn is free to use, change and share under the [MIT licence](LICENSE). What you make with it is yours.

Some things it comes with have terms of their own:
- The typefaces are under the [SIL Open Font License](src/assets/fonts/OFL.txt).
- The woodcuts are out of copyright.
- The spelling dictionaries are not in this repository. The build fetches them from Electron's own releases (never at install time or while the program runs), and some of them are under the GPL.

[THIRD-PARTY-LICENSES.txt](THIRD-PARTY-LICENSES.txt) lists everything that comes in the installers, with its licence. The full texts come with the installed program in its `licences` and `dictionaries` folders.
