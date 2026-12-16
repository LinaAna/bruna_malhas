type Props = {
  leituras: {
    status: string;
  }[];
};

export default function GraficoResultados({ leituras }: Props) {
  const aprovadas = leituras.filter(
    (leitura) => leitura.status === "APROVADO"
  ).length;

  const reprovadas = leituras.filter(
    (leitura) => leitura.status === "REPROVADO"
  ).length;

  const total = aprovadas + reprovadas;

  const percentualAprovadas =
  total > 0 ? (aprovadas / total) * 100 : 0;

  const percentualReprovadas =
  total > 0 ? (reprovadas / total) * 100 : 0;

  return (
    <section className="grafico-resultados">
      <h2>Resultado das inspeções</h2>

      <p>
        Aprovadas: {aprovadas} ({percentualAprovadas.toFixed(1)}%)
        </p>

        <p>
        Reprovadas: {reprovadas} ({percentualReprovadas.toFixed(1)}%)
        </p>
      <p>Total: {total}</p>

      <div className="barra-resultados">
        <div
            className="barra-aprovadas"
            style={{ width: `${percentualAprovadas}%` }}
        />

        <div
            className="barra-reprovadas"
            style={{ width: `${percentualReprovadas}%` }}
        />
        </div>

    </section>
  );
}
