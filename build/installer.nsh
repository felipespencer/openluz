; OpenLuz Algodão-doce (18-02): atalho com --algodao, o modo leve.
; OpenLuz Lízu (plano 17-02): atalho próprio, no mesmo instalador do OpenLuz. Abre o mesmo programa com --lizu.
!macro customInstall
  CreateShortCut "$DESKTOP\OpenLuz Lízu.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--lizu" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 "" "" "Prepara vídeos para rodarem lisos indo e voltando"
  CreateShortCut "$SMPROGRAMS\OpenLuz Lízu.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--lizu" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 "" "" "Prepara vídeos para rodarem lisos indo e voltando"
  CreateShortCut "$DESKTOP\OpenLuz Algodão-doce.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--algodao" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 "" "" "Modo leve para PC fraco, com os 2 projetores"
  CreateShortCut "$SMPROGRAMS\OpenLuz Algodão-doce.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--algodao" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0 "" "" "Modo leve para PC fraco, com os 2 projetores"
!macroend
!macro customUnInstall
  Delete "$DESKTOP\OpenLuz Lízu.lnk"
  Delete "$SMPROGRAMS\OpenLuz Lízu.lnk"
  Delete "$DESKTOP\OpenLuz Algodão-doce.lnk"
  Delete "$SMPROGRAMS\OpenLuz Algodão-doce.lnk"
!macroend
