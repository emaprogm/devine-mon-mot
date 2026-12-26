@echo off
chcp 65001 >nul
setlocal
title 2 - Creer l'appli Windows - Devine mon mot
set "ETAPE=2-windows"
call "%~dp0outils\commun.bat"
set "ERR=%~dp0outils\erreur.bat"
echo.
echo  ETAPE 2 : creer l'appli Windows
echo  --------------------------------
echo  Ce fichier fabrique l'installateur Windows de Devine mon mot (un fichier .exe).
echo  La premiere fois, c'est long : Rust compile tout. Les fois suivantes, c'est plus rapide.
echo  Lance d'abord 1_INSTALLER_OUTILS.bat si ce n'est pas fait.
echo  Journal : %JOURNAL%
echo.
pause

where node >nul 2>nul || (call "%ERR%" "Node.js est introuvable. Lance d'abord 1_INSTALLER_OUTILS.bat." & exit /b 1)
where cargo >nul 2>nul || (call "%ERR%" "Rust est introuvable. Lance d'abord 1_INSTALLER_OUTILS.bat." & exit /b 1)
if not exist "%DMM%\web\node_modules" (call "%ERR%" "Les paquets du jeu manquent. Lance d'abord 1_INSTALLER_OUTILS.bat." & exit /b 1)
if not exist "%DMM%\app\node_modules" (call "%ERR%" "Les paquets de l'appli manquent. Lance d'abord 1_INSTALLER_OUTILS.bat." & exit /b 1)

echo  1/3 Verification et preparation du jeu...
pushd "%DMM%\web"
call npm test >> "%JOURNAL%" 2>&1 || (popd & call "%ERR%" "Des tests du jeu echouent." & exit /b 1)
popd
echo  2/3 Fabrication de l'appli Windows : patiente...
pushd "%DMM%\app"
call npx tauri build >> "%JOURNAL%" 2>&1 || (popd & call "%ERR%" "La fabrication de l'appli Windows a echoue." & exit /b 1)
popd

echo  3/3 Copie de l'installateur dans livraisons...
set "SORTIE=%ICI%\livraisons\windows"
if not exist "%SORTIE%" mkdir "%SORTIE%"
set "EXE="
for %%F in ("%DMM%\app\src-tauri\target\release\bundle\nsis\*-setup.exe") do set "EXE=%%F"
if not defined EXE (call "%ERR%" "L'installateur .exe est introuvable apres la fabrication." & exit /b 1)
copy /y "%EXE%" "%SORTIE%\" >> "%JOURNAL%" 2>&1 || (call "%ERR%" "Impossible de copier l'installateur." & exit /b 1)
for %%F in ("%EXE%") do set "NOM=%%~nxF"

echo [%date% %time%] Fin : %SORTIE%\%NOM% >> "%JOURNAL%"
echo.
echo  ============================================================
echo   L'APPLI WINDOWS EST PRETE.
echo   Fichier : %SORTIE%\%NOM%
echo   Double-clique dessus pour installer Devine mon mot sur ce PC.
echo  ============================================================
echo  Journal : %JOURNAL%
echo.
explorer "%SORTIE%"
pause
