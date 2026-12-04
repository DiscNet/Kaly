# Kaly

Interface web minimalista para baixar mídia do YouTube quando o download é autorizado pelo titular e pelos termos aplicáveis. Não utiliza cookies, login ou mecanismos para contornar restrições de acesso.

## Publicar na Vercel

Importe o repositório com Root Directory na raiz, Framework Preset **Other**, Output Directory **docs** e Build Command `node scripts/configure.mjs` (o `vercel.json` já configura esses valores). O build não instala bibliotecas do frontend.

Para habilitar downloads, disponibilize o backend Kaly em um servidor HTTPS e adicione a variável de ambiente pública `KALY_API_BASE` em Settings → Environment Variables com a origem HTTPS desse servidor, sem caminho. Faça um novo deploy. No backend, configure `KALY_ALLOWED_ORIGINS` com a origem exata do frontend Vercel. Não use segredos nessa variável pública; configure autenticação e controles de abuso no backend antes de expô-lo.

A interface verifica a disponibilidade automaticamente e não exige configuração do visitante. Sem um backend disponível, exibe uma mensagem de indisponibilidade e tenta novamente a cada 30 segundos enquanto a página estiver visível. Não há fallback para serviços desconhecidos. A Vercel hospeda o frontend; não implanta automaticamente o processador.

## Publicar no GitHub Pages

1. Em Settings → Pages, escolha **Deploy from a branch**.
2. Selecione `main` e `/docs`.
3. O endereço esperado é https://discnet.github.io/Kaly/.

Configure a origem pública HTTPS do backend em `docs/static/config.js` antes de publicar. O Pages não executa yt-dlp/FFmpeg. Sem configuração, a interface tenta o backend na mesma origem, que funciona quando o site é servido diretamente pelo Flask, mas não quando é servido por uma hospedagem puramente estática.

## Executar localmente

Instale Python 3.11+, FFmpeg (incluindo ffprobe) e Deno no PATH. Depois:

```sh
python -m venv .venv
# Linux/macOS:
source .venv/bin/activate
# Windows: .venv\Scripts\activate
python -m pip install -r requirements.txt
python app.py
```

Abra http://127.0.0.1:8000. Atualize o extrator quando necessário com `python -m pip install -U "yt-dlp[default]"`.

## Docker

```sh
docker build -t kaly .
docker run --rm -p 127.0.0.1:8000:8000 kaly
```

## Testes

```sh
python -m unittest discover -s tests
```

O backend valida e normaliza links para um único vídeo, recusa transmissões ao vivo e mídia com restrição de idade, limita a duração a 30 minutos e o arquivo final a 150 MiB. Os arquivos temporários são removidos após a entrega. O limite de downloads simultâneos é um por processo. A qualidade de vídeo é um teto, não uma garantia; o bitrate MP3 não melhora a fonte.

O projeto é destinado ao uso local. Para expor a aplicação na internet, configure autenticação, limitação de requisições, limites de CPU/disco, HTTPS, supervisão de processos e proteção de rede. O GitHub Pages não executa o backend Python. A disponibilidade dos formatos depende do YouTube e da versão do extrator.

Tecnologias: Flask, yt-dlp, FFmpeg, Deno, HTML, CSS e JavaScript sem framework.

### Aparência

O tema inicial segue o sistema. O seletor no cabeçalho alterna entre claro e escuro e guarda a escolha localmente. As animações de entrada e rolagem são desativadas quando o sistema solicita movimento reduzido.
