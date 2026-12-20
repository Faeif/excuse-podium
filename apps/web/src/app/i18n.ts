import { resources, SOURCE_LOCALE } from '@ep/i18n'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

await i18n.use(initReactI18next).init({
  resources,
  lng: SOURCE_LOCALE,
  fallbackLng: SOURCE_LOCALE,
  defaultNS: 'common',
  interpolation: { escapeValue: false },
})

export default i18n
