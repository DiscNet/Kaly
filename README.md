# Kaly

Ferramenta web para exportar mídia autorizada do YouTube, com frontend estático e funções JavaScript na própria Vercel. Não utiliza Python, yt-dlp, serviços de download externos, cookies de usuário ou mecanismos para contornar conteúdo privado ou restrito.

## Deploy na Vercel

Importe o repositório com Root Directory na raiz, Framework Preset Other, Install Command npm install, Build Command npm test e Output Directory docs. O vercel.json define esses valores. Remova a antiga variável KALY_API_BASE: as rotas /api/health, /api/inspect e /api/download agora são da mesma origem. FFmpeg é instalado como binário local pelo npm durante o deploy. Não é necessário configurar um servidor separado.

## Desenvolvimento

Node.js 22. Execute npm install, npm test e npm run dev (Vercel CLI).

## Limitações

YouTube.js usa a interface não oficial do YouTube. O YouTube pode bloquear ou não fornecer formatos a servidores de datacenter; o site retorna um erro e não tenta burlar restrições. A resolução depende das faixas disponíveis. O backend aceita apenas mídia publicamente acessível e classificada como adequada para a família, com autorização de download confirmada. Limites: 30 minutos e 150 MiB de entrada combinada/saída; o processamento está sujeito ao tempo, memória e largura de banda da Vercel. A resposta é transmitida em streaming. A disponibilidade depende do runtime, das dependências e do YouTube. O GitHub Pages hospeda apenas o frontend e não suporta as rotas JavaScript de servidor.

Antes de disponibilizar publicamente, configure controles de abuso e limites de requisições no projeto Vercel. O health check verifica apenas o conversor instalado, não a disponibilidade de cada vídeo.

## Gemini (Tokito API)

Em Vercel → Settings → Environment Variables, crie `TOKITO_API_KEY` com seu token da Tokito e faça um redeploy. A função `POST /api/gemini` envia a pergunta pelo parâmetro `texto` e a chave pelo parâmetro `apikey` para a rota HTTPS oficial indicada pelo responsável do projeto. Nunca coloque o token em arquivos do frontend, no GitHub ou em logs. A pergunta é compartilhada com a Tokito; não envie dados pessoais. O frontend não guarda histórico persistente. Antes de liberar acesso público, configure rate limiting e controle de acesso para proteger a cota da chave; a validação de origem não substitui autenticação. O formato exato da resposta da Tokito precisa ser confirmado com uma chave válida.

### Diagnóstico da Tokito

A função usa GET com `texto` e `apikey`, codificados via encodeURIComponent. Configure somente o valor do token em TOKITO_API_KEY (sem URL, aspas ou o prefixo apikey=). Os erros agora incluem o status HTTP da Tokito, quando disponível, e os logs da função registram apenas o status ou a categoria da falha, sem chave, pergunta ou corpo da resposta. HTTP 401/403 pode indicar credenciais ou restrições de acesso; HTTP 429 indica limite de requisições. Não confunda sucesso no navegador com sucesso da requisição a partir da Vercel.

O cliente se identifica como Kaly/2.3 (link do projeto). Em caso de 403, os logs registram indicadores explícitos de desafio Cloudflare ou bloqueio Vercel e, se disponível, o identificador cf-ray validado. Se houver bloqueio da infraestrutura, solicite ao provedor a liberação do cliente ou dos IPs de saída autorizados; não use proxies para contornar a política do provedor.

### Formatação das respostas

A função /api/gemini interpreta o Markdown no servidor com markdown-it e retorna answer (texto original) e answerHtml (HTML renderizado, sem HTML bruto ou imagens remotas). O frontend não depende de scripts de terceiros nem de arquivos gerados durante o build. O botão Copiar resposta preserva o Markdown original.

### Navegação

As áreas Downloads e Gemini agora são espaços independentes, selecionáveis pelo menu no cabeçalho ou pelos atalhos. Os endereços #workspace e #gemini permitem abrir uma área diretamente e a navegação mantém as respostas e formulários na memória da página. O menu usa dialog nativo, com fechamento por Escape e bloqueio de foco no conteúdo de fundo.

### Identidade visual 3.1

Paleta de amarelo e vermelho com superfícies marfim/grafite, seções com ilustrações SVG locais, controles de foco acessíveis e animações que respeitam movimento reduzido.

### Fundo interativo 3.2

O fundo combina duas manchas desfocadas com textura de dissolução em Canvas, segue o cursor por interpolação e interrompe a animação quando chega ao destino. Em telas touch e quando movimento reduzido está ativo, permanece estático. O ícone do Gemini no cabeçalho abre diretamente a seção de IA; o menu lateral e a marca permitem retornar aos downloads.

### Fundo procedural 3.3

Dois canvases desenham manchas com formas variáveis e partículas de dissolução que mudam de posição e intensidade continuamente, mesmo sem mouse. O cursor influencia suavemente o movimento. O efeito funciona também em telas touch, pausa em abas ocultas e respeita movimento reduzido. O botão no rodapé permite pausar o efeito e salva a preferência.

### TikTok

As rotas internas POST /api/tiktok-search e POST /api/tiktok-video reutilizam TOKITO_API_KEY e chamam a Tokito com GET. Pesquisa: query + apikey. Download: url + apikey, conforme o campo URL obrigatório na documentação apresentada pelo responsável do projeto. A resposta de vídeo documentada contém arquivo, tipo (video/mp4) e tamanho em bytes. O Kaly aceita arquivos MP4 de /uploads/executions/ no domínio HTTPS da Tokito, até 150 MiB e sem credenciais na URL; mantém a validação de links explícitos de download de CDNs TikTok conhecidas. O formato real da pesquisa ainda precisa ser confirmado. Não usa campos de remoção de marca d'água nem links de reprodução para contornar restrições. Os visitantes devem ter autorização do criador. Configure limites de requisições na Vercel para proteger a cota.

A rota TikTok também aceita resposta binária direta com assinatura MP4 (ftyp), mesmo com tipo octet-stream. Para evitar exceder o limite de resposta da Vercel, esta modalidade tem teto de 4 MiB; respostas JSON com link mantêm a validação anterior. HTML e binários inválidos são rejeitados. O navegador oferece um botão de download para os bytes recebidos, mantendo o token no backend.

### TikWM (3.5)

A pesquisa continua via Tokito. A rota /api/tiktok-video agora usa TikWM para preparar e baixar vídeos autorizados, sem a chave Tokito. Usa a versão wmplay com marca d'água, valida destinos de mídia e não utiliza versões sem marca d'água. A preparação retorna metadados e URL para o player nativo; o botão de download resolve novamente o vídeo e transmite o MP4 pela Vercel, com limite de 50 MiB e sujeito ao tempo de execução e disponibilidade do provedor. Links privados, restritos ou explicitamente não autorizados são rejeitados quando informados pelo provedor. A resposta em produção precisa ser validada.

### TikWM 3.5.1

A interface TikTok não exige checkbox de autorização; permanece o aviso de uso autorizado. A validação de URL, as restrições explícitas do provedor e o uso de wmplay permanecem. A integração envia web=1, aceita código de sucesso numérico ou textual e normaliza as variantes de caminho wmplay. Os erros distinguem limitação de requisições, recusa do provedor, ausência de metadados, restrição, álbum, tamanho e endereço de mídia incompatível. Os logs registram somente o código de diagnóstico.

### Player 3.5.2

O player TikTok aparece em uma seção independente centralizada abaixo dos painéis de pesquisa e preparação, com rolagem automática após sucesso e mensagens de download junto ao botão. O vídeo preserva a proporção original e se adapta à altura da tela.
