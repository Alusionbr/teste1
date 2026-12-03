// Conteúdo original das páginas de signos do Céu Natal.
// Edite aqui e rode: node scripts/gerar-signos.mjs
export const SIGNOS = [
  {
    slug: 'aries', nome: 'Áries', simbolo: '♈', datas: '21 de março a 19 de abril', curtas: '21/3 a 19/4',
    elemento: 'Fogo', modalidade: 'Cardinal', regente: 'Marte',
    descricao: 'Áries: datas, elemento, regente, traços, amor, trabalho e desafios do primeiro signo do zodíaco, e por que a Lua e o Ascendente mudam a leitura.',
    intro: 'Áries abre o zodíaco junto com o outono no hemisfério sul e a primavera no norte: é o signo do primeiro passo. Onde há uma porta fechada, a energia ariana quer saber o que existe do outro lado, de preferência agora.',
    tracos: 'Coragem, franqueza e uma vontade quase física de agir marcam o signo. Quem tem Sol em Áries costuma decidir rápido, falar o que pensa e se recuperar logo de uma queda. Existe também uma inocência bonita nisso: Áries entra nas coisas de peito aberto, sem calcular demais quem vai ganhar no final.',
    amor: 'No amor, Áries gosta de conquista, de clareza e de sentir que a relação está viva. Joguinhos e silêncios longos cansam. A paixão costuma vir com intensidade e com pressa, e o aprendizado é transformar o entusiasmo do começo em presença constante, mesmo quando a novidade passa.',
    trabalho: 'No trabalho, brilha onde há desafio, autonomia e algo a ser inaugurado: abrir um projeto, liderar uma virada, resolver uma emergência. Rotinas lentas e hierarquias que travam tudo podem gerar impaciência. Ter metas curtas e visíveis ajuda a manter o fogo aceso sem queimar a equipe.',
    sombra: 'A sombra ariana é a impulsividade: responder antes de ouvir, começar dez coisas e terminar duas, confundir firmeza com briga. O desafio é aprender que pausa não é fraqueza. Contar até dez, às vezes, é o gesto mais corajoso do dia.',
    solNaoBasta: 'Uma ariana com Lua em Câncer, por exemplo, pode ser ousada no trabalho e precisar de muito colo em casa. Já um Ascendente em Touro deixa a chegada mais calma do que o Sol sugere. É por isso que muita gente de Áries não se reconhece no horóscopo: a Lua e o Ascendente temperam esse fogo.'
  },
  {
    slug: 'touro', nome: 'Touro', simbolo: '♉', datas: '20 de abril a 20 de maio', curtas: '20/4 a 20/5',
    elemento: 'Terra', modalidade: 'Fixo', regente: 'Vênus',
    descricao: 'Touro: datas, elemento, regente, traços, amor, trabalho e desafios do signo de terra regido por Vênus, e o papel da Lua e do Ascendente.',
    intro: 'Touro é o signo que transforma ideia em chão. Depois do impulso de Áries, vem a vontade de ficar, cultivar e sentir o resultado com as mãos. Regido por Vênus, ele lembra que prazer e estabilidade também são necessidades reais.',
    tracos: 'Constância, paciência e um senso apurado do que é bom: comida, tecido, música, abraço. Quem tem Sol em Touro costuma ser confiável, leal e prático, com um ritmo próprio que não gosta de ser apressado. Quando decide algo, vai até o fim, e por isso pensa bastante antes de decidir.',
    amor: 'No amor, Touro valoriza segurança, toque e gestos concretos. Promessas bonitas importam menos do que estar presente na terça-feira comum. É um signo que constrói relação como quem cuida de um jardim: devagar, com rega diária. Precisa, em troca, de alguém que não mude de ideia a cada semana.',
    trabalho: 'No trabalho, rende bem em funções que pedem consistência, cuidado com recursos e resultado palpável: finanças, gastronomia, design, produção, qualquer área em que a qualidade apareça no detalhe. Prazos absurdos e mudanças de rota sem explicação drenam a energia taurina.',
    sombra: 'A sombra de Touro é a teimosia e o apego: ficar num lugar, numa relação ou numa opinião só porque mudar dá trabalho. O desafio é perceber quando a segurança virou prisão e lembrar que soltar algo também pode ser uma forma de cuidar de si.',
    solNaoBasta: 'Uma taurina com Lua em Gêmeos pode ter o coração mais inquieto do que a fama do signo sugere. Um Ascendente em Áries deixa a primeira impressão rápida e direta, bem longe do “devagar e sempre”. A Lua e o Ascendente mostram como essa terra firme se mistura com outros ritmos.'
  },
  {
    slug: 'gemeos', nome: 'Gêmeos', simbolo: '♊', datas: '21 de maio a 20 de junho', curtas: '21/5 a 20/6',
    elemento: 'Ar', modalidade: 'Mutável', regente: 'Mercúrio',
    descricao: 'Gêmeos: datas, elemento, regente, traços, amor, trabalho e desafios do signo de ar regido por Mercúrio, além do que a Lua e o Ascendente revelam.',
    intro: 'Gêmeos é o signo da curiosidade. Regido por Mercúrio, o mensageiro, ele quer saber como as coisas funcionam, conversar sobre elas e conectar uma ideia à outra. Onde há uma pergunta, há um geminiano por perto.',
    tracos: 'Agilidade mental, humor e facilidade com palavras costumam aparecer em quem tem Sol em Gêmeos. É um signo versátil, que aprende rápido e se adapta a pessoas muito diferentes. A tal “duplicidade” é, na verdade, a capacidade de ver mais de um lado da mesma história.',
    amor: 'No amor, conversa é preliminar, meio e fim. Gêmeos se encanta por quem faz pensar, rir e descobrir coisas novas. Rotina silenciosa demais apaga a chama. O aprendizado está em mostrar profundidade sem perder a leveza, e em deixar claro o que sente, não só o que pensa.',
    trabalho: 'No trabalho, combina com comunicação, ensino, escrita, vendas, redes, tudo o que envolve troca de informação e variedade de tarefas. Funções repetitivas e isoladas costumam entediar. Ter mais de um projeto ao mesmo tempo pode até ajudar, desde que haja uma lista para não se perder.',
    sombra: 'A sombra geminiana é a dispersão: muitas abas abertas, pouca coisa concluída, e a tentação de fugir de um sentimento difícil falando de outro assunto. O desafio é escolher onde aprofundar e sustentar a escolha mesmo quando surge uma novidade brilhante.',
    solNaoBasta: 'Um Sol em Gêmeos com Lua em Escorpião vive uma mistura curiosa: fala com leveza, sente com intensidade. Já o Ascendente em Capricórnio deixa a primeira impressão séria e reservada. Sem olhar a Lua e o Ascendente, fica difícil entender por que tantos geminianos não são “tagarelas” do jeito que o horóscopo promete.'
  },
  {
    slug: 'cancer', nome: 'Câncer', simbolo: '♋', datas: '21 de junho a 22 de julho', curtas: '21/6 a 22/7',
    elemento: 'Água', modalidade: 'Cardinal', regente: 'Lua',
    descricao: 'Câncer: datas, elemento, regente, traços, amor, trabalho e desafios do signo regido pela Lua, e como Lua e Ascendente completam a leitura.',
    intro: 'Câncer é o único signo regido pela Lua, e isso diz muito: é o signo das marés emocionais, da memória e do cuidado. Seu símbolo, o caranguejo, carrega a casa nas costas e protege por dentro uma parte muito macia.',
    tracos: 'Sensibilidade, intuição e um instinto forte de proteção marcam o Sol em Câncer. É alguém que lembra de datas, de histórias de família e do jeito como você gosta do café. Por ser cardinal, também tem iniciativa: quando se trata de defender quem ama, age sem hesitar.',
    amor: 'No amor, Câncer procura lar: um lugar emocional onde possa ser quem é sem armadura. Demonstra afeto cuidando, cozinhando, perguntando se você chegou bem. Precisa sentir reciprocidade e segurança antes de se abrir por completo, e se magoa quando o cuidado não é percebido.',
    trabalho: 'No trabalho, se destaca em ambientes onde pessoas importam: saúde, educação, acolhimento, gestão de equipes, negócios de família, gastronomia. Costuma criar vínculos fortes com colegas. Ambientes frios ou competitivos demais cobram um preço emocional alto.',
    sombra: 'A sombra canceriana é se fechar na concha: guardar mágoa, esperar que o outro adivinhe, cuidar demais e depois cobrar em silêncio. O desafio é falar das próprias necessidades com a mesma delicadeza com que cuida das necessidades dos outros.',
    solNaoBasta: 'Uma canceriana com Lua em Aquário pode parecer surpreendentemente independente e racional quando o assunto é sentimento. Com Ascendente em Leão, chega sorridente e expansiva, escondendo bem a timidez. A Lua e o Ascendente explicam por que nem todo canceriano chora no comercial de margarina.'
  },
  {
    slug: 'leao', nome: 'Leão', simbolo: '♌', datas: '23 de julho a 22 de agosto', curtas: '23/7 a 22/8',
    elemento: 'Fogo', modalidade: 'Fixo', regente: 'Sol',
    descricao: 'Leão: datas, elemento, regente, traços, amor, trabalho e desafios do signo regido pelo Sol, e por que Lua e Ascendente mudam tudo.',
    intro: 'Leão é regido pelo próprio Sol, o centro do sistema, e por isso fala de brilho, criatividade e coração. Não é só vaidade: é a coragem de se mostrar, de criar algo com a própria assinatura e de aquecer quem está por perto.',
    tracos: 'Generosidade, calor humano e presença costumam acompanhar o Sol em Leão. É um signo leal, que defende os seus e gosta de celebrar a vida. Tem orgulho do que faz e põe paixão nas coisas. Por ser fixo, quando abraça uma causa, segura firme.',
    amor: 'No amor, Leão gosta de ser admirado e de admirar. Gestos grandes, declarações e atenção verdadeira fazem diferença. É um parceiro dedicado e caloroso, que transforma datas comuns em ocasiões especiais. Indiferença machuca mais do que qualquer briga.',
    trabalho: 'No trabalho, ganha vida quando pode criar, liderar ou estar diante de pessoas: artes, comunicação, eventos, ensino, empreendedorismo. Precisa de reconhecimento para render bem, e não há nada de errado nisso. Funções invisíveis por muito tempo costumam apagar a chama.',
    sombra: 'A sombra leonina é depender demais do aplauso: sofrer quando ninguém percebe o esforço, ou ocupar todo o espaço sem notar. O desafio é encontrar um brilho que não dependa da plateia e dividir o palco com generosidade.',
    solNaoBasta: 'Uma leonina com Lua em Virgem pode ser bem mais autocrítica e discreta do que o signo sugere. Com Ascendente em Peixes, a primeira impressão é suave, quase tímida. É a Lua e o Ascendente que mostram como esse sol se expressa no dia a dia.'
  },
  {
    slug: 'virgem', nome: 'Virgem', simbolo: '♍', datas: '23 de agosto a 22 de setembro', curtas: '23/8 a 22/9',
    elemento: 'Terra', modalidade: 'Mutável', regente: 'Mercúrio',
    descricao: 'Virgem: datas, elemento, regente, traços, amor, trabalho e desafios do signo de terra regido por Mercúrio, e o que a Lua e o Ascendente acrescentam.',
    intro: 'Virgem é o signo do aperfeiçoamento. Também regido por Mercúrio, usa a mente para organizar, analisar e tornar a vida mais funcional. Seu símbolo, ligado à colheita, lembra que separar o que serve do que não serve é uma forma de cuidado.',
    tracos: 'Atenção aos detalhes, senso prático e vontade de ser útil marcam o Sol em Virgem. É alguém que percebe o erro de digitação, o barulho estranho no carro e o colega que não está bem. Tem humor afiado e uma gentileza discreta, que aparece mais em ações do que em palavras.',
    amor: 'No amor, Virgem demonstra afeto resolvendo: lembra do remédio, organiza a viagem, ajuda na mudança. Leva tempo para se entregar e observa muito antes. Precisa de alguém que valorize esse cuidado silencioso e que tenha paciência com a sua timidez nos começos.',
    trabalho: 'No trabalho, é a pessoa que faz as coisas funcionarem: saúde, pesquisa, revisão, análise, planejamento, artesanato, qualquer área em que o método faça diferença. Ambientes caóticos estressam, mas também são onde mais brilha, colocando ordem onde ninguém conseguia.',
    sombra: 'A sombra virginiana é o perfeccionismo: a crítica que vira autocobrança, a ansiedade por não controlar tudo, a dificuldade de descansar enquanto há algo fora do lugar. O desafio é aceitar o “bom o bastante” e tratar a si mesma com a mesma compreensão que oferece aos outros.',
    solNaoBasta: 'Uma virginiana com Lua em Sagitário pode ter um lado aventureiro e bagunceiro que surpreende quem só conhece o signo solar. Com Ascendente em Libra, chega leve, simpática e diplomática. A Lua e o Ascendente revelam onde esse método convive com outras vontades.'
  },
  {
    slug: 'libra', nome: 'Libra', simbolo: '♎', datas: '23 de setembro a 22 de outubro', curtas: '23/9 a 22/10',
    elemento: 'Ar', modalidade: 'Cardinal', regente: 'Vênus',
    descricao: 'Libra: datas, elemento, regente, traços, amor, trabalho e desafios do signo de ar regido por Vênus, e como Lua e Ascendente completam o retrato.',
    intro: 'Libra é o signo da balança, o único símbolo do zodíaco que não é um ser vivo: é um instrumento de medida. Regido por Vênus, procura equilíbrio, beleza e justiça nas relações, e entende o mundo a partir do encontro com o outro.',
    tracos: 'Diplomacia, elegância e um talento natural para ver os dois lados marcam o Sol em Libra. É alguém agradável de conviver, que suaviza conflitos e valoriza gentileza. Por ser cardinal, também toma iniciativa, sobretudo para aproximar pessoas e propor acordos.',
    amor: 'No amor, Libra floresce em parceria. Gosta de romance, de conversas a dois e de uma relação em que as decisões sejam divididas. Tende a ceder para manter a paz, e o aprendizado é lembrar que harmonia de verdade inclui as suas vontades também, ditas com clareza.',
    trabalho: 'No trabalho, se destaca em mediação, atendimento, direito, design, moda, relações públicas e funções que exigem senso estético ou habilidade de negociar. Trabalha melhor em dupla ou em equipe do que isolada, e em ambientes onde existe respeito e cordialidade.',
    sombra: 'A sombra libriana é a indecisão e o medo de desagradar: adiar escolhas, dizer sim querendo dizer não, depender da opinião alheia para se sentir bem. O desafio é sustentar uma posição mesmo quando ela desequilibra a balança por um tempo.',
    solNaoBasta: 'Uma libriana com Lua em Áries pode ser bem mais direta e impaciente do que a fama de diplomata sugere. Com Ascendente em Escorpião, a primeira impressão é intensa e misteriosa. A Lua e o Ascendente mostram onde a balança pende no dia a dia.'
  },
  {
    slug: 'escorpiao', nome: 'Escorpião', simbolo: '♏', datas: '23 de outubro a 21 de novembro', curtas: '23/10 a 21/11',
    elemento: 'Água', modalidade: 'Fixo', regente: 'Plutão (moderno) e Marte (tradicional)',
    descricao: 'Escorpião: datas, elemento, regentes, traços, amor, trabalho e desafios do signo de água mais intenso do zodíaco, e o papel da Lua e do Ascendente.',
    intro: 'Escorpião é o signo das profundezas. Água fixa, parada e funda, ele não se contenta com a superfície das coisas: quer entender motivos, segredos e transformações. É o signo da morte simbólica e do renascimento, do que termina para que outra coisa comece.',
    tracos: 'Intensidade, magnetismo e uma percepção aguçada marcam o Sol em Escorpião. É alguém que sente muito e mostra pouco, que percebe quando algo não está sendo dito. Tem lealdade profunda e uma força impressionante para atravessar crises e se reconstruir.',
    amor: 'No amor, é tudo ou nada. Escorpião busca entrega, verdade e intimidade de verdade, emocional e física. Demora a confiar, mas quando confia, é inteiro. Traição e meias-palavras ferem fundo. O aprendizado é confiar sem precisar controlar.',
    trabalho: 'No trabalho, vai bem onde é preciso investigar, transformar ou lidar com o que os outros evitam: psicologia, pesquisa, saúde, finanças, crises, estratégia. Tem foco e resistência fora do comum. Precisa de autonomia e de um propósito que valha a intensidade.',
    sombra: 'A sombra escorpiana é o controle e o ressentimento: testar o outro, guardar mágoa por anos, desconfiar antes de dar uma chance. O desafio é transformar essa força em cura, e descobrir que mostrar vulnerabilidade também é uma forma de poder.',
    solNaoBasta: 'Uma escorpiana com Lua em Libra pode ser mais conciliadora e sociável do que o mito do signo sugere. Com Ascendente em Sagitário, chega leve, risonha e aberta. A Lua e o Ascendente revelam como essa profundidade aparece, ou se esconde, no dia a dia.'
  },
  {
    slug: 'sagitario', nome: 'Sagitário', simbolo: '♐', datas: '22 de novembro a 21 de dezembro', curtas: '22/11 a 21/12',
    elemento: 'Fogo', modalidade: 'Mutável', regente: 'Júpiter',
    descricao: 'Sagitário: datas, elemento, regente, traços, amor, trabalho e desafios do signo de fogo regido por Júpiter, e por que Lua e Ascendente importam.',
    intro: 'Sagitário é o arqueiro que mira longe. Regido por Júpiter, o maior planeta, é o signo da expansão: viagens, estudos, crenças, perguntas sobre o sentido da vida. Onde há horizonte, há vontade de ir ver o que existe depois dele.',
    tracos: 'Otimismo, franqueza e senso de humor costumam acompanhar o Sol em Sagitário. É alguém que inspira, que acredita que as coisas podem dar certo e que aprende com tudo. Valoriza liberdade e honestidade, às vezes até demais, falando verdades sem filtro.',
    amor: 'No amor, Sagitário quer um parceiro de aventura: alguém para rir, viajar, discutir filosofia às duas da manhã. Precisa de espaço e se afasta quando se sente preso. O aprendizado é descobrir que compromisso também pode ser uma grande viagem, feita a dois.',
    trabalho: 'No trabalho, rende onde há aprendizado e movimento: ensino, turismo, comunicação, comércio exterior, direito, áreas ligadas a cultura ou espiritualidade. Microgestão e rotina rígida sufocam. Precisa enxergar o propósito maior do que está fazendo.',
    sombra: 'A sombra sagitariana é prometer mais do que consegue cumprir, fugir quando a coisa fica séria e achar que sempre tem razão. O desafio é dar atenção aos detalhes e às pessoas que ficam, não só às grandes ideias e aos próximos destinos.',
    solNaoBasta: 'Uma sagitariana com Lua em Touro pode amar viajar, mas precisa voltar para o mesmo cantinho e a mesma rotina. Com Ascendente em Câncer, chega mais reservada e cuidadosa. A Lua e o Ascendente mostram quanto desse fogo vira aventura de verdade.'
  },
  {
    slug: 'capricornio', nome: 'Capricórnio', simbolo: '♑', datas: '22 de dezembro a 19 de janeiro', curtas: '22/12 a 19/1',
    elemento: 'Terra', modalidade: 'Cardinal', regente: 'Saturno',
    descricao: 'Capricórnio: datas, elemento, regente, traços, amor, trabalho e desafios do signo de terra regido por Saturno, e o que Lua e Ascendente revelam.',
    intro: 'Capricórnio é a cabra que sobe a montanha passo a passo. Regido por Saturno, o planeta do tempo e da estrutura, é o signo da responsabilidade, da construção de longo prazo e das conquistas que resistem às estações.',
    tracos: 'Disciplina, maturidade e senso de dever marcam o Sol em Capricórnio. É alguém confiável, que assume compromissos e entrega o que promete. Por trás da seriedade, costuma haver um humor seco e muito engraçado, e uma ternura que só aparece para quem conquista confiança.',
    amor: 'No amor, Capricórnio vai devagar e com seriedade. Demonstra afeto com constância, planejamento e presença nos momentos difíceis. Não é de grandes declarações, mas de grandes gestos práticos. O aprendizado é se permitir leveza, prazer e um pouco de vulnerabilidade.',
    trabalho: 'No trabalho, é a pessoa que constrói carreira com consistência: gestão, administração, engenharia, direito, finanças, empreendedorismo de longo prazo. Respeita hierarquias e processos, mas sonha em estar no topo. Reconhecimento pelo mérito é o que mais motiva.',
    sombra: 'A sombra capricorniana é a rigidez e a autocobrança: medir o próprio valor só pelo que produz, adiar a alegria para “quando tudo estiver resolvido”, endurecer para não sofrer. O desafio é lembrar que descanso também faz parte da escalada.',
    solNaoBasta: 'Uma capricorniana com Lua em Leão pode ter um lado dramático, criativo e carinhoso que pouca gente vê de cara. Com Ascendente em Gêmeos, chega falante e curiosa. A Lua e o Ascendente explicam por que nem toda capricorniana parece séria no primeiro encontro.'
  },
  {
    slug: 'aquario', nome: 'Aquário', simbolo: '♒', datas: '20 de janeiro a 18 de fevereiro', curtas: '20/1 a 18/2',
    elemento: 'Ar', modalidade: 'Fixo', regente: 'Urano (moderno) e Saturno (tradicional)',
    descricao: 'Aquário: datas, elemento, regentes, traços, amor, trabalho e desafios do signo de ar mais original do zodíaco, e por que Lua e Ascendente contam.',
    intro: 'Aquário é o aguadeiro que derrama conhecimento para todos. Signo de ar, ligado ao coletivo e ao futuro, fala de amizade, liberdade, ideias novas e da vontade de fazer o mundo funcionar de um jeito mais justo.',
    tracos: 'Originalidade, independência e espírito humanitário costumam marcar o Sol em Aquário. É alguém que pensa diferente, questiona regras sem sentido e trata todos de igual para igual. Por ser fixo, tem convicções firmes, mesmo quando parecem excêntricas para os outros.',
    amor: 'No amor, Aquário precisa primeiro de amizade. Valoriza parceria entre iguais, conversas estimulantes e espaço para cada um ser quem é. Pode parecer distante quando, na verdade, está só processando o que sente. O aprendizado é deixar a emoção aparecer sem racionalizar tudo.',
    trabalho: 'No trabalho, se destaca em tecnologia, ciência, inovação, causas sociais, coletivos e projetos que olham para o futuro. Trabalha bem em rede e com liberdade de criar. Burocracia sem propósito e chefes autoritários são o pior cenário.',
    sombra: 'A sombra aquariana é o distanciamento: entender o sofrimento do mundo e não perceber o de quem está ao lado, ou se apegar à própria rebeldia a ponto de não ouvir ninguém. O desafio é unir ideal e afeto, o coletivo e o íntimo.',
    solNaoBasta: 'Uma aquariana com Lua em Peixes pode ser muito mais sentimental do que o signo solar deixa transparecer. Com Ascendente em Touro, a chegada é calma, prática e nada excêntrica. A Lua e o Ascendente mostram onde essa originalidade encontra o chão.'
  },
  {
    slug: 'peixes', nome: 'Peixes', simbolo: '♓', datas: '19 de fevereiro a 20 de março', curtas: '19/2 a 20/3',
    elemento: 'Água', modalidade: 'Mutável', regente: 'Netuno (moderno) e Júpiter (tradicional)',
    descricao: 'Peixes: datas, elemento, regentes, traços, amor, trabalho e desafios do último signo do zodíaco, e como a Lua e o Ascendente completam a leitura.',
    intro: 'Peixes fecha o ciclo do zodíaco e carrega um pouco de todos os signos anteriores. Água mutável, sem margens fixas, é o signo da imaginação, da empatia e da sensação de que tudo está ligado. Seus dois peixes nadam em direções opostas: um para o sonho, outro para a realidade.',
    tracos: 'Sensibilidade, compaixão e criatividade marcam o Sol em Peixes. É alguém que percebe o clima de um ambiente ao entrar, que se emociona com arte e que acolhe sem julgar. Tem intuição forte e um mundo interior rico, que às vezes é mais confortável do que o mundo lá fora.',
    amor: 'No amor, Peixes é romântico, devotado e capaz de enxergar o melhor do outro. Gosta de conexão profunda, quase espiritual. O cuidado é não idealizar a ponto de ignorar sinais claros, e lembrar que amar alguém não significa carregar todas as dores dessa pessoa.',
    trabalho: 'No trabalho, floresce em artes, música, cuidado, saúde, terapias, espiritualidade e qualquer função que peça escuta e imaginação. Ambientes muito competitivos ou frios desgastam. Ter alguma estrutura, como prazos e listas, ajuda a transformar inspiração em resultado.',
    sombra: 'A sombra pisciana é a fuga: evitar conflitos até que virem problema, absorver a emoção de todo mundo, sonhar acordada em vez de agir. O desafio é criar limites amorosos e cuidar da própria energia como cuida da dos outros.',
    solNaoBasta: 'Uma pisciana com Lua em Capricórnio pode ser muito mais prática, organizada e contida do que a fama do signo sugere. Com Ascendente em Áries, a chegada é direta e corajosa. A Lua e o Ascendente revelam como esse mar profundo encontra a margem.'
  }
];
