// Render Markdown without accepting model-supplied HTML or loading remote images.
export function createRenderer(factory) {
  const md = factory({html:false,linkify:false,breaks:false,typographer:false});
  md.renderer.rules.image = (tokens,idx) =>
    md.utils.escapeHtml(tokens[idx].content || 'Imagem');
  const originalLink = md.renderer.rules.link_open ||
    ((tokens,idx,options,env,self)=>self.renderToken(tokens,idx,options));
  md.renderer.rules.link_open=(tokens,idx,options,env,self)=>{
    tokens[idx].attrSet('rel','noopener noreferrer');
    tokens[idx].attrSet('target','_blank');
    return originalLink(tokens,idx,options,env,self);
  };
  return source => md.render(String(source));
}
