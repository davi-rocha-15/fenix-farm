# Deploy no servidor

Roteiro para instalar o sistema do zero no servidor Ubuntu e deixá-lo acessível pelo iPhone, pelo tablet e pelo MacBook.

O que vai rodar:

- `app`: o sistema (Next.js), em `127.0.0.1:3000`, só para o próprio servidor;
- `db`: o Postgres, sem porta aberta, só dentro do Docker;
- no próprio servidor (fora do Docker): o backup diário (systemd) e o Tailscale Funnel, que leva o app para a internet com HTTPS.

Os dois containers juntos devem ficar abaixo de 1,5 GB de RAM em repouso.

Tempo estimado: 40 minutos na primeira vez.

## 1. Preparar o servidor

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2 docker-buildx rsync curl rclone
sudo systemctl enable --now docker
sudo usermod -aG docker $USER
```

Saia e entre de novo no SSH (para o grupo `docker` valer) e confira:

```bash
docker compose version
docker buildx version
```

As duas linhas devem mostrar uma versão. O `docker-buildx` é necessário porque o `docker compose` recente usa ele para construir a imagem. Se o `apt` não encontrar algum desses pacotes na sua versão do Ubuntu, instale o Docker pelo repositório oficial (docs.docker.com/engine/install/ubuntu), que já traz os dois plugins.

O `systemctl enable docker` faz o Docker subir sozinho quando o servidor liga. Junto com o `restart: unless-stopped` do `docker-compose.yml`, o sistema volta sozinho depois de uma queda de energia.

## 2. Copiar o projeto para o servidor

No **servidor**:

```bash
sudo mkdir -p /opt/fenix-farm /var/lib/fenix
sudo chown $USER /opt/fenix-farm
```

No **MacBook**, dentro da pasta do projeto (troque `servidor` pelo endereço que você usa no SSH):

```bash
rsync -az --delete \
  --exclude .git --exclude node_modules --exclude .next --exclude .env \
  --exclude dist-scripts --exclude .claude --exclude .superpowers --exclude test-results \
  ./ servidor:/opt/fenix-farm/
```

O `.env` do servidor nunca é sobrescrito nem apagado por esse comando.

## 3. Descobrir o endereço público

Siga os passos 1 a 3 de [acesso-externo.md](acesso-externo.md). No fim você terá um endereço como `https://fenix.tail1234.ts.net`. Ele é usado no próximo passo.

## 4. Configurar o `.env`

No servidor:

```bash
cd /opt/fenix-farm
cp .env.example .env
chmod 600 .env
sed -i "s|^BETTER_AUTH_SECRET=.*|BETTER_AUTH_SECRET=$(openssl rand -base64 48)|" .env
sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|" .env
sed -i "s|<host>.<tailnet>.ts.net|fenix.tail1234.ts.net|g" .env
```

Na última linha, troque `fenix.tail1234.ts.net` pelo seu endereço do passo 3.

Confira com `cat .env`:

- `BETTER_AUTH_SECRET` e `POSTGRES_PASSWORD` preenchidos;
- `BETTER_AUTH_URL=https://<seu endereço>`;
- `TRUSTED_ORIGINS=https://<seu endereço>,http://localhost:3000`.

A linha `DATABASE_URL` pode ficar como está: em produção o `docker-compose.yml` monta o endereço do banco a partir de `POSTGRES_PASSWORD`.

**Atenção: `POSTGRES_PASSWORD` só vale na primeira subida**, quando o volume do banco é criado. Trocar o valor no `.env` depois **não** muda a senha do banco, e o app passa a não conectar. Para trocar a senha mais tarde, mude-a primeiro dentro do banco e só então no `.env`:

```bash
NOVA=$(openssl rand -hex 24)
docker compose exec db psql -U fenix -d fenix -c "ALTER USER fenix PASSWORD '$NOVA';"
sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$NOVA|" .env
docker compose up -d app
```

Guarde uma cópia do `.env` num lugar seguro (gerenciador de senhas). Sem ele, os backups continuam válidos, mas as sessões e a senha do banco precisam ser recriadas.

## 5. Subir o sistema

```bash
docker compose up -d --build
docker compose ps
```

A primeira construção leva alguns minutos. Espere os dois serviços aparecerem como `healthy` e confira:

```bash
curl -s http://127.0.0.1:3000/api/health
```

Resposta esperada: `{"db":"ok","lastBackupAt":null,"backupStale":true}`. O `backupStale: true` é normal até o primeiro backup (passo 8).

As migrações do banco rodam sozinhas a cada vez que o app inicia.

## 6. Criar a sua conta de administrador

```bash
read -rs -p "Senha do admin (mínimo 10 caracteres): " SENHA; echo
docker compose exec app node scripts/seed-admin.mjs --email seu-email@exemplo.com --password "$SENHA" --name "Davi"
unset SENHA
```

Resposta esperada: `admin created: seu-email@exemplo.com (id ...)`. Assim a senha não fica no histórico do terminal.

**Esqueceu a senha do admin?** O mesmo script troca a senha e encerra as sessões abertas dessa conta:

```bash
read -rs -p "Nova senha (mínimo 10 caracteres): " SENHA; echo
docker compose exec app node scripts/seed-admin.mjs --reset-password --email seu-email@exemplo.com --password "$SENHA"
unset SENHA
```

Resposta esperada: `password reset: seu-email@exemplo.com`.

## 7. Teste de reinício (smoke test)

```bash
bash scripts/smoke-compose.sh
```

O teste reinicia os containers, derruba e sobe tudo de novo e confere que o admin continua lá, que o Postgres não está exposto e que as migrações podem rodar de novo. Termina com `SMOKE OK`.

## 8. Ligar o backup

Siga [backup.md](backup.md) do passo 1 ao 4: conectar o rclone ao Google Drive, ligar o timer, rodar um backup na hora e o teste de restauração. **O sistema só está pronto depois disso.**

## 9. Publicar na internet

Siga os passos 4 a 6 de [acesso-externo.md](acesso-externo.md): conferir o `.env`, testar de fora de casa, instalar no iPhone e no tablet e rodar o teste automático pelo endereço público.

## 10. Conferir a volta depois de uma queda de energia

Uma vez, com tudo pronto:

```bash
sudo reboot
```

Depois de uns 2 minutos, no SSH:

```bash
cd /opt/fenix-farm
docker compose ps
curl -s http://127.0.0.1:3000/api/health
tailscale funnel status
systemctl list-timers fenix-backup.timer
```

Os containers devem estar `healthy`, o health com `"db":"ok"`, o Funnel ligado e o próximo backup agendado.

## Atualizar para uma versão nova

No MacBook, rode o mesmo `rsync` do passo 2. No servidor:

```bash
cd /opt/fenix-farm
docker compose up -d --build
curl -s http://127.0.0.1:3000/api/health
```

As migrações novas são aplicadas sozinhas quando o app sobe.

## Comandos do dia a dia

| Para | Comando |
|---|---|
| Ver se está tudo de pé | `docker compose ps` |
| Ver o log do app | `docker compose logs -f app` |
| Ver o uso de memória | `docker stats --no-stream` |
| Reiniciar o app | `docker compose restart app` |
| Aplicar mudança no `.env` | `docker compose up -d app` |
| Último backup | `cat /var/lib/fenix/last-backup` |

## Contas de expositor e investidor

Nesta primeira etapa só existe a conta de administrador. As telas para cadastrar lojas e investidores chegam com os módulos de consignação e de investidores.
