@echo off
rem Serves the site on this computer only and opens it. Close this window to stop.
start "" http://127.0.0.1:8767/
python -I -m http.server 8767 --bind 127.0.0.1 --directory "%~dp0.."
