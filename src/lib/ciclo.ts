// Tabelinha de Menstruação (02/12/2026): contas do ciclo, puras (sem tela).
// Tudo é ESTIMATIVA pela média dos ciclos anotados — nunca método para evitar gravidez.

export interface Periodo {
  id: string
  start_on: string // AAAA-MM-DD
  end_on: string | null
}

export type Fase = 'menstruacao' | 'folicular' | 'ovulacao' | 'lutea'

export const FASE_NOME: Record<Fase, string> = {
  menstruacao: 'Menstruação',
  folicular: 'Folicular',
  ovulacao: 'Ovulação',
  lutea: 'Lútea',
}

export const CICLO_PADRAO = 28
export const DURACAO_PADRAO = 5
const DIA = 86400000

export function isoParaData(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function dataParaIso(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function somarDias(iso: string, n: number): string {
  return dataParaIso(new Date(isoParaData(iso).getTime() + n * DIA))
}

export function diasEntre(a: string, b: string): number {
  return Math.round((isoParaData(b).getTime() - isoParaData(a).getTime()) / DIA)
}

/** Ordena do mais antigo para o mais recente. */
export function ordenar(periodos: Periodo[]): Periodo[] {
  return [...periodos].sort((x, y) => x.start_on.localeCompare(y.start_on))
}

/** Duração de cada ciclo completo (de um início ao próximo), dos mais recentes, até 6. */
export function ciclosCompletos(periodos: Periodo[]): number[] {
  const p = ordenar(periodos)
  const out: number[] = []
  for (let i = 1; i < p.length; i++) {
    const d = diasEntre(p[i - 1].start_on, p[i].start_on)
    if (d >= 15 && d <= 60) out.push(d) // ignora anotações fora do comum (esquecimento, erro)
  }
  return out.slice(-6)
}

function media(ns: number[], padrao: number): number {
  if (ns.length === 0) return padrao
  return Math.round(ns.reduce((a, b) => a + b, 0) / ns.length)
}

export interface Resumo {
  /** Duração média do ciclo (dias). */
  ciclo: number
  /** Duração média da menstruação (dias). */
  duracao: number
  /** Início do ciclo atual (última menstruação anotada). */
  inicio: string | null
  /** Dia do ciclo hoje (1 = primeiro dia da menstruação). */
  diaDoCiclo: number | null
  proxima: string | null
  /** Dias até a próxima (negativo = atrasada). */
  diasParaProxima: number | null
  ovulacao: string | null
  ferteisDe: string | null
  ferteisAte: string | null
  fase: Fase | null
  /** Menstruação anotada como em andamento (sem fim) e ainda dentro do esperado. */
  menstruadaAgora: boolean
  /** Usa números padrão porque ainda não há 2 menstruações anotadas. */
  estimativaInicial: boolean
}

export function duracoes(periodos: Periodo[]): number[] {
  return ordenar(periodos)
    .filter((p) => p.end_on)
    .map((p) => diasEntre(p.start_on, p.end_on as string) + 1)
    .filter((d) => d >= 1 && d <= 15)
    .slice(-6)
}

export function faseDoDia(dia: number, ciclo: number, duracao: number): Fase {
  const ov = ciclo - 14 // dia da ovulação (contado a partir de 1)
  if (dia <= duracao) return 'menstruacao'
  if (dia >= ov - 2 && dia <= ov + 1) return 'ovulacao'
  if (dia < ov - 2) return 'folicular'
  return 'lutea'
}

export function resumir(periodos: Periodo[], hoje: string): Resumo {
  const ciclos = ciclosCompletos(periodos)
  const ciclo = media(ciclos, CICLO_PADRAO)
  const duracao = Math.min(10, media(duracoes(periodos), DURACAO_PADRAO))
  const p = ordenar(periodos).filter((x) => x.start_on <= hoje)
  const ultimo = p[p.length - 1]
  const vazio: Resumo = {
    ciclo,
    duracao,
    inicio: null,
    diaDoCiclo: null,
    proxima: null,
    diasParaProxima: null,
    ovulacao: null,
    ferteisDe: null,
    ferteisAte: null,
    fase: null,
    menstruadaAgora: false,
    estimativaInicial: ciclos.length === 0,
  }
  if (!ultimo) return vazio
  const diaDoCiclo = diasEntre(ultimo.start_on, hoje) + 1
  const proxima = somarDias(ultimo.start_on, ciclo)
  const ovulacao = somarDias(proxima, -14)
  const menstruadaAgora = ultimo.end_on ? hoje <= ultimo.end_on : diaDoCiclo <= Math.max(duracao, 7)
  const fase: Fase = menstruadaAgora ? 'menstruacao' : faseDoDia(Math.min(diaDoCiclo, ciclo), ciclo, ultimo.end_on ? diasEntre(ultimo.start_on, ultimo.end_on) + 1 : duracao)
  return {
    ...vazio,
    inicio: ultimo.start_on,
    diaDoCiclo,
    proxima,
    diasParaProxima: diasEntre(hoje, proxima),
    ovulacao,
    ferteisDe: somarDias(ovulacao, -5),
    ferteisAte: somarDias(ovulacao, 1),
    fase,
    menstruadaAgora,
  }
}

/** Fase prevista para qualquer data (para a faixa de dias e o anel). */
export function faseDaData(iso: string, r: Resumo): Fase | null {
  if (!r.inicio) return null
  let dia = diasEntre(r.inicio, iso) + 1
  if (dia < 1) return null
  dia = ((dia - 1) % r.ciclo) + 1
  return faseDoDia(dia, r.ciclo, r.duracao)
}

/** Frase do centro do anel. */
export function fraseCentral(r: Resumo): { linha1: string; linha2: string } {
  if (!r.inicio || r.diasParaProxima === null) return { linha1: 'Anote a sua', linha2: 'menstruação' }
  if (r.menstruadaAgora) return { linha1: 'Menstruação', linha2: `${r.diaDoCiclo}º dia` }
  const d = r.diasParaProxima
  if (d > 1) return { linha1: 'Menstruação em', linha2: `${d} dias` }
  if (d === 1) return { linha1: 'Menstruação', linha2: 'amanhã' }
  if (d === 0) return { linha1: 'Menstruação', linha2: 'pode vir hoje' }
  return { linha1: 'Atrasada há', linha2: `${-d} ${-d === 1 ? 'dia' : 'dias'}` }
}

export const SINTOMAS = [
  'Cólica',
  'Inchaço',
  'Dor de cabeça',
  'Seios sensíveis',
  'Espinhas',
  'Cansaço',
  'Desejo de doce',
  'Dor nas costas',
  'Calorão',
  'Insônia',
] as const

export const HUMORES = ['Bem', 'Feliz', 'Sensível', 'Irritada', 'Ansiosa', 'Triste'] as const

export const SEMANA_CURTA = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']
export const MESES_CURTOS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ']

/** Legenda das fases (texto fixo, educativo, sem diagnóstico). */
export const FASE_EXPLICA: Record<Fase, string> = {
  menstruacao:
    'Os dias em que a menstruação desce. O corpo renova o revestimento do útero. É comum sentir cólica, cansaço e vontade de ficar mais quietinha: descanse quando puder.',
  folicular:
    'Começa junto com a menstruação e segue até perto da ovulação. A energia costuma voltar aos poucos, e muitas mulheres se sentem mais dispostas e criativas.',
  ovulacao:
    'Os dias em que o ovário libera o óvulo, mais ou menos 14 dias antes da próxima menstruação. É o período mais fértil do ciclo, e algumas mulheres sentem um leve incômodo de um lado da barriga.',
  lutea:
    'Da ovulação até a próxima menstruação. Perto do fim, podem aparecer inchaço, seios sensíveis, vontade de doce e o humor mais sensível. Seja gentil com você nesses dias.',
}

export interface LogDoDia {
  day: string
  flow: 'leve' | 'medio' | 'intenso' | null
  symptoms: string[]
  mood: string | null
}

export interface MensagemCiclo {
  titulo: string
  linhas: string[]
}

const HUMOR_LEVE = new Set(['Bem', 'Feliz'])

/** Mensagem do fim do ciclo (textos fixos montados com o que ela anotou). */
export function mensagemDoCiclo(logs: LogDoDia[], duracaoCiclo: number, mediaCiclo: number): MensagemCiclo {
  const linhas: string[] = []
  const anotados = logs.length
  if (anotados === 0) {
    linhas.push('Neste ciclo você não anotou como estava nos dias — tudo bem! No próximo, toque em Salvar o meu dia sempre que quiser, e eu monto um resumo mais completo para você.')
  } else {
    linhas.push(`Você se cuidou e anotou ${anotados} ${anotados === 1 ? 'dia' : 'dias'} deste ciclo. Isso é se conhecer de verdade. 💛`)
    const contagem = new Map<string, number>()
    logs.forEach((l) => l.symptoms.forEach((s) => contagem.set(s, (contagem.get(s) ?? 0) + 1)))
    const top = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0]
    if (top) linhas.push(`O que mais apareceu foi ${top[0].toLowerCase()} (${top[1]} ${top[1] === 1 ? 'dia' : 'dias'}). Nesses dias, acolha o seu corpo com calma.`)
    else linhas.push('Você quase não teve sintomas anotados neste ciclo. Que bom!')
    const humores = logs.map((l) => l.mood).filter((m): m is string => !!m)
    if (humores.length > 0) {
      const leves = humores.filter((m) => HUMOR_LEVE.has(m)).length
      if (leves >= humores.length / 2) linhas.push('O seu humor esteve leve na maior parte dos dias anotados. Guarde essa sensação boa. 🌷')
      else linhas.push('Alguns dias foram mais sensíveis — e está tudo bem sentir. Você atravessou cada um deles. 🌷')
    }
  }
  const dif = duracaoCiclo - mediaCiclo
  if (Math.abs(dif) <= 3) linhas.push(`Seu ciclo durou ${duracaoCiclo} dias, perto da sua média de ${mediaCiclo}.`)
  else linhas.push(`Seu ciclo durou ${duracaoCiclo} dias (a sua média é ${mediaCiclo}). Variações acontecem; se ficarem frequentes, vale conversar com a sua ginecologista.`)
  return { titulo: 'Seu ciclo se fechou 🌸', linhas }
}
