// Libellé d'axe sur plusieurs lignes (un mot par ligne) pour ne pas être coupé sur mobile
export function AxisTick({ x, y, textAnchor, payload, fontSize = 11 }: any) {
  const words: string[] = String(payload.value).split(' ');
  return (
    <text x={x} y={y} textAnchor={textAnchor} fontSize={fontSize} fill="#64748b">
      {words.map((word, index) => (
        <tspan key={index} x={x} dy={index === 0 ? '0.71em' : 13}>
          {word}
        </tspan>
      ))}
    </text>
  );
}
