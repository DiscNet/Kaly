import test from 'node:test';
import assert from 'node:assert/strict';
import MarkdownIt from 'markdown-it';
import {createRenderer} from '../docs/static/markdown.js';
const render=createRenderer(MarkdownIt);
test('renders Gemini Markdown headings, bold, lists and tables',()=>{
 const html=render('**A Gravidade**\n\n### Como funciona\n\n1. **Massa** atrai massa.\n2. Exemplo.\n\n- Item\n\n| A | B |\n| --- | --- |\n| 1 | 2 |');
 assert.match(html,/<strong>A Gravidade<\/strong>/);
 assert.match(html,/<h3>Como funciona<\/h3>/);
 assert.match(html,/<ol>/);assert.match(html,/<ul>/);assert.match(html,/<table>/);
});
test('escapes raw HTML, rejects javascript links and remote images',()=>{
 const html=render('<img src=x onerror=alert(1)>\n\n[bad](javascript:alert%281%29)\n\n![photo](https://example.com/image.png)');
 assert.doesNotMatch(html,/<img\b/i);assert.doesNotMatch(html,/href=["']javascript:/i);assert.match(html,/&lt;img/);
});
test('renders code and external links safely',()=>{
 const html=render('~~~js\nconst x = 1 < 2;\n~~~\n\n[Docs](https://example.com)');
 assert.match(html,/<pre><code class="language-js">/);assert.match(html,/1 &lt; 2/);
 assert.match(html,/rel="noopener noreferrer"/);
});
