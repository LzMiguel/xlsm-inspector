// Folga mínima de rolagem para compactar: maior que a altura que os cards devolvem,
// senão o conteúdo passa a caber, a rolagem volta a 0 e os cards ficam piscando.
const MIN_ROOM = 200

/** `null` = este evento não muda nada (ex.: rolagem só horizontal). */
export function compactOnScroll(el: {
  scrollTop: number
  scrollHeight: number
  clientHeight: number
}): boolean | null {
  const room = el.scrollHeight - el.clientHeight
  if (room <= 0) return null
  if (el.scrollTop === 0) return false
  return room > MIN_ROOM ? true : null
}

interface Scrolled {
  scrollTop: number
  parentElement: Scrolled | null
}

/** Nada entre `el` e `root` está rolado. Cobre a roda para cima sem evento de rolagem. */
export function isAtTop(el: Scrolled | null, root: Scrolled): boolean {
  for (; el && el !== root; el = el.parentElement) {
    if (el.scrollTop > 0) return false
  }
  return true
}
