import { app } from 'electron'
import { personFolders, type PersonFolders } from './allowed-folders'

/** Of who runs the app; in a test launch, only the folders lent to it. */
export const appPersonFolders = (): PersonFolders =>
  personFolders({
    documents: app.getPath('documents'),
    home: app.getPath('home'),
    appData: app.getPath('userData'),
    env: process.env,
    isPackaged: app.isPackaged
  })
