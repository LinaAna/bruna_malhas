
"use client";

import { useState, type ReactNode } from "react";

type Props = {
  visaoGeral: ReactNode;
  sessoes: ReactNode;
  leituras: ReactNode;
};

export default function AbasDashboard({
  visaoGeral,
  sessoes,
  leituras,
}: Props) {
  const [abaAtiva, setAbaAtiva] = useState("geral");

  return (
    <section className="abas-dashboard">
      <nav className="abas-navegacao">
        <button
          type="button"
          className={abaAtiva === "geral" ? "aba ativa" : "aba"}
          onClick={() => setAbaAtiva("geral")}
        >
          Visão geral
        </button>

        <button
          type="button"
          className={abaAtiva === "sessoes" ? "aba ativa" : "aba"}
          onClick={() => setAbaAtiva("sessoes")}
        >
          Sessões
        </button>

        <button
          type="button"
          className={abaAtiva === "leituras" ? "aba ativa" : "aba"}
          onClick={() => setAbaAtiva("leituras")}
        >
          Leituras
        </button>
      </nav>

      <div className="conteudo-aba">
        {abaAtiva === "geral" && visaoGeral}
        {abaAtiva === "sessoes" && sessoes}
        {abaAtiva === "leituras" && leituras}
      </div>
    </section>
  );
}
