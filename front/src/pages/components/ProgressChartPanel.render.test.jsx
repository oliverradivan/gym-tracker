import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('@/components/charts/chart-context', () => ({
  useChartStable: () => ({ xScale: () => 0, xAccessor: () => 0 }),
  useYScale: () => () => 0,
}))
vi.mock('@/components/charts/line-chart', () => ({
  default: ({ children }) => <div>{children}</div>,
}))
vi.mock('@/components/charts/line', () => ({ default: () => null }))
vi.mock('@/components/charts/grid', () => ({ default: () => null }))
vi.mock('@/components/charts/x-axis', () => ({ default: () => null }))
vi.mock('@/components/charts/y-axis', () => ({ default: () => null }))
vi.mock('@/components/charts/tooltip/chart-tooltip', () => ({
  default: () => null,
}))

import ProgressChartPanel from './ProgressChartPanel'

describe('ProgressChartPanel render', () => {
  it('renders the chart legend', () => {
    render(
      <ProgressChartPanel
        bestPaceChartPoint={null}
        bestPacePoint={null}
        category="Push"
        chartData={[]}
        chartMetric="volume"
        chartScrollMax={0}
        chartScrollPosition={0}
        chartScrollRef={{ current: null }}
        chartStroke="#000"
        graphScrollable={false}
        handleChartSliderChange={vi.fn()}
        isMobile={false}
        metricLabel="Volume"
        progressLength={0}
      />
    )

    expect(screen.getByText('Actual volume')).toBeTruthy()
  })

  it('labels cardio progress as pace and shows the best pace', () => {
    render(
      <ProgressChartPanel
        bestPaceChartPoint={{ actualValue: 300 }}
        bestPacePoint={{ pace: 300, index: 0 }}
        category="Cardio"
        chartData={[{ date: new Date('2026-01-01'), actualValue: 300 }]}
        chartMetric="pace_seconds_per_km"
        chartScrollMax={0}
        chartScrollPosition={0}
        chartScrollRef={{ current: null }}
        chartStroke="#000"
        graphScrollable={false}
        handleChartSliderChange={vi.fn()}
        isMobile={false}
        metricLabel="Pace (min/km)"
        progressLength={1}
      />
    )

    expect(screen.getByText('Best pace')).toBeTruthy()
    expect(screen.getByText('5:00 min/km')).toBeTruthy()
    expect(screen.getByText('Actual pace (min/km)')).toBeTruthy()
  })

  it('explains why legacy cardio sessions have no pace graph', () => {
    render(
      <ProgressChartPanel
        bestPaceChartPoint={null}
        bestPacePoint={null}
        category="Cardio"
        chartData={[]}
        chartMetric="pace_seconds_per_km"
        chartScrollMax={0}
        chartScrollPosition={0}
        chartScrollRef={{ current: null }}
        chartStroke="#000"
        graphScrollable={false}
        handleChartSliderChange={vi.fn()}
        isMobile={false}
        metricLabel="Pace (min/km)"
        progressLength={0}
      />
    )

    expect(screen.getByText('Log a cardio workout with distance to see your pace trend.')).toBeTruthy()
  })
})
