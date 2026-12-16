@echo off
title MOVLIX Server
echo Menjalankan MOVLIX di http://localhost:8080 ...
start "" "http://localhost:8080"
java MovlixServer.java
if errorlevel 1 (
    echo Java tidak tersedia. Membuka index.html langsung...
    start "" "%~dp0index.html"
)
