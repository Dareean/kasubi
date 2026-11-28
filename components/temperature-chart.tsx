type ChartPoint = { suhu_c: number | null; dibaca_pada: string };

type Props = {
  points: ChartPoint[];
  warning: number | null;
  danger: number | null;
};

const chartWidth = 640;
const chartHeight = 220;
const padding = { top: 16, right: 12, bottom: 30, left: 42 };
const minTemperature = 20;
const maxTemperature = 40;

function yPosition(value: number) {
  const usableHeight = chartHeight - padding.top - padding.bottom;
  return padding.top + ((maxTemperature - value) / (maxTemperature - minTemperature)) * usableHeight;
}

export function TemperatureChart({ points, warning, danger }: Props) {
  const measured = points.filter(
    (point): point is { suhu_c: number; dibaca_pada: string } => point.suhu_c !== null
  );
  const usableWidth = chartWidth - padding.left - padding.right;
  const usableHeight = chartHeight - padding.top - padding.bottom;
  const path = measured
    .map((point, index) => {
      const x = padding.left + (index / Math.max(measured.length - 1, 1)) * usableWidth;
      const y = yPosition(point.suhu_c);
      return `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="chart-wrap">
      {measured.length === 0 ? (
        <p className="empty-chart">Grafik akan tampil setelah perangkat mengirim data suhu.</p>
      ) : (
        <svg
          className="temperature-chart"
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          role="img"
          aria-label="Grafik suhu kandang hari ini dalam derajat Celsius"
        >
          {[20, 25, 30, 35, 40].map((value) => {
            const y = yPosition(value);
            return (
              <g key={value}>
                <line x1={padding.left} x2={chartWidth - padding.right} y1={y} y2={y} className="chart-grid" />
                <text x={padding.left - 8} y={y + 4} textAnchor="end" className="chart-label">
                  {value}°
                </text>
              </g>
            );
          })}
          {warning !== null && (
            <line
              x1={padding.left}
              x2={chartWidth - padding.right}
              y1={yPosition(warning)}
              y2={yPosition(warning)}
              className="chart-warning-line"
            />
          )}
          {danger !== null && (
            <line
              x1={padding.left}
              x2={chartWidth - padding.right}
              y1={yPosition(danger)}
              y2={yPosition(danger)}
              className="chart-danger-line"
            />
          )}
          <path d={path} className="chart-temperature-line" />
          <text x={padding.left} y={chartHeight - 8} className="chart-label">Awal hari</text>
          <text x={chartWidth - padding.right} y={chartHeight - 8} textAnchor="end" className="chart-label">
            Terbaru
          </text>
          <rect
            x={padding.left}
            y={padding.top}
            width={usableWidth}
            height={usableHeight}
            className="chart-hit-area"
          />
        </svg>
      )}
      <div className="chart-legend">
        <span><i className="legend-temp" /> Suhu</span>
        {warning !== null && <span><i className="legend-warning" /> Waspada {warning}°C</span>}
        {danger !== null && <span><i className="legend-danger" /> Bahaya {danger}°C</span>}
      </div>
    </div>
  );
}
