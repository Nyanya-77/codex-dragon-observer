@echo off
cd /d "%~dp0"
node plugins\dragon-observer\lib\launch.cjs --panel
if errorlevel 1 pause
