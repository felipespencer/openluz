; OpenLuz Lízu (plano 17-02): atalho próprio, no mesmo instalador do OpenLuz. Abre o mesmo programa com --lizu.
!macro customInstall
  CreateShortCut "$DESKTOP\OpenLuz Lízu.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--lizu" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 "" "" "Prepara vídeos para rodarem lisos indo e voltando"
  CreateShortCut "$SMPROGRAMS\OpenLuz Lízu.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--lizu" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 "" "" "Prepara vídeos para rodarem lisos indo e voltando"
!macroend
!macro customUnInstall
  Delete "$DESKTOP\OpenLuz Lízu.lnk"
  Delete "$SMPROGRAMS\OpenLuz Lízu.lnk"
!macroend
