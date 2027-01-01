; The Bonewire setup: two questions, a look at this computer, the terms, the folder, the choices,
; and a check of the installed files. Nothing is copied until the user clicks Install.
!include nsDialogs.nsh
!include WinMessages.nsh
!include FileFunc.nsh
!include FileAssociation.nsh
!ifndef BUILD_UNINSTALLER
  !include StrContains.nsh
!endif
!define MUI_BGCOLOR "080808" ; The Bonewire look: white on black.
!define MUI_TEXTCOLOR "F4F4F4"
!include "${BUILD_RESOURCES_DIR}\checks.nsh" ; Made by after-pack.cjs

!ifndef BUILD_UNINSTALLER
  Var pcItem
  Var pcFont
  Var pcOld      ; The version that is installed now, or empty
  Var pcFree     ; Free space in MB
  Var pcRam      ; Memory in GB
  Var wantDesktop
  Var wantStart
  Var wantFiles
  Var wantBackup
  Var boxDesktop
  Var boxStart
  Var boxFiles
  Var boxBackup
  Var boxFolder
  Var strip
  Var codeText
  Var codeGood
  Var codeTries
  Var codeBox
  Var codeSay
  Var featBar
  Var featSay
  Var featAt
  Function codeCheck ; Sets $codeGood. Only a slow fingerprint of the code is kept here, never the code.
    Push $0
    Push $1
    Push $2
    Push $3
    Push $4
    StrCpy $codeGood 0
    StrLen $4 $codeText
    System::Call 'bcrypt::BCryptOpenAlgorithmProvider(*p .r1, w "SHA256", p 0, i 8) i .r0'
    System::Alloc 32
    Pop $2
    System::Call 'bcrypt::BCryptDeriveKeyPBKDF2(p r1, m "$codeText", i r4, m "bonewire-setup-v1", i 17, l 200000, p r2, i 32, i 0) i .r0'
    StrCpy $3 ""
    ${ForEach} $4 0 31 + 1
      IntOp $1 $2 + $4
      System::Call '*$1(&i1 .r1)'
      IntOp $1 $1 & 0xFF
      IntFmt $1 "%02x" $1
      StrCpy $3 "$3$1"
    ${Next}
    System::Free $2
    ${if} $0 == 0
    ${andIf} $3 == "84ca80784ab3fcce8555e657967a717fdff94222d11dbc0d602a88ff17e5d897"
      StrCpy $codeGood 1
    ${endif}
    Pop $4
    Pop $3
    Pop $2
    Pop $1
    Pop $0
  FunctionEnd
!endif
; The usual choices. A silent install (/S) uses them too.
!macro customInit
  StrCpy $wantDesktop 1
  StrCpy $wantStart 1
  StrCpy $wantFiles 1
  StrCpy $wantBackup 1
  StrCpy $codeTries 0
  ; Without windows there is nobody to ask, so the code comes along: /S /CODE=...
  ${if} ${Silent}
  ${andIfNot} ${isUpdated}
    ${GetParameters} $0
    ClearErrors
    ${GetOptions} $0 "/CODE=" $codeText
    Call codeCheck
    ${if} $codeGood != 1
      SetErrorLevel 2
      Quit
    ${endif}
  ${endif}
  ReadRegStr $pcOld HKCU "${UNINSTALL_REGISTRY_KEY}" "DisplayVersion"
!macroend
!define DATA_FOLDER "$APPDATA\${PRODUCT_NAME}"
!define BACKUP_FOLDER "$APPDATA\${PRODUCT_NAME} backup"
!ifndef ACM_OPENW
  !define ACM_OPENW 0x467
!endif
!ifndef ACM_PLAY
  !define ACM_PLAY 0x465
!endif
!define NEEDS_MB 700 ; About 330 for the program, and room to unpack it.

; Both pages use their own Yes and No buttons, so the usual three are hidden here.
!macro askButtons SHOW
  Push $R9
  GetDlgItem $R9 $HWNDPARENT 1
  ShowWindow $R9 ${SHOW}
  GetDlgItem $R9 $HWNDPARENT 2
  ShowWindow $R9 ${SHOW}
  GetDlgItem $R9 $HWNDPARENT 3
  ShowWindow $R9 ${SHOW}
  GetDlgItem $R9 $HWNDPARENT 1028 ; The small version text at the bottom
  ShowWindow $R9 ${SHOW}
  GetDlgItem $R9 $HWNDPARENT 1256
  ShowWindow $R9 ${SHOW}
  Pop $R9
!macroend
!macro askText Y H FONT TEXT
  ${NSD_CreateLabel} 120u ${Y}u 195u ${H}u "${TEXT}"
  Pop $askItem
  SetCtlColors $askItem "F4F4F4" "080808"
  !if "${FONT}" != ""
    SendMessage $askItem ${WM_SETFONT} ${FONT} 1
  !endif
!macroend
!macro askStart
  ${if} ${isUpdated}
    Abort
  ${endif}
  nsDialogs::Create 1044
  Pop $askPage
  ${if} $askPage == error
    Abort
  ${endif}
  SetCtlColors $askPage "" "080808"
  CreateFont $askTitleFont "Segoe UI" 15 700
  CreateFont $askButtonFont "Segoe UI" 9 600
  InitPluginsDir
  File "/oname=$PLUGINSDIR\ask.bmp" "${BUILD_RESOURCES_DIR}\installerSidebar.bmp"
  ${NSD_CreateBitmap} 0 0 109u 193u ""
  Pop $askPicture
  ${NSD_SetStretchedImage} $askPicture "$PLUGINSDIR\ask.bmp" $askBitmap
  !insertmacro askButtons 0
  !insertmacro darkWindow
!macroend
!macro askEnd YES NO
  ${NSD_CreateButton} 120u 140u 195u 20u "${YES}"
  Pop $askItem
  SendMessage $askItem ${WM_SETFONT} $askButtonFont 1
  ${NSD_OnClick} $askItem askYes
  ${NSD_SetFocus} $askItem
  ${NSD_CreateButton} 120u 165u 195u 20u "${NO}"
  Pop $askItem
  ${NSD_OnClick} $askItem askNo
  nsDialogs::Show
  ${NSD_FreeImage} $askBitmap
!macroend

!macro pcLine Y NAME VALUE
  ${NSD_CreateLabel} 0 ${Y}u 62u 10u "${NAME}"
  Pop $pcItem
  SetCtlColors $pcItem "9FA4A9" "141517"
  ${NSD_CreateLabel} 64u ${Y}u 236u 10u "${VALUE}"
  Pop $pcItem
  SetCtlColors $pcItem "F4F4F4" "141517"
  SendMessage $pcItem ${WM_SETFONT} $pcFont 1
!macroend
!macro optBox Y VAR VALUE TEXT
  ${NSD_CreateCheckbox} 0 ${Y}u 300u 12u "${TEXT}"
  Pop ${VAR}
  !insertmacro dark ${VAR}
  ${if} ${VALUE} == 1
    ${NSD_Check} ${VAR}
  ${endif}
!macroend

!macro customWelcomePage
  Var askPage
  Var askPicture
  Var askBitmap
  Var askItem
  Var askTitleFont
  Var askButtonFont

  Page custom codeShow codeLeave
  Page custom askInstall askLeave
  Page custom askOwner askLeave

  ; The setup code. It is a different one from the code that Bonewire asks for later.
  Function codeShow
    ${if} $codeGood == 1 ; Back from a later page: it was already right.
      Abort
    ${endif}
    !insertmacro askStart
    !insertmacro askText 12 18 $askTitleFont "SETUP CODE"
    !insertmacro askText 36 42 "" "Sorry for all the passwords. We want to keep Bonewire secure, so it goes to the people who need to use it."
    !insertmacro askText 78 20 "" "Type the setup code. If you don't have it, ask Lucas in the Discord."
    ${NSD_CreatePassword} 120u 102u 195u 15u ""
    Pop $codeBox
    SendMessage $codeBox ${WM_SETFONT} $askTitleFont 1
    SendMessage $codeBox 0xC5 12 0 ; At most 12 characters
    ${NSD_CreateLabel} 120u 121u 195u 16u ""
    Pop $codeSay
    SetCtlColors $codeSay "FFC445" "080808"
    ${NSD_CreateButton} 120u 140u 195u 20u "CONTINUE"
    Pop $askItem
    SendMessage $askItem ${WM_SETFONT} $askButtonFont 1
    ${NSD_OnClick} $askItem codeGo
    ${NSD_CreateButton} 120u 165u 195u 20u "CANCEL"
    Pop $askItem
    ${NSD_OnClick} $askItem askNo
    ${NSD_SetFocus} $codeBox
    nsDialogs::Show
    ${NSD_FreeImage} $askBitmap
  FunctionEnd
  Function codeGo
    Pop $0
    SendMessage $HWNDPARENT 0x408 1 0 ; Next, which asks codeLeave first
  FunctionEnd
  ; Every way forward comes through here: the button, Enter, anything. Only the right code goes on.
  Function codeLeave
    ${NSD_GetText} $codeBox $codeText
    Call codeCheck
    StrCpy $codeText ""
    ${if} $codeGood == 1
      Call askLeave
      Return
    ${endif}
    IntOp $codeTries $codeTries + 1
    ${NSD_SetText} $codeBox ""
    ${NSD_SetFocus} $codeBox
    ${NSD_SetText} $codeSay "That code isn't right. Check it and try again."
    ${if} $codeTries >= 5
      MessageBox MB_OK|MB_ICONINFORMATION "That was five wrong codes, so Setup closes now. Ask for the code in the Discord, then start Setup again."
      SendMessage $HWNDPARENT ${WM_COMMAND} 2 0
    ${endif}
    Abort ; Stay on this page
  FunctionEnd
  Function askInstall
    !insertmacro askStart
    !insertmacro askText 12 26 $askTitleFont "WELCOME TO BONEWIRE"
    !insertmacro askText 46 40 "" "Are you sure you want to install BONEWIRE Animation System on this computer?"
    !insertmacro askEnd "YES, CONTINUE" "NO, CANCEL"
  FunctionEnd
  Function askOwner
    !insertmacro askStart
    !insertmacro askText 12 26 $askTitleFont "BEFORE YOU CONTINUE"
    !insertmacro askText 42 28 "" "This software is a project created by Lucas and developed under the business name Bonewire."
    !insertmacro askText 72 30 "" "Bonewire Animation System is an animation software project designed to make animation easier and more accessible."
    !insertmacro askText 106 22 "" "Are you sure you want to continue with the installation?"
    !insertmacro askEnd "YES, INSTALL BONEWIRE" "NO, CANCEL INSTALLATION"
  FunctionEnd
  ; The standard terms page in the same colors.
  Function termsShow
    FindWindow $0 "#32770" "" $HWNDPARENT
    SetCtlColors $0 "F4F4F4" "141517"
    !insertmacro darkWindow
    !insertmacro darkId 1006
    !insertmacro darkId 1040
    GetDlgItem $1 $0 1000
    SendMessage $1 0x443 0 0x0B0A0A ; The background of the text
    SetCtlColors $1 "F4F4F4" "0A0A0B"
    System::Call '*(i 92, i 0x40000000, i 0, i 0, i 0, i 0xF4F4F4, &i1 0, &i1 0, &w32 "", &i2 0) p .r2' ; Light letters
    SendMessage $1 0x444 4 $2
    System::Free $2
  FunctionEnd
  Function askYes
    Pop $0
    SendMessage $HWNDPARENT 0x408 1 0 ; Next page
  FunctionEnd
  Function askNo
    Pop $0
    SendMessage $HWNDPARENT ${WM_COMMAND} 2 0 ; Same as Cancel: closes without installing
  FunctionEnd
  Function askLeave
    !insertmacro askButtons 5
  FunctionEnd

  ; What Setup found out about this computer. It is only shown here and never sent anywhere.
  Page custom pcShow
  Function pcShow
    ${if} ${isUpdated}
      Abort
    ${endif}
    !insertmacro MUI_HEADER_TEXT "Your computer" "Setup checks that Bonewire can work here. This stays on your computer."
    nsDialogs::Create 1018
    Pop $askPage
    ${if} $askPage == error
      Abort
    ${endif}
    CreateFont $pcFont "Segoe UI" 9 600
    SetCtlColors $askPage "F4F4F4" "141517"
    !insertmacro darkWindow
    ReadRegStr $1 HKLM "SOFTWARE\Microsoft\Windows NT\CurrentVersion" "CurrentBuildNumber"
    ReadRegStr $2 HKLM "SOFTWARE\Microsoft\Windows NT\CurrentVersion" "ProductName"
    ${if} $1 >= 22000 ; Windows 11 still calls itself Windows 10 here.
      StrCpy $2 "Windows 11"
    ${endif}
    !insertmacro pcLine 0 "Windows" "$2 (build $1)"
    ReadRegStr $1 HKLM "HARDWARE\DESCRIPTION\System\CentralProcessor\0" "ProcessorNameString"
    !insertmacro pcLine 12 "Processor" "$1"
    ReadRegStr $1 HKLM "SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0000" "DriverDesc"
    ${if} $1 == ""
      StrCpy $1 "Not found. Bonewire can still draw, but slower."
    ${endif}
    !insertmacro pcLine 24 "Graphics" "$1"
    System::Alloc 64
    Pop $3
    System::Call '*$3(i 64)'
    System::Call 'kernel32::GlobalMemoryStatusEx(p r3) i .r4'
    System::Call '*$3(i, i, l .r5)'
    System::Free $3
    System::Int64Op $5 / 1048576
    Pop $5
    IntOp $pcRam $5 + 512
    IntOp $pcRam $pcRam / 1024
    !insertmacro pcLine 36 "Memory" "$pcRam GB"
    ${GetRoot} "$LOCALAPPDATA" $4
    ${DriveSpace} "$4\" "/D=F /S=M" $pcFree
    IntOp $5 $pcFree / 1024
    !insertmacro pcLine 48 "Free space" "$5 GB on $4. Bonewire takes about 330 MB."
    ${if} $pcOld != ""
      !insertmacro pcLine 60 "Bonewire" "You have $pcOld. This updates it to ${VERSION}."
    ${else}
      !insertmacro pcLine 60 "Bonewire" "Not installed yet. This is version ${VERSION}."
    ${endif}
    StrCpy $6 "Everything looks good. Click Next."
    ${if} $pcRam < 8
      StrCpy $6 "Bonewire will work. With less than 8 GB of memory, large pictures (Full HD and 4K) can be slow."
    ${endif}
    ${if} $pcFree < ${NEEDS_MB}
      StrCpy $6 "There may not be enough free space. Make some room on $4 first, or choose another drive for the folder."
    ${endif}
    ${NSD_CreateLabel} 0 76u 300u 18u "$6"
    Pop $pcItem
    SetCtlColors $pcItem "F4F4F4" "141517"
    SendMessage $pcItem ${WM_SETFONT} $pcFont 1
    ${NSD_CreateLabel} 0 98u 300u 40u "New in ${VERSION}: a whole new studio look with workspaces and menus, arms that bend, movements you can save, mirror drawing, perspective guides, mouths that follow a voice, camera shake, trails and shadows, moods, a reference board, and a pen check."
    Pop $pcItem
    SetCtlColors $pcItem "F4F4F4" "141517"
    nsDialogs::Show
  FunctionEnd

  !define MUI_FINISHPAGE_TITLE "Bonewire is ready"
  !define MUI_FINISHPAGE_TEXT "Bonewire has been installed on this computer.$\r$\n$\r$\nThe first time it opens, it helps you set things up and can test your pen.$\r$\n$\r$\nKeys worth knowing: B brush, E eraser, N new drawing, Space play, Ctrl+Z undo.$\r$\n$\r$\nClick Finish to close Setup."
  !define MUI_FINISHPAGE_LINK "Free software made by Lucas. Join the Discord"
  !define MUI_FINISHPAGE_LINK_LOCATION "https://discord.gg/u6pTvrWpt"
  !define MUI_FINISHPAGE_LINK_COLOR "FFFFFF"
  !define MUI_FINISHPAGE_RUN_TEXT "Launch Bonewire"
  !define MUI_LICENSEPAGE_BGCOLOR "0A0A0B"
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW termsShow ; For the page after this macro: the terms.
!macroend

; Plays a film over and over on a page that installs something. Windows' own animation control
; plays it by itself, so it never slows the installation down.
!macro film FILE W H ; $0 is the page to put it on.
  InitPluginsDir
  File "/oname=$PLUGINSDIR\${FILE}" "${BUILD_RESOURCES_DIR}\${FILE}"
  System::Call '*(i, i, i, i) p .r2'
  System::Call 'user32::GetClientRect(p r0, p r2)'
  System::Call '*$2(i, i, i .r3, i .r4)'
  System::Free $2
  IntOp $3 $3 - ${W}
  IntOp $3 $3 / 2
  IntOp $4 $4 - ${H} ; At the bottom, under the progress bar
  System::Call 'comctl32::InitCommonControls()'
  System::Call 'user32::CreateWindowEx(i 0, t "SysAnimate32", t "", i 0x50000000, i r3, i r4, i ${W}, i ${H}, p r0, p 0, p 0, p 0) p .r5'
  SendMessage $5 ${ACM_OPENW} 0 "STR:$PLUGINSDIR\${FILE}"
  SendMessage $5 ${ACM_PLAY} 0xFFFFFFFF 0xFFFF0000 ; Again and again, from the first frame to the last
!macroend
; White on black, for one part of a page. Without a theme, boxes and ticks follow the colors too.
!macro dark ITEM
  System::Call 'uxtheme::SetWindowTheme(p ${ITEM}, w " ", w " ")'
  SetCtlColors ${ITEM} "F4F4F4" "141517"
!macroend
!macro darkId ID
  GetDlgItem $1 $0 ${ID}
  !insertmacro dark $1
!macroend
!macro darkWindow ; The strip with the buttons
  ${if} $strip == ""
    System::Call '*(i, i, i, i) p .r2'
    System::Call 'user32::GetClientRect(p $HWNDPARENT, p r2)'
    System::Call '*$2(i, i, i .r3, i .r4)'
    System::Free $2
    ; A dark plate behind everything. It leaves room for what lies on it.
    System::Call 'user32::CreateWindowEx(i 0, t "STATIC", t "", i 0x54000000, i 0, i 0, i r3, i r4, p $HWNDPARENT, p 0, p 0, p 0) p .r5'
    SetCtlColors $5 "" "141517"
    System::Call 'user32::SetWindowPos(p r5, p 1, i 0, i 0, i 0, i 0, i 0x13)'
    StrCpy $strip $5
    GetDlgItem $1 $HWNDPARENT 1028
    SetCtlColors $1 "9A9A9A" "141517"
    GetDlgItem $1 $HWNDPARENT 1256
    SetCtlColors $1 "9A9A9A" "141517"
  ${endif}
!macroend


!macro feat WHEN FILE
  ${if} $featAt == ${WHEN}
    SetOutPath "$PLUGINSDIR\examples"
    File "${BUILD_RESOURCES_DIR}\..\examples\${FILE}.bonewire"
    ${NSD_SetText} $featSay "Adding the example animation: ${FILE}"
  ${endif}
!macroend

; What else Setup should do, and then the two installations.
!macro customPageAfterChangeDir
  Page custom optShow optLeave

  ; Installation 1 of 2: the features. They wait next to Setup until the program's folder is ready.
  Page custom featShow
  Function featShow
    ${if} ${isUpdated}
      Abort
    ${endif}
    !insertmacro MUI_HEADER_TEXT "Installation 1 of 2: the features" "The extras come first. Bonewire itself is next, by itself."
    nsDialogs::Create 1018
    Pop $askPage
    ${if} $askPage == error
      Abort
    ${endif}
    SetCtlColors $askPage "F4F4F4" "141517"
    !insertmacro darkWindow
    ${NSD_CreateLabel} 0 0 300u 9u "Getting the features ready"
    Pop $featSay
    SetCtlColors $featSay "F4F4F4" "141517"
    ${NSD_CreateProgressBar} 0 11u 300u 9u ""
    Pop $featBar
    StrCpy $0 $askPage
    !insertmacro film "features.avi" 260 172
    StrCpy $featAt 0
    GetDlgItem $1 $HWNDPARENT 1
    EnableWindow $1 0
    GetDlgItem $1 $HWNDPARENT 3
    EnableWindow $1 0
    ${NSD_CreateTimer} featTick 150
    nsDialogs::Show
    ${NSD_KillTimer} featTick
  FunctionEnd
  Function featTick
    IntOp $featAt $featAt + 1
    IntOp $1 $featAt * 100
    IntOp $1 $1 / 48
    SendMessage $featBar 0x402 $1 0
    !insertmacro feat 8 "Bouncing ball"
    !insertmacro feat 20 "Waving arm"
    !insertmacro feat 32 "Night walk"
    ${if} $featAt == 43
      ${NSD_SetText} $featSay "The features are ready. Now Bonewire itself."
    ${endif}
    ${if} $featAt == 50 ; About seven seconds
      ${NSD_KillTimer} featTick
      GetDlgItem $1 $HWNDPARENT 1
      EnableWindow $1 1
      SendMessage $HWNDPARENT 0x408 1 0
    ${endif}
  FunctionEnd

  ; Installation 2 of 2: Bonewire.
  Function programShow
    FindWindow $0 "#32770" "" $HWNDPARENT
    SetCtlColors $0 "F4F4F4" "141517"
    !insertmacro darkWindow
    GetDlgItem $1 $0 1006
    SetCtlColors $1 "F4F4F4" "141517"
    GetDlgItem $1 $0 1016 ; The list of steps
    ShowWindow $1 0
    GetDlgItem $1 $0 1027
    ShowWindow $1 0
    !insertmacro film "loop.avi" 200 174
    FindWindow $0 "#32770" "" $HWNDPARENT
    GetDlgItem $1 $0 1006
    SendMessage $1 ${WM_SETTEXT} 0 "STR:Installing Bonewire. This takes a minute or two."
  FunctionEnd
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW programShow
  !define MUI_PAGE_HEADER_TEXT "Installation 2 of 2: Bonewire"
  !define MUI_PAGE_HEADER_SUBTEXT "Please wait while Bonewire is being installed."
  Function optShow
    ${if} ${isUpdated}
      Abort
    ${endif}
    !insertmacro MUI_HEADER_TEXT "Your choices" "All of these can be changed later in Windows."
    nsDialogs::Create 1018
    Pop $askPage
    SetCtlColors $askPage "F4F4F4" "141517"
    !insertmacro darkWindow
    ${if} $askPage == error
      Abort
    ${endif}
    ${NSD_CreateLabel} 0 0 300u 9u "Folder for Bonewire"
    Pop $pcItem
    SetCtlColors $pcItem "F4F4F4" "141517"
    ${NSD_CreateDirRequest} 0 11u 238u 13u "$INSTDIR"
    Pop $boxFolder
    !insertmacro dark $boxFolder
    ${NSD_CreateBrowseButton} 244u 10u 56u 15u "&Browse..."
    Pop $pcItem
    ${NSD_OnClick} $pcItem optBrowse
    !insertmacro optBox 34 $boxDesktop $wantDesktop "Put a Bonewire shortcut on the &desktop"
    !insertmacro optBox 48 $boxStart $wantStart "Add Bonewire to the &Start menu"
    !insertmacro optBox 62 $boxFiles $wantFiles "&Open .bonewire files with Bonewire when I double-click them"
    StrCpy $boxBackup ""
    ${if} ${FileExists} "${DATA_FOLDER}\*.*"
      !insertmacro optBox 76 $boxBackup $wantBackup "Keep a &copy of my animations and settings before updating"
      ${NSD_CreateLabel} 12u 88u 288u 18u "The copy goes to ${BACKUP_FOLDER} and replaces the copy from last time."
      Pop $pcItem
      SetCtlColors $pcItem "9FA4A9" "141517"
    ${endif}
    ${NSD_CreateLabel} 0 110u 300u 28u "It is installed only for your Windows account and needs no administrator. Your animations are never deleted. Click Install to begin. Until then, you can still cancel."
    Pop $pcItem
    SetCtlColors $pcItem "F4F4F4" "141517"
    GetDlgItem $1 $HWNDPARENT 1
    SendMessage $1 ${WM_SETTEXT} 0 "STR:&Install"
    nsDialogs::Show
  FunctionEnd
  Function optBrowse
    Pop $0
    ${NSD_GetText} $boxFolder $1
    nsDialogs::SelectFolderDialog "Choose a folder for Bonewire" "$1"
    Pop $1
    ${if} $1 != error
      ${StrContains} $2 "${APP_FILENAME}" $1
      ${if} $2 == "" ; Its own folder, so nothing else there is ever touched.
        StrCpy $1 "$1\${APP_FILENAME}"
      ${endif}
      ${NSD_SetText} $boxFolder $1
    ${endif}
  FunctionEnd
  Function optLeave
    ${NSD_GetText} $boxFolder $1
    ${StrContains} $2 "${APP_FILENAME}" $1
    ${if} $2 == ""
      StrCpy $1 "$1\${APP_FILENAME}"
    ${endif}
    ; Removing Bonewire removes its whole folder, so it never goes in with someone's own files.
    ${if} ${FileExists} "$1\*.*"
    ${andIfNot} ${FileExists} "$1\resources\app.asar"
      FindFirst $3 $4 "$1\*.*"
      StrCpy $5 0
      ${doWhile} $4 != ""
        ${if} $4 != "."
        ${andIf} $4 != ".."
          StrCpy $5 1
          ${exitDo}
        ${endif}
        FindNext $3 $4
      ${loop}
      FindClose $3
      ${if} $5 == 1
        MessageBox MB_OK|MB_ICONEXCLAMATION "That folder already has other files in it. Please choose an empty folder or a new one, so your files stay safe."
        Abort
      ${endif}
    ${endif}
    ClearErrors
    CreateDirectory "$1"
    ${if} ${Errors}
      MessageBox MB_OK|MB_ICONEXCLAMATION "Bonewire can't be put in that folder. Please choose another one."
      Abort
    ${endif}
    StrCpy $INSTDIR $1
    ${NSD_GetState} $boxDesktop $wantDesktop
    ${NSD_GetState} $boxStart $wantStart
    ${NSD_GetState} $boxFiles $wantFiles
    ${if} $boxBackup != ""
      ${NSD_GetState} $boxBackup $wantBackup
    ${endif}
  FunctionEnd
!macroend

; Runs after the files are copied.
!macro customInstall
  SetDetailsPrint both
  ; Compare the program with the fingerprint made when it was built. "skip" when Windows can't tell.
  DetailPrint "Checking the installed files"
  nsExec::ExecToStack '"$SYSDIR\certutil.exe" -hashfile "$INSTDIR\resources\app.asar" SHA256'
  Pop $0
  Pop $1
  ${StrContains} $3 "SHA256" $1 ; Without this word there was no real answer.
  ${if} $0 == 0
  ${andIf} $3 != ""
    ${StrContains} $2 "${PROGRAM_HASH}" $1
    ${if} $2 == ""
      DetailPrint "The program file is damaged"
      MessageBox MB_OK|MB_ICONEXCLAMATION "The installed program doesn't match the original. Your animations are safe. Please download Setup again and run it once more." /SD IDOK
    ${else}
      DetailPrint "All good: the program matches the original"
    ${endif}
  ${else}
    DetailPrint "The file check was skipped"
  ${endif}

  ; The example animations from the first installation.
  CreateDirectory "$INSTDIR\examples"
  ${if} ${FileExists} "$PLUGINSDIR\examples\*.bonewire"
    CopyFiles /SILENT "$PLUGINSDIR\examples\*.bonewire" "$INSTDIR\examples"
  ${else} ; A silent install has no first page.
    SetOutPath "$INSTDIR\examples"
    File "${BUILD_RESOURCES_DIR}\..\examples\*.bonewire"
    SetOutPath "$INSTDIR"
  ${endif}

  ${if} $wantBackup == 1
  ${andIf} $pcOld != ""
  ${andIf} ${FileExists} "${DATA_FOLDER}\*.*"
    DetailPrint "Keeping a copy of your animations and settings"
    ClearErrors
    CreateDirectory "${BACKUP_FOLDER} new"
    CopyFiles /SILENT "${DATA_FOLDER}\*.*" "${BACKUP_FOLDER} new"
    ${if} ${Errors}
      DetailPrint "The copy could not be made. Your animations are still in place"
      RMDir /r "${BACKUP_FOLDER} new"
    ${else} ; Only now does the older copy go.
      RMDir /r "${BACKUP_FOLDER}"
      Rename "${BACKUP_FOLDER} new" "${BACKUP_FOLDER}"
    ${endif}
  ${endif}

  ${ifNot} ${isUpdated}
    ${if} $wantDesktop != 1
      Delete "$newDesktopLink"
    ${endif}
    ${if} $wantStart != 1
      Delete "$newStartMenuLink"
      StrCpy $launchLink "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${endif}
    ${if} $wantFiles == 1
      !insertmacro APP_ASSOCIATE "bonewire" "Bonewire.Animation" "Bonewire animation" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0" "Open with Bonewire" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
      System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)' ; Shows the new icons right away.
    ${endif}
  ${endif}
!macroend
!macro customUnInstall
  ${ifNot} ${isUpdated}
    ReadRegStr $0 HKCU "Software\Classes\.bonewire" ""
    ${if} $0 == "Bonewire.Animation"
      DeleteRegKey HKCU "Software\Classes\.bonewire"
    ${endif}
    DeleteRegKey HKCU "Software\Classes\Bonewire.Animation"
    System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
  ${endif}
!macroend


; Always installs for this Windows account only, which needs no administrator.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

!macro customHeader
  !pragma warning disable 6029 ; These two replace names set earlier.
  Name "Bonewire"
  BrandingText "Bonewire ${VERSION}"
  SpaceTexts none ; Setup would show the packed size here. The page before gives the real one.
!macroend
