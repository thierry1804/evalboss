import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Legend } from 'recharts';

interface RadarData {
  subject: string;
  value: number;
  fullMark?: number;
}

interface RadarChartComponentProps {
  data: RadarData[];
  dataKey?: string;
  title?: string;
  maxValue?: number;
  color?: string;
  secondData?: RadarData[];
  secondDataKey?: string;
  secondColor?: string;
}

// Libellé d'axe sur plusieurs lignes (un mot par ligne) pour ne pas être coupé sur mobile
function AxisTick({ x, y, textAnchor, payload }: any) {
  const words: string[] = String(payload.value).split(' ');
  return (
    <text x={x} y={y} textAnchor={textAnchor} fontSize={12} fill="#64748b">
      {words.map((word, index) => (
        <tspan key={index} x={x} dy={index === 0 ? 0 : 14}>
          {word}
        </tspan>
      ))}
    </text>
  );
}

export function RadarChartComponent({
  data,
  dataKey = 'value',
  title,
  maxValue = 100,
  color = '#2563eb',
  secondData,
  secondDataKey = 'value2',
  secondColor = '#8b5cf6',
}: RadarChartComponentProps) {
  // Combiner les données si nécessaire pour comparaison
  const chartData = secondData
    ? data.map((item, index) => ({
        ...item,
        [dataKey]: item.value,
        [secondDataKey]: secondData[index]?.value || 0,
      }))
    : data;

  return (
    <div className="w-full">
      {title && <h3 className="text-lg font-semibold mb-4 text-center">{title}</h3>}
      <ResponsiveContainer width="100%" height={400}>
        <RadarChart data={chartData} outerRadius="55%">
          <PolarGrid />
          <PolarAngleAxis dataKey="subject" tick={<AxisTick />} />
          <PolarRadiusAxis angle={90} domain={[0, maxValue]} />
          <Radar
            name="Auto-évaluation"
            dataKey={dataKey}
            stroke={color}
            fill={color}
            fillOpacity={0.3}
            strokeWidth={2}
          />
          {secondData && (
            <Radar
              name="Manager"
              dataKey={secondDataKey}
              stroke={secondColor}
              fill={secondColor}
              fillOpacity={0.3}
              strokeWidth={2}
              strokeDasharray="5 5"
            />
          )}
          <Legend />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

