Unicode True
!include "MUI2.nsh"
!include "x64.nsh"
!define VERSION "0.4.0"
!define CLIENT "Software\Clients\StartMenuInternet\Crust"
!define PROGID "Software\Classes\Crust.WebLink"
!define UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\Crust"
Name "Crust"
OutFile "..\..\dist\Crust-${VERSION}-Windows-x64-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Crust"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define MUI_ICON "..\..\ui\crust.ico"
!define MUI_UNICON "..\..\ui\crust.ico"
VIProductVersion "0.4.0.0"
VIAddVersionKey "FileDescription" "Crust setup"
VIAddVersionKey "ProductName" "Crust"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Crust contributors"

!define MUI_WELCOMEPAGE_TEXT "Install Crust for your Windows account. Close any open Crust windows first.$\r$\n$\r$\nOn first launch Crust downloads Firefox ESR and your selected extensions from Mozilla. Your existing Crust profiles and your default browser are preserved."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Crust.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open Crust"
!define MUI_FINISHPAGE_SHOWREADME ""
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION OpenDefaults
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Open Windows Default apps"
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK "Crust requires 64-bit Windows."
    Abort
  ${EndIf}
  SetRegView 64
FunctionEnd

Function OpenDefaults
  ExecShell "open" "ms-settings:defaultapps"
FunctionEnd

Section "Crust browser" SEC_CORE
  SectionIn RO
  SetOutPath "$INSTDIR"
  File "..\..\dist\Crust-Windows\Crust.exe"
  File "..\..\dist\Crust-Windows\START-HERE.txt"
  File "..\..\dist\Crust-Windows\SHA256SUMS.txt"
  File "..\..\dist\Crust-Windows\HOME.md"
  File "..\..\dist\Crust-Windows\LICENSE.txt"
  File "..\..\dist\Crust-Windows\THIRD-PARTY.txt"
  File "..\..\dist\Crust-Windows\Rust-library-notices.html"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\Crust"
  CreateShortcut "$SMPROGRAMS\Crust\Crust.lnk" "$INSTDIR\Crust.exe"
  CreateShortcut "$SMPROGRAMS\Crust\Crust profiles.lnk" "$INSTDIR\Crust.exe" "--choose"
  CreateShortcut "$SMPROGRAMS\Crust\Crust private.lnk" "$INSTDIR\Crust.exe" "--private"
  WriteRegStr HKCU "${CLIENT}" "" "Crust"
  WriteRegStr HKCU "${CLIENT}\DefaultIcon" "" '"$INSTDIR\Crust.exe",0'
  WriteRegStr HKCU "${CLIENT}\shell\open\command" "" '"$INSTDIR\Crust.exe"'
  WriteRegStr HKCU "${CLIENT}\Capabilities" "ApplicationName" "Crust"
  WriteRegStr HKCU "${CLIENT}\Capabilities" "ApplicationDescription" "Open web links with Crust."
  WriteRegStr HKCU "${CLIENT}\Capabilities" "ApplicationIcon" '"$INSTDIR\Crust.exe",0'
  WriteRegStr HKCU "${CLIENT}\Capabilities\URLAssociations" "http" "Crust.WebLink"
  WriteRegStr HKCU "${CLIENT}\Capabilities\URLAssociations" "https" "Crust.WebLink"
  WriteRegStr HKCU "${PROGID}" "" "Crust web address"
  WriteRegStr HKCU "${PROGID}" "URL Protocol" ""
  WriteRegStr HKCU "${PROGID}\DefaultIcon" "" '"$INSTDIR\Crust.exe",0'
  WriteRegStr HKCU "${PROGID}\shell\open\command" "" '"$INSTDIR\Crust.exe" --open-url "%1"'
  WriteRegStr HKCU "Software\RegisteredApplications" "Crust" "${CLIENT}\Capabilities"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayName" "Crust"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayIcon" "$INSTDIR\Crust.exe"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTALL}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL}" "NoRepair" 1
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section /o "Desktop shortcut" SEC_DESKTOP
  CreateShortcut "$DESKTOP\Crust.lnk" "$INSTDIR\Crust.exe"
  WriteRegDWORD HKCU "${UNINSTALL}" "DesktopShortcut" 1
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SEC_CORE} "Register Crust as an available web browser and create Start menu shortcuts."
  !insertmacro MUI_DESCRIPTION_TEXT ${SEC_DESKTOP} "Add a Crust shortcut to your desktop."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  SetRegView 64
  ReadRegDWORD $0 HKCU "${UNINSTALL}" "DesktopShortcut"
  ${If} $0 == 1
    Delete "$DESKTOP\Crust.lnk"
  ${EndIf}
  Delete "$SMPROGRAMS\Crust\Crust.lnk"
  Delete "$SMPROGRAMS\Crust\Crust profiles.lnk"
  Delete "$SMPROGRAMS\Crust\Crust private.lnk"
  RMDir "$SMPROGRAMS\Crust"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Crust"
  DeleteRegKey HKCU "${CLIENT}"
  DeleteRegKey HKCU "${PROGID}"
  DeleteRegKey HKCU "${UNINSTALL}"
  Delete "$INSTDIR\Crust.exe"
  Delete "$INSTDIR\LICENSE.txt"
  Delete "$INSTDIR\THIRD-PARTY.txt"
  Delete "$INSTDIR\Rust-library-notices.html"
  Delete "$INSTDIR\SHA256SUMS.txt"
  Delete "$INSTDIR\HOME.md"
  Delete "$INSTDIR\START-HERE.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
