import { contextBridge, ipcRenderer } from 'electron'
import type { Api, MediaCommand, MediaProgress, OutputState, OutputStatus } from '../shared/types'

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_e: Electron.IpcRendererEvent, payload: T): void => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const api: Api = {
  bibles: {
    list: () => ipcRenderer.invoke('bibles:list'),
    get: (id) => ipcRenderer.invoke('bibles:get', id),
    importFiles: () => ipcRenderer.invoke('bibles:import'),
    remove: (id) => ipcRenderer.invoke('bibles:remove', id),
    catalog: () => ipcRenderer.invoke('bibles:catalog'),
    download: (catalogId) => ipcRenderer.invoke('bibles:download', catalogId)
  },
  fonts: {
    list: () => ipcRenderer.invoke('fonts:list'),
    read: (id) => ipcRenderer.invoke('fonts:read', id),
    importFiles: () => ipcRenderer.invoke('fonts:import'),
    remove: (id) => ipcRenderer.invoke('fonts:remove', id),
    onChanged: (cb) => subscribe<void>('fonts:changed', cb)
  },
  songs: {
    list: () => ipcRenderer.invoke('songs:list'),
    get: (id) => ipcRenderer.invoke('songs:get', id),
    save: (song) => ipcRenderer.invoke('songs:save', song),
    remove: (id) => ipcRenderer.invoke('songs:remove', id),
    importFiles: () => ipcRenderer.invoke('songs:import'),
    exportFile: (id) => ipcRenderer.invoke('songs:export', id),
    searchWeb: (query) => ipcRenderer.invoke('songs:searchWeb', query)
  },
  media: {
    list: () => ipcRenderer.invoke('media:list'),
    importFiles: (category) => ipcRenderer.invoke('media:import', category),
    remove: (id) => ipcRenderer.invoke('media:remove', id),
    setThumb: (id, dataUrl) => ipcRenderer.invoke('media:setThumb', id, dataUrl),
    setCategory: (id, category) => ipcRenderer.invoke('media:setCategory', id, category),
    setBackground: (id, isBackground) => ipcRenderer.invoke('media:setBackground', id, isBackground),
    setFit: (id, fit) => ipcRenderer.invoke('media:setFit', id, fit),
    saveGenerated: (name, ext, bytes, category, thumbDataUrl) =>
      ipcRenderer.invoke('media:saveGenerated', name, ext, bytes, category, thumbDataUrl)
  },
  presentations: {
    list: () => ipcRenderer.invoke('presentations:list'),
    pickAndConvert: () => ipcRenderer.invoke('presentations:pickAndConvert'),
    saveRendered: (title, sourceType, pngDataUrls) =>
      ipcRenderer.invoke('presentations:saveRendered', title, sourceType, pngDataUrls),
    remove: (id) => ipcRenderer.invoke('presentations:remove', id)
  },
  playlists: {
    load: () => ipcRenderer.invoke('playlists:load'),
    save: (list) => ipcRenderer.invoke('playlists:save', list),
    exportFile: (playlist, extra) => ipcRenderer.invoke('playlists:export', playlist, extra),
    importFile: () => ipcRenderer.invoke('playlists:import')
  },
  shell: {
    openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
    openDataFolder: () => ipcRenderer.invoke('shell:openDataFolder'),
    getGpuSafeMode: () => ipcRenderer.invoke('shell:getGpuSafeMode'),
    setGpuSafeMode: (enabled) => ipcRenderer.invoke('shell:setGpuSafeMode', enabled)
  },
  displays: {
    list: () => ipcRenderer.invoke('displays:list')
  },
  output: {
    open: (role, displayId) => ipcRenderer.invoke('output:open', role, displayId),
    close: (role) => ipcRenderer.invoke('output:close', role),
    send: (state) => ipcRenderer.invoke('output:send', state),
    getState: () => ipcRenderer.invoke('output:getState'),
    getStatus: () => ipcRenderer.invoke('output:getStatus'),
    command: (cmd) => ipcRenderer.invoke('output:command', cmd),
    reportProgress: (p) => ipcRenderer.invoke('output:reportProgress', p),
    onState: (cb) => subscribe<OutputState>('output:state', cb),
    onStatus: (cb) => subscribe<OutputStatus>('output:status', cb),
    onCommand: (cb) => subscribe<MediaCommand>('output:command', cb),
    onProgress: (cb) => subscribe<MediaProgress>('output:progress', cb)
  }
}

contextBridge.exposeInMainWorld('api', api)
