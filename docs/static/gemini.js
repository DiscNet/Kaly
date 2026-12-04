import { createRenderer } from './markdown.js?v=8';
(() => {
  const form=document.getElementById('ai-form');
  const question=document.getElementById('ai-question');
  const count=document.getElementById('ai-count');
  const send=document.getElementById('ai-send');
  const status=document.getElementById('ai-status');
  const statusText=document.getElementById('ai-status-text');
  const result=document.getElementById('ai-result');
  const answer=document.getElementById('ai-answer');
  const copy=document.getElementById('ai-copy');
  const clear=document.getElementById('ai-clear');
  const suggestions=[...document.querySelectorAll('.ai-suggestion')];
  let busy=false;
  let rawAnswer='';
  const renderMarkdown=typeof window.markdownit==='function' ? createRenderer(window.markdownit) : null;
  const counter=()=>{count.textContent=question.value.length+' / 1000';};
  function message(state,text){status.hidden=!text;status.dataset.state=state;statusText.textContent=text;}
  function lock(value){busy=value;question.disabled=value;send.disabled=value;clear.disabled=value;for(const button of suggestions)button.disabled=value;form.setAttribute('aria-busy',String(value));}
  question.addEventListener('input',counter);
  for(const button of suggestions)button.addEventListener('click',()=>{question.value=button.dataset.prompt;counter();question.focus();});
  question.addEventListener('keydown',event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();form.requestSubmit();}});
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const text=question.value.trim();
    if(busy||!text)return;
    lock(true);result.hidden=true;rawAnswer='';answer.textContent='';message('busy','Gerando resposta...');
    try{
      const res=await fetch('/api/gemini',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:text}),signal:AbortSignal.timeout(45000)});
      const body=await res.json().catch(()=>({}));
      if(!res.ok||typeof body.answer!=='string')throw new Error(body.error||'Não foi possível obter uma resposta.');
      rawAnswer=body.answer;
      if(renderMarkdown){answer.innerHTML=renderMarkdown(rawAnswer);}
      else{answer.textContent=rawAnswer;}
      result.hidden=false;message('','');
    }catch(error){message('error',error.name==='TimeoutError'?'O serviço demorou para responder. Tente novamente.':error.message);}
    finally{lock(false);}
  });
  copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(rawAnswer);message('success','Resposta copiada.');}catch{message('error','Não foi possível copiar automaticamente. Selecione o texto da resposta.');}});
  clear.addEventListener('click',()=>{question.value='';counter();rawAnswer='';answer.textContent='';result.hidden=true;message('','');question.focus();});
})();
