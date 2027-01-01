// Когда рисовать «📤 лог» чужой персоны (PersonaLogButton.jsx): только НАСТОЯЩЕМУ админу и только пока он смотрит приложение как ученик
// («я новенький» или «режим пользователя»). В самой админке кнопка не нужна — там есть своя. Настоящий ученик её не видит никогда.
export function personaLogShown({ isRealAdmin, newbie, userMode, tab }) {
  return !!isRealAdmin && (!!newbie || !!userMode) && tab !== 'admin'
}
