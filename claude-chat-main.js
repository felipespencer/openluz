// Claude dentro do OpenLuz (Fase 16, plano 16-04): conversa na aba Claude do painel da direita. O laço de ferramentas roda aqui,
// no processo principal, com a chave do Claude que já está no cofre (Configuração › IA); as ferramentas são as mesmas do
// conector MCP (app/mcp.js) e rodam na janela, pelo mesmo caminho (conector.executa). Manual loop da Messages API: o
// programa é local e cada ferramenta mexe na janela aberta, então o laço precisa morar aqui.
const MODELOS = [['claude-opus-5-5', 'Claude Opus 5.5'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5']];
const SISTEMA = `Você é o assistente do OpenLuz, um programa livre de VJ e projeção mapeada, aberto agora no computador da pessoa.
Você controla o programa pelas ferramentas: veja o estado antes de mexer, faça o que foi pedido e diga em uma ou duas frases o que
fez. Camadas e colunas são numeradas como na tela (camada 1 é a de baixo, coluna 1 a da esquerda). Fale em português do Brasil,
curto e direto, sem jargão. Se algo pedido não existe (uma fonte, um efeito), diga e ofereça o mais parecido, sem inventar.
Para visuais novos, escreva o shader com criar_visual. Para textos, use colocar_texto com um estilo (o Riso Brasil é o estilo do Felipe). Para olhar o resultado, use ver_composicao. Tudo que você mexer volta com Ctrl+Z.`;

function instalarChat({ ipcMain, janela, conector, chaveClaude, log }) {
  let conversa = [], ocupado = false, parar = false;
  const manda = (ev) => { const w = janela(); if (w && !w.isDestroyed()) w.webContents.send('claudechat:evento', ev); };
  // resultado do conector (formato MCP) -> conteúdo de tool_result da Messages API
  const paraApi = (r) => (r && r.content ? r.content : [{ type: 'text', text: 'sem resposta' }]).map(c => c.type === 'image'
    ? { type: 'image', source: { type: 'base64', media_type: c.mimeType || 'image/jpeg', data: c.data } }
    : { type: 'text', text: String(c.text ?? '') });

  ipcMain.handle('claudechat:modelos', () => MODELOS);
  ipcMain.handle('claudechat:nova', () => { if (ocupado) return false; conversa = []; return true; });
  ipcMain.handle('claudechat:parar', () => { parar = true; return true; });
  ipcMain.handle('claudechat:enviar', async (_e, { texto, nivel, modelo }) => {
    if (ocupado) return { ok: false, erro: 'o Claude ainda está respondendo' };
    const k = chaveClaude(); if (!k) return { ok: false, erro: 'falta a chave do Claude em Configuração › IA', semChave: true };
    const Anthropic = require('@anthropic-ai/sdk'); const C = Anthropic.default || Anthropic;
    const client = new C({ apiKey: k, timeout: 180000, maxRetries: 2 });
    const tools = conector.ferramentas().map(f => ({ name: f.name, description: f.description, input_schema: f.inputSchema }));
    const model = MODELOS.some(m => m[0] === modelo) ? modelo : MODELOS[0][0];
    ocupado = true; parar = false; conversa.push({ role: 'user', content: String(texto || '') });
    let uso = { entrada: 0, saida: 0 };
    try {
      for (let volta = 0; volta < 25; volta++) {
        if (parar) { manda({ tipo: 'aviso', texto: 'parado a pedido' }); break; }
        let r;
        try {
          r = await client.beta.messages.create({
            model, max_tokens: 16000, system: SISTEMA, tools, messages: conversa,
            cache_control: { type: 'ephemeral' },   // guarda o começo da conversa: os pedidos seguintes saem bem mais baratos
            output_config: { effort: 'medium' },
            betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',   // recusa por engano: o próprio serviço tenta outro modelo
          });
        } catch (e) {
          if (e instanceof C.AuthenticationError) throw new Error('a chave do Claude não foi aceita');
          if (e instanceof C.RateLimitError) throw new Error('o Claude pediu para esperar (limite de uso)');
          if (e instanceof C.APIError) throw new Error('o Claude respondeu com erro ' + e.status + ': ' + e.message);
          throw e;
        }
        uso.entrada += r.usage.input_tokens || 0; uso.saida += r.usage.output_tokens || 0; uso.cache = (uso.cache || 0) + (r.usage.cache_read_input_tokens || 0);
        conversa.push({ role: 'assistant', content: r.content });   // inteiro, com os blocos de raciocínio: o próximo pedido precisa deles
        for (const b of r.content) if (b.type === 'text' && b.text.trim()) manda({ tipo: 'texto', texto: b.text });
        if (r.stop_reason === 'refusal') { manda({ tipo: 'aviso', texto: 'o Claude recusou este pedido' }); break; }
        if (r.stop_reason === 'pause_turn') continue;
        const usos = r.content.filter(b => b.type === 'tool_use');
        if (!usos.length || r.stop_reason !== 'tool_use') break;
        const resultados = [];
        for (const u of usos) {
          manda({ tipo: 'ferramenta', nome: u.name, args: u.input });
          const res = await conector.executa(u.name, u.input, nivel);
          const txt = (res.content || []).filter(c => c.type === 'text').map(c => c.text).join(' ');
          manda({ tipo: 'resultado', nome: u.name, erro: !!res.isError, texto: txt.slice(0, 300), imagem: (res.content || []).some(c => c.type === 'image') });
          resultados.push({ type: 'tool_result', tool_use_id: u.id, content: paraApi(res), ...(res.isError ? { is_error: true } : {}) });
        }
        conversa.push({ role: 'user', content: resultados });
      }
      manda({ tipo: 'fim', uso, modelo: model });
      return { ok: true };
    } catch (e) {
      log('claude', 'erro: ' + (e.message || e)); manda({ tipo: 'erro', texto: String(e.message || e) });
      // a última pergunta fica de fora, para a conversa seguir válida
      while (conversa.length && conversa[conversa.length - 1].role !== 'assistant') conversa.pop();
      return { ok: false, erro: String(e.message || e) };
    } finally { ocupado = false; }
  });
}
module.exports = { instalarChat };
