@echo off
chcp 65001 >nul
setlocal
title 3 - Creer l'appli Android - Devine mon mot
set "ETAPE=3-android"
call "%~dp0outils\commun.bat"
set "ERR=%~dp0outils\erreur.bat"
echo.
echo  ETAPE 3 : creer l'appli Android
echo  --------------------------------
echo  Ce fichier fabrique l'appli Android de Devine mon mot (un fichier .apk),
echo  signee avec la cle de test du projet. La premiere fois, il cree cette cle
echo  dans le dossier cles. Garde une copie de ce dossier : sans la meme cle,
echo  une nouvelle version ne pourra pas remplacer l'ancienne sur un telephone.
echo  La premiere fois, c'est long.
echo  Lance d'abord 1_INSTALLER_OUTILS.bat si ce n'est pas fait.
echo  Journal : %JOURNAL%
echo.
pause

where node >nul 2>nul || (call "%ERR%" "Node.js est introuvable. Lance d'abord 1_INSTALLER_OUTILS.bat." & exit /b 1)
where cargo >nul 2>nul || (call "%ERR%" "Rust est introuvable. Lance d'abord 1_INSTALLER_OUTILS.bat." & exit /b 1)
if not defined JAVA_HOME set "JAVA_HOME=%ProgramFiles%\Android\Android Studio\jbr"
if not defined ANDROID_HOME set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
if not defined NDK_HOME for /f "delims=" %%N in ('dir /b /ad /o-n "%ANDROID_HOME%\ndk" 2^>nul') do if not defined NDK_HOME set "NDK_HOME=%ANDROID_HOME%\ndk\%%N"
if not exist "%JAVA_HOME%\bin\keytool.exe" (call "%ERR%" "Java est introuvable. Lance d'abord 1_INSTALLER_OUTILS.bat." & exit /b 1)
if not exist "%ANDROID_HOME%" (call "%ERR%" "Le SDK Android est introuvable. Lance d'abord 1_INSTALLER_OUTILS.bat." & exit /b 1)
if not defined NDK_HOME (call "%ERR%" "Le NDK Android est introuvable. Lance d'abord 1_INSTALLER_OUTILS.bat." & exit /b 1)
echo Java : %JAVA_HOME% / SDK : %ANDROID_HOME% / NDK : %NDK_HOME% >> "%JOURNAL%"

rem ---- Cle de signature de test : toujours la meme ----
set "CLES=%ICI%\cles"
set "CLE=%CLES%\devine-mon-mot-test.jks"
set "MDP=devinemonmot-test"
set "ALIAS=devinemonmot"
if not exist "%CLES%" mkdir "%CLES%"
if not exist "%CLE%" (
  echo  Creation de la cle de signature de test...
  "%JAVA_HOME%\bin\keytool.exe" -genkeypair -v -keystore "%CLE%" -alias %ALIAS% -keyalg RSA -keysize 2048 -validity 10000 -storepass %MDP% -keypass %MDP% -dname "CN=Devine mon mot test, O=Devine mon mot, C=FR" >> "%JOURNAL%" 2>&1 || (call "%ERR%" "La cle de signature n'a pas pu etre creee." & exit /b 1)
  echo  [OK] Cle creee : %CLE%
  echo       GARDE UNE COPIE DU DOSSIER cles, par exemple sur une cle USB.
) else (
  echo  [OK] Cle de signature existante : %CLE%
)

pushd "%DMM%\app"
if not exist "src-tauri\gen\android" (
  echo  1/4 Creation du projet Android...
  call npx tauri android init --ci >> "%JOURNAL%" 2>&1 || (popd & call "%ERR%" "La creation du projet Android a echoue." & exit /b 1)
) else (
  echo  1/4 Projet Android deja cree.
)
echo  2/4 Icones et signature...
call npx tauri icon "%DMM%\icones\icone-1024.png" >> "%JOURNAL%" 2>&1 || (popd & call "%ERR%" "Les icones n'ont pas pu etre placees." & exit /b 1)
call node scripts\android-signature.mjs "%CLE%" %MDP% %ALIAS% >> "%JOURNAL%" 2>&1 || (popd & call "%ERR%" "La signature n'a pas pu etre branchee." & exit /b 1)
call node scripts\android-voix.mjs >> "%JOURNAL%" 2>&1 || (popd & call "%ERR%" "La voix Android n'a pas pu etre branchee." & exit /b 1)
echo  3/4 Fabrication de l'appli Android : patiente...
call npx tauri android build --apk >> "%JOURNAL%" 2>&1 || (popd & call "%ERR%" "La fabrication de l'appli Android a echoue." & exit /b 1)
popd

echo  4/4 Copie de l'appli dans livraisons...
set "SORTIE=%ICI%\livraisons\android"
if not exist "%SORTIE%" mkdir "%SORTIE%"
set "APK="
for /r "%DMM%\app\src-tauri\gen\android\app\build\outputs\apk" %%F in (*release*.apk) do set "APK=%%F"
if not defined APK (call "%ERR%" "Le fichier .apk est introuvable apres la fabrication." & exit /b 1)
copy /y "%APK%" "%SORTIE%\DevineMonMot.apk" >> "%JOURNAL%" 2>&1 || (call "%ERR%" "Impossible de copier l'apk." & exit /b 1)

echo [%date% %time%] Fin : %SORTIE%\DevineMonMot.apk >> "%JOURNAL%"
echo.
echo  ============================================================
echo   L'APPLI ANDROID EST PRETE.
echo   Fichier : %SORTIE%\DevineMonMot.apk
echo   Envoie ce fichier sur le telephone et ouvre-le pour l'installer.
echo   La marche a suivre est dans LISEZMOI.md.
echo  ============================================================
echo  Journal : %JOURNAL%
echo.
explorer "%SORTIE%"
pause
