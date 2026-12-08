#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "O Node.js não está instalado."
  echo "Baixe a versão LTS em https://nodejs.org, instale e abra este arquivo de novo."
  open https://nodejs.org
  read -p "Pressione Enter para sair"
  exit 1
fi
if [ ! -d node_modules ]; then
  echo "Instalando componentes pela primeira vez, aguarde alguns minutos..."
  npm install || { read -p "Erro na instalação. Pressione Enter"; exit 1; }
fi
npm run local
