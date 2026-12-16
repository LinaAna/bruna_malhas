"use client";

import { useEffect, useRef, useState } from "react";

export type PontoCiclo = {
  id: number;
  tag: string;
  status: string;
  hora: string;
  inspecao: number | null;
  ociosidade: number | null;
  pausaDepois: number | null;
};

type Props = {
  pontos: PontoCiclo[];
  takt: number;
  base: number;
};

const fmt = (s: number | null) => (s === null ? "—" : `${s.toFixed(1).replace(".", ",")} s`);
const fmtPausa = (s: number) =>
  s >= 3600
    ? `${Math.floor(s / 3600)}h${String(Math.round((s % 3600) / 60)).padStart(2, "0")}`
    : `${Math.round(s / 60)} min`;

const ALTURA = 300;
const M = { top: 65, right: 56, bottom: 28, left: 40 };

export default function GraficoCiclos({ pontos, takt, base }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(800);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setLargura(Math.max(320, el.clientWidth));
    const ro = new ResizeObserver(([e]) => setLargura(Math.max(320, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (pontos.length === 0) return <p className="vazio">Sem leituras no período.</p>;

  const maxCiclo = Math.max(
    base,
    ...pontos.map((p) => (p.inspecao ?? 0) + (p.ociosidade ?? 0))
  );
  const yMax = Math.ceil((maxCiclo * 1.08) / 5) * 5;

  const w = largura - M.left - M.right;
  const h = ALTURA - M.top - M.bottom;
  const passo = w / pontos.length;
  const gap = passo > 6 ? 2 : 0;
  const barra = Math.max(1, passo - gap);
  const y = (v: number) => M.top + h - (v / yMax) * h;
  const raio = Math.min(4, barra / 2);

  const ticks: number[] = [];
  const intervalo = yMax <= 40 ? 10 : yMax <= 100 ? 20 : 60;
  for (let t = 0; t <= yMax; t += intervalo) ticks.push(t);

  // Barra com topo arredondado, base reta na linha zero.
  const caminho = (x: number, yTopo: number, yBase: number, arredonda: boolean) => {
    const alt = yBase - yTopo;
    if (alt <= 0) return "";
    const r = arredonda ? Math.min(raio, alt) : 0;
    return `M${x},${yBase} V${yTopo + r} Q${x},${yTopo} ${x + r},${yTopo} H${x + barra - r} Q${x + barra},${yTopo} ${x + barra},${yTopo + r} V${yBase} Z`;
  };

  // Rótulos de pausa: desce para a linha de baixo quando ficariam sobrepostos.
  const rotulosPausa: { i: number; x: number; linha: number; texto: string }[] = [];
  const fimLinha: number[] = [];
  pontos.forEach((pt, i) => {
    if (pt.pausaDepois === null || i >= pontos.length - 1) return;
    const x = M.left + (i + 1) * passo;
    const texto = `pausa ${fmtPausa(pt.pausaDepois)}`;
    const larguraTexto = texto.length * 6 + 8;
    let linha = fimLinha.findIndex((fim) => x > fim);
    if (linha === -1) linha = fimLinha.length;
    fimLinha[linha] = x + larguraTexto;
    rotulosPausa.push({ i, x, linha, texto });
  });

  const p = hover !== null ? pontos[hover] : null;
  const tipX = hover !== null ? M.left + hover * passo + passo / 2 : 0;

  return (
    <div ref={ref} className="grafico" onMouseLeave={() => setHover(null)}>
      <svg
        width="100%"
        height={ALTURA}
        viewBox={`0 0 ${largura} ${ALTURA}`}
        preserveAspectRatio="none"
        role="img"
        aria-label="Tempo de inspeção e ociosidade por leitura"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={M.left + w} y1={y(t)} y2={y(t)} className={t === 0 ? "eixo" : "grade"} />
            <text x={M.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="tick">
              {t}
            </text>
          </g>
        ))}
        <text x={M.left - 6} y={M.top - 6} textAnchor="end" className="tick">s</text>

        {pontos.map((pt, i) => {
          const x = M.left + i * passo + gap / 2;
          const ins = pt.inspecao ?? 0;
          const oc = pt.ociosidade ?? 0;
          const temOcio = oc > 0;
          const yIns = y(ins);
          const yTot = y(ins + oc);
          const sep = temOcio && yIns - yTot > 2 ? 1 : 0; // 2px de respiro entre segmentos
          return (
            <g key={pt.id} opacity={hover === null || hover === i ? 1 : 0.45}>
              <path d={caminho(x, yIns, y(0), !temOcio)} className="serie-inspecao" />
              {temOcio && <path d={caminho(x, yTot, yIns - sep * 2, true)} className="serie-ociosidade" />}
            </g>
          );
        })}

        {rotulosPausa.map((r) => (
          <g key={`p${r.i}`}>
            <line x1={r.x} x2={r.x} y1={M.top + r.linha * 13} y2={M.top + h} className="pausa" />
            <text x={r.x + 3} y={M.top + 8 + r.linha * 13} className="tick">
              {r.texto}
            </text>
          </g>
        ))}

        <line x1={M.left} x2={M.left + w} y1={y(base)} y2={y(base)} className="ref-base" />
        <text x={M.left + w + 6} y={y(base)} dy="0.32em" className="ref-rotulo">
          base {base}s
        </text>
        <line x1={M.left} x2={M.left + w} y1={y(takt)} y2={y(takt)} className="ref-takt" />
        <text x={M.left + w + 6} y={y(takt)} dy="0.32em" className="ref-rotulo forte">
          takt {takt}s
        </text>

        {/* áreas de hover maiores que as barras */}
        {pontos.map((pt, i) => (
          <rect
            key={`h${pt.id}`}
            x={M.left + i * passo}
            y={M.top}
            width={passo}
            height={h}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
          />
        ))}

        <text x={M.left} y={ALTURA - 8} className="tick">
          leituras em ordem cronológica →
        </text>
      </svg>

      {p && (
        <div
          className="tooltip"
          style={{
            left: Math.min(Math.max(tipX, 110), largura - 110),
            top: 8,
          }}
        >
          <div className="tooltip-titulo">
            #{p.id} · {p.tag} · {p.hora}
          </div>
          <div className="tooltip-linha">
            <span className="chave inspecao" /> Inspeção <b>{fmt(p.inspecao)}</b>
          </div>
          <div className="tooltip-linha">
            <span className="chave ociosidade" /> Ociosidade{" "}
            <b>{p.pausaDepois !== null ? `pausa (${fmtPausa(p.pausaDepois)})` : fmt(p.ociosidade)}</b>
          </div>
          {p.inspecao !== null && p.ociosidade !== null && (
            <div className="tooltip-linha">
              Ciclo <b>{fmt(p.inspecao + p.ociosidade)}</b>{" "}
              {p.inspecao + p.ociosidade <= takt ? "✓ dentro do takt" : "✕ acima do takt"}
            </div>
          )}
          <div className="tooltip-linha secundario">{p.status}</div>
        </div>
      )}
    </div>
  );
}
