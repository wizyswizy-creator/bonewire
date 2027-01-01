; Bonewire UnInstaller and Data Delete: a small program of its own. It removes Bonewire and
; everything Bonewire remembers, from a fixed list of places, and touches nothing else.
Unicode true
SetCompressor /SOLID lzma
Name "Bonewire UnInstaller and Data Delete"
OutFile "${ROOT}/dist/Bonewire-UnInstaller-and-Data-Delete.exe"
RequestExecutionLevel user
BrandingText " "
ManifestDPIAware true
VIProductVersion 1.0.0.0
VIAddVersionKey ProductName "Bonewire UnInstaller and Data Delete"
VIAddVersionKey FileDescription "Removes Bonewire and everything it remembers"
VIAddVersionKey CompanyName "Bonewire"
VIAddVersionKey FileVersion "1.0.0"
VIAddVersionKey LegalCopyright "Lucas"
!define MUI_ICON "${ROOT}/build/icon.ico"
!define MUI_BGCOLOR "080808"
!define MUI_TEXTCOLOR "F4F4F4"
!include MUI2.nsh
!include LogicLib.nsh
!include nsDialogs.nsh
!include WinMessages.nsh
!include FileFunc.nsh
!define ID "c4ba0436-bfa1-5d03-953a-8aec3ca0b185" ; How Windows lists Bonewire for this account
!define DATA "$APPDATA\Bonewire"
!define COPY "$APPDATA\Bonewire backup"
!define COPY_NEW "$APPDATA\Bonewire backup new"
!define CACHE "$LOCALAPPDATA\bonewire-updater"
!define DARK "080808"
!define LIGHT "F4F4F4"

Var page
Var item
Var title
Var bold
Var picture
Var bitmap
Var sure
Var go
Var dir       ; Where Bonewire is installed, or empty
Var left      ; What could not be removed
Var plate
Var phase     ; 1 before, 2 after

Page custom mainShow mainLeave
Page custom doneShow
!insertmacro MUI_LANGUAGE "English"

!macro label X Y W H FONT COLOR TEXT
  ${NSD_CreateLabel} ${X}u ${Y}u ${W}u ${H}u "${TEXT}"
  Pop $item
  SetCtlColors $item "${COLOR}" "${DARK}"
  !if "${FONT}" != ""
    SendMessage $item ${WM_SETFONT} ${FONT} 1
  !endif
!macroend
!macro start
  nsDialogs::Create 1044
  Pop $page
  SetCtlColors $page "" "${DARK}"
  ${NSD_CreateBitmap} 0 0 109u 193u ""
  Pop $picture
  ${NSD_SetStretchedImage} $picture "$PLUGINSDIR\side.bmp" $bitmap
  ; Each page has its own buttons.
  ${ForEach} $R1 1 3 + 1
    GetDlgItem $R0 $HWNDPARENT $R1
    ShowWindow $R0 0
  ${Next}
  ${ForEach} $R1 1028 1256 + 228
    GetDlgItem $R0 $HWNDPARENT $R1
    ShowWindow $R0 0
  ${Next}
  ${if} $plate == 0 ; A dark plate behind the whole window, for the strip below the page
    System::Call 'user32::CreateWindowEx(i 0, t "STATIC", t "", i 0x54000000, i 0, i 0, i 3000, i 2000, p $HWNDPARENT, p 0, p 0, p 0) p .r5'
    SetCtlColors $5 "" "${DARK}"
    System::Call 'user32::SetWindowPos(p r5, p 1, i 0, i 0, i 0, i 0, i 0x13)'
    StrCpy $plate 1
  ${endif}
!macroend

Function .onInit
  SetSilent normal ; Deleting always asks a person, so it can't run unseen.
  StrCpy $plate 0
  InitPluginsDir
  File "/oname=$PLUGINSDIR\side.bmp" "${ROOT}/build/installerSidebar.bmp"
  CreateFont $title "Segoe UI" 14 700
  CreateFont $bold "Segoe UI" 9 600
  Call findProgram
FunctionEnd

; Only a folder that really holds Bonewire counts, and never a folder with its source code.
Function findProgram
  StrCpy $dir ""
  ReadRegStr $0 HKCU "Software\${ID}" "InstallLocation"
  ${if} $0 == ""
    StrCpy $0 "$LOCALAPPDATA\Programs\bonewire"
  ${endif}
  ${if} ${FileExists} "$0\Bonewire.exe"
  ${andIf} ${FileExists} "$0\resources\app.asar"
  ${andIf} ${FileExists} "$0\Uninstall Bonewire.exe"
  ${andIfNot} ${FileExists} "$0\package.json"
  ${andIfNot} ${FileExists} "$0\.git\*.*"
    StrCpy $dir $0
  ${endif}
FunctionEnd

Function mainShow
  !insertmacro start
  ${if} $dir == ""
  ${andIfNot} ${FileExists} "${DATA}\*.*"
  ${andIfNot} ${FileExists} "${COPY}\*.*"
  ${andIfNot} ${FileExists} "${CACHE}\*.*"
    !insertmacro label 120 12 200 32 $title ${LIGHT} "NOTHING TO REMOVE"
    !insertmacro label 120 50 200 40 "" ${LIGHT} "Bonewire is not installed for this Windows account, and it has nothing saved here."
    ${NSD_CreateButton} 120u 165u 195u 20u "CLOSE"
    Pop $go
    ${NSD_OnClick} $go close
    nsDialogs::Show
    Return
  ${endif}
  !insertmacro label 120 8 200 30 $title ${LIGHT} "REMOVE BONEWIRE AND DELETE ITS DATA"
  !insertmacro label 120 41 200 9 $bold ${LIGHT} "This deletes forever:"
  !insertmacro label 120 51 200 34 "" ${LIGHT} "The program, all animations in My animations, versions, poses, brushes, tokens, settings, and the codes it remembers. Also the safety copy that Setup made."
  !insertmacro label 120 88 200 9 $bold ${LIGHT} "This stays:"
  !insertmacro label 120 98 200 26 "" ${LIGHT} "Files you saved or exported yourself, such as .bonewire files and videos, and everything else on your computer."
  ${NSD_CreateCheckbox} 120u 126u 200u 11u "I want to delete all of this for good"
  Pop $sure
  System::Call 'uxtheme::SetWindowTheme(p $sure, w " ", w " ")'
  SetCtlColors $sure "FFC445" "${DARK}"
  ${NSD_OnClick} $sure sureClick
  ${NSD_CreateButton} 120u 142u 195u 20u "DELETE EVERYTHING"
  Pop $go
  SendMessage $go ${WM_SETFONT} $bold 1
  EnableWindow $go 0
  ${NSD_OnClick} $go removeAll
  ${NSD_CreateButton} 120u 166u 195u 20u "CANCEL, KEEP BONEWIRE"
  Pop $item
  ${NSD_OnClick} $item close
  ${NSD_SetFocus} $item
  nsDialogs::Show
  ${NSD_FreeImage} $bitmap
FunctionEnd
Function sureClick
  Pop $0
  ${NSD_GetState} $sure $0
  EnableWindow $go $0
FunctionEnd
Function close
  Pop $0
  SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
FunctionEnd
; Enter presses the hidden Next button, so only a finished deletion may move on.
Function mainLeave
  ${if} $phase != 2
    Abort
  ${endif}
FunctionEnd

!macro remove PATH TEXT
  ${if} ${FileExists} "${PATH}\*.*"
    RMDir /r "${PATH}"
    ${if} ${FileExists} "${PATH}\*.*"
      StrCpy $left "$left$\r$\n${TEXT}: ${PATH}"
    ${endif}
  ${endif}
!macroend
Function removeAll
  Pop $0
  ${NSD_GetState} $sure $0
  ${if} $0 != ${BST_CHECKED}
    Return
  ${endif}
  ${do}
    nsExec::ExecToStack '"$SYSDIR\tasklist.exe" /FI "IMAGENAME eq Bonewire.exe" /NH'
    Pop $0
    Pop $1
    StrCpy $2 0
    StrLen $3 $1
    ${ForEach} $4 0 $3 + 1
      StrCpy $5 $1 12 $4
      ${if} $5 == "Bonewire.exe"
        StrCpy $2 1
        ${exitFor}
      ${endif}
    ${Next}
    ${if} $2 == 0
      ${exitDo}
    ${endif}
    MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "Bonewire is open. Close it first, then click Retry." IDRETRY +2
    Return
  ${loop}
  MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "Last question: delete Bonewire and all its animations from this computer? This can't be undone." IDYES +2
  Return
  EnableWindow $go 0
  ${NSD_SetText} $go "DELETING..."
  StrCpy $left ""
  ${if} $dir != ""
    ; Bonewire's own uninstaller knows its files, shortcuts and file type.
    ExecWait '"$dir\Uninstall Bonewire.exe" /S /currentuser _?=$dir' $0
    Delete "$dir\Uninstall Bonewire.exe"
    SetOutPath $PLUGINSDIR ; Windows keeps a folder that a program is standing in
    ${ForEach} $1 1 10 + 1
      RMDir "$dir" ; Only when it is empty
      ${IfNot} ${FileExists} "$dir\*.*"
        ${Break}
      ${EndIf}
      Sleep 500
    ${Next}
    ${if} ${FileExists} "$dir\Bonewire.exe"
      StrCpy $left "$left$\r$\nThe program: $dir"
    ${else}
      DeleteRegKey HKCU "Software\${ID}"
      DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${ID}"
    ${endif}
  ${endif}
  !insertmacro remove "${DATA}" "Saved data"
  !insertmacro remove "${COPY}" "The safety copy"
  !insertmacro remove "${COPY_NEW}" "The safety copy"
  !insertmacro remove "${CACHE}" "The stored Setup"
  ReadRegStr $0 HKCU "Software\Classes\.bonewire" ""
  ${if} $0 == "Bonewire.Animation"
    DeleteRegKey HKCU "Software\Classes\.bonewire"
  ${endif}
  DeleteRegKey HKCU "Software\Classes\Bonewire.Animation"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
  StrCpy $phase 2
  SendMessage $HWNDPARENT 0x408 1 0
FunctionEnd

Function doneShow
  ${if} $phase != 2
    Quit
  ${endif}
  !insertmacro start
  ${if} $left == ""
    !insertmacro label 120 12 200 32 $title ${LIGHT} "ALL GONE"
    !insertmacro label 120 50 200 60 "" ${LIGHT} "Bonewire and everything it remembered are deleted from this computer. Your own saved files are still where you put them.$\r$\n$\r$\nThanks for trying it. You can also delete this little program now."
  ${else}
    !insertmacro label 120 12 200 32 $title ${LIGHT} "ALMOST DONE"
    !insertmacro label 120 46 200 110 "" ${LIGHT} "Windows would not let go of this:$left$\r$\n$\r$\nRestart the computer and run this again."
  ${endif}
  ${NSD_CreateButton} 120u 165u 195u 20u "CLOSE"
  Pop $go
  ${NSD_OnClick} $go close
  ${NSD_SetFocus} $go
  nsDialogs::Show
  ${NSD_FreeImage} $bitmap
FunctionEnd

Section
SectionEnd
