import { contextBridge, ipcRenderer } from 'electron';

const call = (ch: string) => (...a: unknown[]) => ipcRenderer.invoke(ch, ...a);
const on = (ch: string) => (fn: (...a: unknown[]) => void) => {
  const h = (_: unknown, ...a: unknown[]) => fn(...a);
  ipcRenderer.on(ch, h);
  return () => ipcRenderer.removeListener(ch, h);
};

contextBridge.exposeInMainWorld('inkhorn', {
  list: call('lib:list'), create: call('lib:create'), open: call('lib:open'), save: call('lib:save'), trash: call('lib:trash'),
  duplicate: call('lib:duplicate'), packTo: call('lib:packTo'), unpack: call('lib:unpack'),
  history: call('lib:history'), snapshot: call('lib:snapshot'), restore: call('lib:restore'),
  putMedia: call('media:put'), dropMedia: call('media:drop'),
  saveFile: call('file:save'), saveMany: call('file:saveMany'), openFiles: call('file:open'),
  pdf: call('pdf:print'),
  settings: call('app:settings'), setSettings: call('app:setSettings'), info: call('app:info'), pickLibrary: call('app:pickLibrary'), showLibrary: call('app:showLibrary'),
  win: call('win:do'), closing: call('win:closed'),
  onClose: on('win:closing'), onMaximize: on('win:maximized'),
});
