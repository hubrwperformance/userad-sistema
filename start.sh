#!/bin/sh
# Ao iniciar (ou reiniciar) o contêiner, baixa a versão mais nova do GitHub.
# Se o GitHub não responder, usa a versão que veio na imagem.
rm -rf /app/run
if git clone -q --depth 1 https://github.com/hubrwperformance/userad-sistema.git /app/run 2>/dev/null; then
  echo "UseRAD: versão $(cd /app/run && git rev-parse --short HEAD) baixada do GitHub"
else
  echo "UseRAD: GitHub indisponível, usando a versão da imagem"
  cp -r /app/base /app/run
fi
cd /app/run && exec node server.js
