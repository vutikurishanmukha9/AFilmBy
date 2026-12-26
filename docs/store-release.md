# A FILM BY Microsoft Store release

The production package uses Windows x64, Windows 11 version 22H2 or later, and the Evergreen WebView2 Runtime included with Windows 11. The manifest starts at MSIX version `1.0.0.0`. The product starts at app version `0.1.1`. Increase the manifest version before submitting a replacement package.

## Build the package

Pull requests that change the application or its packaging build unsigned MSIX files for both the test identity and the Partner Center identity. The Windows workflow signs its own test copy, checks whether the installed MSIX reads an existing standalone workspace, and attempts the Windows App Certification Kit run. To build manually, run **Windows Store build** in GitHub Actions on the release commit. Choose `local-test` for the test identity or `store` for the Partner Center identity. Microsoft signs the Store-distributed package.

For a local build, install the Windows SDK in addition to the Rust, MSVC, and Node.js prerequisites in the README. Run from the repository root in PowerShell:

```powershell
npm ci
npm test
$env:CARGO_TARGET_DIR = Join-Path $PWD 'backend/target'
npm run tauri build -- --target x86_64-pc-windows-msvc --no-bundle --ci
./packaging/msix/build-msix.ps1 -LocalTestIdentity `
  -ExecutablePath (Join-Path $env:CARGO_TARGET_DIR 'x86_64-pc-windows-msvc/release/a-filmby.exe')
```

The output is under `artifacts/msix/`. Omit `-LocalTestIdentity` when building the production package. For a local install, sign a copy of the test package with a locally trusted development certificate whose subject is `CN=A Film By Local Test`. Keep the signed copy on the test machine.

## Validate before submission

- Check that the Store package manifest matches Partner Center's product identity and reserved name. Inspect the package with the Windows SDK's `MakeAppx unpack` and review the included files. Check the native executable with `dumpbin /dependents` for runtime libraries that the clean Windows image may need.
- Sign and install a test copy on a clean Windows 11 x64 device or VM using a standard user account. Launch from Start and check installation, the app icon, startup with the network disconnected, and removal. Run the Windows App Certification Kit and save the report.
- Create a project, change it, close the app, and reopen it. Check the previous-copy recovery path with a disposable workspace. Install a higher-version test package over the first one and confirm the project survives.
- Check an upgrade from the existing NSIS release with disposable projects. Record whether MSIX sees the original library. Export a `.filmby` project copy from the standalone version, import it in the packaged version, and confirm screenplay, notes, revisions, and production data. Keep a backup before uninstalling either edition.
- Test `.filmby`, Fountain, FDX, and PDF import, plus PDF output through the Windows print dialog. Exercise production planning and test dictation with permission denied and an unavailable on-device engine. Check Windows Voice Access as a separate fallback.
- Verify that the [published privacy policy](https://vutikurishanmukha9.github.io/AFilmBy/) opens when signed out and use that URL in Partner Center. Review bundled dependency license obligations before the public release, including the JavaScript transitive dependencies, Rust crates, and the origin of the home image. The MSIX includes the project license and the distributed fonts' and PDF.js license files.
- Capture Store screenshots from the installed package using the built-in sample or fictional production records. Suggested views are Home, the screenplay editor, page preview, and the production planner. Use the existing README screenshots as a shot list.

## Store listing draft

**Short description**

Write screenplays, organize drafts, and plan your shoot offline.

**Description**

A FILM BY is a free screenwriting and production planning app for filmmakers. Format scenes and dialogue in a keyboard-first editor, move between scenes, and keep notes beside the script. Preview Letter or A4 pages, save named drafts, and track revisions as the script develops.

Use the production planner to organize cast, locations, crew, shots, shoot days, and budgets. Create call sheets and print scripts or reports to PDF. Import Fountain, Final Draft, plain text, or selectable-text PDFs. Export a `.filmby` project copy to keep your screenplay, notes, drafts, and production records together.

Your workspace stays on your Windows device. Start writing without an account.

**Notes for certification**

Launch A FILM BY from Start. Open **The Last Train** in **Recent projects** or choose **New screenplay**. Edit a scene, reopen the app to verify the local save, and use **Export → Project copy** to save a `.filmby` file. The core writing and planning workflows run offline. Microphone access is used only for optional in-app dictation when a compatible on-device speech engine is available. The package declares `runFullTrust` for the Tauri Win32 desktop process, which runs at the user's permission level.

**Support URL**

<https://github.com/vutikurishanmukha9/AFilmBy/issues>
