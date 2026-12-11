// Cálculo dos tempos de inspeção, ociosidade e ciclo a partir das leituras.
//
// Para cada leitura i (ordenadas por timestamp_leitura):
//   inspeção   = decisão_i  − leitura_i
//   ociosidade = leitura_i+1 − decisão_i
//   ciclo      = inspeção + ociosidade  (= leitura_i+1 − leitura_i)
//
// Quando a ociosidade passa do limite de pausa, o intervalo é tratado como
// pausa (troca de turno, almoço, parada de linha...) e não entra nas médias
// de ociosidade/ciclo. A leitura seguinte inicia uma nova sessão.

export const TAKT_SEGUNDOS = 22;
export const BASE_SEGUNDOS = 33;
export const PAUSA_PADRAO_SEGUNDOS = 60;

export type Inspecao = {
  id: number;
  tag_codigo: string | null;
  status: string | null;
  motivos_reprovacao: string[] | null;
  timestamp_leitura: string | null;
  timestamp_decisao: string | null;
};

export type LeituraCalculada = {
  id: number;
  tag: string;
  status: string;
  motivos: string[];
  leitura: Date;
  decisao: Date | null;
  sessao: number;
  /** segundos entre leitura e decisão (null se faltar decisão) */
  inspecao: number | null;
  /** segundos entre a decisão e a próxima leitura (null se for a última da sessão) */
  ociosidade: number | null;
  /** inspeção + ociosidade (null se algum dos dois faltar) */
  ciclo: number | null;
  /** intervalo até a próxima leitura foi considerado pausa */
  pausaDepois: number | null;
};

export type Estatistica = {
  n: number;
  media: number | null;
  mediana: number | null;
  p90: number | null;
  min: number | null;
  max: number | null;
};

export type Sessao = {
  numero: number;
  inicio: Date;
  fim: Date;
  leituras: number;
  inspecao: Estatistica;
  ociosidade: Estatistica;
  ciclo: Estatistica;
};

export type Resumo = {
  leituras: LeituraCalculada[];
  sessoes: Sessao[];
  inspecao: Estatistica;
  ociosidade: Estatistica;
  ciclo: Estatistica;
  /** médias só dos ciclos completos — somadas dão exatamente o ciclo médio */
  composicaoCiclo: { inspecao: number | null; ociosidade: number | null };
  ciclosNoTakt: number;
  pausas: { quantidade: number; totalSegundos: number };
  descartadas: number;
};

const seg = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 1000;

export function estatistica(valores: number[]): Estatistica {
  const v = [...valores].sort((a, b) => a - b);
  const n = v.length;
  if (n === 0) return { n, media: null, mediana: null, p90: null, min: null, max: null };
  const quantil = (q: number) => {
    const pos = (n - 1) * q;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return v[lo] + (v[hi] - v[lo]) * (pos - lo);
  };
  return {
    n,
    media: v.reduce((s, x) => s + x, 0) / n,
    mediana: quantil(0.5),
    p90: quantil(0.9),
    min: v[0],
    max: v[n - 1],
  };
}

export function calcular(registros: Inspecao[], limitePausa: number): Resumo {
  let descartadas = 0;
  const validas = registros
    .filter((r) => {
      const ok = r.timestamp_leitura && !Number.isNaN(Date.parse(r.timestamp_leitura));
      if (!ok) descartadas++;
      return ok;
    })
    .map((r) => ({
      r,
      leitura: new Date(r.timestamp_leitura!),
      decisao:
        r.timestamp_decisao && !Number.isNaN(Date.parse(r.timestamp_decisao))
          ? new Date(r.timestamp_decisao)
          : null,
    }))
    .sort((a, b) => a.leitura.getTime() - b.leitura.getTime() || a.r.id - b.r.id);

  let sessao = 1;
  let pausasQtd = 0;
  let pausasTotal = 0;

  const leituras: LeituraCalculada[] = validas.map((atual, i) => {
    const proxima = validas[i + 1];
    let inspecao = atual.decisao ? seg(atual.leitura, atual.decisao) : null;
    if (inspecao !== null && inspecao < 0) inspecao = null; // relógio inconsistente

    let ociosidade: number | null = null;
    let pausaDepois: number | null = null;
    if (proxima) {
      // Se não houver decisão, mede a partir da leitura (não dá para separar).
      const ref = atual.decisao ?? atual.leitura;
      const gap = Math.max(0, seg(ref, proxima.leitura));
      if (gap > limitePausa) pausaDepois = gap;
      else if (atual.decisao) ociosidade = gap;
    }

    const item: LeituraCalculada = {
      id: atual.r.id,
      tag: atual.r.tag_codigo ?? "",
      status: atual.r.status ?? "",
      motivos: atual.r.motivos_reprovacao ?? [],
      leitura: atual.leitura,
      decisao: atual.decisao,
      sessao,
      inspecao,
      ociosidade,
      ciclo: inspecao !== null && ociosidade !== null ? inspecao + ociosidade : null,
      pausaDepois,
    };

    if (pausaDepois !== null) {
      pausasQtd++;
      pausasTotal += pausaDepois;
      sessao++;
    }
    return item;
  });

  const nums = (xs: (number | null)[]) => xs.filter((x): x is number => x !== null);

  const porSessao = new Map<number, LeituraCalculada[]>();
  for (const l of leituras) {
    const lista = porSessao.get(l.sessao) ?? [];
    lista.push(l);
    porSessao.set(l.sessao, lista);
  }
  const sessoes: Sessao[] = [...porSessao.entries()].map(([numero, ls]) => ({
    numero,
    inicio: ls[0].leitura,
    fim: ls[ls.length - 1].decisao ?? ls[ls.length - 1].leitura,
    leituras: ls.length,
    inspecao: estatistica(nums(ls.map((l) => l.inspecao))),
    ociosidade: estatistica(nums(ls.map((l) => l.ociosidade))),
    ciclo: estatistica(nums(ls.map((l) => l.ciclo))),
  }));

  const ciclos = nums(leituras.map((l) => l.ciclo));
  const completas = leituras.filter((l) => l.ciclo !== null);

  return {
    leituras,
    sessoes,
    inspecao: estatistica(nums(leituras.map((l) => l.inspecao))),
    ociosidade: estatistica(nums(leituras.map((l) => l.ociosidade))),
    ciclo: estatistica(ciclos),
    composicaoCiclo: {
      inspecao: estatistica(nums(completas.map((l) => l.inspecao))).media,
      ociosidade: estatistica(nums(completas.map((l) => l.ociosidade))).media,
    },
    ciclosNoTakt: ciclos.filter((c) => c <= TAKT_SEGUNDOS).length,
    pausas: { quantidade: pausasQtd, totalSegundos: pausasTotal },
    descartadas,
  };
}

export function formatarSegundos(s: number | null, casas = 1): string {
  if (s === null) return "—";
  if (s >= 3600) {
    const h = Math.floor(s / 3600);
    const m = Math.round((s % 3600) / 60);
    return `${h}h ${String(m).padStart(2, "0")}min`;
  }
  if (s >= 120) {
    const m = Math.floor(s / 60);
    const r = Math.round(s % 60);
    return `${m}min ${String(r).padStart(2, "0")}s`;
  }
  return `${s.toFixed(casas).replace(".", ",")} s`;
}
