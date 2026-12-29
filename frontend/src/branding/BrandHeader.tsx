import { resolveAssetUrl } from '../api/client'
import type { Branding, Content } from './theme'
import s from './Branding.module.css'

export function BrandHeader({ brand }: { brand: Branding }) {
  return <>
    {(brand.name || brand.logo || brand.slogan) && <div className={s.identity}>
      {brand.logo && <img src={resolveAssetUrl(brand.logo)} alt={brand.name ? '' : 'Логотип'} />}
      <div><strong>{brand.name}</strong>{brand.slogan && <div>{brand.slogan}</div>}</div>
    </div>}
    {brand.content.banner && <img className={s.banner} src={resolveAssetUrl(brand.content.banner)} alt="Баннер кофейни" />}
  </>
}

export function Contacts({ content: c }: { content: Content }) {
  if (!c.instagram && !c.phone && !c.whatsapp && !c.website) return null
  return <div className={s.contacts}>
    {c.phone && <a href={'tel:' + c.phone.replace(/[^+0-9]/g, '')}>{c.phone}</a>}
    {c.whatsapp && <a href={'https://wa.me/' + c.whatsapp.replace(/\D/g, '')}>WhatsApp</a>}
    {c.instagram && <a href={'https://www.instagram.com/' + c.instagram.replace(/^@/, '')}>Instagram</a>}
    {c.website.startsWith('https://') && <a href={c.website}>Сайт</a>}
  </div>
}
