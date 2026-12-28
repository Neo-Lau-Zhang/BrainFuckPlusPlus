'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bfpp', {
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    close: () => ipcRenderer.send('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
    onMaximizedChanged: (callback) => {
      const listener = (_event, value) => callback(!!value);
      ipcRenderer.on('window:maximized-changed', listener);
      return () => ipcRenderer.removeListener('window:maximized-changed', listener);
    }
  },
  files: {
    openDialog: () => ipcRenderer.invoke('dialog:open-file'),
    saveDialog: (opts) => ipcRenderer.invoke('dialog:save-file', opts),
    write: (opts) => ipcRenderer.invoke('fs:write-file', opts),
    read: (filePath) => ipcRenderer.invoke('fs:read-file', filePath),
    openFolder: () => ipcRenderer.invoke('dialog:open-folder'),
    scanFolder: (root) => ipcRenderer.invoke('fs:scan-folder', root),
    confirm: (opts) => ipcRenderer.invoke('dialog:confirm', opts)
  },
  examples: {
    list: () => ipcRenderer.invoke('examples:list')
  },
  docs: {
    read: (name) => ipcRenderer.invoke('docs:read', name)
  },
  build: {
    exe: (opts) => ipcRenderer.invoke('build:exe', opts),
    reveal: (targetPath) => ipcRenderer.invoke('shell:reveal', targetPath)
  },
  app: {
    info: () => ipcRenderer.invoke('app:info'),
    setDirty: (info) => ipcRenderer.send('app:set-dirty', info),
    setLanguage: (language) => ipcRenderer.invoke('app:set-language', language),
    openExternal: (url) => ipcRenderer.invoke('shell:open-external', url)
  }
});
