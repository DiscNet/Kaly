(() => {
  const search=document.getElementById('tt-search-form'),download=document.getElementById('tt-download-form');
  const results=document.getElementById('tt-results'),url=document.getElementById('tt-url'),file=document.getElementById('tt-file'),fileLink=document.getElementById('tt-file-link');
  const player=document.getElementById('tt-player');
  const title=document.getElementById('tt-video-title');
  const author=document.getElementById('tt-video-author');
  const note=document.getElementById('tt-player-note');
  let prepared=null,preparing=false,saving=false;
  function resetFile(){
    prepared=null;file.hidden=true;status('tt-player-status','','');player.pause();player.removeAttribute('src');player.load();
    title.textContent='';author.textContent='';fileLink.disabled=false;
    note.textContent="Vídeo com marca d'água original. Disponibilidade sujeita ao provedor.";
  }
  player.addEventListener('error',()=>{if(prepared)note.textContent='Não foi possível reproduzir a prévia. O botão de download continua disponível.';});
  function status(id,text,state){const el=document.getElementById(id);el.textContent=text;el.hidden=!text;el.dataset.state=state;}
  async function call(path,data){
    const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(45000)});
    const body=await res.json().catch(()=>({}));
    if(!res.ok)throw Error(body.error||'Serviço temporariamente indisponível.');
    return body;
  }
  function busy(form,on){for(const el of form.elements)el.disabled=on;form.setAttribute('aria-busy',String(on));}
  search.addEventListener('submit',async e=>{
    e.preventDefault();
    const query=document.getElementById('tt-query').value.trim();if(!query)return;
    busy(search,true);results.replaceChildren();status('tt-search-status','Pesquisando vídeos...','busy');
    try{
      const body=await call('/api/tiktok-search',{query});
      if(!Array.isArray(body.results))throw Error('Resposta inesperada.');
      for(const item of body.results){
        const card=document.createElement('article');card.className='tt-result';
        const info=document.createElement('div');
        const title=document.createElement('strong');title.textContent=item.title;
        const author=document.createElement('p');author.textContent=item.author?'Criador: '+item.author:'TikTok';
        info.append(title,author);
        const actions=document.createElement('div');actions.className='tt-result-actions';
        const open=document.createElement('a');open.className='secondary';open.href=item.url;open.target='_blank';open.rel='noopener noreferrer';open.textContent='Ver publicação';
        const use=document.createElement('button');use.type='button';use.className='secondary';use.textContent='Usar link';
        use.addEventListener('click',()=>{if(preparing||saving)return;url.value=item.url;resetFile();url.focus();});
        actions.append(open,use);card.append(info,actions);results.append(card);
      }
      status('tt-search-status',body.results.length?'Resultados disponíveis: '+body.results.length:'Nenhum vídeo com link compatível encontrado.','success');
    }catch(e){status('tt-search-status',e.message,'error');}
    finally{busy(search,false);}
  });
  download.addEventListener('submit',async e=>{
    e.preventDefault();if(preparing||saving)return;
    const data={url:url.value.trim()};
    preparing=true;busy(download,true);resetFile();status('tt-download-status','Preparando vídeo...','busy');
    try{
      const body=await call('/api/tiktok-video',{...data,action:'prepare'});
      if(typeof body.url!=='string'||!body.url.startsWith('https://'))throw Error('Link indisponível.');
      prepared={...data,filename:body.filename||'kaly-tiktok.mp4'};
      title.textContent=body.title||'Vídeo do TikTok';author.textContent=body.author||'';
      player.src=body.url;file.hidden=false;
      status('tt-download-status','Vídeo preparado. Assista à prévia abaixo.','success');
      if(location.hash==='#tiktok'){
        requestAnimationFrame(()=>{if(!file.hidden&&location.hash==='#tiktok')file.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});});
      }
    }catch(e){status('tt-download-status',e.message,'error');}
    finally{preparing=false;busy(download,false);}
  });
  fileLink.addEventListener('click',async()=>{
    if(!prepared||saving||preparing)return;
    const current=prepared;saving=true;fileLink.disabled=true;busy(download,true);
    status('tt-player-status','Recebendo MP4...','busy');
    try{
      const res=await fetch('/api/tiktok-video',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...current,action:'download'}),signal:AbortSignal.timeout(58000)});
      if(!res.ok||res.headers.get('Content-Type')?.split(';')[0]!=='video/mp4'){
        const body=await res.json().catch(()=>({}));throw Error(body.error||'Não foi possível baixar o arquivo.');
      }
      const blob=await res.blob();if(!blob.size||blob.size>50*1024*1024)throw Error('Arquivo inválido ou grande demais.');
      const objectUrl=URL.createObjectURL(blob);
      const link=document.createElement('a');link.href=objectUrl;link.download=current.filename;
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),60000);
      status('tt-player-status','Arquivo enviado ao gerenciador de downloads.','success');
    }catch(e){status('tt-player-status',e.message,'error');}
    finally{saving=false;fileLink.disabled=false;busy(download,false);}
  });
  url.addEventListener('input',resetFile);
  window.addEventListener('hashchange',()=>{if(location.hash!=='#tiktok')player.pause();});
})();
