'use client'

import Image from 'next/image'
import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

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

export default function ProductImageGallery({ images, productName, activeIndex, onChange }: Props) {
  const [internalIndex, setInternalIndex] = useState(0)
  const selectedIndex = activeIndex ?? internalIndex
  const activeImage = images[selectedIndex]
  const showImage = (index: number) => {
    const nextIndex = (index + images.length) % images.length
    if (activeIndex === undefined) setInternalIndex(nextIndex)
    onChange?.(nextIndex)
  }

  return (
    <div>
      <div className="group relative aspect-square overflow-hidden border border-silver bg-white">
        {activeImage ? (
          <Image
            src={activeImage.url}
            alt={activeImage.alt?.trim() || productName}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="object-contain p-4 transition-transform duration-500 group-hover:scale-[1.02]"
          />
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
              className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-silver bg-white/90 text-navy-dark shadow-sm transition hover:bg-white"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              onClick={() => showImage(selectedIndex + 1)}
              aria-label="Show next product image"
              className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-silver bg-white/90 text-navy-dark shadow-sm transition hover:bg-white"
            >
              <ChevronRight size={20} />
            </button>
            <span className="absolute bottom-3 right-3 rounded-full bg-navy-dark/75 px-3 py-1 text-xs font-medium text-white">
              {selectedIndex + 1} / {images.length}
            </span>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="mt-3 flex gap-3 overflow-x-auto pb-2" aria-label="Product images">
          {images.map((image, index) => (
            <button
              key={`${image.url}-${index}`}
              type="button"
              onClick={() => showImage(index)}
              aria-label={`Show product image ${index + 1}`}
              aria-pressed={index === selectedIndex}
              className={`relative h-20 w-20 shrink-0 overflow-hidden border-2 bg-white transition-colors ${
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
    </div>
  )
}
