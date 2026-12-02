// Pacotes pagos à parte pela membro. Enquanto a cobrança deles não existe no
// sistema, quem libera é a nutricionista, no Painel (tabela
// member_package_access). O plano completo vale pelos outros dois.

export type PackageKey =
  | 'help_nutri'
  | 'ebooks'
  | 'total'
  | 'respiracao'
  | 'playlist'
  | 'wellness'
  | 'leitura'
  | 'premium'
  | 'magazine'
  | 'receitas'
  | 'minha_lista'
  | 'meu_chef'
  | 'lista_inteligente'
  | 'exercicios'
  | 'series_filmes'
  | 'viagens'
  | 'carro'
  | 'financas'
  | 'rachei'
  | 'antes_de_tudo'
  | 'agua'
  | 'imc'
  | 'calculadora'
  | 'agenda'
  | 'relogio'
  | 'previsao'
  | 'diario'
  | 'jardim'
  | 'cidade'
  | 'cotacoes'
  | 'mom'
  | 'baby'
  | 'casamento'
  | 'tabelinha'
  | 'casa'
  | 'calc_alimentos'

export const PACKAGE_KEYS: PackageKey[] = [
  'help_nutri',
  'ebooks',
  'respiracao',
  'wellness',
  'leitura',
  'playlist',
  'magazine',
  'receitas',
  'minha_lista',
  'meu_chef',
  'lista_inteligente',
  'exercicios',
  'series_filmes',
  'viagens',
  'carro',
  'financas',
  'rachei',
  'antes_de_tudo',
  'agua',
  'imc',
  'calculadora',
  'agenda',
  'relogio',
  'previsao',
  'diario',
  'jardim',
  'cidade',
  'cotacoes',
  'mom',
  'baby',
  'casamento',
  'tabelinha',
  'casa',
  'calc_alimentos',
  'premium',
  'total',
]

export const PACKAGE_LABEL: Record<PackageKey, string> = {
  help_nutri: 'Help Nutri',
  ebooks: 'Loja',
  total: 'Plano completo',
  respiracao: 'Respiração',
  playlist: 'Playlist',
  wellness: 'Wellness',
  leitura: 'Dicas de Leitura',
  premium: 'Círcula Premium',
  magazine: 'Círcula Magazine',
  receitas: 'Receitas',
  minha_lista: 'Minha Lista',
  meu_chef: 'Meu Chef',
  lista_inteligente: 'Lista de compras inteligente',
  exercicios: 'Se exercite em casa',
  series_filmes: 'Dicas de Séries e Filmes',
  viagens: 'Dicas de Viagem',
  carro: 'Carro em Dia',
  financas: 'Finanças',
  rachei: 'Rachei $',
  antes_de_tudo: 'Antes de Tudo',
  agua: 'Água',
  imc: 'IMC',
  calculadora: 'Calculadora',
  agenda: 'Agenda',
  relogio: 'Relógio do mundo',
  previsao: 'Previsão do tempo',
  diario: 'Diário da Gratidão',
  jardim: 'Meu Jardim',
  cidade: 'Na minha cidade',
  cotacoes: 'Cotações',
  mom: 'Mom',
  baby: 'Baby',
  casamento: 'Casamento',
  tabelinha: 'Tabelinha de Menstruação',
  casa: 'Minha Casa',
  calc_alimentos: 'Calculadora de Alimentos',
}

export const PACKAGE_HINT: Record<PackageKey, string> = {
  help_nutri: 'Pode enviar mensagem à nutri.',
  ebooks: 'Pode ler tudo o que é digital na Loja, sem pagar um a um.',
  total: 'Vale pelo Help Nutri e pela Loja.',
  respiracao: 'Pode usar as práticas de Respiração e Meditação.',
  playlist: 'Pode ouvir as playlists.',
  wellness: 'Pode ler as matérias do Wellness.',
  leitura: 'Pode ler as Dicas de Leitura.',
  premium: 'Vale por todos os conteúdos pagos.',
  magazine: 'Pode ler a revista.',
  receitas: 'Pode ver as receitas.',
  minha_lista: 'Pode usar a Minha Lista (listas de compras).',
  meu_chef: 'Pode montar cardápios com o Meu Chef.',
  lista_inteligente: 'Pode salvar a lista de compras inteligente do Meu Chef.',
  exercicios: 'Pode montar treinos com a biblioteca de exercícios para fazer em casa.',
  series_filmes: 'Pode ver as dicas de séries e filmes.',
  viagens: 'Pode ver as Dicas de Viagem.',
  carro: 'Pode ler as respostas do Carro em Dia e fazer perguntas.',
  financas: 'Pode usar as Finanças: receitas, gastos e investimentos.',
  rachei: 'Pode usar o Rachei $: calculadora de racha, grupos e cartão para o WhatsApp.',
  antes_de_tudo: 'Pode usar o Antes de Tudo.',
  agua: 'Pode usar a calculadora e o registro de Água.',
  imc: 'Pode usar o IMC.',
  calculadora: 'Pode usar a Calculadora.',
  agenda: 'Pode usar a Agenda.',
  relogio: 'Pode usar o Relógio do mundo.',
  previsao: 'Pode ver a Previsão do tempo completa.',
  diario: 'Pode usar o Diário da Gratidão.',
  jardim: 'Pode usar o Meu Jardim.',
  cidade: 'Pode usar o Na minha cidade.',
  cotacoes: 'Pode ver o crescimento das moedas (Cotações).',
  mom: 'Pode usar o Mom (tira-dúvidas do bebê).',
  baby: 'Pode usar o Baby (gestação semana a semana).',
  casamento: 'Pode organizar o casamento (convidados, presentes, orçamento, fornecedores e checklist).',
  tabelinha: 'Pode usar a Tabelinha de Menstruação.',
  casa: 'Pode ler as dúvidas e respostas da Minha Casa.',
  calc_alimentos: 'Pode usar a Calculadora de Alimentos.',
}

type Owned = ReadonlySet<string> | readonly string[]

function has(owned: Owned, key: PackageKey): boolean {
  return Array.isArray(owned) ? owned.includes(key) : (owned as ReadonlySet<string>).has(key)
}

/** Pode falar com a nutri: pacote Help Nutri ou plano completo. */
export function canUseHelpNutri(owned: Owned): boolean {
  return has(owned, 'help_nutri') || has(owned, 'total') || has(owned, 'premium')
}

/** Pode ler os produtos digitais da Loja: plano Loja, plano completo ou Premium. */
export function canReadEbooks(owned: Owned): boolean {
  return has(owned, 'ebooks') || has(owned, 'total') || has(owned, 'premium')
}

/** Pode ver as Receitas: plano Receitas ou Círcula Premium. */
export function canReadRecipes(owned: Owned): boolean {
  return has(owned, 'receitas') || has(owned, 'premium')
}

/** Pode usar a Respiração e Meditação: pacote Respiração ou Círcula Premium. */
export function canUseBreathing(owned: Owned): boolean {
  return has(owned, 'respiracao') || has(owned, 'premium')
}

/** Pode ler as Dicas de Leitura: pacote Dicas de Leitura ou Círcula Premium. */
export function canReadReadingTips(owned: Owned): boolean {
  return has(owned, 'leitura') || has(owned, 'premium')
}

/** Pode ler as matérias do Wellness: pacote Wellness ou Círcula Premium. */
export function canReadWellness(owned: Owned): boolean {
  return has(owned, 'wellness') || has(owned, 'premium')
}

/** Pode ouvir as Playlists: pacote Playlist ou Círcula Premium. */
export function canListenPlaylist(owned: Owned): boolean {
  return has(owned, 'playlist') || has(owned, 'premium')
}

/** Pode usar a Minha Lista: pacote Minha Lista ou Círcula Premium (que já a inclui). */
export function canUseMinhaLista(owned: Owned): boolean {
  return has(owned, 'minha_lista') || has(owned, 'premium')
}

/** Pode usar o Meu Chef (montar cardápios): pacote Meu Chef ou Círcula Premium. */
export function canUseChef(owned: Owned): boolean {
  return has(owned, 'meu_chef') || has(owned, 'premium')
}

/** Pode salvar a lista de compras inteligente: pacote próprio ou Círcula Premium. */
export function canUseSmartList(owned: Owned): boolean {
  return has(owned, 'lista_inteligente') || has(owned, 'premium')
}

/** Pode usar a biblioteca de Exercícios: pacote Exercícios ou Círcula Premium. */
export function canUseExercises(owned: Owned): boolean {
  return has(owned, 'exercicios') || has(owned, 'premium')
}

/** Pode ver as Dicas de Séries e Filmes: pacote próprio ou Círcula Premium. */
export function canUseSeriesFilmes(owned: Owned): boolean {
  return has(owned, 'series_filmes') || has(owned, 'premium')
}

/** Pode ver as Dicas de Viagem: pacote próprio ou Círcula Premium. */
export function canUseViagens(owned: Owned): boolean {
  return has(owned, 'viagens') || has(owned, 'premium')
}

/** Pode usar as Finanças: pacote próprio ou Círcula Premium. */
export function canUseFinancas(owned: Owned): boolean {
  return has(owned, 'financas') || has(owned, 'premium')
}

/** Pode usar o Rachei $: pacote próprio ou Círcula Premium. */
export function canUseRachei(owned: Owned): boolean {
  return has(owned, 'rachei') || has(owned, 'premium')
}

/** Ferramentas que eram do plano básico e viraram avulso de R$ 4,90 (2026-11-27). */
export type ToolKey = 'antes_de_tudo' | 'agua' | 'imc' | 'calculadora' | 'agenda' | 'relogio' | 'previsao' | 'diario' | 'jardim' | 'cidade' | 'cotacoes' | 'mom' | 'baby' | 'casamento' | 'tabelinha' | 'calc_alimentos' | 'casa'

/** Pode usar a ferramenta: o avulso dela ou o Círcula Premium (que inclui todas). */
export function canUseTool(owned: Owned, key: ToolKey): boolean {
  return has(owned, key) || has(owned, 'premium')
}
