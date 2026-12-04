'use client'

import Image from 'next/image'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react'

export type ProductGalleryImage = {
  url: string
  alt: string | null
}

type Props = {
  images: ProductGalleryImage[]
  productName: string
  activeIndex?: number
  onChange?: (index: number) => void
}

function getTouchDistance(touches: React.TouchList) {
  const first = touches[0]
  const second = touches[1]
  return Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)
}

export default function ProductImageGallery({ images, productName, activeIndex, onChange }: Props) {
  const [internalIndex, setInternalIndex] = useState(0)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [zoomScale, setZoomScale] = useState(1)
  const selectedIndex = activeIndex ?? internalIndex
  const selectedIndexRef = useRef(selectedIndex)
  const activeImage = images[selectedIndex]
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const pinchStart = useRef<{ distance: number; scale: number } | null>(null)
  const swipeOccurredAt = useRef(0)
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)

  const showImage = useCallback((index: number) => {
    if (images.length === 0) return
    const nextIndex = (index + images.length) % images.length
    selectedIndexRef.current = nextIndex
    if (activeIndex === undefined) setInternalIndex(nextIndex)
    onChange?.(nextIndex)
    setZoomScale(1)
  }, [activeIndex, images.length, onChange])

  const showImageRef = useRef(showImage)

  useEffect(() => {
    selectedIndexRef.current = selectedIndex
  }, [selectedIndex])

  useEffect(() => {
    showImageRef.current = showImage
  }, [showImage])

  const closeLightbox = useCallback(() => setLightboxOpen(false), [])

  useEffect(() => {
    if (!lightboxOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeLightbox()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        showImageRef.current(selectedIndexRef.current - 1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        showImageRef.current(selectedIndexRef.current + 1)
      } else if (event.key === 'Tab') {
        const focusable = dialogRef.current?.querySelectorAll<HTMLButtonElement>(
          'button:not([disabled])'
        )
        if (!focusable?.length) return

        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      returnFocusRef.current?.focus()
    }
  }, [closeLightbox, lightboxOpen])

  const openLightbox = () => {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setLightboxOpen(true)
  }

  const handleSwipeStart = (event: React.TouchEvent) => {
    const touch = event.touches[0]
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null
  }

  const handleSwipeEnd = (event: React.TouchEvent) => {
    const start = touchStart.current
    const touch = event.changedTouches[0]
    touchStart.current = null
    if (!start || !touch) return

    const deltaX = touch.clientX - start.x
    const deltaY = touch.clientY - start.y
    if (Math.abs(deltaX) > 48 && Math.abs(deltaX) > Math.abs(deltaY)) {
      swipeOccurredAt.current = Date.now()
      showImage(selectedIndex + (deltaX < 0 ? 1 : -1))
    }
  }

  const handlePinchStart = (event: React.TouchEvent) => {
    if (event.touches.length === 2) {
      pinchStart.current = { distance: getTouchDistance(event.touches), scale: zoomScale }
      touchStart.current = null
    } else {
      handleSwipeStart(event)
    }
  }

  const handlePinchMove = (event: React.TouchEvent) => {
    const start = pinchStart.current
    if (start && event.touches.length === 2) {
      setZoomScale(Math.min(3, Math.max(1, start.scale * getTouchDistance(event.touches) / start.distance)))
    }
  }

  const handlePinchEnd = (event: React.TouchEvent) => {
    if (event.touches.length < 2) pinchStart.current = null
    if (!pinchStart.current) handleSwipeEnd(event)
  }

  return (
    <div>
      <div className="group relative aspect-square overflow-hidden rounded-xl border border-silver bg-white">
        {activeImage ? (
          <button
            type="button"
            onClick={() => {
              if (Date.now() - swipeOccurredAt.current < 400) return
              openLightbox()
            }}
            onTouchStart={handleSwipeStart}
            onTouchEnd={handleSwipeEnd}
            aria-label={`View ${productName} image ${selectedIndex + 1} full screen`}
            className="absolute inset-0 block h-full w-full cursor-zoom-in touch-pan-y focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-primary"
          >
            <Image
              src={activeImage.url}
              alt={activeImage.alt?.trim() || productName}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-contain p-4 transition-transform duration-200 motion-reduce:transform-none motion-reduce:transition-none group-hover:scale-[1.025]"
            />
          </button>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-light-bg text-sm text-green-secondary">
            No product images yet
          </div>
        )}

        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => showImage(selectedIndex - 1)}
              aria-label="Show previous product image"
              className="absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-silver bg-white/95 text-navy-dark shadow-sm transition-colors duration-200 hover:bg-light-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={() => showImage(selectedIndex + 1)}
              aria-label="Show next product image"
              className="absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-silver bg-white/95 text-navy-dark shadow-sm transition-colors duration-200 hover:bg-light-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary"
            >
              <ChevronRight size={20} />
            </button>
            <span
              className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-navy-dark/80 px-3 py-1 text-xs font-medium text-white"
              aria-live="polite"
            >
              {selectedIndex + 1} / {images.length}
            </span>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="mt-3 flex gap-3 overflow-x-auto pb-2" role="group" aria-label="Product images">
          {images.map((image, index) => (
            <button
              key={`${image.url}-${index}`}
              type="button"
              onClick={() => showImage(index)}
              aria-label={`Show product image ${index + 1}`}
              aria-pressed={index === selectedIndex}
              className={`relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border-2 bg-white transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary ${
                index === selectedIndex ? 'border-green-primary' : 'border-silver hover:border-green-secondary'
              }`}
            >
              <Image
                src={image.url}
                alt={image.alt?.trim() || `${productName} image ${index + 1}`}
                fill
                sizes="80px"
                className="object-contain p-1"
              />
            </button>
          ))}
        </div>
      )}

      {lightboxOpen && activeImage && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-dark/95 p-3 sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeLightbox()
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={`${productName} product images`}
            className="flex h-full max-h-[900px] w-full max-w-6xl flex-col"
          >
            <div className="flex min-h-12 items-center justify-between gap-3 text-white">
              <p className="min-w-0 truncate text-sm font-medium">{productName}</p>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoomScale((scale) => Math.max(1, scale - 0.25))}
                  disabled={zoomScale <= 1}
                  aria-label="Zoom out"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-40"
                >
                  <Minus size={20} />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomScale((scale) => Math.min(3, scale + 0.25))}
                  disabled={zoomScale >= 3}
                  aria-label="Zoom in"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-40"
                >
                  <Plus size={20} />
                </button>
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={closeLightbox}
                  aria-label="Close image viewer"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <X size={22} />
                </button>
              </div>
            </div>

            <div
              className="relative min-h-0 flex-1 touch-none overflow-hidden"
              onTouchStart={handlePinchStart}
              onTouchMove={handlePinchMove}
              onTouchEnd={handlePinchEnd}
            >
              <Image
                key={activeImage.url}
                src={activeImage.url}
                alt={activeImage.alt?.trim() || productName}
                fill
                sizes="100vw"
                priority
                draggable={false}
                className="select-none object-contain transition-transform duration-200 motion-reduce:transition-none"
                style={{ transform: `scale(${zoomScale})` }}
              />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => showImage(selectedIndex - 1)}
                    aria-label="Show previous product image"
                    className="absolute left-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-navy-dark shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary sm:left-3"
                  >
                    <ChevronLeft size={22} />
                  </button>
                  <button
                    type="button"
                    onClick={() => showImage(selectedIndex + 1)}
                    aria-label="Show next product image"
                    className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-navy-dark shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-primary sm:right-3"
                  >
                    <ChevronRight size={22} />
                  </button>
                </>
              )}
            </div>

            <p className="min-h-10 pt-2 text-center text-sm text-white/85" aria-live="polite">
              Image {selectedIndex + 1} of {images.length} · Swipe to browse, pinch or use controls to zoom
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
