import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  BASE_SEGUNDOS,
  PAUSA_PADRAO_SEGUNDOS,
  TAKT_SEGUNDOS,
  calcular,
  formatarSegundos as fs,
  type Inspecao,
  type Resumo,
} from "@/lib/metricas";
import GraficoCiclos, { type PontoCiclo } from "./grafico-ciclos";
import AbasDashboard from "./abas-dashboard";
import GraficoSessoes from "./grafico-sessoes";
import GraficoResultados from "./grafico-resultados";

const FUSO = "America/Sao_Paulo";
const OFFSET = "-03:00";

const hora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
const dataHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO,
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
const dataHoraSeg = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO,
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export default function Home(props: PageProps<"/">) {
  return (
    <main className="pagina">
      <header className="cabecalho">
        <h1>Tempos de inspeção</h1>
        <p className="secundario">
          Inspeção = leitura → decisão · Ociosidade = decisão → próxima leitura · Ciclo = soma
          dos dois. Takt alvo {TAKT_SEGUNDOS} s, base anterior {BASE_SEGUNDOS} s.
        </p>
      </header>
      <Suspense fallback={<p className="secundario">Carregando…</p>}>
        <Dashboard searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}

const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const dataValida = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

function diaSeguinte(dia: string) {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

async function buscarInspecoes(de?: string, ate?: string) {
  const tamanho = 1000; // limite padrão de linhas por requisição do Supabase
  const todas: Inspecao[] = [];
  for (let inicio = 0; ; inicio += tamanho) {
    let q = supabase
      .from("inspecoes")
      .select("id, tag_codigo, status, motivos_reprovacao, timestamp_leitura, timestamp_decisao")
      .order("timestamp_leitura", { ascending: true })
      .order("id", { ascending: true })
      .range(inicio, inicio + tamanho - 1);
    if (de) q = q.gte("timestamp_leitura", `${de}T00:00:00${OFFSET}`);
    if (ate) q = q.lt("timestamp_leitura", `${diaSeguinte(ate)}T00:00:00${OFFSET}`);
    const { data, error } = await q;
    if (error) return { data: todas, error };
    todas.push(...((data ?? []) as Inspecao[]));
    if (!data || data.length < tamanho) return { data: todas, error: null };
  }
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const de = dataValida(primeiro(sp.de));
  const ate = dataValida(primeiro(sp.ate));
  const pausaNum = Number(primeiro(sp.pausa));
  const limitePausa =
    Number.isFinite(pausaNum) && pausaNum > 0 ? pausaNum : PAUSA_PADRAO_SEGUNDOS;

  const { data, error } = await buscarInspecoes(de, ate);

  return (
    <>
      <form className="filtros" method="get">
        <label>
          De <input type="date" name="de" defaultValue={de ?? ""} />
        </label>
        <label>
          Até <input type="date" name="ate" defaultValue={ate ?? ""} />
        </label>
        <label title="Intervalos decisão → próxima leitura acima deste valor contam como pausa e saem das médias">
          Considerar pausa acima de{" "}
          <input type="number" name="pausa" min={5} step={5} defaultValue={limitePausa} /> s
        </label>
        <button type="submit">Aplicar</button>
        <Link href="/" className="limpar">Limpar</Link>
      </form>

      {error ? (
        <div className="erro">
          <p>Erro ao acessar o Supabase:</p>
          <pre>{JSON.stringify(error, null, 2)}</pre>
        </div>
      ) : data.length === 0 ? (
        <p className="vazio">Nenhuma leitura no período.</p>
      ) : (
        <Conteudo resumo={calcular(data, limitePausa)} limitePausa={limitePausa} />
      )}
    </>
  );
}


function Conteudo({ resumo, limitePausa }: { resumo: Resumo; limitePausa: number }) {
  const { inspecao, ociosidade, ciclo } = resumo;
  const pctTakt = ciclo.n > 0 ? (resumo.ciclosNoTakt / ciclo.n) * 100 : null;
  const difTakt = ciclo.media !== null ? ciclo.media - TAKT_SEGUNDOS : null;
  const reducaoBase =
    ciclo.media !== null ? ((BASE_SEGUNDOS - ciclo.media) / BASE_SEGUNDOS) * 100 : null;

  const pontos: PontoCiclo[] = resumo.leituras.map((l) => ({
    id: l.id,
    tag: l.tag,
    status: l.status,
    hora: hora.format(l.leitura),
    inspecao: l.inspecao,
    ociosidade: l.ociosidade,
    pausaDepois: l.pausaDepois,
  }));

  return (
    <AbasDashboard
      visaoGeral={
        <>
          <section className="tiles">
            <Tile
              titulo="Ciclo médio"
              valor={fs(ciclo.media)}
              detalhe={
                difTakt === null
                  ? "sem ciclos completos"
                  : difTakt <= 0
                    ? `✓ ${fs(-difTakt)} abaixo do takt`
                    : `✕ ${fs(difTakt)} acima do takt`
              }
              status={difTakt === null ? undefined : difTakt <= 0 ? "bom" : "ruim"}
            />
            <Tile
              titulo="Inspeção média"
              valor={fs(inspecao.media)}
              detalhe={`mediana ${fs(inspecao.mediana)} · p90 ${fs(inspecao.p90)}`}
            />
            <Tile
              titulo="Ociosidade média"
              valor={fs(ociosidade.media)}
              detalhe={`mediana ${fs(ociosidade.mediana)} · p90 ${fs(ociosidade.p90)}`}
            />
            <Tile
              titulo="Ciclos dentro do takt"
              valor={pctTakt === null ? "—" : `${pctTakt.toFixed(0)}%`}
              detalhe={`${resumo.ciclosNoTakt} de ${ciclo.n} ciclos ≤ ${TAKT_SEGUNDOS} s`}
            />
            <Tile
              titulo="Vs. base de 33 s"
              valor={reducaoBase === null ? "—" : `${reducaoBase >= 0 ? "−" : "+"}${Math.abs(reducaoBase).toFixed(0)}%`}
              detalhe={reducaoBase === null ? "" : reducaoBase >= 0 ? "redução no ciclo" : "aumento no ciclo"}
            />
            <Tile
              titulo="Leituras / pausas"
              valor={`${resumo.leituras.length} / ${resumo.pausas.quantidade}`}
              detalhe={`${resumo.sessoes.length} sessões · ${fs(resumo.pausas.totalSegundos)} em pausa`}
            />
          </section>

          <section className="cartao">
            <h2>Composição do ciclo médio</h2>
            <p className="secundario">
              Média de inspeção + média de ociosidade nos {ciclo.n} ciclos completos, comparadas ao
              takt e à base.
            </p>
            <Composicao
              inspecao={resumo.composicaoCiclo.inspecao}
              ociosidade={resumo.composicaoCiclo.ociosidade}
            />
          </section>

          <section className="cartao">
            <h2>Desempenho por sessão</h2>
            <p className="secundario">
              Ciclo médio de cada sessão comparado ao takt de {TAKT_SEGUNDOS} segundos.
            </p>
            <GraficoSessoes sessoes={resumo.sessoes} takt={TAKT_SEGUNDOS} />
          </section>

          <GraficoResultados leituras={resumo.leituras} />

          <section className="cartao">
            <div className="titulo-com-legenda">
              <h2>Tempo por leitura (s)</h2>
              <div className="legenda">
                <span><i className="chave inspecao" /> Inspeção</span>
                <span><i className="chave ociosidade" /> Ociosidade</span>
                <span><i className="chave-linha takt" /> Takt {TAKT_SEGUNDOS} s</span>
                <span><i className="chave-linha base" /> Base {BASE_SEGUNDOS} s</span>
              </div>
            </div>
            <p className="secundario">
              Intervalos acima de {limitePausa} s entre a decisão e a próxima leitura contam como pausa
              (linha vertical) e ficam fora das médias.
            </p>
            <GraficoCiclos pontos={pontos} takt={TAKT_SEGUNDOS} base={BASE_SEGUNDOS} />
          </section>
        </>
      }
      sessoes={
        <>
          <section className="cartao">
            <h2>Por sessão</h2>
            <p className="secundario">Sessão = sequência de leituras sem pausa entre elas.</p>
            <div className="tabela-rolagem">
              <table>
                <thead>
                  <tr>
                    <th>Sessão</th>
                    <th>Início</th>
                    <th>Fim</th>
                    <th className="num">Leituras</th>
                    <th className="num">Inspeção média</th>
                    <th className="num">Ociosidade média</th>
                    <th className="num">Ciclo médio</th>
                    <th className="num">Ciclo mín–máx</th>
                  </tr>
                </thead>
                <tbody>
                  {resumo.sessoes.map((s) => (
                    <tr key={s.numero}>
                      <td>{s.numero}</td>
                      <td>{dataHora.format(s.inicio)}</td>
                      <td>{dataHora.format(s.fim)}</td>
                      <td className="num">{s.leituras}</td>
                      <td className="num">{fs(s.inspecao.media)}</td>
                      <td className="num">{fs(s.ociosidade.media)}</td>
                      <td className={`num ${classeTakt(s.ciclo.media)}`}>{fs(s.ciclo.media)}</td>
                      <td className="num">
                        {s.ciclo.n ? `${fs(s.ciclo.min)} – ${fs(s.ciclo.max)}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      }
      leituras={
        <>
          <section className="cartao">
            <h2>Detalhe por leitura</h2>
            <div className="tabela-rolagem">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Leitura</th>
                    <th>Tag</th>
                    <th>Status</th>
                    <th className="num">Inspeção</th>
                    <th className="num">Ociosidade</th>
                    <th className="num">Ciclo</th>
                    <th>Motivos</th>
                  </tr>
                </thead>
                <tbody>
                  {resumo.leituras.map((l) => (
                    <tr key={l.id}>
                      <td>{l.id}</td>
                      <td>{dataHoraSeg.format(l.leitura)}</td>
                      <td>{l.tag}</td>
                      <td>{l.status}</td>
                      <td className="num">{fs(l.inspecao)}</td>
                      <td className="num">
                        {l.pausaDepois !== null ? (
                          <span className="secundario">pausa {fs(l.pausaDepois, 0)}</span>
                        ) : (
                          fs(l.ociosidade)
                        )}
                      </td>
                      <td className={`num ${classeTakt(l.ciclo)}`}>{fs(l.ciclo)}</td>
                      <td className="secundario">{l.motivos.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {resumo.descartadas > 0 && (
              <p className="secundario">
                {resumo.descartadas} registro(s) sem timestamp_leitura foram ignorados.
              </p>
            )}
          </section>
        </>
      }
    />
  );
}


function classeTakt(v: number | null) {
  if (v === null) return "";
  return v <= TAKT_SEGUNDOS ? "ok" : "acima";
}

function Tile({
  titulo,
  valor,
  detalhe,
  status,
}: {
  titulo: string;
  valor: string;
  detalhe?: string;
  status?: "bom" | "ruim";
}) {
  return (
    <div className="tile">
      <div className="tile-titulo">{titulo}</div>
      <div className="tile-valor">{valor}</div>
      {detalhe && <div className={`tile-detalhe ${status ?? ""}`}>{detalhe}</div>}
    </div>
  );
}

function Composicao({ inspecao, ociosidade }: { inspecao: number | null; ociosidade: number | null }) {
  if (inspecao === null) return <p className="vazio">Sem dados.</p>;
  const oc = ociosidade ?? 0;
  const total = inspecao + oc;
  const escala = Math.max(total, BASE_SEGUNDOS) * 1.1;
  const pct = (v: number) => `${(v / escala) * 100}%`;

  return (
    <div className="composicao">
      <div className="composicao-trilho">
        <div className="composicao-barra">
        <div
          className="composicao-seg serie-inspecao-bg"
          style={{ width: pct(inspecao) }}
          title={`Inspeção média ${fs(inspecao)}`}
        >
          <span>Inspeção {fs(inspecao)}</span>
        </div>
        {oc > 0 && (
          <div
            className="composicao-seg serie-ociosidade-bg"
            style={{ width: pct(oc) }}
            title={`Ociosidade média ${fs(oc)}`}
          >
            <span>Ociosidade {fs(oc)}</span>
          </div>
        )}
        </div>
        <div className="composicao-ref takt" style={{ left: pct(TAKT_SEGUNDOS) }}>
          <span>takt {TAKT_SEGUNDOS}s</span>
        </div>
        <div className="composicao-ref base" style={{ left: pct(BASE_SEGUNDOS) }}>
          <span>base {BASE_SEGUNDOS}s</span>
        </div>
      </div>
      <p className="secundario">
        Total {fs(total)} ·{" "}
        {total <= TAKT_SEGUNDOS
          ? `folga de ${fs(TAKT_SEGUNDOS - total)} em relação ao takt`
          : `faltam ${fs(total - TAKT_SEGUNDOS)} para atingir o takt`}
        {inspecao > 0 && ` · ${((oc / total) * 100).toFixed(0)}% do ciclo é ociosidade`}
      </p>
    </div>
  );
}
