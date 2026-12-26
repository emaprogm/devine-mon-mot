@rem Affiche une erreur claire, la fin du journal, puis attend (appelé par les fichiers 1, 2 et 3).
echo.
echo  ============================================================
echo   ARRET : %~1
echo  ============================================================
echo [%date% %time%] ERREUR : %~1 >> "%JOURNAL%"
echo.
echo  Les dernieres lignes du journal :
powershell -NoProfile -Command "Get-Content -LiteralPath '%JOURNAL%' -Tail 25"
echo.
echo  Journal complet : %JOURNAL%
echo  Envoie ce fichier a Claude si tu ne sais pas quoi faire.
echo.
pause
exit /b 1
