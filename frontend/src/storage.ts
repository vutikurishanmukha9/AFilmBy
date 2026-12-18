import { invoke, isTauri } from '@tauri-apps/api/core'
import { open, save } from '@tauri-apps/plugin-dialog'
import { readFile, readTextFile, writeTextFile } from '@tauri-apps/plugin-fs'
import { fromFdx } from './fdx'
import { isProject, makeProject, normalizeProject, parseFountain, parseWorkspace, untitledScreenplay, type Project, type Workspace } from './screenplay'
import { getStudio } from './studio'

const storageKey = 'a-filmby.workspace.v1'
const backupKey = 'a-filmby.backup.v1'
const basename = (path: string) => path.split(/[/\\]/u).at(-1) ?? ''
let preserveBackup = false

export const desktop = isTauri()

export async function loadWorkspace() {
  const [stored, backup] = desktop
    ? await invoke<[string | null, string | null]>('load_workspace')
    : [localStorage.getItem(storageKey), localStorage.getItem(backupKey)]
  if (stored === null && backup === null) return { workspace: null, recovered: false }
  if (stored !== null) {
    try {
      return { workspace: parseWorkspace(stored), recovered: false }
    } catch (error) {
      if (backup === null) throw error
    }
  }
  const workspace = parseWorkspace(backup!)
  preserveBackup = true
  return { workspace, recovered: true }
}

let queued = Promise.resolve()

export async function saveWorkspace(workspace: Workspace) {
  const payload = JSON.stringify(workspace)
  if (desktop) {
    const write = queued.then(async () => {
      await invoke('save_workspace', { payload, preserveBackup })
      preserveBackup = false
    })
    queued = write.catch(() => undefined)
    return write
  }
  const previous = localStorage.getItem(storageKey)
  if (previous === payload) return
  if (previous !== null && !preserveBackup) {
    try {
      parseWorkspace(previous)
      localStorage.setItem(backupKey, previous)
    } catch {
      // Keep the existing backup if the primary is corrupt or the browser has reached its quota.
    }
  }
  localStorage.setItem(storageKey, payload)
  preserveBackup = false
}

export function projectFromFile(name: string, text: string): Project {
  if (/\.filmby$/iu.test(name)) {
    const project: unknown = JSON.parse(text)
    if (!isProject(project)) throw new Error('This A FILM BY project is invalid or uses an unsupported version.')
    return { ...normalizeProject(project), id: crypto.randomUUID(), updatedAt: Date.now() }
  }
  const filename = name.replace(/\.[^.]+$/u, '').trim() || untitledScreenplay
  if (/\.fdx$/iu.test(name)) return fromFdx(text, filename)
  const parsed = parseFountain(text.replace(/\f/gu, '\n\n===\n\n'))
  const project = makeProject(parsed.title?.trim() || filename, 'Feature film', parsed.blocks)
  if (!parsed.titlePage.length) return project
  project.titlePage = parsed.titlePage.filter(({ key }) => key.toLowerCase() !== 'title')
  const studio = getStudio(project)
  return { ...project, studio: { ...studio, layout: { ...studio.layout, titlePage: true } } }
}

async function openPdf(name: string, bytes: Uint8Array) {
  const { projectFromPdf } = await import('./pdf-import')
  return projectFromPdf(name.replace(/\.pdf$/iu, '') || 'Untitled Screenplay', bytes)
}

function openFdx(name: string, bytes: Uint8Array) {
  const [first, second] = bytes
  const littleEndian = first === 0xff && second === 0xfe || first === 0x3c && second === 0
  const bigEndian = first === 0xfe && second === 0xff || first === 0 && second === 0x3c
  const encoding = littleEndian ? 'utf-16le' : bigEndian ? 'utf-16be' : 'utf-8'
  return projectFromFile(name, new TextDecoder(encoding).decode(bytes))
}

export async function openBrowserProject(file: File) {
  if (/\.pdf$/iu.test(file.name)) return openPdf(file.name, new Uint8Array(await file.arrayBuffer()))
  if (/\.fdx$/iu.test(file.name)) return openFdx(file.name, new Uint8Array(await file.arrayBuffer()))
  return projectFromFile(file.name, await file.text())
}

export async function openDesktopProject() {
  const path = await open({ multiple: false, filters: [{ name: 'Screenplay files', extensions: ['filmby', 'fountain', 'txt', 'fdx', 'pdf'] }] })
  if (!path) return null
  if (/\.pdf$/iu.test(path)) return openPdf(basename(path), await readFile(path))
  if (/\.fdx$/iu.test(path)) return openFdx(basename(path), await readFile(path))
  return projectFromFile(basename(path), await readTextFile(path))
}

export function exportFilename(title: string, extension: string) {
  const stem = title.replace(/[<>:"/\\|?*\u0000-\u001F]+/gu, '_').replace(/[. ]+$/u, '') || 'Screenplay'
  // Windows reserves device names even when followed by one or more extensions.
  const reserved = /^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³]) *(?:\.|$)/iu.test(stem)
  return `${reserved ? '_' : ''}${stem}.${extension}`
}

export async function exportFile(title: string, extension: string, contents: string) {
  const filename = exportFilename(title, extension)
  if (desktop) {
    const path = await save({ defaultPath: filename, filters: [{ name: extension.toUpperCase(), extensions: [extension] }] })
    if (!path) return null
    await writeTextFile(path, contents)
    return basename(path)
  }
  const mime = { filmby: 'application/json', fdx: 'application/xml' }
  const type = mime[extension as keyof typeof mime] ?? 'text/plain;charset=utf-8'
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return filename
}
