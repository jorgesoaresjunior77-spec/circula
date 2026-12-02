// Calculadora de Alimentos (02/12/2026): contas e textos, puros (sem tela).
// Números: TACO — Tabela Brasileira de Composição de Alimentos (NEPA/Unicamp, 4ª ed., 2011), por 100 g.
// Textos: fixos, escritos uma vez (regra do Círcula: nada é gerado na hora). Tom informativo e
// respeitoso, sem diagnóstico, sem proibir alimento — quem orienta é a nutricionista.

export interface Alimento {
  id: number
  cat: number
  nome: string
  kcal: number | null
  protein: number | null
  carbohydrates: number | null
  lipids: number | null
  dietaryFiber: number | null
  cholesterol: number | null
  calcium: number | null
  magnesium: number | null
  iron: number | null
  sodium: number | null
  potassium: number | null
  zinc: number | null
  rae: number | null
  thiamin: number | null
  riboflavin: number | null
  pyridoxine: number | null
  niacin: number | null
  vitaminC: number | null
}

export interface TacoArquivo {
  fonte: string
  categorias: string[]
  campos: string[]
  itens: (number | string | null)[][]
}

export function lerTaco(arq: TacoArquivo): Alimento[] {
  return arq.itens.map((row) => {
    const o: Record<string, unknown> = {}
    arq.campos.forEach((c, i) => (o[c] = row[i]))
    return o as unknown as Alimento
  })
}

export type Nutriente = keyof Omit<Alimento, 'id' | 'cat' | 'nome'>

export interface InfoNutriente {
  nome: string
  unidade: string
  /** Frase curta (fixa) para quando o alimento é campeão nesse nutriente. */
  porque?: string
}

export const NUTRIENTES: Record<Nutriente, InfoNutriente> = {
  kcal: { nome: 'Calorias', unidade: 'kcal' },
  protein: { nome: 'Proteínas', unidade: 'g', porque: 'A proteína ajuda a formar e manter os músculos e dá mais saciedade.' },
  carbohydrates: { nome: 'Carboidratos', unidade: 'g', porque: 'O carboidrato é a principal fonte de energia do corpo.' },
  lipids: { nome: 'Gorduras', unidade: 'g' },
  dietaryFiber: { nome: 'Fibras', unidade: 'g', porque: 'As fibras ajudam o intestino a funcionar bem e dão saciedade.' },
  cholesterol: { nome: 'Colesterol', unidade: 'mg' },
  calcium: { nome: 'Cálcio', unidade: 'mg', porque: 'O cálcio participa da saúde dos ossos e dos dentes.' },
  magnesium: { nome: 'Magnésio', unidade: 'mg', porque: 'O magnésio participa do funcionamento dos músculos e dos nervos.' },
  iron: { nome: 'Ferro', unidade: 'mg', porque: 'O ferro ajuda a levar oxigênio pelo sangue.' },
  sodium: { nome: 'Sódio', unidade: 'mg' },
  potassium: { nome: 'Potássio', unidade: 'mg', porque: 'O potássio participa do equilíbrio de líquidos e do funcionamento dos músculos.' },
  zinc: { nome: 'Zinco', unidade: 'mg', porque: 'O zinco participa da imunidade e da cicatrização.' },
  rae: { nome: 'Vitamina A', unidade: 'µg', porque: 'A vitamina A participa da saúde dos olhos e da pele.' },
  thiamin: { nome: 'Vitamina B1', unidade: 'mg', porque: 'A vitamina B1 ajuda o corpo a aproveitar a energia dos alimentos.' },
  riboflavin: { nome: 'Vitamina B2', unidade: 'mg', porque: 'A vitamina B2 ajuda o corpo a aproveitar a energia dos alimentos.' },
  pyridoxine: { nome: 'Vitamina B6', unidade: 'mg', porque: 'A vitamina B6 participa do funcionamento do sistema nervoso.' },
  niacin: { nome: 'Vitamina B3', unidade: 'mg', porque: 'A vitamina B3 ajuda o corpo a aproveitar a energia dos alimentos.' },
  vitaminC: { nome: 'Vitamina C', unidade: 'mg', porque: 'A vitamina C participa da imunidade e ajuda a aproveitar o ferro dos alimentos.' },
}

/** Ordem da tabela "o que tem em 100 g". */
export const ORDEM_TABELA: Nutriente[] = [
  'kcal', 'protein', 'carbohydrates', 'lipids', 'dietaryFiber', 'cholesterol', 'calcium', 'magnesium', 'iron',
  'sodium', 'potassium', 'zinc', 'rae', 'thiamin', 'riboflavin', 'pyridoxine', 'niacin', 'vitaminC',
]

/** Nutrientes "do bem" que podem render o título de campeão. */
const CANDIDATOS: Nutriente[] = ['protein', 'dietaryFiber', 'calcium', 'magnesium', 'iron', 'potassium', 'zinc', 'rae', 'vitaminC', 'thiamin', 'riboflavin', 'pyridoxine', 'niacin']

export function semAcento(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Busca por palavras (todas precisam aparecer), sem ligar para acento; os mais curtos primeiro. */
export function buscar(lista: Alimento[], termo: string, limite = 30): Alimento[] {
  const palavras = semAcento(termo).split(/[\s,]+/).filter((p) => p.length > 0)
  if (palavras.length === 0) return []
  return lista
    .filter((a) => {
      const n = semAcento(a.nome)
      return palavras.every((p) => n.includes(p))
    })
    .sort((a, b) => {
      const pa = semAcento(a.nome).startsWith(palavras[0]) ? 0 : 1
      const pb = semAcento(b.nome).startsWith(palavras[0]) ? 0 : 1
      return pa - pb || a.nome.length - b.nome.length
    })
    .slice(0, limite)
}

/** Percentil (0 a 100) do valor dentro da tabela inteira. */
function percentil(lista: Alimento[], n: Nutriente, v: number): number {
  const vals = lista.map((a) => a[n]).filter((x): x is number => typeof x === 'number')
  const abaixo = vals.filter((x) => x < v).length
  return (abaixo / vals.length) * 100
}

export interface Campeao {
  nutriente: Nutriente
  valor: number
  /** Ex.: 8 -> "está entre os 8% com mais ..." */
  topo: number
}

/** O nutriente em que o alimento mais se destaca na tabela (só se estiver entre os 25% maiores). */
export function campeao(lista: Alimento[], a: Alimento): Campeao | null {
  let melhor: Campeao | null = null
  for (const n of CANDIDATOS) {
    const v = a[n]
    if (typeof v !== 'number' || v <= 0) continue
    const p = percentil(lista, n, v)
    const topo = Math.max(1, Math.round(100 - p))
    if (topo <= 25 && (!melhor || topo < melhor.topo)) melhor = { nutriente: n, valor: v, topo }
  }
  return melhor
}

/** Observações com respeito sobre alimentos que pedem moderação (textos fixos). */
export function observacoes(a: Alimento): string[] {
  const n = semAcento(a.nome)
  const out: string[] = []
  if (/refrigerante|suco.*(po|pó)|achocolatado|bala|pirulito|doce, de leite|leite condensado|goiabada|marmelada|geleia|chocolate|brigadeiro|acucar|mel,|melado/.test(n) || a.cat === 10)
    out.push('Tem bastante açúcar. Pode fazer parte do seu dia com equilíbrio — que tal saborear devagar e em porções menores?')
  if ((a.sodium ?? 0) >= 600)
    out.push('É rico em sódio (sal). Para equilibrar, vale beber água e combinar com alimentos frescos ao longo do dia.')
  if (/frit|empanad|pastel|coxinha|salgadinho|batata, frita|bacon|torresmo/.test(n))
    out.push('É uma preparação frita ou mais gordurosa. Pode ser um prazer de vez em quando, junto de um prato colorido.')
  if (/salsicha|linguica|mortadela|presunto|salame|apresuntado|hamburguer|nugget|blanquet|peito de peru/.test(n))
    out.push('É um alimento processado (embutido). Quando der, prefira as versões frescas, como carnes e ovos.')
  if (/cerveja|cachaca|vinho|whisky|vodka|caipirinha|licor|aguardente|batida/.test(n))
    out.push('É uma bebida alcoólica. Se for beber, beba com moderação e acompanhe com água.')
  return out
}

/** Valor para uma quantidade em gramas (a TACO é sempre por 100 g). */
export function porGramas(v: number | null, g: number): number {
  return typeof v === 'number' ? (v * g) / 100 : 0
}

export function fmt(v: number, casas = 1): string {
  return v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas })
}

/** Medidas caseiras aproximadas (a pessoa pode ajustar as gramas). */
export const MEDIDAS: { key: string; nome: string; gramas: number }[] = [
  { key: 'g', nome: 'Gramas', gramas: 1 },
  { key: 'colher-sopa', nome: 'Colher de sopa', gramas: 15 },
  { key: 'colher-cha', nome: 'Colher de chá', gramas: 5 },
  { key: 'colher-servir', nome: 'Colher de servir', gramas: 45 },
  { key: 'concha', nome: 'Concha', gramas: 100 },
  { key: 'xicara', nome: 'Xícara', gramas: 160 },
  { key: 'copo', nome: 'Copo (200 ml)', gramas: 200 },
  { key: 'fatia', nome: 'Fatia', gramas: 30 },
  { key: 'unidade-p', nome: 'Unidade pequena', gramas: 50 },
  { key: 'unidade-m', nome: 'Unidade média', gramas: 100 },
  { key: 'unidade-g', nome: 'Unidade grande', gramas: 150 },
  { key: 'porcao-p', nome: 'Porção pequena', gramas: 80 },
  { key: 'porcao-m', nome: 'Porção média', gramas: 150 },
  { key: 'porcao-g', nome: 'Porção grande', gramas: 250 },
]

export type Refeicao = 'cafe' | 'lanche_manha' | 'almoco' | 'lanche_tarde' | 'jantar' | 'ceia'

export const REFEICOES: { key: Refeicao; nome: string; emoji: string }[] = [
  { key: 'cafe', nome: 'Café da manhã', emoji: '☕' },
  { key: 'lanche_manha', nome: 'Lanche da manhã', emoji: '🍎' },
  { key: 'almoco', nome: 'Almoço', emoji: '🍽️' },
  { key: 'lanche_tarde', nome: 'Lanche da tarde', emoji: '🥪' },
  { key: 'jantar', nome: 'Jantar', emoji: '🌙' },
  { key: 'ceia', nome: 'Ceia', emoji: '🍵' },
]

export type Atividade = 'pouca' | 'media' | 'muita'
const FATOR: Record<Atividade, number> = { pouca: 1.2, media: 1.375, muita: 1.55 }

/**
 * Estimativa do gasto do dia (Mifflin-St Jeor, mulheres) × nível de atividade.
 * Só uma referência aproximada — não é prescrição.
 */
export function gastoEstimado(pesoKg: number, alturaCm: number, idade: number, atividade: Atividade): number {
  const basal = 10 * pesoKg + 6.25 * alturaCm - 5 * idade - 161
  return Math.round(basal * FATOR[atividade])
}

export type Situacao = 'bem-abaixo' | 'abaixo' | 'equilibrado' | 'acima' | 'bem-acima'

export function situacao(kcal: number, alvo: number): Situacao {
  const r = kcal / alvo
  if (r < 0.7) return 'bem-abaixo'
  if (r < 0.9) return 'abaixo'
  if (r <= 1.1) return 'equilibrado'
  if (r <= 1.3) return 'acima'
  return 'bem-acima'
}

/** Mensagens fixas do resultado do dia — com carinho, sem culpa. */
export const MENSAGEM_SITUACAO: Record<Situacao, { titulo: string; texto: string }> = {
  'bem-abaixo': {
    titulo: 'Hoje você comeu bem menos do que o seu corpo costuma gastar',
    texto: 'O seu corpo precisa de energia para cuidar de você. Que tal um lanche gostoso e nutritivo? Se isso acontece com frequência, converse com a nutricionista.',
  },
  abaixo: {
    titulo: 'Um pouquinho abaixo do esperado',
    texto: 'Você ficou um pouco abaixo da estimativa do dia. Uma fruta ou um iogurte podem completar com leveza.',
  },
  equilibrado: {
    titulo: 'Parabéns, dia equilibrado! 🌸',
    texto: 'O que você comeu hoje ficou bem perto do que o seu corpo costuma gastar. Continue se cuidando assim.',
  },
  acima: {
    titulo: 'Um pouco acima hoje',
    texto: 'Hoje passou um pouquinho da estimativa — acontece! Amanhã é um novo dia: muita água, verduras e o seu ritmo de sempre.',
  },
  'bem-acima': {
    titulo: 'Hoje foi um dia de comer bem mais',
    texto: 'Sem culpa: um dia não define o seu cuidado. Amanhã, que tal um prato colorido e bastante água? Se quiser ajuda para equilibrar, fale com a nutricionista.',
  },
}

export interface ItemDiario {
  food_id: number
  food_name: string
  grams: number
  kcal: number
  protein: number
  carbs: number
  fat: number
  fiber: number
}

/** Elogios extras (fixos) conforme o que ela comeu. */
export function elogios(itens: ItemDiario[], lista: Alimento[]): string[] {
  const out: string[] = []
  const fibra = itens.reduce((s, i) => s + Number(i.fiber), 0)
  const prot = itens.reduce((s, i) => s + Number(i.protein), 0)
  const porId = new Map(lista.map((a) => [a.id, a]))
  const coloridos = new Set(itens.filter((i) => [2, 3].includes(porId.get(i.food_id)?.cat ?? 0)).map((i) => i.food_id)).size
  const feijao = itens.some((i) => (porId.get(i.food_id)?.cat ?? 0) === 14)
  if (coloridos >= 3) out.push(`Que dia colorido! Você comeu ${coloridos} frutas, verduras ou legumes diferentes. 🥦🍊`)
  if (fibra >= 25) out.push('Parabéns pelas fibras: o seu intestino agradece.')
  if (prot >= 60) out.push('Boa quantidade de proteína hoje. 💪')
  if (feijao) out.push('Teve feijão ou outra leguminosa no prato — um clássico que faz muito bem.')
  return out
}

export function idadeDe(nascimento: string | null | undefined, hoje = new Date()): number | null {
  if (!nascimento) return null
  const [y, m, d] = nascimento.split('-').map(Number)
  let idade = hoje.getFullYear() - y
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) idade--
  return idade > 0 && idade < 120 ? idade : null
}
