/* Configuração pública. Nunca coloque tokens, chaves ou senhas aqui. */
window.CONFIG = {
  nomeSite:'Céu Natal', dominio:'https://ceunatal.com.br', emailContato:'', whatsapp:'',

  /* Recursos que dependem do cálculo do mapa.
   * false = lançamento sem mapa: a calculadora (mapa.html) e a compatibilidade
   * por mapa (compatibilidade-mapa.html) mostram "em breve" e nenhuma página
   * pública carrega os scripts de cálculo. Para religar, veja LEIA-ME-LANCAMENTO.md. */
  mapaAtivo:false,
  compatAtiva:false,

  /* Lista de espera: POST JSON para a Cloudflare Pages Function (functions/api/lista.js),
   * caminho a partir da raiz do domínio. Em ambiente sem a Function (prévia estática
   * no GitHub Pages, *.github.io) fica vazio: o formulário não aparece e a página
   * mostra "lista disponível em breve", para não postar na raiz de outro site do host. */
  apiLista:/\.github\.io$/i.test(location.hostname) ? '' : '/api/lista',

  telegram:{bot:'',canal:''},
  geocodificacao:{modo:'indice'}, // Índice GeoNames estático; 'servidor' usa /api/cidades.
  adsense:{cliente:'',blocos:{}},
  produtos:[]
};
