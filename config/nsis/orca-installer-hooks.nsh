; electron-builder accepts one nsis.include; keep every customInstall/customUnInstall hook here.

; poe2: our own %LOCALAPPDATA% folder, from src/shared/poe2/app-identity.json (localDataDirName), so the
; installed Orca never sees our lock and never loses its files.
!define POE2_LOCAL_DIR "poe2-app"

!include "${__FILEDIR__}\orca-process-check.nsh"

; poe2: no "Open with" entries for .md or .csv. Orca's ProgIDs (Orca.Markdown, Orca.Tabular) belong to the
; installed Orca: writing them would point it at us, and our uninstall would delete them.

; keepShortcuts leaves the first install's .lnk untouched on update. If the shell resolved it while the
; old uninstaller had moved Orca.exe to $PLUGINSDIR\old-install, link tracking retargeted it there.
; Rewrite only a shortcut whose stored target is that moved copy, with the same args and AUMI as
; electron-builder's addStartMenuLink/addDesktopLink, so pins, taskbar grouping and any user
; customization (args, icon, hotkey, working dir) on a healthy shortcut are kept.
!macro ORCA_REWRITE_SHORTCUT LINK
  CreateShortCut "${LINK}" "$appExe" "" "$appExe" 0 "" "" "${APP_DESCRIPTION}"
  ClearErrors
  WinShell::SetLnkAUMI "${LINK}" "${APP_ID}"
!macroend

!define ORCA_CLSID_SHELL_LINK "{00021401-0000-0000-C000-000000000046}"
!define ORCA_IID_SHELL_LINK_W "{000214F9-0000-0000-C000-000000000046}"
!define ORCA_IID_PERSIST_FILE "{0000010b-0000-0000-C000-000000000046}"

; OUT: the link's stored target path (read without resolving), or "" if it can't be read.
!macro ORCA_READ_SHORTCUT_TARGET LINK OUT
  StrCpy ${OUT} ""
  System::Call 'ole32::CoCreateInstance(g "${ORCA_CLSID_SHELL_LINK}", p 0, i 1, g "${ORCA_IID_SHELL_LINK_W}", *p .R1) i .R0'
  ${if} $R0 == 0
    System::Call '$R1->0(g "${ORCA_IID_PERSIST_FILE}", *p .R2) i .R0'
    ${if} $R0 == 0
      ; IPersistFile::Load, then IShellLinkW::GetPath.
      System::Call '$R2->5(w "${LINK}", i 0) i .R0'
      ${if} $R0 == 0
        System::Call '$R1->3(w .R3, i ${NSIS_MAX_STRLEN}, p 0, i 0) i .R0'
        ${if} $R0 == 0
          StrCpy ${OUT} $R3
        ${endIf}
      ${endIf}
      System::Call '$R2->2()'
    ${endIf}
    System::Call '$R1->2()'
  ${endIf}
!macroend

; A shortcut that starts another install (the taskbar pin is shared by per-user and per-machine
; installs), this install, or an unreadable target is left alone.
!macro ORCA_REPAIR_MOVED_SHORTCUT LINK
  Push $R0
  Push $R1
  Push $R2
  Push $R3
  Push $R4
  Push $R5
  StrCpy $R5 "${LINK}"
  ${if} ${FileExists} $R5
    !insertmacro ORCA_READ_SHORTCUT_TARGET $R5 $R4
    StrCpy $R1 "\old-install\${APP_EXECUTABLE_FILENAME}"
    StrLen $R2 $R1
    IntOp $R2 0 - $R2
    StrCpy $R0 $R4 "" $R2
    ${if} $R0 == $R1
      !insertmacro ORCA_REWRITE_SHORTCUT $R5
    ${endIf}
  ${endIf}
  Pop $R5
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
  Pop $R0
!macroend

!macro customInstall
  !insertmacro ORCA_REPAIR_MOVED_SHORTCUT "$newStartMenuLink"
  !insertmacro ORCA_REPAIR_MOVED_SHORTCUT "$newDesktopLink"
  !insertmacro ORCA_REPAIR_MOVED_SHORTCUT "$QUICKLAUNCH\User Pinned\TaskBar\${SHORTCUT_NAME}.lnk"
  !insertmacro ORCA_REMOVE_INSTALL_LOCK
!macroend

; poe2: only what is ours. Orca's own steps ended every orca-terminal-daemon.exe, took the agent hooks out of
; the person's AI settings and removed %LOCALAPPDATA%\Orca, all of which belong to the installed Orca.
; Keep ${isUpdated}: uninstallOldVersion runs this hook on every update.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    Push $0
    Push $1
    ; Scoped to the current user like upstream KILL_PROCESS. NSIS expands USERNAME directly.
    ReadEnvStr $1 USERNAME
    ${if} $1 == ""
      nsExec::Exec 'taskkill /F /IM "${APP_EXECUTABLE_FILENAME}"'
    ${else}
      nsExec::Exec 'taskkill /F /IM "${APP_EXECUTABLE_FILENAME}" /FI "USERNAME eq $1"'
    ${endIf}
    Pop $0
    ; Give the OS a moment to release the image lock before removing the tree.
    Sleep 500
    ${if} $installMode == "all"
      SetShellVarContext current
    ${endIf}
    RMDir /r "$LOCALAPPDATA\${POE2_LOCAL_DIR}\daemon-host"
    RMDir /r "$LOCALAPPDATA\${POE2_LOCAL_DIR}\daemon-host-profiles"
    ${if} $installMode == "all"
      SetShellVarContext all
    ${endIf}
    Pop $1
    Pop $0
  ${endIf}
!macroend
