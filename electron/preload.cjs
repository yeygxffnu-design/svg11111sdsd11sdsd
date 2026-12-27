const { contextBridge, ipcRenderer, webFrame, webUtils } = require('electron');

contextBridge.exposeInMainWorld('__DESKTOP_APP__', {
  isElectron: true,
  browserFree: true,
  protocol: 'app:',
  platform: process.platform,
  getPathForFile: (file) => {
    try {
      if (webUtils && typeof webUtils.getPathForFile === 'function') {
        const p = webUtils.getPathForFile(file);
        if (typeof p === 'string' && p.trim()) return p;
      }
    } catch (_) {}
    try {
      if (file && typeof file.path === 'string' && file.path.trim()) return file.path;
    } catch (_) {}
    return '';
  },
  getPendingOpenFile: () => ipcRenderer.invoke('get-pending-open-file'),
  readOpenFile: (token) => ipcRenderer.invoke('read-open-file', token),
  onOpenFile: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('os-open-file', handler);
    return () => ipcRenderer.removeListener('os-open-file', handler);
  },
  getRecentDownloads: () => ipcRenderer.invoke('get-recent-downloads'),
  openDownloadedFile: (savePath) => ipcRenderer.invoke('open-downloaded-file', savePath),
  showDownloadedInFolder: (savePath) => ipcRenderer.invoke('show-downloaded-in-folder', savePath),
  openDownloadsFolder: () => ipcRenderer.invoke('open-downloads-folder'),
  reloadApp: () => ipcRenderer.invoke('reload-app'),
  getCacheStats: () => ipcRenderer.invoke('get-cache-stats'),
  clearAllCachedData: () => ipcRenderer.invoke('clear-all-cached-data'),
  cacheGiftFinderFile: (payload) => ipcRenderer.invoke('cache-gift-finder-file', payload),
  cacheGiftFinderFileFromPath: (payload) => ipcRenderer.invoke('cache-gift-finder-file-from-path', payload),
  readGiftFinderFile: (payload) => ipcRenderer.invoke('read-gift-finder-file', payload),
  removeGiftFinderCacheItems: (itemIds) => ipcRenderer.invoke('remove-gift-finder-cache-items', itemIds),
  getGiftFinderDiskCacheStats: () => ipcRenderer.invoke('get-gift-finder-disk-cache-stats'),
  clearGiftFinderDiskCache: () => ipcRenderer.invoke('clear-gift-finder-disk-cache'),
  cacheUploadedFile: (payload) => ipcRenderer.invoke('cache-uploaded-file', payload),
  readCachedUploadedFile: (payload) => ipcRenderer.invoke('read-cached-uploaded-file', payload),
  removeCachedUploadedFile: (id) => ipcRenderer.invoke('remove-cached-uploaded-file', id),
  focusFeature: (payload) => ipcRenderer.invoke('focus-feature', payload),
  trimMemoryCache: () => {
    try {
      if (webFrame && typeof webFrame.clearCache === 'function') {
        webFrame.clearCache();
        return true;
      }
    } catch (_) {}
    return false;
  },
  onDownloadUpdate: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('desktop-download-update', handler);
    return () => ipcRenderer.removeListener('desktop-download-update', handler);
  },
});
