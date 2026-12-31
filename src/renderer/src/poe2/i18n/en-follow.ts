import type { ptFollow } from './pt-follow'

export const enFollow: Record<keyof typeof ptFollow, string> = {
  followTitle: 'Build file',
  followUpdated: 'Build updated: the app now shows what you saved in Path of Building.',
  followIsBack: 'A swap you had undone here is in the file, so it came back.',
  followPlanWasOld: 'The step plan was for the build before. Ask for another one if you like.',
  followWaits: 'You saved a new build. It comes in when the answer ends.',
  followGone: 'The file {file} is no longer there. The build here stays as it was.',
  followUnreadable: 'The file {file} did not open just now. The build here stays as it was.',
  followDamaged:
    'The file {file} is incomplete or is not a Path of Exile 2 build. The build here stays as it was.',
  followNotSaved: 'The new build could not be kept on this PC. The build here stays as it was.',
  followBeside:
    'Another build on the screen: the one now in {file}. The one before, {build}, is kept whole. If you go back, it stops following that file.',
  followBack: 'Back',
  followNoRoom:
    'Another build in {file}, but you already have 20. Remove one from the list to bring it in. The build here stays as it was.',
  followTryAgain: 'Try again',
  followClose: 'Close notice',

  followChoose: 'Which build do you want to use?',
  followChooseOne: 'You saved {file}, but it does not have this swap you accepted here:',
  followChooseMany: 'You saved {file}, but it does not have these swaps you accepted here:',
  followChooseUndone:
    'You undid here the swap that {file} did not have. You can use the build in the file now.',
  followChooseUnknown:
    'You saved {file}, but the build here may have swaps that it does not. The app lost the list of them.',
  followChooseOther:
    'The file {file} seems to have another build. The one here has this, which you accepted and the file lacks:',
  followChooseOtherOnly: 'The file {file} seems to have another build.',
  followOnlyOut: '{name} leaves',
  followOnlyIn: '{name} comes in',
  followMore: 'and {n} more',
  followTake: 'Use the one in the file',
  followKeep: 'Keep the one here',
  followTakeText: 'If you use the one in the file, what is on the list leaves the build.',
  followTakeWhole: 'If you use the one in the file, it takes the place of the one here.',
  followTakeBeside:
    'If you use the one in the file, it comes beside, and the one here is kept whole in the list.',
  followChooseLater: 'You can switch as soon as the answer ends.',

  setFollow: 'Follow the build file',
  setFollowText:
    'When you save in Path of Building, the build here updates by itself. The app only reads that file and never changes it.',
  setFollowRead: 'Last read: {when}',
  setFollowNow: 'Update now',
  setFollowSame: 'Nothing new in the file.',
  setFollowDone: 'Build updated.',
  setFollowChoose: 'The file changed. Choose in the conversation which build to use.',
  setFollowDiffers: 'The file is different from the build here.',
  setFollowNoFile: 'This works for builds that come from a file. Yours came from a link or code.',
  setFollowNoBuild: 'This works when you pick a Path of Building build.',
  setFollowAgain: 'Pick your build again below so the app can follow its file.',
  setFollowPlace:
    'The app cannot follow a file opened by a shortcut, through a folder linked to another place, or on another PC. Copy the file to a folder on this PC and pick the copy.',
  setFollowDropped:
    'You dragged this build in, so the app does not know where the file is. To follow it, use the button that picks a file or the list of builds on this PC.',
  setFollowPlanner:
    'The app does not follow .build files yet. When it changes, bring the file in again.',
  setFollowFailed: 'That did not work just now. Try again.',

  winBuildUpdated: 'Build updated.',
  winBuildChoose: 'You saved another build. Choose in the app which one to use.'
}
