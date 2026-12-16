
import type { Resumo } from "@/lib/metricas";

type Props = {
  sessoes: Resumo["sessoes"];
  takt: number;
};

export default function GraficoSessoes({ sessoes, takt }: Props) {
  const valores = sessoes
    .map((s) => s.ciclo.media)
    .filter((v): v is number => v !== null);

  if (valores.length === 0) {
    return <p className="vazio">Sem sessões com ciclos completos.</p>;
  }

  const escala = Math.max(takt, ...valores) * 1.1;

  return (
    <div className="grafico-sessoes">
      <div className="grafico-sessoes-legenda">
        <span>Ciclo médio por sessão</span>
        <span>Referência: takt de {takt} s</span>
      </div>

      {sessoes.map((s) => {
        const valor = s.ciclo.media;

        return (
          <div className="sessao-linha" key={s.numero}>
            <span className="sessao-nome">Sessão {s.numero}</span>

            <div className="sessao-trilho">
              {valor !== null && (
                <div
                  className={`sessao-barra ${valor <= takt ? "dentro-takt" : "acima-takt"}`}
                  style={{ width: `${(valor / escala) * 100}%` }}
                />
              )}

              <div
                className="sessao-marcador-takt"
                style={{ left: `${(takt / escala) * 100}%` }}
              />
            </div>

            <span className="sessao-valor">
              {valor !== null ? `${valor.toFixed(1)} s` : "—"}
            </span>
          </div>
        );
      })}
    </div>
  );
}
