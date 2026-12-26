@rem Reglages communs aux fichiers 1, 2 et 3 : appele par eux, pas a lancer seul.
@rem  JOURNAL : fichier ou tout est ecrit.
@rem  ICI     : le dossier du projet.
@rem  DMM     : un chemin court, sans espace ni accent, qui mene au meme dossier :
@rem            C:\dmm-devine est un raccourci de dossier (jonction) vers ICI.
@rem            Rien n'est copie ni deplace : c'est le meme dossier vu par deux chemins.
set "ICI=%~dp0.."
for %%I in ("%ICI%") do set "ICI=%%~fI"
if not exist "%ICI%\livraisons" mkdir "%ICI%\livraisons"
set "JOURNAL=%ICI%\livraisons\journal-%ETAPE%.txt"
echo [%date% %time%] Debut : %ETAPE% > "%JOURNAL%"
set "PATH=%USERPROFILE%\.cargo\bin;%ProgramFiles%\nodejs;%PATH%"
set "DMM=C:\dmm-devine"
if not exist "%DMM%\" mklink /J "%DMM%" "%ICI%" >> "%JOURNAL%" 2>&1
if not exist "%DMM%\outils\commun.bat" (
  echo  Attention : C:\dmm-devine existe deja et ne mene pas a ce projet.
  echo  On continue avec le chemin long.
  set "DMM=%ICI%"
)
echo Dossier de travail : %DMM% = %ICI% >> "%JOURNAL%"
exit /b 0
