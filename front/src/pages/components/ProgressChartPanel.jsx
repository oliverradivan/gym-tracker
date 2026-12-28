import { curveLinear } from '@visx/curve'
import { formatPace } from '../../lib/progressSummary'
import { EXERCISE_CATEGORIES } from '../../utils/exerciseCategory'
import { useChartStable, useYScale } from '@/components/charts/chart-context'
import LineChart from '@/components/charts/line-chart'
import Line from '@/components/charts/line'
import Grid from '@/components/charts/grid'
import XAxis from '@/components/charts/x-axis'
import YAxis from '@/components/charts/y-axis'
import ChartTooltip from '@/components/charts/tooltip/chart-tooltip'

function BestPaceMarker({ point, color }) {
  const { xScale, xAccessor } = useChartStable()
  const yScale = useYScale()

  if (!point) return null

  const x = xScale(xAccessor(point))
  const y = yScale(point.actualValue)
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null

  return (
    <g transform={`translate(${x}, ${y})`} aria-hidden="true" pointerEvents="none">
      <circle r="8" fill={color} stroke="white" strokeWidth="3" />
    </g>
  )
}

BestPaceMarker.__isPostOverlay = true

export default function ProgressChartPanel({
  bestPaceChartPoint,
  bestPacePoint,
  category,
  chartData,
  chartDateRange,
  chartMetric,
  chartRange,
  chartScrollMax,
  chartScrollPosition,
  chartScrollRef,
  chartStroke,
  graphScrollable,
  handleChartSliderChange,
  isMobile,
  metricLabel,
  progressLength,
}) {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const renderChart = () => (
    <LineChart
      data={chartData}
      xDataKey="date"
      xDomain={chartDateRange ? [chartDateRange.startDate, chartDateRange.endDate] : undefined}
      animationDuration={prefersReducedMotion ? 0 : 600}
      animationEasing="cubic-bezier(0.22, 1, 0.36, 1)"
      key={chartMetric}
      style={{ touchAction: isMobile && graphScrollable ? 'pan-x' : 'none' }}
    >
      <Grid horizontal />
      <Line dataKey="actualValue" stroke={chartStroke} curve={curveLinear} fadeEdges showHighlight={true} showMarkers />
      {category === EXERCISE_CATEGORIES.CARDIO && (
        <BestPaceMarker point={bestPaceChartPoint} color={chartStroke} />
      )}
      <YAxis
        formatLargeNumbers={false}
        formatValue={category === EXERCISE_CATEGORIES.CARDIO ? (value) => formatPace(Math.abs(value)) : undefined}
      />
      <XAxis
        tickMode={chartRange === 'month' ? 'interval' : 'data'}
        intervalDays={1}
        numTicks={chartData.length}
        formatLabel={chartData.length > 12
          ? (date) => `${date.getMonth() + 1}/${date.getDate()}`
          : undefined}
      />
      <ChartTooltip
        backgroundColor="var(--tooltip-bg)"
        animateCrosshair={false}
        indicatorFadeEdges="none"
        rows={(point) => {
          const value = point.value ?? point.actualValue ?? 0
          return [{
            label: metricLabel,
            value: category === EXERCISE_CATEGORIES.CARDIO ? formatPace(Math.abs(value)) : value,
            color: chartStroke,
          }]
        }}
      />
    </LineChart>
  )

  return (
    <div className="chart-box">
      {category === EXERCISE_CATEGORIES.CARDIO && bestPacePoint && (
        <p className="best-pace-summary">
          <span>Best pace</span>
          <strong>{formatPace(bestPacePoint.pace)}</strong>
        </p>
      )}
      {category === EXERCISE_CATEGORIES.CARDIO && chartData.length === 0 ? (
        <p className="status-message" role="status">
          {chartRange === 'month'
            ? 'No workouts in the last 30 days.'
            : 'Log a cardio workout with distance to see your pace trend.'}
        </p>
      ) : chartData.length === 0 ? (
        <p className="status-message" role="status">No workouts in the last 30 days.</p>
      ) : graphScrollable ? (
        <>
          <div className="chart-scroll-wrapper" ref={chartScrollRef} data-swipe-ignore>
            <div style={{ width: `${Math.max(800, progressLength * (progressLength > 12 ? 72 : 45))}px`, height: '400px' }}>
              {renderChart()}
            </div>
          </div>
          {chartScrollMax > 0 && (
            <div className="chart-scroll-control" data-swipe-ignore>
              <input
                type="range"
                min="0"
                max={chartScrollMax}
                step="1"
                value={Math.min(chartScrollPosition, chartScrollMax)}
                onChange={handleChartSliderChange}
                aria-label="Scroll progress chart horizontally"
              />
            </div>
          )}
        </>
      ) : (
        renderChart()
      )}

      <div className="chart-footer">
        <div className="chart-legend" aria-label="Chart legend">
          <span className="legend-item">
            <span className="legend-line actual-line" />
            Actual {metricLabel.toLowerCase()}
          </span>
        </div>
      </div>
    </div>
  )
}
