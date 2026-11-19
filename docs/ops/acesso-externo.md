# Acesso externo (Tailscale Funnel)

O sistema fica acessível pela internet num endereço HTTPS gratuito do Tailscale, como `https://fenix.tail1234.ts.net`, sem abrir portas no roteador e sem mexer no DNS do atelia.app.br.

Como funciona: o app escuta só em `127.0.0.1:3000` no servidor. O Tailscale Funnel recebe as conexões HTTPS da internet e as repassa para essa porta.

## 1. Instalar o Tailscale no servidor

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
```

O `tailscale up` mostra um link. Abra no MacBook, entre na sua conta Tailscale e aprove o servidor.

Dê um nome curto à máquina (vira parte do endereço):

```bash
sudo tailscale set --hostname fenix
```

## 2. Ligar HTTPS e Funnel na sua tailnet

No painel do Tailscale (login.tailscale.com/admin):

1. **DNS**: ative **MagicDNS** e, logo abaixo, **HTTPS Certificates**.
2. **Access controls**: o Funnel precisa do atributo `funnel` para o servidor. O jeito mais simples é rodar o comando do passo 3: se faltar permissão, o Tailscale mostra um link que ativa isso para você.

## 3. Publicar o app

```bash
sudo tailscale funnel --bg 3000
tailscale funnel status
```

O `status` mostra o endereço público, algo como:

```
# Funnel on:
#     - https://fenix.tail1234.ts.net

https://fenix.tail1234.ts.net (Funnel on)
|-- / proxy http://127.0.0.1:3000
```

O `--bg` deixa o Funnel ligado em segundo plano e ele volta sozinho depois de reiniciar o servidor.

## 4. Configurar o app com o endereço público

No servidor, edite `/opt/fenix-farm/.env`:

```
BETTER_AUTH_URL=https://fenix.tail1234.ts.net
TRUSTED_ORIGINS=https://fenix.tail1234.ts.net,http://localhost:3000
```

E recrie o container do app (o `restart` sozinho **não** relê o `.env`):

```bash
cd /opt/fenix-farm
docker compose up -d app
```

Confira de fora de casa (no celular, com o Wi-Fi desligado):

```
https://fenix.tail1234.ts.net/api/health
```

Deve aparecer `"db":"ok"`.

## 5. Instalar no iPhone e no tablet

**iPhone (Safari)**

1. Abra o endereço `.ts.net` no Safari e entre com seu e-mail e senha.
2. Toque em **Compartilhar** → **Adicionar à Tela de Início** → **Adicionar**.
3. Abra pelo ícone da fênix: o sistema abre em tela cheia, como um app.

**Tablet Android (Chrome)**

1. Abra o endereço no Chrome e entre.
2. Menu (⋮) → **Instalar app** (ou **Adicionar à tela inicial**).

## 6. Teste automático pelo endereço público

No MacBook, na pasta do projeto:

```bash
PUBLIC_URL=https://fenix.tail1234.ts.net \
PUBLIC_ADMIN_EMAIL=seu-email \
PUBLIC_ADMIN_PASSWORD='sua-senha' \
pnpm playwright test e2e/public-url.spec.ts
```

Ele confere o health, o redirecionamento para o login no endereço público, o login por HTTPS com cookie seguro e que a sessão continua depois de recarregar a página. Os três testes devem passar.

## Segurança: o que fica exposto

- Só existe login para contas criadas por você; não há cadastro público.
- Senha errada mostra sempre "E-mail ou senha inválidos". Depois de 10 tentativas em um minuto vindas do mesmo IP, o login bloqueia por um minuto.
- O limite por IP depende do Funnel: ele grava o IP real de quem acessa e substitui qualquer `X-Forwarded-For` enviado pelo navegador. Por isso, **nunca publique a porta 3000 de outro jeito** (por exemplo, mudando `127.0.0.1:3000:3000` no `docker-compose.yml` ou abrindo porta no roteador).
- `/api/health` é público e mostra só se o banco está no ar e a hora do último backup.

Para tirar o sistema da internet a qualquer momento:

```bash
sudo tailscale funnel --https=443 off
```

## Futuro: domínio próprio com Cloudflare Tunnel

Quando houver um domínio próprio (por exemplo `fenix3d.com.br`, **não** o atelia.app.br), dá para trocar o Funnel por um Cloudflare Tunnel. Nada disto precisa ser feito agora.

1. Compre o domínio e cadastre-o na Cloudflare (plano grátis), trocando os nameservers no registro do domínio.
2. No servidor, instale o `cloudflared` e crie o túnel:
   ```bash
   cloudflared tunnel login
   cloudflared tunnel create fenix
   cloudflared tunnel route dns fenix farm.fenix3d.com.br
   ```
3. Crie `/etc/cloudflared/config.yml`:
   ```yaml
   tunnel: fenix
   credentials-file: /root/.cloudflared/<id-do-tunel>.json
   ingress:
     - hostname: farm.fenix3d.com.br
       service: http://127.0.0.1:3000
     - service: http_status:404
   ```
4. `sudo cloudflared service install` e `sudo systemctl enable --now cloudflared`.
5. **Mudança de código necessária antes de virar a chave**: a Cloudflare informa o IP do visitante no cabeçalho `CF-Connecting-IP` e acrescenta (não substitui) o `X-Forwarded-For`. Configure o Better Auth com `advanced.ipAddress.ipAddressHeaders: ["cf-connecting-ip"]` em `src/lib/auth/server.ts`, senão o limite de tentativas de login deixa de funcionar por IP.
6. No `.env`: `BETTER_AUTH_URL=https://farm.fenix3d.com.br` e coloque o novo endereço em `TRUSTED_ORIGINS`. Recrie o app (`docker compose up -d app`).
7. Reinstale o app na tela de início do iPhone e do tablet (o endereço mudou).
8. Desligue o Funnel: `sudo tailscale funnel --https=443 off`.
