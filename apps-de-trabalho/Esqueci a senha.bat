@echo off
cd /d "%~dp0"
echo Isto apaga o usuario e a senha do Achadinhos neste computador.
echo A chave da API da Shopee continua salva.
echo Depois, ao abrir o Achadinhos, crie um usuario e uma senha novos.
pause
node servidor-local.js --apagar-login
pause
