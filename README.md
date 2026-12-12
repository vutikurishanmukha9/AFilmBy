# A FILM BY

*Every film begins with a word.*

A FILM BY is a free, offline-first screenwriting application for filmmakers, screenwriters, and independent storytellers. Write in a keyboard-first editor, find your way through a draft by scene, and keep your screenplay and notes on your own device.

**Project status** · Early development. The browser preview runs from source, and Windows is the desktop packaging target.

[Quick start](#quick-start) · [Writing a screenplay](#writing-a-screenplay) · [File formats](#file-formats) · [Development](#development) · [License](#license)

![A FILM BY in light mode, with the screenplay in the center, the scene navigator on the left, and the scene inspector on the right](docs/images/editor-light.png)

*The Last Train*, the sample screenplay included with A FILM BY. [View the dark theme](docs/images/editor-dark.png)

## Features

- **Screenplay formatting.** Write scene headings, action, character cues, dialogue, parentheticals, transitions, and shots. Add explicit page breaks where you need them.
- **Scene navigation.** Search scene headings, jump straight to a scene, and review its setting, time, and speaking characters. Keep scene status and notes alongside the draft.
- **A local project library.** Create, open, rename, and duplicate screenplays. The workspace autosaves and can recover the previous valid copy if the current copy fails validation.
- **A focused writing space.** Search the draft, use undo and redo, collapse the side panels in focus mode, and adjust zoom or switch between light and dark themes.
- **Multilingual text.** The editor includes Courier Prime and bundles Noto Sans Telugu and Noto Sans Devanagari. The Fountain tests cover mixed-script text.

## Quick start

### Run the browser preview

Use Node.js 22 LTS, version 22.12 or later, and run these commands from the repository root. [Vite 7 setup guide](https://v7.vite.dev/guide/)

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:1420](http://127.0.0.1:1420) in a browser. A fresh workspace opens *The Last Train* so you can try the editor before starting a project of your own.

### Run or build the Windows app

Install the Rust MSVC toolchain, the Microsoft C++ Build Tools workload **Desktop development with C++**, and the WebView2 runtime. Install the npm dependencies with `npm ci` from the repository root before running Tauri. [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/#windows)

| Task | Command from the repository root |
| --- | --- |
| Open the desktop app in development mode | `npm run tauri dev` |
| Build the desktop app and Windows installer | `npm run tauri build` |

The Windows bundle uses NSIS and is configured to include an offline WebView2 installer. [Tauri Windows installer options](https://v2.tauri.app/distribute/windows-installer/#webview2-installation-options)

## Writing a screenplay

1. Open **Project library** and select **New screenplay**. Choose a title and a template, such as **Feature film** or **Short film**.
2. Start with a scene heading such as `INT. RAILWAY STATION - NIGHT`. Press **Enter** to move to action. The screenplay element menu lets you change the current element.
3. Use the scene list to move through the draft. Select a scene to update its status or write a scene note, or open the **Notes** tab for project-wide notes.
4. Choose a format from **Export**. Use **Project copy** to keep the screenplay and its notes together in a file you can reopen.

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
| `Esc` | Leave the editor, close search, or exit focus mode |

The keyboard icon in the status bar opens the shortcut list.

## File formats

| Format | Open | Export | What it carries |
| --- | --- | --- | --- |
| A FILM BY project (`.filmby`) | Yes | Yes | One screenplay with its scene notes, scene statuses, and project notes |
| Fountain (`.fountain`) | Yes | Yes | Screenplay text with supported Fountain markup and title-page metadata |
| Plain text (`.txt`) | Yes | Yes | Readable screenplay text with basic formatting |
| PDF (`.pdf`) | — | Via system print | A US Letter copy of the screenplay for reading or sharing |

Fountain support covers scene headings, action, character cues, dialogue, parentheticals, transitions, common shot cues, and explicit page breaks. [Fountain syntax reference](https://fountain.io/syntax/)

For a PDF, choose **Export → Print / Save as PDF**, then select a PDF destination in the system print dialog.

## Local storage and privacy

A FILM BY works offline and saves projects on your device. Its fonts and interface assets come bundled with the app. You can start writing without creating an account or paying for a subscription.

| Where you write | Where the workspace lives |
| --- | --- |
| Browser preview | Local storage in the browser profile for `http://127.0.0.1:1420` |
| Windows desktop app | The desktop application's data directory, normally `%APPDATA%\com.afilmby.writer\` |

The Windows app saves the library in `workspace.json` and retains a previous copy in `workspace.backup.json`. Use **Project copy** to move a screenplay and its notes to another browser profile, to the desktop app, or to a folder you back up. [Tauri application data paths](https://v2.tauri.app/reference/javascript/api/namespacepath/#appdatadir)

## Development

| Location | Contents |
| --- | --- |
| [`frontend/`](frontend/) | React and TypeScript application, ProseMirror editor, styles, and Vitest tests |
| [`frontend/public/`](frontend/public/) | Browser assets |
| [`backend/`](backend/) | Rust desktop application, Tauri configuration, capabilities, and installer icons |
| [`docs/images/`](docs/images/) | Editor previews used in this README |

The root npm manifest provides commands for both parts of the app. The frontend build writes to `frontend/dist/`, which Tauri uses as its desktop web assets.

| Command | Purpose |
| --- | --- |
| `npm test` | Run the Fountain interchange and workspace validation tests |
| `npm run build` | Type-check and build the frontend |
| `npm run preview` | Serve the production frontend build locally after building |
| `npm run tauri info` | Inspect the desktop build environment |

Future milestones include live screenplay pagination, broader Fountain support, Final Draft interchange, and testing native input methods for multilingual writing.

## Contributing

Reproducible bug reports, documentation corrections, and focused changes are welcome. For a bug report, include your operating system, whether you used the browser preview or desktop app, steps to reproduce the issue, and what you expected to happen. Use the sample screenplay or a short fictional excerpt when sharing a writing issue.

For a proposed change, describe the writing workflow it improves and share the checks you ran. Run `npm test` and `npm run build` before submitting changes.

## License

A FILM BY is free to use, and its source code is available under the MIT License. [License text](LICENSE)

Bundled fonts and third-party dependencies carry their own licenses. Inter, Courier Prime, Noto Sans Telugu, and Noto Sans Devanagari are distributed under the SIL Open Font License 1.1.
