import { Suspense, useEffect, useRef, useState } from 'react'
import { lazyWithReload } from './lazyWithReload'
import ErrorBoundary from './ErrorBoundary'
import { useLocation, useNavigate } from 'react-router-dom'
import { navigateForSwipe } from './swipe-navigation'
import { BackgroundShell } from './PageBackground'
import { BackgroundPageActive } from '../context/BackgroundContext'
import './SwipeDeck.css'

const PAGES = [
  '/dashboard',
  '/history',
  '/logworkout',
  '/progress',
  '/settings',
]

const PAGE_COMPONENTS = [
  lazyWithReload(() => import('../pages/dashboard')),
  lazyWithReload(() => import('../pages/history')),
  lazyWithReload(() => import('../pages/logworkout')),
  lazyWithReload(() => import('../pages/progress')),
  lazyWithReload(() => import('../pages/settings')),
]

const EDGE_RESISTANCE = 0.3
const MAX_EDGE_OVERSCROLL_PX = 48

function getIndexFromPath(pathname) {
  if (pathname.startsWith('/history')) return 1
  if (pathname.startsWith('/logworkout')) return 2
  if (pathname.startsWith('/progress')) return 3
  if (pathname.startsWith('/settings')) return 4
  return 0
}

function applyEdgeResistance(deltaX, atStart, atEnd) {
  const overscrollingStart = atStart && deltaX > 0
  const overscrollingEnd = atEnd && deltaX < 0

  if (!overscrollingStart && !overscrollingEnd) {
    return deltaX
  }

  const damped = deltaX * EDGE_RESISTANCE
  const clampedMagnitude = Math.min(
    Math.abs(damped),
    MAX_EDGE_OVERSCROLL_PX
  )

  return Math.sign(deltaX) * clampedMagnitude
}

function isSwipeIgnoredTarget(target) {
  return (
    target instanceof Element &&
    Boolean(target.closest('[data-swipe-ignore]'))
  )
}

function createEmptyDragState(ignored = false) {
  return {
    startX: 0,
    startY: 0,
    startTime: 0,
    axis: null,
    deltaX: 0,
    dispatched: false,
    ignored,
  }
}

function SwipeDeck() {
  const location = useLocation()
  const navigate = useNavigate()

  const activeIndex = getIndexFromPath(location.pathname)
  const activeIndexRef = useRef(activeIndex)
  const [visitedPages, setVisitedPages] = useState(
    () => new Set([activeIndex])
  )

  if (!visitedPages.has(activeIndex)) {
    setVisitedPages((previous) => new Set([...previous, activeIndex]))
  }

  useEffect(() => {
    activeIndexRef.current = activeIndex
  }, [activeIndex])

  const containerRef = useRef(null)

  const drag = useRef(createEmptyDragState())

  const [dragPercent, setDragPercent] = useState(0)
  const [isDragging, setIsDragging] = useState(false)

  const goToIndex = (index) => {
    const currentIndex = activeIndexRef.current

    const clamped = Math.max(
      0,
      Math.min(PAGES.length - 1, index)
    )

    if (clamped !== currentIndex) {
      navigate(PAGES[clamped])
    }
  }

  // ============================================================
  // Touch Swipe
  // ============================================================

  useEffect(() => {
    const node = containerRef.current

    if (!node) return

    const resetDrag = () => {
      drag.current = createEmptyDragState()
      setDragPercent(0)
      setIsDragging(false)
    }

    const handleTouchStart = (e) => {
      const touch = e.touches[0]

      if (!touch) return

      /*
       * Anything marked with data-swipe-ignore owns the gesture.
       *
       * This is what allows the progress graph and its slider
       * to receive horizontal touches without SwipeDeck turning
       * them into page navigation.
       */
      if (isSwipeIgnoredTarget(e.target)) {
        drag.current = {
          startX: touch.clientX,
          startY: touch.clientY,
          startTime: Date.now(),
          axis: null,
          deltaX: 0,
          dispatched: false,
          ignored: true,
        }

        return
      }

      drag.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: Date.now(),
        axis: null,
        deltaX: 0,
        dispatched: false,
        ignored: false,
      }
    }

    const handleTouchMove = (e) => {
      if (drag.current.ignored) {
        return
      }

      const touch = e.touches[0]

      if (!touch) return

      const containerWidth =
        node.clientWidth || window.innerWidth

      const rawDeltaX =
        touch.clientX - drag.current.startX

      const deltaY =
        touch.clientY - drag.current.startY

      if (drag.current.axis === null) {
        if (
          Math.abs(rawDeltaX) < 8 &&
          Math.abs(deltaY) < 8
        ) {
          return
        }

        drag.current.axis =
          Math.abs(rawDeltaX) > Math.abs(deltaY)
            ? 'x'
            : 'y'
      }

      if (drag.current.axis !== 'x') {
        return
      }

      if (e.cancelable) {
        e.preventDefault()
      }

      const currentIndex =
        activeIndexRef.current

      const deltaX = applyEdgeResistance(
        rawDeltaX,
        currentIndex === 0,
        currentIndex === PAGES.length - 1
      )

      drag.current.deltaX = deltaX

      const totalTrackWidth =
        containerWidth * PAGES.length

      const percentOffset =
        (deltaX / totalTrackWidth) * 100

      setIsDragging(true)
      setDragPercent(percentOffset)
    }

    const handleTouchEnd = () => {
      if (drag.current.ignored) {
        resetDrag()
        return
      }

      if (
        drag.current.axis === 'x' &&
        !drag.current.dispatched
      ) {
        const containerWidth =
          node.clientWidth || window.innerWidth

        const deltaX = drag.current.deltaX

        const duration = Math.max(
          1,
          Date.now() - drag.current.startTime
        )

        const velocity =
          Math.abs(deltaX) / duration

        const currentIndex =
          activeIndexRef.current

        drag.current.dispatched = navigateForSwipe({
          deltaX,
          containerWidth,
          currentIndex,
          goToIndex,
          velocity,
        })
      }

      resetDrag()
    }

    const handleTouchCancel = () => {
      resetDrag()
    }

    node.addEventListener(
      'touchstart',
      handleTouchStart,
      { passive: true }
    )

    node.addEventListener(
      'touchmove',
      handleTouchMove,
      { passive: false }
    )

    node.addEventListener(
      'touchend',
      handleTouchEnd
    )

    node.addEventListener(
      'touchcancel',
      handleTouchCancel
    )

    return () => {
      node.removeEventListener(
        'touchstart',
        handleTouchStart
      )

      node.removeEventListener(
        'touchmove',
        handleTouchMove
      )

      node.removeEventListener(
        'touchend',
        handleTouchEnd
      )

      node.removeEventListener(
        'touchcancel',
        handleTouchCancel
      )
    }
  }, [])

  // ============================================================
  // Mac Trackpad Fast Live Swipe
  // ============================================================

  useEffect(() => {
    const node = containerRef.current

    if (!node) return

    let accumulatedDeltaX = 0
    let wheelTimer = null

    const handleWheel = (e) => {
      /*
       * Let scrollable controls such as the progress graph
       * handle their own horizontal wheel/trackpad scrolling.
       */
      if (isSwipeIgnoredTarget(e.target)) {
        return
      }

      if (
        Math.abs(e.deltaX) <=
        Math.abs(e.deltaY) * 1.2
      ) {
        return
      }

      e.preventDefault()

      const containerWidth =
        node.clientWidth || window.innerWidth

      const currentIndex =
        activeIndexRef.current

      const rawAccumulated =
        accumulatedDeltaX + e.deltaX

      const visualDeltaX =
        applyEdgeResistance(
          -rawAccumulated,
          currentIndex === 0,
          currentIndex === PAGES.length - 1
        )

      accumulatedDeltaX = rawAccumulated

      const totalTrackWidth =
        containerWidth * PAGES.length

      const percentOffset =
        (visualDeltaX / totalTrackWidth) * 100

      setIsDragging(true)
      setDragPercent(percentOffset)

      if (wheelTimer) {
        clearTimeout(wheelTimer)
      }

      wheelTimer = setTimeout(() => {
        const currentIndex =
          activeIndexRef.current

        const deltaX =
          applyEdgeResistance(
            -accumulatedDeltaX,
            currentIndex === 0,
            currentIndex === PAGES.length - 1
          )

        navigateForSwipe({
          deltaX,
          containerWidth,
          currentIndex,
          goToIndex,
        })

        accumulatedDeltaX = 0
        setDragPercent(0)
        setIsDragging(false)
      }, 40)
    }

    node.addEventListener(
      'wheel',
      handleWheel,
      { passive: false }
    )

    return () => {
      node.removeEventListener(
        'wheel',
        handleWheel
      )

      if (wheelTimer) {
        clearTimeout(wheelTimer)
      }
    }
  }, [])

  const baseTranslatePercent =
    -(activeIndex * 20)

  const finalTranslate =
    baseTranslatePercent + dragPercent

  return (
    <BackgroundShell>
      <div
        className="swipe-deck"
        ref={containerRef}
      >
        <div
          className={`swipe-deck-track${
            isDragging ? ' dragging' : ''
          }`}
          style={{
            transform: `translate3d(${finalTranslate}%, 0, 0)`,
          }}
        >
          {PAGE_COMPONENTS.map((Page, index) => (
            <div className="swipe-deck-page" key={PAGES[index]}>
              <BackgroundPageActive.Provider value={index === activeIndex}>
                {(index === activeIndex || visitedPages.has(index)) && (
                  <ErrorBoundary>
                  <Suspense
                    fallback={
                      <div className="swipe-deck-loading" role="status">
                        Loading page…
                      </div>
                    }
                  >
                    <Page />
                  </Suspense>
                  </ErrorBoundary>
                )}
              </BackgroundPageActive.Provider>
            </div>
          ))}
        </div>
      </div>
    </BackgroundShell>
  )
}

export default SwipeDeck