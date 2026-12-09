# ArenaHub — Plataforma de Jogos & Comunidades

O **ArenaHub** é uma aplicação web SPA completa que combina loja e biblioteca de jogos (estilo Steam) com servidores, canais de texto, canais de voz e mensagens diretas (estilo Discord).

- **Jogos .io Jogáveis de Verdade:** Motor HTML5 Canvas em 60 FPS para jogos no estilo **Slither.io**, **Agar.io**, **Mope.io**, **Diep.io** e **Space Shooter .io**, com IA competitiva, placar ao vivo, registro de tempo de jogo no MySQL e desbloqueio de conquistas.
- **Foto de Perfil Real & Transmissão de Tela Real:** Upload de avatar salvo em `uploads/avatars/` (validado via `finfo` em PHP) e compartilhamento de tela ao vivo na call usando `navigator.mediaDevices.getDisplayMedia`.
- **Front-end:** SPA em JavaScript puro (ES Modules) com `fetch()`, roteamento por hash (`#/loja`, `#/biblioteca`, `#/canal/1`, `#/voz/4`, `#/dm/2`), zero imagens externas de catálogo e layout responsivo com drawers em telas menores.
- **Back-end:** PHP 8 puro com PDO e MySQL/MariaDB (`utf8mb4`, `InnoDB`), prepared statements, proteção contra XSS e CSRF, `password_hash()` / `password_verify()` e `session_regenerate_id()`.

---

## Estrutura de Pastas

```text
arenahub/
├── index.php                  # Shell principal da SPA
├── database.sql               # Schema completo (17 tabelas) + seeds de exemplo
├── config/
│   └── db.php                 # Conexão PDO centralizada
├── includes/
│   ├── auth.php               # Sessão, permissões de servidor/canal e conquistas
│   ├── csrf.php               # Geração e validação de token CSRF
│   └── response.php           # Helpers de resposta JSON e sanitização
├── api/
│   ├── auth.php               # Login, registro, logout, sessão e perfil
│   ├── games.php              # Catálogo SQL, detalhes, compra, sessão de jogo, reviews e conquistas
│   ├── servers.php            # Listagem, criação e entrada em servidores
│   ├── channels.php           # Canais de texto/voz e presença ativa
│   ├── messages.php           # Polling incremental (id > after_id), envio, reações, digitando e ArenaBot
│   ├── dms.php                # Mensagens diretas persistidas, não lidas e respostas simuladas
│   ├── friends.php            # Lista agrupada (Jogando agora / Online / Offline), busca e adição
│   ├── voice.php              # Entrada/saída, heartbeat e fala simulada em canais de voz
│   └── status.php             # Status (Online, Ausente, Não perturbe, Invisível), mic e deafen
├── assets/
│   ├── css/style.css          # Tema escuro roxo/prata e layout de 4 áreas
│   └── js/
│       ├── app.js             # Roteador, shell 4 áreas, heartbeats e barra flutuante de voz
│       ├── api.js             # Cliente fetch com CSRF e estado global
│       ├── svg.js             # Geradores de logo, avatares e artes de jogos em SVG inline
│       ├── ui.js              # Modais, toasts, lightbox e ações compartilhadas
│       └── views/
│           ├── auth.js        # Telas de login, cadastro e acesso demo
│           ├── store.js       # Loja (banner rotativo, carrossel, busca SQL, detalhes do jogo)
│           ├── library.js     # Biblioteca, simulação de execução e aba de conquistas
│           └── community.js   # Chat de texto, canais de voz e DMs
└── README.md
```

---

## Como Rodar no XAMPP (Local)

1. Instale o **XAMPP** com **PHP 8.x** e inicie os módulos **Apache** e **MySQL** no painel de controle do XAMPP.
2. Copie a pasta `arenahub` inteira para `C:\xampp\htdocs\arenahub`.
3. Abra `http://localhost/phpmyadmin` no navegador, clique em **Importar**, selecione o arquivo `database.sql` e execute.
   - O script cria o banco `arenahub` com todas as 17 tabelas e popula 15 jogos, usuários demo, servidores, canais, mensagens, amigos, reviews e conquistas.
4. Confira as credenciais em `config/db.php` (o padrão do XAMPP já vem configurado: host `127.0.0.1`, banco `arenahub`, usuário `root`, senha vazia `""`).
5. Acesse `http://localhost/arenahub` no navegador.
6. Entre usando o botão **Entrar instantaneamente como Conta Demo** ou informe manualmente:
   - **Usuário:** `player1` (ou `player1@arenahub.local`)
   - **Senha:** `arenahub123`

> **Dica no chat:** No canal `#geral`, experimente enviar `!ajuda`, `!duo`, `!sorteio` ou `!ping` para interagir com o **ArenaBot**.

---

## Como Publicar Online

1. Escolha uma hospedagem com **PHP 8+** e **MySQL/MariaDB** (cPanel, Hostinger, Locaweb, etc.) ou uma VPS com Apache/Nginx.
2. No painel da hospedagem, crie um novo banco de dados MySQL e um usuário com permissões totais sobre esse banco.
3. Abra o phpMyAdmin da hospedagem (ou cliente MySQL) e importe o arquivo `database.sql`.
4. Envie todos os arquivos da pasta `arenahub/` via FTP/SFTP ou Git para o diretório público (`public_html/` ou subpasta desejada).
5. Edite `config/db.php` com o host, nome do banco, usuário e senha fornecidos pela hospedagem.
6. Recomendações essenciais de produção:
   - Ative **HTTPS** (certificado SSL/Let's Encrypt) para proteger cookies de sessão e credenciais.
   - Desative `display_errors` no `php.ini` ou `.htaccess` (`php_flag display_errors Off`).
   - Altere as senhas das contas demo ou remova os usuários de teste após validar a publicação.
7. **Escalabilidade em tempo real:** Atualmente o chat usa polling AJAX incremental (`id > after_id` a cada 2,5 s) para compatibilidade universal com Apache/XAMPP e hospedagens compartilhadas. Para escalar para milhares de usuários simultâneos, recomenda-se migrar o chat e a sinalização de voz para **WebSockets** (ex.: **Ratchet** em PHP ou servidor Node/Go dedicado) ou **Server-Sent Events (SSE)**, além de adicionar **WebRTC** para áudio real ponto a ponto.
