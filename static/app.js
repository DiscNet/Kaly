const form = document.querySelector('#form');
const url = document.querySelector('#url');
const authorized = document.querySelector('#authorized');
const quality = document.querySelector('#quality');
const preview = document.querySelector('#preview');
const status = document.querySelector('#status');
const statusText = document.querySelector('#status-text');
const inspectButton = document.querySelector('#inspect');
const downloadButton = document.querySelector('#download');
const paste = document.querySelector('#paste');
const options = {
  audio: [['128','128 kbps — Compacta'],['192','192 kbps — Padrão'],['320','320 kbps — Alta']],
  video: [['360','Até 360p — Compacta'],['480','Até 480p — Econômica'],['720','Até 720p — HD'],['1080','Até 1080p — Full HD']]
};
let busy = false;
function kind(){ return form.elements.kind.value; }
function setStatus(state, message){
  status.hidden = !message;
  status.dataset.state = state;
  statusText.textContent = message;
}
function lock(value){
  busy = value;
  for(const control of form.elements) control.disabled = value;
  form.setAttribute('aria-busy', String(value));
}
function updateQuality(){
  quality.replaceChildren(...options[kind()].map(([value,label]) => new Option(label,value)));
  quality.value = kind() === 'audio' ? '192' : '720';
  document.querySelector('#quality-hint').textContent = kind() === 'audio'
    ? 'A qualidade final depende do áudio original.'
    : 'A resolução é um limite; depende dos formatos disponíveis.';
}
form.addEventListener('change', e => {
  if(e.target.name === 'kind') updateQuality();
});
url.addEventListener('input', () => {preview.hidden=true;setStatus('','');});
paste.addEventListener('click', async () => {
  try{
    url.value = (await navigator.clipboard.readText()).trim();
    url.dispatchEvent(new Event('input'));
    url.focus();
  }catch{
    url.focus();
    setStatus('error','Não foi possível acessar a área de transferência. Cole manualmente no campo.');
  }
});
function data(){return {url:url.value.trim(),authorized:authorized.checked,kind:kind(),quality:quality.value};}
async function call(path, body){
  const response = await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!response.ok){
    const error = await response.json().catch(()=>({}));
    throw new Error(error.error || 'Não foi possível concluir. Tente novamente.');
  }
  return response;
}
inspectButton.addEventListener('click',async()=>{
  if(busy || !form.reportValidity()) return;
  const body=data();
  lock(true);
  setStatus('busy','Verificando disponibilidade do vídeo...');
  preview.hidden=true;
  try{
    const media=await (await call('/api/inspect',body)).json();
    document.querySelector('#media-title').textContent=media.title;
    const duration=Math.floor(media.duration/60)+':'+String(media.duration%60).padStart(2,'0');
    document.querySelector('#media-detail').textContent=[media.channel,duration].filter(Boolean).join(' · ');
    preview.hidden=false;
    setStatus('success','Link verificado. Escolha o formato e baixe o arquivo.');
  }catch(error){setStatus('error',error.message);}
  finally{lock(false);}
});
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy || !form.reportValidity()) return;
  const body=data();
  lock(true);
  setStatus('busy','Preparando o arquivo. Mantenha esta página aberta.');
  try{
    const response=await call('/api/download',body);
    setStatus('busy','Recebendo o arquivo...');
    const blob=await response.blob();
    const fileUrl=URL.createObjectURL(blob);
    const link=document.createElement('a');
    const match=(response.headers.get('Content-Disposition')||'').match(/filename="?([^";]+)"?/i);
    link.href=fileUrl;
    link.download=match ? match[1].trim() : 'kaly.'+(body.kind==='audio'?'mp3':'mp4');
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(fileUrl),60000);
    setStatus('success','Arquivo preparado e enviado ao gerenciador de downloads.');
  }catch(error){setStatus('error',error.message);}
  finally{lock(false);}
});
