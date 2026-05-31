@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
title PDF Viewer - Mode Mobile (PWA)

echo ========================================================
echo   PDF Viewer - Mode Mobile (PWA)
echo ========================================================
echo.

REM 1. Vérification du build frontend
if not exist "frontend\dist" (
    echo [!] Le dossier frontend\dist n'existe pas.
    echo     Nous devons compiler le frontend pour que la PWA fonctionne.
    echo     Compilation du frontend en cours...
    cd frontend
    call npm run build
    cd ..
    echo.
)

REM 2. Recherche d'un port libre (teste 8000, 8001, 8002, 8003, 8080, 8081)
set PORT=8000
for /f "tokens=*" %%p in ('powershell -NoProfile -ExecutionPolicy Bypass -Command "$ports = @(8000, 8001, 8002, 8003, 8080, 8081); foreach ($p in $ports) { try { $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $p); $listener.Start(); $listener.Stop(); Write-Output $p; break } catch {} }"') do (
    set "PORT=%%p"
)

REM 3. Détecter l'adresse IP locale du PC
echo Vos adresses IP locales possibles :
powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | ForEach-Object { Write-Output ('  -> http://' + $_.IPAddress + ':%PORT%') }"
echo.
echo [INFO] Connectez votre smartphone au MEME reseau Wi-Fi que ce PC,
echo        puis ouvrez l'une des adresses ci-dessus dans votre navigateur.
echo.
echo Demarrage du serveur PWA (Uvicorn sur 0.0.0.0:%PORT%)...
echo Appuyez sur Ctrl+C pour arreter le serveur.
echo.

if not exist "backend\.venv\Scripts\python.exe" (
    echo [!!] Le venv Python n'est pas installe.
    echo      Veuillez executer setup.bat ou setup_dev.bat d'abord.
    pause
    exit /b 1
)

cd backend
call .venv\Scripts\activate
python -m uvicorn main:app --host 0.0.0.0 --port %PORT%
call deactivate

pause
