# A FILM BY

*Every film begins with a word.*

A FILM BY is a free, offline-first screenwriting application for filmmakers, screenwriters, and independent storytellers. Write in a keyboard-first editor, find your way through a draft by scene, and keep your screenplay and notes on your own device.

**Project status** · Early development. Windows is the desktop release target.

[Download](#download-for-windows) · [Quick start](#quick-start) · [Writing a screenplay](#writing-a-screenplay) · [Preparing for production](#preparing-for-production) · [Dictation](#dictation) · [File formats](#file-formats) · [Development](#development) · [License](#license)

![A FILM BY homepage with a writer working by lamplight, buttons to start or open a screenplay, and the recent project list](docs/images/homepage.png)

## Features

- **Screenplay formatting.** Write scene headings, action, character cues, dialogue, parentheticals, transitions, and shots. Add explicit page breaks where you need them.
- **Scene navigation.** Search scene headings, jump straight to a scene, and review its setting, time, and speaking characters. Keep scene status and notes alongside the draft.
- **A local project library.** Create, open, rename, duplicate, and delete screenplays. The workspace autosaves and can recover the previous valid copy if the current copy fails validation.
- **A focused writing space.** Search the draft, use undo and redo, collapse the side panels in focus mode, and adjust zoom or switch between light and dark themes.
- **Pages and drafts.** Edit the title page, preview Letter or A4 pages, set margins and type size, and save named drafts for comparison or restoration.
- **Production revisions.** Start a color-coded revision and lock page numbers for an issued script. Added pages receive letter suffixes such as 12A.
- **Production planning.** Build a crew roster across the 24 Crafts, assign cast and filming locations, build scene-linked shot lists, schedule shoot days, track expenses, and export call sheets.
- **On-device dictation.** Speak into the screenplay using a compatible browser's local speech engine, or use Windows Voice Access to dictate directly into the desktop editor.
- **Multilingual text.** The editor includes Courier Prime and bundles Noto Sans Telugu and Noto Sans Devanagari. The Fountain tests cover mixed-script text.

## Download for Windows

**[Download A FILM BY for Windows (64-bit)](https://github.com/vutikurishanmukha9/AFilmBy/releases/latest/download/AFilmBy-windows-x64-setup.exe)**

Run `AFilmBy-windows-x64-setup.exe` and follow the installer prompts. A FILM BY is free to use without an account. The installer includes WebView2 for offline setup.

The installer is unsigned, so Windows may display a publisher warning. The SHA-256 checksum and earlier versions are available on the [GitHub Releases page](https://github.com/vutikurishanmukha9/AFilmBy/releases).

## Quick start

### Run the browser preview

Use Node.js 22 LTS, version 22.12 or later, and run these commands from the repository root. [Vite 7 setup guide](https://v7.vite.dev/guide/)

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:1420](http://127.0.0.1:1420) in a browser. The homepage lets you create a screenplay, open a local file, or resume your last project. A fresh workspace includes *The Last Train* under **Recent projects** so you can try the editor before starting a project of your own. Select the **A FILM BY** wordmark in the editor to return home.

### Run or build the Windows app

Install the Rust MSVC toolchain, the Microsoft C++ Build Tools workload **Desktop development with C++**, and the WebView2 runtime. Install the npm dependencies with `npm ci` from the repository root before running Tauri. [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/#windows)

| Task | Command from the repository root |
| --- | --- |
| Open the desktop app in development mode | `npm run tauri dev` |
| Build the desktop app and Windows installer | `npm run tauri build` |

The Windows bundle uses NSIS and is configured to include an offline WebView2 installer. [Tauri Windows installer options](https://v2.tauri.app/distribute/windows-installer/#webview2-installation-options)

## Writing a screenplay

![The Last Train in the screenplay editor, with the scene navigator on the left and the scene inspector on the right](docs/images/editor-light.png)

*The Last Train*, the sample screenplay included with A FILM BY. [View the dark theme](docs/images/editor-dark.png)

1. Open **Project library** and select **New screenplay**. Choose a title and a template, such as **Feature film** or **Short film**.
2. Start with a scene heading such as `INT. RAILWAY STATION - NIGHT`. Press **Enter** to move to action. The screenplay element menu lets you change the current element.
3. Use the scene list to move through the draft. Select a scene to update its status or write a scene note, or open the **Notes** tab for project-wide notes.
4. Choose **Writing sprint** from the project menu to start a timed session and track your net word count while you write.
5. Open **Screenplay tools → Draft history** to save named versions. Choose a version to compare additions, edits, and removals or to restore it. A FILM BY saves the current version before restoring.
6. Open **Screenplay tools → Title page** to enter author and credit information. Under **Layout**, choose the paper size, margins, font size, line spacing, and page numbering. Select the page count in the status bar to preview the same paginated layout used for printing.
7. Use **Export → Project copy** to make a portable copy of the screenplay and its local project data.

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+N` / `Ctrl+O` | Create a screenplay / open a file |
| `Ctrl+S` / `Ctrl+Shift+S` | Save locally / export a project copy |
| `Ctrl+F` | Find text in the screenplay |
| `Ctrl+1` through `Ctrl+7` | Select scene heading, action, character, dialogue, parenthetical, transition, or shot |
| `Enter` | Advance to the next screenplay element |
| `Tab` | Change the current element, such as switching from action to a character cue |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `F8` | Start or stop in-app dictation |
| `Esc` | Leave the editor, close search or page preview, or exit focus mode |

The keyboard icon in the status bar opens the shortcut list.

## Preparing for production

![A sample shoot day in the Production Planner, showing the crew call, shots, cast, and PDF and text export controls](docs/images/production-planner.png)

1. Open **Screenplay tools → Revisions**. Lock the current page numbers before issuing the script. Start a named, color-coded revision to save a baseline and mark added or edited blocks in page preview and print. Review deletions in **Draft history**. Unlock pages when you need to change the page geometry or reflow the screenplay.
2. Select **Production planner** in the top bar to open the production workspace. In **Cast & locations**, enter actors and filming addresses for the speaking roles and locations derived from your screenplay.
3. In **Shot list**, add numbered shots to scenes with framing and a description.
4. In **Schedule**, create a shoot day, set the call time and meeting location, and put its assigned scenes in shooting order.
5. In **Budget**, enter planned and actual costs per expense. The planner calculates the remaining budget in the selected currency.
6. In **Call sheets**, select a shoot day to preview its call time, scenes, shots, and cast. Choose **Export PDF** for a formatted report or **Export TXT** for a plain-text file. Select **Back to writing** in the top bar to return to your draft.

**Cast & locations**, **24 Crafts**, **Budget**, and **Call sheets** each have an **Export PDF** button. In the print dialog, choose a PDF destination to save the report locally. The **24 Crafts** report covers the full crew roster, and the call sheet report covers the selected shoot day.

### 24 Crafts

Open **Production planner → 24 Crafts** and select a craft to record the people you want for that department. Add each person's name and, if useful, their role and notes. Use **Choose story** to select an existing project or **New story** to create a project and start the roster before writing any scenes. When you are ready to write, select **Back to writing**.

Each project's crew roster saves locally with its screenplay and is included in a `.filmby` project copy.

## Dictation

### In-app dictation

1. Place the cursor where you want the words to go and choose the screenplay element you want to write in.
2. Open **Dictation controls** from the toolbar. Choose a speech language and select **Start dictation**. Allow microphone access if prompted.
3. If the language needs setup, select **Set up language pack** and wait for the browser to finish. First-time downloads may need internet access. Start dictation again when the pack is ready.
4. Speak, then press **F8** or select **Stop dictation** to finish. Final phrases go into the editor at the last cursor position, after any selected text. You can undo the insertion with **Ctrl+Z**.

The controls announce changes such as listening and stopping through a screen-reader status region. **F8** also starts dictation with the selected language. The app requests on-device recognition only. Availability varies by browser and language. [On-device speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API#on-device_speech_recognition)

### Windows desktop dictation

On Windows 11 version 22H2 or later, turn on **Voice access** in **Settings → Accessibility → Speech**. Complete the microphone and language setup, then put focus in the A FILM BY editor and speak. Windows Voice Access can also navigate the app by voice and runs offline after initial setup. Use this route if the app window reports that in-app dictation is unavailable. [Set up Voice Access](https://support.microsoft.com/en-us/accessibility/windows/voice-access/set-up-voice-access) · [Dictate text with Voice Access](https://support.microsoft.com/en-us/accessibility/windows/voice-access/dictate-text-with-voice)

## File formats

| Format | Open | Export | What it carries |
| --- | --- | --- | --- |
| A FILM BY project (`.filmby`) | Yes | Yes | A screenplay and its notes, drafts, page settings, revisions, and production records |
| Fountain (`.fountain`) | Yes | Yes | Screenplay text with supported Fountain markup and title-page metadata |
| Plain text (`.txt`) | Yes | Yes | Readable screenplay text with basic formatting |
| Final Draft (`.fdx`) | Yes | Yes | Standard screenplay paragraphs, title-page fields, and explicit page breaks |
| PDF (`.pdf`) | Selectable text | Via system print | Import the text into editable screenplay elements, or print the paginated Letter or A4 layout |

Fountain support covers scene headings, action, character cues, dialogue, parentheticals, transitions, and explicit page breaks. A FILM BY marks shots with a Fountain note so they can reopen as shots in the app and appear as action in other Fountain editors. [Fountain syntax reference](https://fountain.io/syntax/)

Shots in older Fountain exports open as action. The original shot text is preserved.

To make a PDF, choose **Export → Print / Save as PDF**, then select a PDF destination in the system print dialog. PDF import runs on the device and infers screenplay elements from positions and text. Review the result after importing. Scanned PDFs require OCR before import.

Use the `.filmby` format to preserve the full project. FDX exchange covers screenplay content and can discard advanced Final Draft metadata and layout.

## Local storage and privacy

A FILM BY works offline and saves projects on your device. Its fonts and interface assets come bundled with the app. You can start writing without creating an account or paying for a subscription.

| Where you write | Where the workspace lives |
| --- | --- |
| Browser preview | Local storage in the browser profile for `http://127.0.0.1:1420` |
| Windows desktop app | The desktop application's data directory, normally `%APPDATA%\com.afilmby.writer\` |

The Windows app saves the library in `workspace.json` and retains a previous copy in `workspace.backup.json`. Use **Project copy** to move a screenplay, its draft history, and its production records to another browser profile, to the desktop app, or to a folder you back up. [Tauri application data paths](https://v2.tauri.app/reference/javascript/api/namespacepath/#appdatadir)

## Development

| Location | Contents |
| --- | --- |
| [`frontend/`](frontend/) | React and TypeScript application, ProseMirror editor, styles, and Vitest tests |
| [`frontend/public/`](frontend/public/) | Browser assets |
| [`backend/`](backend/) | Rust desktop application, Tauri configuration, capabilities, and installer icons |
| [`docs/images/`](docs/images/) | App screenshots used in this README |

The root npm manifest provides commands for both parts of the app. The frontend build writes to `frontend/dist/`, which Tauri uses as its desktop web assets.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the screenplay interchange, editor, pagination, draft, and workspace tests |
| `npm run build` | Type-check and build the frontend |
| `npm run preview` | Serve the production frontend build locally after building |
| `npm run tauri info` | Inspect the desktop build environment |

### Publish a Windows release

Set the release version in `backend/tauri.conf.json`, `backend/Cargo.toml`, and the npm manifest and lockfile. Push the version commit and a matching tag such as `v0.1.0`. The **Windows release** workflow runs the tests, builds the Windows x64 installer, and publishes the installer and its SHA-256 checksum to GitHub Releases. You can also run the workflow manually with an existing version tag.

For Microsoft Store builds, see the [MSIX build and release checklist](docs/store-release.md).

## Contributing

Reproducible bug reports, documentation corrections, and focused changes are welcome. For a bug report, include your operating system, whether you used the browser preview or desktop app, steps to reproduce the issue, and what you expected to happen. Use the sample screenplay or a short fictional excerpt when sharing a writing issue.

For a proposed change, describe the writing workflow it improves and share the checks you ran. Run `npm test` and `npm run build` before submitting changes.

## License

A FILM BY is free to use, and its source code is available under the MIT License. [License text](LICENSE)

Bundled fonts and third-party dependencies carry their own licenses. Inter, Courier Prime, Noto Sans Telugu, and Noto Sans Devanagari are distributed under the SIL Open Font License 1.1.
