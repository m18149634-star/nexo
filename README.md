# NEXO — Trocas de habilidades (versão com servidor)

Esta versão substitui a demonstração que guardava dados somente no navegador. Ela tem **contas reais no servidor, senha criptografada, banco de dados em arquivo, pedidos de troca, aceite/recusa, conversa e conclusão**.

## O que funciona
- Cadastro e login por e-mail e senha (senha armazenada com hash bcrypt).
- Cada pessoa tem uma conta e suas próprias habilidades.
- Publicar e retirar habilidades, com categorias e descrição.
- Buscar habilidades e filtrar por categoria.
- Favoritar habilidades (por conta).
- Enviar pedido de troca com habilidade oferecida e mensagem.
- Quem recebe pode aceitar ou recusar; quem enviou pode cancelar enquanto estiver pendente.
- Após aceitar, os dois participantes podem conversar dentro do pedido.
- Qualquer participante pode marcar a troca como concluída.
- Dados de usuários, habilidades, pedidos, favoritos e mensagens persistem em `data/database.json`.

## Requisitos
- Windows 10/11, macOS ou Linux
- Node.js 18 ou mais recente (recomendado LTS)
- VS Code
- Internet apenas para instalar as dependências na primeira vez

## Instalação no VS Code (Windows)
1. Baixe e extraia `nexo-vscode-real.zip`.
2. No VS Code, vá em **Arquivo > Abrir Pasta** e selecione a pasta `nexo-real`.
3. Instale o Node.js LTS de https://nodejs.org/ se ainda não tiver.
4. Abra **Terminal > Novo Terminal**.
5. Digite `npm install` e pressione Enter. Aguarde terminar.
6. Faça uma cópia de `.env.example` e renomeie para `.env`.
7. No `.env`, troque `SESSION_SECRET` por uma chave longa e aleatória. Exemplo de formato: `SESSION_SECRET=uma-chave-longa-que-so-voce-conhece`.
8. Digite `npm start`.
9. Abra no navegador `http://localhost:3000`.

**Não abra `public/index.html` diretamente com `file://`.** Esta versão precisa do servidor Node. O terminal deve permanecer aberto enquanto o site estiver em uso. Para parar o servidor, volte ao terminal e pressione `Ctrl + C`.

## Como testar com duas contas
1. No computador, crie uma conta (Conta A) e publique uma habilidade.
2. Para simular outra pessoa no mesmo computador, abra uma janela anônima/privada e acesse `http://localhost:3000`; crie Conta B.
3. Conta B envia um pedido para a habilidade da Conta A, preenchendo o que oferece.
4. Volte à Conta A e abra **Pedidos de troca**; aceite o pedido.
5. Os dois podem abrir a conversa e trocar mensagens; depois, marcar como concluída.

## Acesso por outros dispositivos na mesma rede
O servidor escuta em `0.0.0.0`. Em outro aparelho conectado à mesma rede Wi-Fi, acesse `http://IP-DO-COMPUTADOR:3000` (descubra o IP local do computador com `ipconfig` no Windows). O Firewall do Windows pode pedir autorização para Node.js; permita apenas em rede privada confiável.

## Para publicar na internet
Este projeto é uma base funcional para protótipo e apresentação. Antes de publicar para usuários reais, hospede em um serviço Node com HTTPS, configure `NODE_ENV=production` e um `SESSION_SECRET` forte, configure backup e proteja o arquivo `data/database.json`. O banco JSON é adequado para protótipo/local e uso pequeno; para produção com muitas pessoas, migre para PostgreSQL ou outro banco gerenciado. Não exponha dados pessoais de terceiros sem consentimento.

## Arquivos principais
- `server.js`: API, autenticação, sessões e regras de troca.
- `public/index.html`: telas do site.
- `public/style.css`: visual responsivo.
- `public/app.js`: interação com a API.
- `data/database.json`: banco criado automaticamente na primeira gravação.
- `data/sessions/`: sessões persistidas pelo servidor.
