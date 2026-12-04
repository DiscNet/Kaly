# Kaly

Interface web minimalista para baixar mídia do YouTube quando o download é autorizado pelo titular e pelos termos aplicáveis. Não utiliza cookies, login ou mecanismos para contornar restrições de acesso.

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
