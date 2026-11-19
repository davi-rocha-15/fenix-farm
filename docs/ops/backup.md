# Backup do banco

O sistema só está pronto com backup automático fora do servidor. Este guia liga o backup diário para o Google Drive, mostra como testar a restauração e explica o aviso "backup atrasado".

## Como funciona

Todo dia às 03:17 (horário da Bahia) o systemd roda `scripts/backup.sh`, que:

1. gera o dump do Postgres dentro do container `db` e compacta (`fenix-AAAA-MM-DDTHHMM.sql.gz`);
2. confere se o arquivo está íntegro e completo;
3. envia para o Google Drive com o rclone (pasta `fenix-backups`);
4. apaga do Drive os backups com mais de 30 dias;
5. só então grava a data do backup em `/var/lib/fenix/last-backup`.

Se qualquer passo falhar, o script termina com erro e **não** atualiza essa data. O registro de cada execução fica em `/var/log/fenix-backup.log`.

Se o servidor estiver desligado às 03:17 (queda de energia), o backup roda assim que ele voltar. Nesse momento o Postgres ainda pode estar subindo; o script espera até 5 minutos por ele antes de desistir.

Se uma execução falhar (Drive fora do ar, internet caiu), o systemd tenta de novo 15 minutos depois, até 5 vezes em 4 horas. Depois disso, só na próxima madrugada.

## 1. Conectar o rclone ao Google Drive

O servidor não tem navegador, então a autorização do Google é feita no MacBook.

No **MacBook** (com o rclone instalado: `brew install rclone`):

```bash
rclone authorize "drive"
```

O navegador abre, você entra na conta Google e autoriza. O terminal mostra um bloco de texto entre `--->` e `<---End paste`. Copie esse bloco.

No **servidor**:

```bash
sudo apt install rclone            # se ainda não tiver
sudo rclone config
```

Responda:

- `n` (novo remoto), nome: `gdrive`
- tipo: `drive` (Google Drive)
- `client_id` e `client_secret`: deixe em branco
- `scope`: `1` (acesso total)
- `service_account_file`: em branco
- "Edit advanced config?": `n`
- "Use web browser to automatically authenticate?": **`n`**
- cole o bloco copiado do MacBook
- "Configure this as a Shared Drive?": `n`
- confirme com `y` e saia com `q`

Use `sudo`: o backup roda como root e lê `/root/.config/rclone/rclone.conf`.

Confira:

```bash
sudo rclone mkdir gdrive:fenix-backups
sudo rclone lsd gdrive:
```

A pasta `fenix-backups` deve aparecer na lista.

## 2. Ligar o backup diário

Considerando o projeto em `/opt/fenix-farm` (veja `deploy.md`):

```bash
sudo mkdir -p /var/lib/fenix
sudo cp /opt/fenix-farm/ops/systemd/fenix-backup.service /opt/fenix-farm/ops/systemd/fenix-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now fenix-backup.timer
systemctl list-timers fenix-backup.timer
```

A última linha mostra quando será o próximo backup.

Para usar outra pasta no Drive, crie `/etc/fenix-backup.env` com `RCLONE_REMOTE=gdrive:outra-pasta`.

## 3. Rodar um backup agora

```bash
sudo systemctl start fenix-backup.service
sudo tail -n 20 /var/log/fenix-backup.log
cat /var/lib/fenix/last-backup
sudo rclone ls gdrive:fenix-backups
curl -s http://127.0.0.1:3000/api/health
```

O log termina em `done; marker ...`, o arquivo novo aparece no Drive e o health mostra `"backupStale": false`.

Se der erro: `sudo systemctl status fenix-backup.service` e o fim do log mostram em que passo parou.

## 4. Testar a restauração

### Teste automático (não mexe nos dados reais)

Com o sistema rodando:

```bash
cd /opt/fenix-farm
BACKUP_TEST_MODE=docker bash scripts/test-backup.sh
```

O teste cria um banco separado (`fenix_backup_test`) dentro do container, faz backup para uma pasta temporária, simula falhas (Drive inexistente, banco fora do ar, sem espaço temporário), restaura num banco vazio e confere a contagem de registros. Ele não usa o Google Drive, não para o app e não toca no banco `fenix`. Termina com `ALL BACKUP TESTS PASSED`.

### Restauração de verdade

Use só quando precisar voltar os dados para um backup. **Apaga o banco atual.**

```bash
cd /opt/fenix-farm
sudo rclone ls gdrive:fenix-backups          # escolha o arquivo
sudo bash scripts/restore.sh fenix-2026-11-20T0317.sql.gz
```

O script baixa o arquivo, confere se está completo e pede para você digitar `RESTAURAR`. Depois ele para o app, recria o banco, carrega o backup e liga o app de novo.

Faça um ensaio de restauração completo pelo menos uma vez antes de abrir a farm, e depois a cada poucos meses.

## O que é "backup atrasado"

`/api/health` responde, por exemplo:

```json
{ "db": "ok", "lastBackupAt": "2026-11-20T06:17:41.000Z", "backupStale": false }
```

- `lastBackupAt`: horário (em UTC) do último backup que terminou com sucesso.
- `backupStale: true`: o último backup bem-sucedido tem mais de 26 horas, ou nunca houve um. Quer dizer que o backup da madrugada falhou ou não rodou.

O que fazer quando aparecer `backupStale: true`:

1. `sudo tail -n 50 /var/log/fenix-backup.log` para ver o erro.
2. Causas comuns: autorização do Google expirou (refaça o passo 1), disco cheio (`df -h`), sistema fora do ar na hora do backup, timer desligado (`systemctl list-timers`).
3. Corrija e rode um backup na hora (passo 3).

Retenção: o Drive guarda 30 dias de backups (cerca de 30 arquivos).
