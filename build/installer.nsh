; Two questions before the Bone Wire setup wizard. Nothing is installed until both are answered yes.
!include nsDialogs.nsh
!include WinMessages.nsh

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
  SetCtlColors $askItem "111111" "FFFFFF"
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
  SetCtlColors $askPage "" "FFFFFF"
  CreateFont $askTitleFont "Segoe UI" 15 700
  CreateFont $askButtonFont "Segoe UI" 9 600
  InitPluginsDir
  File "/oname=$PLUGINSDIR\ask.bmp" "${BUILD_RESOURCES_DIR}\installerSidebar.bmp"
  ${NSD_CreateBitmap} 0 0 109u 193u ""
  Pop $askPicture
  ${NSD_SetStretchedImage} $askPicture "$PLUGINSDIR\ask.bmp" $askBitmap
  !insertmacro askButtons 0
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

!macro customWelcomePage
  Var askPage
  Var askPicture
  Var askBitmap
  Var askItem
  Var askTitleFont
  Var askButtonFont

  Page custom askInstall askLeave
  Page custom askOwner askLeave

  Function askInstall
    !insertmacro askStart
    !insertmacro askText 12 26 $askTitleFont "WELCOME TO BONE WIRE"
    !insertmacro askText 46 40 "" "Are you sure you want to install BONE WIRE Animation System on this computer?"
    !insertmacro askEnd "YES, CONTINUE" "NO, CANCEL"
  FunctionEnd
  Function askOwner
    !insertmacro askStart
    !insertmacro askText 12 26 $askTitleFont "BEFORE YOU CONTINUE"
    !insertmacro askText 42 28 "" "This software is a project created by Lucas and developed under the business name Bonewire."
    !insertmacro askText 72 30 "" "Bone Wire Animation System is an animation software project designed to make animation easier and more accessible."
    !insertmacro askText 106 22 "" "Are you sure you want to continue with the installation?"
    !insertmacro askEnd "YES, INSTALL BONE WIRE" "NO, CANCEL INSTALLATION"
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

  !define MUI_WELCOMEPAGE_TITLE "Bone Wire Setup"
  !define MUI_WELCOMEPAGE_TEXT "This will install Bone Wire Animation System, version ${VERSION}.$\r$\n$\r$\nIt needs about 320 MB of space. On the next page you can choose the folder.$\r$\n$\r$\nIt is installed only for your Windows account. If you already have Bone Wire, this updates it and keeps your work.$\r$\n$\r$\nClick Next to continue."
  !define MUI_FINISHPAGE_TITLE "Bone Wire is ready"
  !define MUI_FINISHPAGE_TEXT "Bone Wire has been installed on this computer.$\r$\n$\r$\nClick Finish to close Setup."
  !define MUI_FINISHPAGE_RUN_TEXT "Launch Bone Wire"
  !insertmacro skipPageIfUpdated
  !insertmacro MUI_PAGE_WELCOME
!macroend


; Always installs for this Windows account only, which needs no administrator.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend

!macro customHeader
  !pragma warning disable 6029 ; These two replace names set earlier.
  Name "Bone Wire"
  BrandingText "Bone Wire ${VERSION}"
  SpaceTexts none ; Setup would show the packed size here. The page before gives the real one.
!macroend
