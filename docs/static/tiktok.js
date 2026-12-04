(() => {
  const search=document.getElementById('tt-search-form'),download=document.getElementById('tt-download-form');
  const results=document.getElementById('tt-results'),url=document.getElementById('tt-url'),file=document.getElementById('tt-file'),fileLink=document.getElementById('tt-file-link');
  let objectUrl=null;
  function resetFile(){file.hidden=true;fileLink.removeAttribute('href');fileLink.removeAttribute('download');if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null;}}
  function status(id,text,state){const el=document.getElementById(id);el.textContent=text;el.hidden=!text;el.dataset.state=state;}
  async function call(path,data,allowVideo=false){
    const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(45000)});
    if(allowVideo&&res.ok&&res.headers.get('Content-Type')?.split(';')[0]==='video/mp4'){
      const blob=await res.blob();if(!blob.size||blob.size>4*1024*1024)throw Error('Arquivo inválido ou muito grande.');return {blob};
    }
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
        use.addEventListener('click',()=>{url.value=item.url;resetFile();url.focus();});
        actions.append(open,use);card.append(info,actions);results.append(card);
      }
      status('tt-search-status',body.results.length?'Resultados disponíveis: '+body.results.length:'Nenhum vídeo com link compatível encontrado.','success');
    }catch(e){status('tt-search-status',e.message,'error');}
    finally{busy(search,false);}
  });
  download.addEventListener('submit',async e=>{
    e.preventDefault();const data={url:url.value.trim(),authorized:document.getElementById('tt-authorized').checked};
    busy(download,true);resetFile();status('tt-download-status','Verificando vídeo...','busy');
    try{const body=await call('/api/tiktok-video',data,true);
      if(body.blob){
        objectUrl=URL.createObjectURL(body.blob);
        fileLink.href=objectUrl;fileLink.download='kaly-tiktok.mp4';
        fileLink.textContent='Baixar MP4';
      }else if(typeof body.url==='string'){
        fileLink.href=body.url;fileLink.textContent='Abrir arquivo de vídeo';
      }else throw Error('Link indisponível.');
      file.hidden=false;status('tt-download-status','Vídeo disponível.','success');}
    catch(e){status('tt-download-status',e.message,'error');}finally{busy(download,false);}
  });
  url.addEventListener('input',resetFile);
})();
