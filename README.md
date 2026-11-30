# UseRAD Comercial

Sistema comercial da Reswe: agenda diária de ligações, feedback de cada ligação, tarefas de retorno, carteira por vendedor, importação dos relatórios de vendas do Olist e metas.

- **Servidor:** Node 22, sem dependências externas (`server.js`)
- **Banco:** SQLite em `/data/userad.db` (volume Docker `userad_dados`)
- **Login:** e-mail e senha, senhas guardadas com scrypt, sessão em cookie HttpOnly
- **Tempo real:** a tela de todos se atualiza quando alguém registra uma ligação

Nenhum dado de cliente fica neste repositório. A base de clientes é enviada pelo gestor dentro do sistema (Importar vendas → Base de clientes).

## Instalação na Hostinger (VPS com Docker + Traefik)

1. hPanel → VPS → Gerenciador Docker → Compor → cole o `docker-compose.yml` e implante com o nome `userad`.
2. Endereço: já funciona em `https://userad.srv2188891.hstgr.cloud`. Para usar `userad.reswedigital.com.br`, crie no DNS do domínio (Cloudflare) um registro **A** `userad` → IP do VPS, com o proxy desligado (nuvem cinza).
3. Abra `https://userad.reswedigital.com.br`. O primeiro acesso cria o login do gestor.
4. Em **Importar vendas**, envie `clientes.json`. Em **Equipe e acessos**, crie os vendedores.

## Atualizar

O contêiner baixa a versão mais nova da branch `main` toda vez que inicia. Depois de enviar mudanças para o GitHub: Gerenciador Docker → `userad-app` → Ações → **Reiniciar**. Os dados ficam no volume e não se perdem.

## Backup

O banco é um único arquivo (`/data/userad.db`). O backup semanal do VPS da Hostinger já cobre o volume.

## Desenvolvimento

```
python3 build.py          # monta public/index.html a partir de shell.html, app.js e estilos
DATA_DIR=./data COOKIE_SECURE=0 node server.js
```
