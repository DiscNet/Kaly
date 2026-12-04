# Kaly

Interface web minimalista para baixar mídia do YouTube quando o download é autorizado pelo titular e pelos termos aplicáveis. Não utiliza cookies, login ou mecanismos para contornar restrições de acesso.

## Publicar no GitHub Pages

1. Em Settings → Pages, escolha **Deploy from a branch**.
2. Selecione a branch `main` e a pasta `/docs`. Clique em Save.
3. O endereço esperado é https://discnet.github.io/Kaly/.

A pasta `docs/` contém todo o frontend estático, sem build. Pages não executa Python, yt-dlp ou FFmpeg. Para baixar, execute o backend local abaixo, abra a interface publicada e clique em Conectar usando `http://127.0.0.1:8000`. O navegador poderá solicitar permissão de acesso à rede local; se não permitir, abra diretamente http://127.0.0.1:8000.

Para disponibilizar o processamento a todos os visitantes, hospede o backend em um servidor HTTPS separado. Configure a origem do backend em `docs/static/config.js` (somente endereço público, nunca chaves ou senhas). O CORS permite por padrão a origem https://discnet.github.io; para um domínio personalizado, informe a origem exata na variável `KALY_ALLOWED_ORIGINS` do backend. CORS não substitui autenticação e controles de abuso. Não exponha o servidor de desenvolvimento Flask publicamente.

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
