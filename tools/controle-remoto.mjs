// Controle remoto mínimo de um OpenLuz por outro computador, pelo conector (Fase 16).
// Roda neste PC uma página em http://127.0.0.1:47900 que mostra a Composição do outro OpenLuz e dispara clipes, colunas,
// tira camadas do ar e mexe no crossfader. A página fala só com este script; o script repassa ao endereço do conector
// (o "Pela internet" do Conectar IA de lá), sem cabeçalho Origin, que o conector recusa.
// Uso: node tools/controle-remoto.mjs <endereço do conector>      (ou o endereço no arquivo do 2º argumento)
import http from 'node:http';
import fs from 'node:fs';

let ALVO = process.argv[2] || '';
if (ALVO && !/^https?:/.test(ALVO) && fs.existsSync(ALVO)) ALVO = fs.readFileSync(ALVO, 'utf8').trim();
if (!/^https?:\/\/.+\/mcp\/.+/.test(ALVO)) { console.error('Passe o endereço do conector: https://….trycloudflare.com/mcp/<chave>'); process.exit(1); }
const PORTA = 47900;
let seq = 0;
async function chama(nome, args = {}) {
  const r = await fetch(ALVO, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++seq, method: 'tools/call', params: { name: nome, arguments: args } }), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('o OpenLuz de lá respondeu ' + r.status + (r.status === 530 || r.status === 404 ? ' (o túnel caiu ou a chave mudou)' : ''));
  const j = await r.json(); if (j.error) throw new Error(j.error.message);
  return j.result;
}

// leituras repetidas (imagem, estado) que chegam enquanto uma igual está a caminho esperam a mesma resposta, em vez de
// virar fila no OpenLuz de lá (com a internet lenta a fila crescia e a imagem ficava 20 s atrasada)
const LEITURA = new Set(['estado', 'ver_composicao']), voando = new Map();
function lendo(nome, args) { if (!voando.has(nome)) voando.set(nome, chama(nome, args).finally(() => voando.delete(nome))); return voando.get(nome); }

const PAGINA = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Controle remoto · OpenLuz</title>
<style>
 :root{color-scheme:dark;--bg:#0d0d0f;--p:#1b1b1e;--l:#2c2d31;--t:#e6e6e6;--d:#9a9ca2;--on:#3fd0b6}
 body{margin:0;background:var(--bg);color:var(--t);font:14px/1.4 system-ui,"Segoe UI",sans-serif;display:flex;gap:16px;padding:14px;flex-wrap:wrap;align-items:flex-start}
 .prev{background:#000;border:1px solid var(--l);max-height:calc(100vh - 60px);max-width:min(46vw,520px)} .prev img{display:block;max-width:100%;max-height:calc(100vh - 60px)}
 .lado{flex:1;min-width:300px} h1{font-size:15px;margin:0 0 4px} .st{color:var(--d);font-size:12px;margin-bottom:10px;min-height:16px} .st.erro{color:#ff7a6b}
 table{border-collapse:separate;border-spacing:4px} td,th{padding:0} th{color:var(--d);font-weight:500;font-size:12px}
 button{background:var(--p);color:var(--t);border:1px solid var(--l);border-radius:4px;cursor:pointer;font:inherit}
 .clip{width:110px;height:54px;font-size:11px;overflow:hidden;text-align:left;padding:4px 6px;word-break:break-all;line-height:1.2}
 .clip.vazio{opacity:.25;cursor:default} .clip.no{background:var(--on);color:#06251d;border-color:var(--on);font-weight:600}
 .col{width:110px;height:24px;font-size:12px} .x{width:34px;height:54px} .nome{color:var(--d);font-size:12px;padding-right:6px;white-space:nowrap}
 .xf{display:flex;align-items:center;gap:8px;margin-top:14px} .xf input{flex:1;max-width:420px;accent-color:var(--on)}
</style>
<div class="prev"><img id="img" alt="Composição de lá"><div class="st" id="idade" style="padding:4px 6px;margin:0"></div></div>
<div class="lado"><h1>Controle remoto · <span id="comp">…</span></h1><div class="st" id="st">ligando…</div>
<table id="grade"></table>
<div class="xf"><b>A</b><input type="range" id="xf" min="0" max="1" step="0.01"><b>B</b></div></div>
<script>
const $=id=>document.getElementById(id); let est=null, mexendoXf=0;
async function api(nome,args){ const r=await fetch('/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nome,args})}); const j=await r.json(); if(!j.ok) throw new Error(j.erro); return j.res; }
const avisa=(t,erro)=>{ $('st').textContent=t; $('st').className='st'+(erro?' erro':''); };
async function faz(nome,args,txt){ try{ await api(nome,args); avisa(txt); setTimeout(estado,250); setTimeout(foto,350); }catch(e){ avisa(e.message,true); } }
function desenha(){ const g=$('grade'); g.textContent=''; if(!est) return; $('comp').textContent=est.composicao.nome+' ('+est.composicao.largura+'×'+est.composicao.altura+')';
  const n=est.colunas, h=g.insertRow(); h.insertCell(); for(let c=1;c<=n;c++){ const b=document.createElement('button'); b.className='col'; b.textContent='▶ coluna '+c; b.onclick=()=>faz('disparar_coluna',{coluna:c},'coluna '+c+' no ar'); h.insertCell().appendChild(b); }
  for(const L of est.camadas){ const r=g.insertRow(), nm=r.insertCell(); nm.className='nome'; nm.textContent=L.nome;
    for(let c=1;c<=n;c++){ const k=L.clipes.find(x=>x.coluna===c), b=document.createElement('button'); b.className='clip'+(k?'':' vazio')+(k&&L.no_ar===c?' no':''); b.textContent=k?k.nome:''; b.title=k?k.nome:'';
      if(k) b.onclick=()=>faz('por_no_ar',{camada:L.camada,coluna:c},k.nome+' no ar'); r.insertCell().appendChild(b); }
    const x=document.createElement('button'); x.className='x'; x.textContent='✕'; x.title='Tirar a '+L.nome+' do ar'; x.onclick=()=>faz('tirar_do_ar',{camada:L.camada},L.nome+' fora do ar'); r.insertCell().appendChild(x); }
  if(Date.now()-mexendoXf>2000) $('xf').value=est.crossfader; }
async function estado(){ try{ est=JSON.parse((await api('estado',{})).content[0].text); desenha(); if($('st').className.includes('erro')||$('st').textContent==='ligando…') avisa('ligado'); }catch(e){ avisa(e.message,true); } }
async function foto(){ try{ const r=await api('ver_composicao',{largura:480}); const i=r.content.find(c=>c.type==='image'); if(i){ $('img').src='data:image/jpeg;base64,'+i.data; ultFoto=Date.now(); } }catch(e){} }
$('xf').oninput=()=>{ mexendoXf=Date.now(); clearTimeout($('xf').t); $('xf').t=setTimeout(()=>faz('crossfader',{posicao:+$('xf').value},'crossfader em '+(+$('xf').value).toFixed(2)),120); };
// um pedido de cada vez: com a internet lenta, pedidos empilhados travavam a imagem
let ultFoto=0; setInterval(()=>{ if(ultFoto){ const s=Math.round((Date.now()-ultFoto)/1000); $('idade').textContent = s<3 ? 'ao vivo' : 'imagem de '+s+' s atrás'; } },500);
async function laco(f,ms){ for(;;){ const t=Date.now(); await f(); await new Promise(r=>setTimeout(r,Math.max(150,ms-(Date.now()-t)))); } }
laco(estado,3000); laco(foto,700);
</script></html>`;

http.createServer(async (req, res) => {
  if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(PAGINA); }
  if (req.method === 'POST' && req.url === '/api') {
    let corpo = ''; for await (const p of req) corpo += p;
    try { const { nome, args } = JSON.parse(corpo); const r = await (LEITURA.has(nome) ? lendo(nome, args) : chama(nome, args));
      if (r.isError) throw new Error((r.content || []).map(c => c.text).join(' ') || 'erro');
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: true, res: r }));
    } catch (e) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: false, erro: String(e.message || e) })); }
    return;
  }
  res.writeHead(404); res.end();
}).listen(PORTA, '127.0.0.1', () => console.log('controle remoto em http://127.0.0.1:' + PORTA));
