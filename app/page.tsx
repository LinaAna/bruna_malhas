import { Suspense } from "react";
import { connection } from "next/server";
import { supabase } from "@/lib/supabase";

export default function Home() {
  return (
    <main>
      <h1>Inspeções</h1>
      <Suspense fallback={<p>Carregando...</p>}>
        <TabelaInspecoes />
      </Suspense>
    </main>
  );
}

async function TabelaInspecoes() {
  // Sempre busca dados atualizados a cada requisição
  await connection();

  const { data, error, count } = await supabase
    .from("inspecoes")
    .select("*", { count: "exact" })
    .order("id", { ascending: true });

  if (error) {
    return (
      <>
        <p>Erro ao acessar o Supabase:</p>
        <pre>{JSON.stringify(error, null, 2)}</pre>
      </>
    );
  }

  const rows = data ?? [];
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  const formatar = (valor: unknown) => {
    if (valor === null || valor === undefined) return "";
    if (Array.isArray(valor)) return valor.join(", ");
    if (typeof valor === "object") return JSON.stringify(valor);
    return String(valor);
  };

  return (
    <>
      <p>Total de registros: {count ?? rows.length}</p>

      {rows.length === 0 ? (
        <p>Nenhum registro encontrado.</p>
      ) : (
        <table border={1} cellPadding={4}>
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.id ?? i}>
                {columns.map((col) => (
                  <td key={col}>{formatar(row[col])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
