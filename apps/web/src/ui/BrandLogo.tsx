import { useTranslation } from 'react-i18next'

export interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg'
  showWordmark?: boolean
  className?: string
}

const ICON_SIZE: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'size-8',
  md: 'size-10',
  lg: 'size-14',
}

const TEXT_SIZE: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'text-lead',
  md: 'text-title',
  lg: 'text-display',
}

export function BrandLogo({ size = 'md', showWordmark = true, className = '' }: BrandLogoProps) {
  const { t } = useTranslation()
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <img
        src="/files/brand/ep-logo.svg"
        alt={t('app.wordmark')}
        className={`${ICON_SIZE[size]} shrink-0 rounded-sm shadow-offset-onair`}
      />
      {showWordmark && (
        <span className={`font-display ${TEXT_SIZE[size]} font-bold tracking-tight text-marquee`}>
          {t('app.wordmark')}
        </span>
      )}
    </span>
  )
}
