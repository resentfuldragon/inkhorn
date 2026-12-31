; Additions to the Windows installer that electron-builder makes (see "nsis" in electron-builder.yml).

; The last page offers to start Inkhorn and, ticked by default, to put a shortcut on the desktop.
; A silent install (/S) makes only the Start menu shortcut.
!macro customFinishPage
  Function StartInkhorn
    ${StdUtils.ExecShellAsUser} $0 "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "open" ""
  FunctionEnd
  Function MakeDesktopShortcut
    CreateShortCut "$DESKTOP\${SHORTCUT_NAME}.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 "" "" "${APP_DESCRIPTION}"
    WinShell::SetLnkAUMI "$DESKTOP\${SHORTCUT_NAME}.lnk" "${APP_ID}"
  FunctionEnd
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_FUNCTION "StartInkhorn"
  !define MUI_FINISHPAGE_SHOWREADME
  !define MUI_FINISHPAGE_SHOWREADME_TEXT "Put a shortcut on the desktop"
  !define MUI_FINISHPAGE_SHOWREADME_FUNCTION "MakeDesktopShortcut"
  !insertmacro MUI_PAGE_FINISH
!macroend

; The uninstaller takes the desktop shortcut away too, unless it is only making way for a newer version.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    Delete "$DESKTOP\${SHORTCUT_NAME}.lnk"
  ${endIf}
!macroend
