import { cloudinaryThumb } from '../api/cloudinary'
import { resolveAssetUrl } from '../api/client'
import { menuPhoto } from '../menu/menuPhoto'

export type ProductPhotoProps = {
  imagePath: string | null | undefined
  name?: string
  alt?: string
  className?: string | undefined
  /** Rendered width in CSS px; Cloudinary URLs are resized to 2× of it. Omit for the original. */
  width?: number
}

/** Product image with Cloudinary resizing and a fallback picture for missing/broken files. */
export function ProductPhoto({ imagePath, alt = '', name = alt, className, width }: ProductPhotoProps) {
  const fallback = menuPhoto(name)
  const url = imagePath?.includes('/coffee-mvp/demo/products/demo-') ? undefined : resolveAssetUrl(imagePath)
  const src = (width ? cloudinaryThumb(url, width * 2) : url) ?? fallback

  return (
    <span className={className}>
      <img
        src={src}
        alt={alt}
        draggable={false}
        loading={width ? 'lazy' : 'eager'}
        onError={({ currentTarget }) => {
          if (currentTarget.getAttribute('src') !== fallback) currentTarget.src = fallback
        }}
      />
    </span>
  )
}
