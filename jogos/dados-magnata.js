"use strict";
/*
 * Tabuleiro e cartas do Magnata. Destinos do Brasil, preços e textos próprios.
 * Mexeu num preço? O aluguel é calculado a partir dele (aluguelBase), então basta mudar aqui.
 *   x: saida | terra | transp | serv | carta | taxa | prisao | folga | vaPreso
 */
const GRUPOS_MAGNATA={
  sertao:{nome:"Sertão",cor:"#8d5a3b",obra:50},
  norte:{nome:"Norte",cor:"#62c6ee",obra:50},
  litoral:{nome:"Litoral Nordeste",cor:"#e052a0",obra:100},
  cerrado:{nome:"Cerrado",cor:"#ff8c2e",obra:100},
  minas:{nome:"Minas Gerais",cor:"#e23b3b",obra:150},
  sul:{nome:"Sul",cor:"#ffd52e",obra:150},
  sudeste:{nome:"Sudeste",cor:"#27a65a",obra:200},
  cartao:{nome:"Cartão-postal",cor:"#2d5bd7",obra:200}
};
const CASAS_MAGNATA=[
  {x:"saida",nome:"Partida",icone:"🏁"},
  {x:"terra",g:"sertao",nome:"Juazeiro",preco:60},
  {x:"carta",b:"correio",nome:"Correio",icone:"✉️"},
  {x:"terra",g:"sertao",nome:"Caruaru",preco:60},
  {x:"taxa",nome:"Imposto",icone:"🧾",valor:200},
  {x:"transp",nome:"Rodoviária",icone:"🚌",preco:200},
  {x:"terra",g:"norte",nome:"Belém",preco:100},
  {x:"carta",b:"surpresa",nome:"Surpresa",icone:"🎁"},
  {x:"terra",g:"norte",nome:"Manaus",preco:100},
  {x:"terra",g:"norte",nome:"Alter do Chão",preco:120},
  {x:"prisao",nome:"Xadrez",icone:"🚔"},
  {x:"terra",g:"litoral",nome:"Natal",preco:140},
  {x:"serv",nome:"Usina Solar",icone:"☀️",preco:150},
  {x:"terra",g:"litoral",nome:"Maceió",preco:140},
  {x:"terra",g:"litoral",nome:"Salvador",preco:160},
  {x:"transp",nome:"Ferrovia",icone:"🚂",preco:200},
  {x:"terra",g:"cerrado",nome:"Bonito",preco:180},
  {x:"carta",b:"correio",nome:"Correio",icone:"✉️"},
  {x:"terra",g:"cerrado",nome:"Goiânia",preco:180},
  {x:"terra",g:"cerrado",nome:"Brasília",preco:200},
  {x:"folga",nome:"Dia de Folga",icone:"🏖️"},
  {x:"terra",g:"minas",nome:"Tiradentes",preco:220},
  {x:"carta",b:"surpresa",nome:"Surpresa",icone:"🎁"},
  {x:"terra",g:"minas",nome:"Ouro Preto",preco:220},
  {x:"terra",g:"minas",nome:"Belo Horizonte",preco:240},
  {x:"transp",nome:"Porto",icone:"🚢",preco:200},
  {x:"terra",g:"sul",nome:"Curitiba",preco:260},
  {x:"terra",g:"sul",nome:"Gramado",preco:260},
  {x:"serv",nome:"Fibra Óptica",icone:"📡",preco:150},
  {x:"terra",g:"sul",nome:"Florianópolis",preco:280},
  {x:"vaPreso",nome:"Vá para o Xadrez",icone:"👮"},
  {x:"terra",g:"sudeste",nome:"Paraty",preco:300},
  {x:"terra",g:"sudeste",nome:"Campos do Jordão",preco:300},
  {x:"carta",b:"correio",nome:"Correio",icone:"✉️"},
  {x:"terra",g:"sudeste",nome:"São Paulo",preco:320},
  {x:"transp",nome:"Aeroporto",icone:"✈️",preco:200},
  {x:"carta",b:"surpresa",nome:"Surpresa",icone:"🎁"},
  {x:"terra",g:"cartao",nome:"Noronha",preco:350},
  {x:"taxa",nome:"Taxa de Luxo",icone:"💎",valor:100},
  {x:"terra",g:"cartao",nome:"Rio de Janeiro",preco:400}
];
/* f: ganha | paga | cadaPaga | pagaCada | vai (casa) | anda (passos) | preso | livre | obras (por casa, por hotel) | transporte */
const CARTAS_MAGNATA={
  surpresa:[
    {txt:"Seu vídeo viralizou! Receba R$ 150 de patrocínio.",f:"ganha",v:150},
    {txt:"Promoção relâmpago: avance até a Partida.",f:"vai",v:0},
    {txt:"Passagem em cima da hora para o Rio de Janeiro. Vá até lá.",f:"vai",v:39},
    {txt:"Convite para um pão de queijo em Ouro Preto. Vá até lá.",f:"vai",v:23},
    {txt:"Carnaval em Salvador! Vá até lá.",f:"vai",v:14},
    {txt:"Esqueceu o carregador: volte 3 casas.",f:"anda",v:-3},
    {txt:"Pegue o próximo transporte. Se tiver dono, pague o dobro.",f:"transporte"},
    {txt:"Som alto depois das 22 h. Vá direto para o Xadrez.",f:"preso"},
    {txt:"Seu primo é advogado: guarde esta carta para sair do Xadrez.",f:"livre"},
    {txt:"Reforma geral: pague R$ 25 por casa e R$ 100 por hotel.",f:"obras",v:25,h:100},
    {txt:"Multa por estacionar na vaga errada: pague R$ 50.",f:"paga",v:50},
    {txt:"Vaquinha da pizza: pague R$ 25 para cada jogador.",f:"pagaCada",v:25},
    {txt:"Seu aluguel de temporada lotou: receba R$ 100.",f:"ganha",v:100},
    {txt:"Achou dinheiro no bolso do casaco: receba R$ 50.",f:"ganha",v:50}
  ],
  correio:[
    {txt:"Restituição do imposto de renda: receba R$ 200.",f:"ganha",v:200},
    {txt:"É seu aniversário! Cada jogador lhe dá R$ 20.",f:"cadaPaga",v:20},
    {txt:"Décimo terceiro caiu na conta: receba R$ 100.",f:"ganha",v:100},
    {txt:"Conta do dentista: pague R$ 100.",f:"paga",v:100},
    {txt:"Material escolar das crianças: pague R$ 50.",f:"paga",v:50},
    {txt:"Bilhete premiado da rifa: receba R$ 60.",f:"ganha",v:60},
    {txt:"IPVA atrasado: pague R$ 80.",f:"paga",v:80},
    {txt:"Cupom de viagem: avance até a Partida.",f:"vai",v:0},
    {txt:"Habeas corpus na caixa de correio: guarde para sair do Xadrez.",f:"livre"},
    {txt:"Pegaram você soltando rojão. Vá direto para o Xadrez.",f:"preso"},
    {txt:"Condomínio extra: pague R$ 40 por casa e R$ 115 por hotel.",f:"obras",v:40,h:115},
    {txt:"Vendeu o sofá antigo: receba R$ 45.",f:"ganha",v:45},
    {txt:"Herança de uma tia distante: receba R$ 100.",f:"ganha",v:100},
    {txt:"Segundo lugar no concurso de forró: receba R$ 25.",f:"ganha",v:25}
  ]
};
const FATOR_ALUGUEL=[1,5,15,36,48,60];   // terreno, 1 a 4 casas, hotel
const NIVEL_NOME=["terreno","1 casa","2 casas","3 casas","4 casas","hotel"];
const aluguelBase=c=>Math.round(c.preco*.08);
function aluguelNoNivel(c,nivel){const v=aluguelBase(c)*FATOR_ALUGUEL[nivel];return v<50?v:Math.round(v/10)*10}
const casasDoGrupo=g=>CASAS_MAGNATA.map((c,i)=>c.g===g?i:-1).filter(i=>i>=0);
const reais=v=>`R$ ${String(Math.abs(Math.round(v))).replace(/\B(?=(\d{3})+$)/g,".")}`;
