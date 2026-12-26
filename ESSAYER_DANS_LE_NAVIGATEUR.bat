@echo off
chcp 65001 >nul
title Devine mon mot 0.1 - essai dans le navigateur
cd /d "%~dp0"
set "JOURNAL=%~dp0livraisons\journal-essai.txt"
echo.
echo  Devine mon mot - version 0.1 a essayer dans ton navigateur
echo  ------------------------------------------------------------
echo  Ce fichier lance un petit serveur sur ton PC seulement,
echo  puis ouvre le jeu dans ton navigateur.
echo  Journal : %JOURNAL%
echo.
echo [%date% %time%] Lancement > "%JOURNAL%"

where node >nul 2>nul
if errorlevel 1 (
  echo  ERREUR : Node.js n'est pas installe sur ce PC.
  echo  Installe-le depuis https://nodejs.org ^(version LTS^), puis relance ce fichier.
  echo [%date% %time%] ERREUR : node introuvable >> "%JOURNAL%"
  pause
  exit /b 1
)
if not exist "web\dist\index.html" (
  echo  ERREUR : le dossier web\dist est introuvable. Le jeu n'est pas construit.
  echo [%date% %time%] ERREUR : web\dist absent >> "%JOURNAL%"
  pause
  exit /b 1
)
echo  Ouverture de http://127.0.0.1:4173 ...
echo  Pour arreter le jeu : ferme cette fenetre.
echo.
start "" "http://127.0.0.1:4173"
node "web\scripts\serveur.mjs" 4173 >> "%JOURNAL%" 2>&1
echo.
echo  Le serveur s'est arrete. Si ce n'est pas toi qui l'as ferme, regarde le journal :
echo  %JOURNAL%
pause
