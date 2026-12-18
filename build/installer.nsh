!macro customUnInstall
  ; Keep user data when the old installer is removed during an app update.
  ${ifNot} ${isUpdated}
    ; Remove only Sidekick-owned links, per-user app data, caches, and autostart.
    ; The programming workspace and unrelated files are outside these paths.
    Delete "$DESKTOP\Sidekick Monitor.lnk"
    Delete "$SMPROGRAMS\Sidekick Monitor.lnk"
    Delete "$SMPROGRAMS\Sidekick Monitor\Sidekick Monitor.lnk"
    RMDir "$SMPROGRAMS\Sidekick Monitor"

    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "hilfsanwendung"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Sidekick Monitor"

    RMDir /r "$APPDATA\hilfsanwendung"
    RMDir /r "$APPDATA\Sidekick Monitor"
    RMDir /r "$LOCALAPPDATA\hilfsanwendung"
    RMDir /r "$LOCALAPPDATA\Sidekick Monitor"
  ${endIf}
!macroend
