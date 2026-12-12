import { invoke, isTauri } from '@tauri-apps/api/core'
import { open, save } from '@tauri-apps/plugin-dialog'
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs'
import { isProject, makeProject, parseFountain, parseWorkspace, type Project, type Workspace } from './screenplay'

const storageKey = 'a-filmby.workspace.v1'
const backupKey = 'a-filmby.backup.v1'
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
    return { ...project, id: crypto.randomUUID(), updatedAt: Date.now() }
  }
  const parsed = parseFountain(text.replace(/\f/gu, '\n\n===\n\n'))
  const filename = name.replace(/\.[^.]+$/u, '')
  const project = makeProject(parsed.title?.trim() || filename || 'Untitled Screenplay', 'Feature film', parsed.blocks)
  return { ...project, titlePage: parsed.titlePage }
}

export async function openDesktopProject() {
  const path = await open({ multiple: false, filters: [{ name: 'Screenplay files', extensions: ['filmby', 'fountain', 'txt'] }] })
  if (!path) return null
  return projectFromFile(path.split(/[/\\]/u).at(-1) ?? '', await readTextFile(path))
}

export async function exportFile(title: string, extension: string, contents: string) {
  const filename = (title.replace(/[<>:"/\\|?*\u0000-\u001F]+/gu, '_').replace(/[. ]+$/u, '') || 'Screenplay') + '.' + extension
  if (desktop) {
    const path = await save({ defaultPath: filename, filters: [{ name: extension.toUpperCase(), extensions: [extension] }] })
    if (!path) return false
    await writeTextFile(path, contents)
    return true
  }
  const url = URL.createObjectURL(new Blob([contents], { type: extension === 'filmby' ? 'application/json' : 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}
