@echo off
chcp 65001 >nul
setlocal
title 1 - Installer les outils - Devine mon mot
set "ETAPE=1-outils"
call "%~dp0outils\commun.bat"
set "ERR=%~dp0outils\erreur.bat"
echo.
echo  ETAPE 1 : installer les outils
echo  -------------------------------
echo  Ce fichier verifie, et installe si besoin, les outils qui fabriquent l'appli :
echo   - Node.js : prepare le jeu.
echo   - Rust : fabrique le programme.
echo   - Outils C++ de Microsoft : necessaires a Rust sous Windows.
echo   - Android Studio, son SDK et son NDK : fabriquent l'appli Android.
echo  Il ne supprime rien. Tu peux le relancer autant de fois que tu veux.
echo  Si Windows demande une autorisation, accepte-la.
echo  Journal : %JOURNAL%
echo.
pause

where winget >nul 2>nul || (call "%ERR%" "winget est absent. Installe Programme d'installation d'application depuis le Microsoft Store, puis relance ce fichier." & exit /b 1)

rem ---- Node.js ----
where node >nul 2>nul
if errorlevel 1 (
  echo  Installation de Node.js...
  winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements >> "%JOURNAL%" 2>&1 || (call "%ERR%" "Node.js ne s'est pas installe." & exit /b 1)
)
for /f "delims=" %%V in ('node --version 2^>nul') do echo  [OK] Node.js %%V
where node >nul 2>nul || (call "%ERR%" "Node.js est installe mais pas encore visible. Ferme cette fenetre et relance le fichier 1." & exit /b 1)

rem ---- Outils C++ de Microsoft ----
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
set "VC="
if exist "%VSWHERE%" for /f "delims=" %%P in ('"%VSWHERE%" -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath 2^>nul') do set "VC=%%P"
if not defined VC (
  echo  Installation des outils C++ de Microsoft : c'est long, laisse faire...
  winget install -e --id Microsoft.VisualStudio.2022.BuildTools --accept-package-agreements --accept-source-agreements --override "--quiet --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended" >> "%JOURNAL%" 2>&1 || (call "%ERR%" "Les outils C++ de Microsoft ne se sont pas installes." & exit /b 1)
)
echo  [OK] Outils C++ de Microsoft

rem ---- Rust ----
where rustup >nul 2>nul
if errorlevel 1 (
  echo  Installation de Rust...
  winget install -e --id Rustlang.Rustup --accept-package-agreements --accept-source-agreements >> "%JOURNAL%" 2>&1 || (call "%ERR%" "Rust ne s'est pas installe." & exit /b 1)
)
where rustup >nul 2>nul || (call "%ERR%" "Rust est installe mais pas encore visible. Ferme cette fenetre et relance le fichier 1." & exit /b 1)
rustup default stable >> "%JOURNAL%" 2>&1 || (call "%ERR%" "Rust : impossible de choisir la version stable." & exit /b 1)
echo  Ajout des cibles Android a Rust...
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android >> "%JOURNAL%" 2>&1 || (call "%ERR%" "Rust : les cibles Android ne se sont pas ajoutees." & exit /b 1)
for /f "delims=" %%V in ('rustc --version') do echo  [OK] %%V

rem ---- Android Studio, Java, SDK, NDK ----
set "STUDIO=%ProgramFiles%\Android\Android Studio"
if not exist "%STUDIO%\jbr\bin\java.exe" (
  echo  Installation d'Android Studio...
  winget install -e --id Google.AndroidStudio --accept-package-agreements --accept-source-agreements >> "%JOURNAL%" 2>&1 || (call "%ERR%" "Android Studio ne s'est pas installe." & exit /b 1)
)
if not exist "%STUDIO%\jbr\bin\java.exe" (call "%ERR%" "Java d'Android Studio est introuvable dans %STUDIO%\jbr." & exit /b 1)
setx JAVA_HOME "%STUDIO%\jbr" >> "%JOURNAL%" 2>&1
set "JAVA_HOME=%STUDIO%\jbr"
echo  [OK] Java d'Android Studio

set "SDK=%LOCALAPPDATA%\Android\Sdk"
set "SDKM=%SDK%\cmdline-tools\latest\bin\sdkmanager.bat"
if not exist "%SDKM%" goto sdk_manuel
echo  Installation du SDK et du NDK Android, et acceptation des licences...
(for /l %%i in (1,1,30) do @echo y) | call "%SDKM%" --licenses >> "%JOURNAL%" 2>&1
call "%SDKM%" "platform-tools" >> "%JOURNAL%" 2>&1 || (call "%ERR%" "Les outils Android platform-tools ne se sont pas installes." & exit /b 1)
dir /b /ad "%SDK%\ndk" >nul 2>nul || call "%SDKM%" "ndk;27.0.12077973" >> "%JOURNAL%" 2>&1
dir /b /ad "%SDK%\ndk" >nul 2>nul || (call "%ERR%" "Le NDK Android ne s'est pas installe." & exit /b 1)
goto sdk_ok

:sdk_manuel
echo.
echo  Il manque une piece d'Android Studio que je ne peux pas installer seul.
echo  Fais ceci, une seule fois :
echo   1. Ouvre Android Studio. Termine l'assistant de premier lancement avec Next puis Finish.
echo   2. Sur l'ecran d'accueil, clique sur More Actions puis SDK Manager.
echo   3. Onglet SDK Tools : coche Android SDK Command-line Tools et NDK Side by side.
echo   4. Clique sur Apply puis OK, attends la fin, ferme Android Studio.
echo   5. Relance ce fichier 1.
call "%ERR%" "Android SDK Command-line Tools est absent."
exit /b 1

:sdk_ok
set "NDK="
for /f "delims=" %%N in ('dir /b /ad /o-n "%SDK%\ndk" 2^>nul') do if not defined NDK set "NDK=%SDK%\ndk\%%N"
if not defined NDK (call "%ERR%" "Le NDK Android est introuvable dans %SDK%\ndk." & exit /b 1)
setx ANDROID_HOME "%SDK%" >> "%JOURNAL%" 2>&1
setx NDK_HOME "%NDK%" >> "%JOURNAL%" 2>&1
echo  [OK] SDK Android : %SDK%
echo  [OK] NDK Android : %NDK%

rem ---- Paquets du jeu ----
echo  Telechargement des paquets du jeu et de l'appli...
pushd "%DMM%\web"
call npm install >> "%JOURNAL%" 2>&1 || (popd & call "%ERR%" "npm install a echoue dans web." & exit /b 1)
popd
pushd "%DMM%\app"
call npm install >> "%JOURNAL%" 2>&1 || (popd & call "%ERR%" "npm install a echoue dans app." & exit /b 1)
popd
echo  [OK] Paquets installes

echo [%date% %time%] Fin : tout est pret >> "%JOURNAL%"
echo.
echo  ============================================================
echo   TOUT EST PRET.
echo   Etape suivante : 2_CREER_WINDOWS.bat puis 3_CREER_ANDROID.bat
echo  ============================================================
echo  Journal : %JOURNAL%
echo.
pause
