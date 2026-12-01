import { UserRound, Cog } from 'lucide-react'
import '../styles/nav-admin-profile.css'

// Иконка «Профиля» у настоящего админа: левая половина — человек, правая — шестерёнка (две иконки, каждая обрезана по своей половине).
// Показывается только админу: одиночное нажатие по ней открывает «Админ», двойное — профиль (navTap.profileTap). Стили — nav-admin-profile.css.
export default function ProfileAdminIcon() {
  return (
    <span className="shellV2NavHalf" aria-hidden="true">
      <UserRound className="shellV2NavHalfL" />
      <Cog className="shellV2NavHalfR" />
    </span>
  )
}
