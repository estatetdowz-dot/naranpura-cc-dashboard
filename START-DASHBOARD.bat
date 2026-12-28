@echo off
title Naranpura Ongoing Sites Dashboard
cd /d "%~dp0"
echo Starting Naranpura Ongoing Sites Dashboard...
echo Opening http://localhost:3456 in your default browser...
start "" "http://localhost:3456"
node server.js
pause
