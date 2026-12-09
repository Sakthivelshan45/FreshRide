'use client'

import Image from 'next/image'
import { useState } from 'react'

type TeamChatAvatarProps = {
  name: string
  personId: string
  photoUrl?: string
  size: 28 | 44
  online?: boolean
}

function getAvatarColor(personId: string) {
  let hash = 0
  for (const character of personId) hash = (hash * 31 + character.charCodeAt(0)) >>> 0
  const hue = 104 + (hash % 66)
  const saturation = 34 + (hash % 9)
  const lightness = 89 + (hash % 6)
  return {
    background: `hsl(${hue} ${saturation}% ${lightness}%)`,
    foreground: `hsl(${hue} 38% 28%)`,
  }
}

export default function TeamChatAvatar({
  name,
  personId,
  photoUrl,
  size,
  online = false,
}: TeamChatAvatarProps) {
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null)
  const colors = getAvatarColor(personId)
  const activePhotoUrl = photoUrl && failedPhotoUrl !== photoUrl ? photoUrl : null

  return (
    <span
      role="img"
      aria-label={online ? `${name}, online` : name}
      className="relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold"
      style={{
        width: size,
        height: size,
        backgroundColor: colors.background,
        color: colors.foreground,
        fontSize: Math.max(12, Math.round(size * 0.36)),
      }}
    >
      {activePhotoUrl ? (
        <Image
          src={activePhotoUrl}
          alt=""
          width={size}
          height={size}
          sizes={`${size}px`}
          unoptimized
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailedPhotoUrl(activePhotoUrl)}
        />
      ) : (
        <span aria-hidden="true">{name.trim().slice(0, 1).toUpperCase() || 'A'}</span>
      )}
    </span>
  )
}
