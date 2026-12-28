const menu = document.querySelector('.menu')
const nav = document.querySelector('nav')
function setMenu(open) {
  menu.setAttribute('aria-expanded', open)
  nav.classList.toggle('open', open)
}
const groups = [...nav.querySelectorAll('.group')]
let hoverTimer

function expand(active) {
  clearTimeout(hoverTimer)
  groups.forEach(group => {
    group.querySelector('button').setAttribute('aria-expanded', group === active)
  })
}

menu.onclick = () => {
  setMenu(!nav.classList.contains('open'))
  expand(null)
}
groups.forEach(group => {
  const button = group.querySelector('button')
  button.onclick = event => {
    const expanded = button.getAttribute('aria-expanded') === 'true'
    expand(expanded && event.pointerType !== 'mouse' ? null : group)
  }
  group.onpointerenter = event => {
    if (event.pointerType !== 'mouse' || nav.classList.contains('open')) return
    if (nav.querySelector('[aria-expanded="true"]') && button.getAttribute('aria-expanded') !== 'true') {
      clearTimeout(hoverTimer)
      hoverTimer = setTimeout(() => expand(group), 300)
    } else {
      expand(group)
    }
  }
  group.onpointerleave = event => {
    if (event.pointerType !== 'mouse' || nav.classList.contains('open')) return
    clearTimeout(hoverTimer)
    hoverTimer = setTimeout(() => expand(null), 300)
  }
  group.onfocusout = event => {
    if (!group.contains(event.relatedTarget)) button.setAttribute('aria-expanded', 'false')
  }
})
document.addEventListener('click', event => {
  if (!event.target.closest('.group, .menu')) {
    expand(null)
    setMenu(false)
  }
})
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return
  const expanded = nav.querySelector('[aria-expanded="true"]')
  if (expanded) {
    expand(null)
    expanded.focus()
  } else if (nav.classList.contains('open')) {
    setMenu(false)
    menu.focus()
  }
})

const backTop = document.querySelector('.back-top')
if (backTop) {
  backTop.onclick = event => {
    event.preventDefault()
    window.scrollTo({ top: 0 })
  }
  const hero = document.querySelector('.hero, .subhero')
  const observer = new IntersectionObserver(([entry]) => {
    backTop.hidden = entry.intersectionRatio > 0.5
  }, { threshold: 0.5 })
  observer.observe(hero)
}

const dialog = document.querySelector('dialog')
const contact = dialog.querySelector('#contact-info')
const close = dialog.querySelector('.close')
contact.prepend(document.querySelector('footer .codes').cloneNode(true))
close.onclick = () => dialog.close()
dialog.onclick = event => {
  if (event.target !== dialog) return
  const bounds = dialog.getBoundingClientRect()
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close()
}

document.querySelectorAll('[data-contact]').forEach(button => {
  button.onclick = () => dialog.showModal()
})
