export type DeviceKind = 'iphone' | 'ipad' | 'android' | 'mac' | 'windows' | 'other'

const SIGNS: readonly [RegExp, DeviceKind][] = [
  [/iPad/, 'ipad'],
  [/iPhone/, 'iphone'],
  [/Android/, 'android'],
  [/Macintosh/, 'mac'],
  [/Windows/, 'windows'],
]

/** The sort of device behind a browser's own description. iPads often say that they are Macs. */
export const deviceKind = (userAgent: string | null | undefined): DeviceKind =>
  SIGNS.find(([sign]) => sign.test(userAgent ?? ''))?.[1] ?? 'other'
