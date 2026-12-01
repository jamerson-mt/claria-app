export type ReadingOptionId = 'A' | 'B' | 'C' | 'D';

export interface ReadingOption {
  id: ReadingOptionId;
  text: string;
}

export interface ReadingGlossaryItem {
  term: string;
  def: string;
}

export interface ReadingQuestion {
  id: number;
  title: string;
  instruction: string;
  sentences: readonly string[];
  simplifiedSentences: readonly string[];
  prompt: string;
  options: readonly ReadingOption[];
  correctId: ReadingOptionId;
  feedbackCorrect: {
    title: string;
    explanation: string;
    evidence: string;
  };
  feedbackIncorrect: {
    title: string;
    explanation: string;
  };
  help: {
    explain: string;
    hints: readonly string[];
    glossary: readonly ReadingGlossaryItem[];
    example: string;
  };
  pedagogical: {
    bncc: string;
    complexity: string;
    genre: string;
  };
}

/**
 * Banco de 5 questões cotidianas de Leitura e Compreensão para a EJA,
 * com texto original, versão simplificada, glossário, dicas progressivas e evidência textual.
 */
export const READING_QUESTIONS: readonly ReadingQuestion[] = [
  {
    id: 1,
    title: 'Questão 1 — Leitura de aviso comunitário',
    instruction: 'Leia o comunicado da associação de moradores e responda à pergunta.',
    sentences: [
      'Atenção, moradores do bairro Jardim Esperança.',
      'Neste sábado, das 8h às 13h, haverá campanha gratuita de vacinação e aferição de pressão na escola municipal.',
      'Para ser atendido, basta levar um documento com foto e o cartão do SUS.',
    ],
    simplifiedSentences: [
      'Aviso para os moradores do bairro Jardim Esperança.',
      'Neste sábado, das 8h às 13h, terá vacinação gratuita e medição de pressão na escola municipal.',
      'Leve um documento com foto e o cartão do SUS.',
    ],
    prompt: 'O que o morador precisa levar para participar da campanha no sábado?',
    options: [
      { id: 'A', text: 'Comprovante de residência e título de eleitor.' },
      { id: 'B', text: 'Documento com foto e cartão do SUS.' },
      { id: 'C', text: 'Carteira de trabalho e certidão de nascimento.' },
      { id: 'D', text: 'Apenas o cartão de vacinação antigo.' },
    ],
    correctId: 'B',
    feedbackCorrect: {
      title: 'Excelente leitura! Você identificou as informações solicitadas.',
      explanation:
        'O comunicado informa diretamente quais documentos são necessários para o atendimento na escola municipal.',
      evidence: '“Para ser atendido, basta levar um documento com foto e o cartão do SUS.”',
    },
    feedbackIncorrect: {
      title: 'Vamos revisar o final do comunicado juntos.',
      explanation:
        'Observe a última frase do aviso: ela indica exatamente os dois documentos pedidos para o atendimento.',
    },
    help: {
      explain:
        'A pergunta quer saber quais documentos a pessoa precisa ter em mãos no sábado para receber atendimento.',
      hints: [
        'Nível 1: Leia novamente a última frase do comunicado.',
        'Nível 2: Procure a frase que começa com “Para ser atendido, basta levar...”.',
      ],
      glossary: [
        {
          term: 'Aferição de pressão',
          def: 'Medição da pressão arterial para verificar como está a saúde do coração.',
        },
        {
          term: 'Cartão do SUS',
          def: 'Cartão de identificação usado nos postos de saúde e hospitais públicos.',
        },
      ],
      example:
        'Exemplo parecido: Se um aviso diz “Traga caneta azul e documento”, os itens necessários são a caneta e o documento.',
    },
    pedagogical: {
      bncc: 'EF15LP03 — Localizar informações explícitas em textos.',
      complexity: 'Baixa (Texto curto de circulação social)',
      genre: 'Comunicado / Aviso Comunitário',
    },
  },
  {
    id: 2,
    title: 'Questão 2 — Interpretação de texto',
    instruction: 'Leia o texto abaixo e responda à questão.',
    sentences: [
      'Maria saiu de casa mais cedo naquela manhã porque precisava chegar ao posto de saúde antes do início do atendimento.',
      'Ela também precisava passar no mercado para comprar alimentos para sua família.',
    ],
    simplifiedSentences: [
      'Maria saiu de casa mais cedo de manhã.',
      'Ela queria chegar ao posto de saúde antes de abrir o atendimento.',
      'Ela também precisava ir ao mercado comprar comida para sua família.',
    ],
    prompt: 'Por que Maria saiu de casa mais cedo?',
    options: [
      { id: 'A', text: 'Porque precisava chegar ao posto de saúde e passar no mercado.' },
      { id: 'B', text: 'Porque queria visitar uma amiga.' },
      { id: 'C', text: 'Porque estava indo viajar.' },
      { id: 'D', text: 'Porque não queria trabalhar naquele dia.' },
    ],
    correctId: 'A',
    feedbackCorrect: {
      title: 'Muito bem! Você identificou corretamente os motivos apresentados no texto.',
      explanation:
        'O texto mostra que Maria tinha dois compromissos importantes logo pela manhã: o posto de saúde e o mercado.',
      evidence:
        '“Maria saiu de casa mais cedo naquela manhã porque precisava chegar ao posto de saúde antes do início do atendimento. Ela também precisava passar no mercado para comprar alimentos para sua família.”',
    },
    feedbackIncorrect: {
      title: 'Vamos analisar novamente o texto.',
      explanation:
        'Observe o trecho que explica o motivo da saída de Maria logo na primeira frase e o compromisso seguinte na segunda frase.',
    },
    help: {
      explain: 'A pergunta quer saber o motivo (a razão) de Maria ter saído mais cedo de casa.',
      hints: [
        'Nível 1: Procure no texto a palavra “porque” — ela costuma apresentar a explicação.',
        'Nível 2: Veja os dois lugares onde Maria precisava ir naquela manhã: o posto de saúde e outro local.',
      ],
      glossary: [
        {
          term: 'Início do atendimento',
          def: 'O horário em que o posto de saúde começa a receber os pacientes.',
        },
      ],
      example:
        'Exemplo parecido: “Carlos acordou cedo porque tinha entrevista de emprego.” O motivo de acordar cedo foi a entrevista.',
    },
    pedagogical: {
      bncc: 'EF35LP03 — Identificar a ideia central e relações de causa e consequência.',
      complexity: 'Baixa (Relação explícita de causa)',
      genre: 'Narrativa cotidiana',
    },
  },
  {
    id: 3,
    title: 'Questão 3 — Segurança no trabalho',
    instruction: 'Leia as instruções de segurança do ambiente de trabalho e responda.',
    sentences: [
      'Antes de ligar a máquina de corte na oficina, o operador deve verificar se a área ao redor está limpa e livre de objetos soltos.',
      'Em seguida, é obrigatório colocar os óculos de proteção e as luvas térmicas fornecidas pela empresa.',
      'Caso perceba qualquer ruído diferente ou falha no botão de emergência, o trabalhador deve desligar o equipamento imediatamente e avisar o supervisor técnico.',
    ],
    simplifiedSentences: [
      'Antes de ligar a máquina, veja se o espaço ao redor está limpo e sem objetos soltos.',
      'Depois, coloque os óculos de proteção e as luvas térmicas.',
      'Se ouvir barulho estranho ou notar defeito no botão de emergência, desligue a máquina na hora e avise o supervisor.',
    ],
    prompt:
      'De acordo com o texto, o que o trabalhador deve fazer se notar um ruído diferente na máquina?',
    options: [
      { id: 'A', text: 'Continuar o serviço até o fim do turno para não atrasar a produção.' },
      { id: 'B', text: 'Abrir a máquina sozinho para tentar consertar o motor.' },
      { id: 'C', text: 'Desligar o equipamento imediatamente e avisar o supervisor técnico.' },
      { id: 'D', text: 'Retirar as luvas térmicas e aumentar a velocidade do corte.' },
    ],
    correctId: 'C',
    feedbackCorrect: {
      title: 'Resposta correta! Você localizou o procedimento de segurança.',
      explanation:
        'A terceira parte do texto orienta a interromper o uso da máquina e comunicar o responsável técnico diante de qualquer sinal de falha.',
      evidence:
        '“Caso perceba qualquer ruído diferente ou falha no botão de emergência, o trabalhador deve desligar o equipamento imediatamente e avisar o supervisor técnico.”',
    },
    feedbackIncorrect: {
      title: 'Você está no caminho. Vamos observar a parte final do texto.',
      explanation:
        'Releia a última frase, que explica qual atitude tomar quando algo diferente acontece com o equipamento.',
    },
    help: {
      explain:
        'A pergunta pede a ação correta quando o trabalhador ouve um barulho estranho na máquina.',
      hints: [
        'Nível 1: Experimente ativar “Dividir” para ler cada etapa separadamente.',
        'Nível 2: A resposta está na terceira frase do texto, logo após falar sobre “ruído diferente”.',
      ],
      glossary: [
        {
          term: 'Operador',
          def: 'Pessoa responsável por manusear e controlar a máquina.',
        },
        {
          term: 'Luvas térmicas',
          def: 'Luvas especiais que protegem as mãos contra calor ou atrito.',
        },
      ],
      example:
        'Exemplo parecido: “Se o alarme tocar, saia pela porta indicada.” A ação diante do sinal é sair pela porta.',
    },
    pedagogical: {
      bncc: 'EF69LP03 — Compreender textos instrucionais e procedimentos de segurança.',
      complexity: 'Média (Texto instrucional em 3 etapas)',
      genre: 'Manual / Instrução Profissional',
    },
  },
  {
    id: 4,
    title: 'Questão 4 — Transporte público',
    instruction: 'Leia o aviso fixado no terminal de ônibus e responda.',
    sentences: [
      'A linha 402 — Terminal Central / Vila Nova terá alteração de itinerário a partir de segunda-feira devido às obras na Avenida Brasil.',
      'Durante esse período, os ônibus seguirão pela Rua das Acácias, mantendo os mesmos horários de saída.',
    ],
    simplifiedSentences: [
      'A partir de segunda-feira, o ônibus 402 (Terminal Central / Vila Nova) vai mudar de caminho por causa de obras na Avenida Brasil.',
      'Os ônibus vão passar pela Rua das Acácias, mas os horários de saída continuam iguais.',
    ],
    prompt: 'O que vai mudar na linha 402 a partir de segunda-feira?',
    options: [
      { id: 'A', text: 'O valor da passagem será reduzido pela metade.' },
      { id: 'B', text: 'O caminho por onde o ônibus passa, devido às obras.' },
      { id: 'C', text: 'Os horários de saída serão cancelados no período da manhã.' },
      { id: 'D', text: 'A linha deixará de atender o bairro Vila Nova.' },
    ],
    correctId: 'B',
    feedbackCorrect: {
      title: 'Correto! Você compreendeu o sentido do aviso de transporte.',
      explanation:
        'O aviso esclarece que apenas o trajeto (itinerário) foi desviado para a Rua das Acácias, sem alterar os horários.',
      evidence:
        '“A linha 402 — Terminal Central / Vila Nova terá alteração de itinerário a partir de segunda-feira devido às obras na Avenida Brasil.”',
    },
    feedbackIncorrect: {
      title: 'Vamos observar com calma o que o aviso diz sobre os horários e o caminho.',
      explanation:
        'Note que o texto diz que os horários serão mantidos, mas o trajeto (itinerário) passará por outra rua.',
    },
    help: {
      explain: 'A pergunta quer saber qual mudança acontecerá no funcionamento do ônibus 402.',
      hints: [
        'Nível 1: Observe o significado da palavra “itinerário” no glossário.',
        'Nível 2: Veja o que mudou por causa das obras na Avenida Brasil.',
      ],
      glossary: [
        {
          term: 'Itinerário',
          def: 'O caminho ou percurso que o ônibus faz pelas ruas da cidade.',
        },
        {
          term: 'Devido às obras',
          def: 'Por causa das reformas ou construções na rua.',
        },
      ],
      example: 'Exemplo parecido: “Alteração de rota” significa mudança no caminho percorrido.',
    },
    pedagogical: {
      bncc: 'EF35LP05 — Inferir o sentido de palavras ou expressões pelo contexto.',
      complexity: 'Média (Vocabulário formal do cotidiano urbano)',
      genre: 'Aviso de utilidade pública',
    },
  },
  {
    id: 5,
    title: 'Questão 5 — Direitos e educação',
    instruction: 'Leia o trecho informativo sobre educação de jovens e adultos e responda.',
    sentences: [
      'A Educação de Jovens e Adultos (EJA) é um direito garantido por lei a todas as pessoas que não puderam concluir os estudos na idade regular.',
      'As escolas públicas oferecem horários flexíveis, geralmente no período noturno, para que o estudante possa conciliar o trabalho, a família e a aprendizagem.',
    ],
    simplifiedSentences: [
      'A Educação de Jovens e Adultos (EJA) é um direito garantido por lei.',
      'Ela é feita para quem não terminou os estudos antes.',
      'As escolas públicas oferecem aulas à noite para ajudar quem trabalha e cuida da família.',
    ],
    prompt: 'Segundo o texto, por que as escolas oferecem horários flexíveis na EJA?',
    options: [
      {
        id: 'A',
        text: 'Para que o estudante possa conciliar o trabalho, a família e os estudos.',
      },
      { id: 'B', text: 'Porque as escolas ficam fechadas durante todo o dia.' },
      { id: 'C', text: 'Para substituir o ensino fundamental por cursos rápidos de férias.' },
      { id: 'D', text: 'Porque apenas trabalhadores da indústria podem se matricular.' },
    ],
    correctId: 'A',
    feedbackCorrect: {
      title: 'Parabéns! Você concluiu todas as questões desta atividade.',
      explanation:
        'O texto destaca a finalidade dos horários flexíveis: permitir que adultos e jovens trabalhadores continuem estudando.',
      evidence:
        '“As escolas públicas oferecem horários flexíveis, geralmente no período noturno, para que o estudante possa conciliar o trabalho, a família e a aprendizagem.”',
    },
    feedbackIncorrect: {
      title: 'Vamos reler a segunda frase do texto.',
      explanation:
        'Procure o trecho que explica para que servem os horários flexíveis oferecidos pelas escolas públicas.',
    },
    help: {
      explain:
        'A pergunta quer saber qual é o objetivo de oferecer aulas em horários flexíveis (como à noite).',
      hints: [
        'Nível 1: Leia a segunda frase e procure a expressão “para que o estudante possa...”.',
        'Nível 2: O texto menciona três áreas da vida do estudante que precisam caminhar juntas.',
      ],
      glossary: [
        {
          term: 'Conciliar',
          def: 'Organizar e equilibrar diferentes atividades ao mesmo tempo, como trabalhar e estudar.',
        },
        {
          term: 'Horários flexíveis',
          def: 'Horários adaptados à rotina das pessoas, como o turno da noite.',
        },
      ],
      example:
        'Exemplo parecido: “O posto abre aos sábados para que quem trabalha durante a semana possa se consultar.”',
    },
    pedagogical: {
      bncc: 'EF69LP03 / EJA — Compreender direitos sociais e finalidade de políticas públicas.',
      complexity: 'Média (Compreensão global e finalidade)',
      genre: 'Texto informativo / Cidadania',
    },
  },
];

/**
 * Banco de 5 questões graduadas de Leitura e Compreensão para o Ensino Fundamental I (6–10 anos)
 * e salas de apoio/inclusão (TDAH, TEA, Dislexia), mantendo linguagem clara e zero sobrecarga visual.
 */
export const FUNDAMENTAL_READING_QUESTIONS: readonly ReadingQuestion[] = [
  {
    id: 101,
    title: 'Recado da Biblioteca da Escola',
    instruction: 'Leia ou ouça o bilhete da biblioteca com calma e responda à pergunta.',
    sentences: [
      'A biblioteca da escola abre toda terça e quinta-feira depois do recreio.',
      'Cada aluno pode levar um livro emprestado para ler em casa durante sete dias.',
      'Quem devolver o livro no prazo ganha um selo azul no cartão de leitor.',
    ],
    simplifiedSentences: [
      'A biblioteca abre toda terça e quinta depois do recreio.',
      'Cada aluno pode levar um livro para casa por sete dias.',
      'Quem devolve no prazo ganha um selo azul no cartão.',
    ],
    prompt: 'Quantos dias o aluno pode ficar com o livro emprestado em casa?',
    options: [
      { id: 'A', text: 'Dois dias.' },
      { id: 'B', text: 'Sete dias.' },
      { id: 'C', text: 'Quinze dias.' },
      { id: 'D', text: 'Apenas durante o recreio.' },
    ],
    correctId: 'B',
    feedbackCorrect: {
      title: 'Muito bem! Você acertou!',
      explanation:
        'A segunda frase mostra que cada aluno pode ficar com o livro emprestado em casa durante sete dias.',
      evidence: '“pode levar um livro emprestado para ler em casa durante sete dias.”',
    },
    feedbackIncorrect: {
      title: 'Quase lá! Vamos ler a segunda frase juntos.',
      explanation:
        'Olhe na segunda frase do recado: ela diz exatamente quantos dias o livro pode ficar em casa.',
    },
    help: {
      explain:
        'A pergunta quer saber por quanto tempo o estudante pode ficar com o livro da biblioteca em casa.',
      hints: [
        'Dica 1: Leia a segunda frase do recado com atenção.',
        'Dica 2: Procure o número de dias que aparece depois da palavra “durante”.',
      ],
      glossary: [
        { term: 'Emprestado', def: 'Algo que você leva para usar e depois devolve.' },
        { term: 'Prazo', def: 'O tempo combinado para devolver o livro.' },
      ],
      example:
        'Exemplo parecido: “Você pode ficar com o jogo emprestado durante cinco dias.”',
    },
    pedagogical: {
      bncc: 'EF02LP12 — Localizar informações explícitas em bilhetes e avisos escolares.',
      complexity: 'Baixa (Informação direta)',
      genre: 'Bilhete escolar',
    },
  },
  {
    id: 102,
    title: 'A Horta da Turma do 2º Ano',
    instruction: 'Leia a história da horta da escola e descubra o que as crianças plantaram.',
    sentences: [
      'Na sexta-feira de manhã, a turma do segundo ano cuidou da horta no quintal da escola.',
      'Pedro regou os pés de alface, enquanto Sofia tirou as folhas secas do canteiro.',
      'No final da aula, a professora explicou que as plantas precisam de água e luz do sol para crescer.',
    ],
    simplifiedSentences: [
      'Na sexta de manhã, a turma cuidou da horta da escola.',
      'Pedro regou a alface e Sofia tirou as folhas secas.',
      'A professora explicou que as plantas precisam de água e sol.',
    ],
    prompt: 'O que Pedro fez para ajudar na horta da escola?',
    options: [
      { id: 'A', text: 'Tirou as folhas secas do canteiro.' },
      { id: 'B', text: 'Colheu tomates maduros.' },
      { id: 'C', text: 'Regou os pés de alface.' },
      { id: 'D', text: 'Limpou a sala de aula.' },
    ],
    correctId: 'C',
    feedbackCorrect: {
      title: 'Excelente leitura!',
      explanation:
        'O texto conta que Pedro regou os pés de alface, e Sofia tirou as folhas secas.',
      evidence: '“Pedro regou os pés de alface”',
    },
    feedbackIncorrect: {
      title: 'Vamos conferir quem fez cada tarefa!',
      explanation:
        'Leia a segunda frase: procure o nome de Pedro para ver o que ele fez na horta.',
    },
    help: {
      explain:
        'A pergunta quer saber qual foi a tarefa de Pedro (e não a de Sofia) na horta.',
      hints: [
        'Dica 1: Procure o nome “Pedro” na segunda frase do texto.',
        'Dica 2: A palavra logo depois de “Pedro” mostra a ação que ele realizou.',
      ],
      glossary: [
        { term: 'Regou', def: 'Jogou água nas plantas para elas não ficarem secas.' },
        { term: 'Canteiro', def: 'Espaço de terra preparado para plantar flores ou verduras.' },
      ],
      example:
        'Exemplo parecido: “Ana varreu o pátio e Lucas regou as flores.”',
    },
    pedagogical: {
      bncc: 'EF02LP26 — Identificar personagens e ações em narrativas curtas.',
      complexity: 'Baixa (Personagem e ação)',
      genre: 'Relato escolar',
    },
  },
  {
    id: 103,
    title: 'Cuidando do Cachorrinho Pipoca',
    instruction: 'Leia o pequeno texto sobre cuidados com animais e responda.',
    sentences: [
      'Pipoca é um cachorrinho alegre que gosta muito de correr no parque.',
      'Antes de passear, sua dona sempre coloca a coleira e leva uma garrafinha com água fresca.',
      'Em dias muito quentes, eles passeiam cedo para o chão não machucar as patinhas.',
    ],
    simplifiedSentences: [
      'Pipoca é um cachorrinho que adora correr no parque.',
      'Antes de sair, a dona coloca a coleira e leva água.',
      'Nos dias quentes, eles passeiam cedo para proteger as patinhas.',
    ],
    prompt: 'Por que eles passeiam cedo nos dias muito quentes?',
    options: [
      { id: 'A', text: 'Porque o parque fecha depois do almoço.' },
      { id: 'B', text: 'Para o chão quente não machucar as patinhas do Pipoca.' },
      { id: 'C', text: 'Porque Pipoca não gosta de beber água.' },
      { id: 'D', text: 'Para encontrar outros cachorros à noite.' },
    ],
    correctId: 'B',
    feedbackCorrect: {
      title: 'Parabéns! Você entendeu direitinho!',
      explanation:
        'Na última frase, o texto explica que passear cedo protege as patinhas do calor do chão.',
      evidence: '“para o chão não machucar as patinhas.”',
    },
    feedbackIncorrect: {
      title: 'Boa tentativa! Vamos olhar a última frase.',
      explanation:
        'A última frase conta o motivo de eles escolherem sair bem cedo quando faz muito calor.',
    },
    help: {
      explain:
        'A pergunta quer descobrir o motivo (a causa) de passearem cedo nos dias quentes.',
      hints: [
        'Dica 1: Vá direto para a terceira e última frase do texto.',
        'Dica 2: Veja o que o chão quente pode fazer com o cachorrinho.',
      ],
      glossary: [
        { term: 'Água fresca', def: 'Água limpa e fresquinha para matar a sede.' },
        { term: 'Coleira', def: 'Faixa usada para manter o cachorro seguro no passeio.' },
      ],
      example:
        'Exemplo parecido: “Usamos boné no sol forte para proteger a cabeça.”',
    },
    pedagogical: {
      bncc: 'EF03LP01 — Compreender relações simples de causa e consequência.',
      complexity: 'Média (Causa e finalidade)',
      genre: 'Narrativa cotidiana',
    },
  },
  {
    id: 104,
    title: 'Convite para a Feira de Ciências',
    instruction: 'Leia o convite da escola e encontre o horário do evento.',
    sentences: [
      'Convidamos todas as famílias para a nossa Feira de Ciências neste sábado.',
      'As apresentações dos alunos serão na quadra coberta, das 9h às 12h.',
      'Haverá experiências com água, sementes e reciclagem de papel.',
    ],
    simplifiedSentences: [
      'Convidamos as famílias para a Feira de Ciências no sábado.',
      'As apresentações serão na quadra, das 9h às 12h.',
      'Vai ter experiências com água, sementes e reciclagem.',
    ],
    prompt: 'Onde vão acontecer as apresentações da Feira de Ciências?',
    options: [
      { id: 'A', text: 'Na biblioteca da escola.' },
      { id: 'B', text: 'No pátio externo de areia.' },
      { id: 'C', text: 'Na quadra coberta.' },
      { id: 'D', text: 'Na sala de informática.' },
    ],
    correctId: 'C',
    feedbackCorrect: {
      title: 'Acertou em cheio!',
      explanation:
        'O convite avisa que as apresentações acontecem na quadra coberta, das 9h às 12h.',
      evidence: '“As apresentações dos alunos serão na quadra coberta”',
    },
    feedbackIncorrect: {
      title: 'Vamos procurar o lugar na segunda frase.',
      explanation:
        'A segunda frase informa exatamente o espaço da escola onde as apresentações vão ocorrer.',
    },
    help: {
      explain:
        'A pergunta quer saber o LOCAL das apresentações da Feira de Ciências.',
      hints: [
        'Dica 1: Leia a segunda frase do convite.',
        'Dica 2: O local aparece logo antes do horário “das 9h às 12h”.',
      ],
      glossary: [
        { term: 'Reciclagem', def: 'Transformar materiais usados em coisas novas para ajudar a natureza.' },
        { term: 'Quadra coberta', def: 'Espaço de esportes e eventos que tem telhado contra sol e chuva.' },
      ],
      example:
        'Exemplo parecido: “A festa junina será no pátio coberto, das 14h às 17h.”',
    },
    pedagogical: {
      bncc: 'EF02LP13 — Identificar local, data e horário em convites.',
      complexity: 'Baixa (Informação explícita)',
      genre: 'Convite escolar',
    },
  },
  {
    id: 105,
    title: 'Economizando Água Todos os Dias',
    instruction: 'Leia as dicas sobre cuidar da água e responda à pergunta final.',
    sentences: [
      'A água limpa é muito importante para todas as pessoas, plantas e animais.',
      'Enquanto escovamos os dentes, fechar a torneira evita desperdício de muitos litros de água.',
      'Pequenas atitudes em casa e na escola ajudam a cuidar do nosso planeta.',
    ],
    simplifiedSentences: [
      'A água limpa é importante para pessoas, plantas e animais.',
      'Fechar a torneira ao escovar os dentes economiza muita água.',
      'Pequenas ações em casa e na escola cuidam do planeta.',
    ],
    prompt: 'Qual atitude o texto recomenda enquanto escovamos os dentes?',
    options: [
      { id: 'A', text: 'Deixar a torneira aberta o tempo todo.' },
      { id: 'B', text: 'Fechar a torneira para evitar desperdício.' },
      { id: 'C', text: 'Escovar os dentes apenas uma vez por semana.' },
      { id: 'D', text: 'Usar água da piscina.' },
    ],
    correctId: 'B',
    feedbackCorrect: {
      title: 'Muito bem! Você leu com atenção!',
      explanation:
        'Fechar a torneira enquanto escovamos os dentes economiza muitos litros de água limpa.',
      evidence: '“fechar a torneira evita desperdício de muitos litros de água.”',
    },
    feedbackIncorrect: {
      title: 'Vamos reler a segunda frase com calma.',
      explanation:
        'A segunda frase mostra qual gesto simples ajuda a economizar água no banheiro.',
    },
    help: {
      explain:
        'A pergunta quer saber o que devemos fazer com a torneira enquanto escovamos os dentes.',
      hints: [
        'Dica 1: Leia a segunda frase do texto.',
        'Dica 2: Procure a ação que evita desperdiçar litros de água.',
      ],
      glossary: [
        { term: 'Desperdício', def: 'Gastar algo importante à toa, sem necessidade.' },
        { term: 'Atitudes', def: 'Ações e escolhas que fazemos no nosso dia a dia.' },
      ],
      example:
        'Exemplo parecido: “Apagar a luz ao sair do quarto evita desperdício de energia.”',
    },
    pedagogical: {
      bncc: 'EF03LP11 — Compreender ideias centrais em textos informativos curtos.',
      complexity: 'Média (Compreensão e cidadania)',
      genre: 'Texto informativo infantil',
    },
  },
];

export function getReadingQuestionsForAudience(
  audience: 'fundamental' | 'eja'
): readonly ReadingQuestion[] {
  return audience === 'fundamental' ? FUNDAMENTAL_READING_QUESTIONS : READING_QUESTIONS;
}
