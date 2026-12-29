const dialog = document.querySelector('#news-payment')
const form = dialog.querySelector('form')
const agreement = form.elements.agreement
const confirm = form.querySelector('.primary')
const status = form.querySelector('#news-payment-status')
const qrPanel = form.querySelector('#news-payment-qr')
const demoLink = qrPanel.querySelector('a')
const configUrl = new URL('./news-config.json', import.meta.url)
const articlesUrl = new URL('./assets/news-encrypted.v1.json', import.meta.url)
let active
let timer
let apiOrigin

async function paymentOrigin() {
  if (apiOrigin) return apiOrigin
  const response = await fetch(configUrl, { cache: 'no-cache' })
  if (!response.ok) throw new Error('支付服务配置暂不可用。')
  const config = await response.json()
  if (!config.apiOrigin) throw new Error('在线支付暂未开通。')
  const endpoint = new URL(config.apiOrigin)
  if (!['http:', 'https:'].includes(endpoint.protocol)) throw new Error('支付服务地址无效。')
  if (location.protocol === 'https:' && endpoint.protocol !== 'https:') {
    throw new Error('当前页面需要 HTTPS 支付接口。')
  }
  apiOrigin = endpoint.origin
  return apiOrigin
}

const storageKey = (article, origin) => 'news-payment:' + origin + ':' + article.dataset.article

async function request(path, options) {
  const response = await fetch(new URL('/api/news/' + path, await paymentOrigin()), options)
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result
}

function post(path, data) {
  return request(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
}

const decode = value => Uint8Array.from(atob(value), char => char.charCodeAt(0))

async function decryptArticle(article, key) {
  const [{ gcm }, response] = await Promise.all([
    import('./assets/vendor/noble-ciphers-2.4.0/aes.js'),
    fetch(articlesUrl),
  ])
  if (!response.ok) throw new Error('文章文件暂时无法读取。')
  const { iv, ciphertext } = (await response.json())[article.dataset.article]
  const text = gcm(decode(key), decode(iv)).decrypt(decode(ciphertext))
  const content = document.createElement('div')
  content.tabIndex = -1
  for (const paragraph of JSON.parse(new TextDecoder().decode(text))) {
    const element = document.createElement('p')
    element.textContent = paragraph
    content.append(element)
  }
  article.querySelector('.news-action').replaceWith(content)
  dialog.close()
  content.focus()
}

function showQr(view, payment) {
  qrPanel.querySelector('img').src = payment.qr
  demoLink.hidden = !payment.scanUrl
  if (payment.scanUrl) demoLink.href = payment.scanUrl
  form.querySelector('.news-payment-options').hidden = true
  qrPanel.hidden = false
  status.textContent = '请扫码付款。付款完成后将自动解锁。'

  async function poll() {
    if (!dialog.open || active !== view) return
    try {
      const result = await request('payments/' + payment.id, {
        headers: { Authorization: 'Bearer ' + payment.bearer },
      })
      if (!dialog.open || active !== view) return
      if (result.status === 'paid') {
        await decryptArticle(view.article, result.key)
        return
      }
      status.textContent = '请扫码付款。付款完成后将自动解锁。'
    } catch (error) {
      if (!dialog.open || active !== view) return
      status.textContent = error.message + ' 正在重试。'
    }
    timer = setTimeout(poll, 2500)
  }
  poll()
}

confirm.addEventListener('click', async () => {
  const view = active
  view.creatingPayment = true
  confirm.disabled = true
  status.textContent = '正在生成支付二维码…'
  try {
    const payment = await post('payments', {
      article: view.article.dataset.article,
      channel: form.elements.payment.value,
      agreement: agreement.checked,
      page: location.href,
    })
    sessionStorage.setItem(storageKey(view.article, apiOrigin), JSON.stringify(payment))
    if (active === view && dialog.open) showQr(view, payment)
  } catch (error) {
    if (active === view && dialog.open) {
      status.textContent = error.message
    }
  } finally {
    view.creatingPayment = false
    if (active === view && dialog.open) confirm.disabled = !agreement.checked
  }
})

dialog.addEventListener('close', () => {
  clearTimeout(timer)
  active = undefined
})
agreement.addEventListener('change', () => {
  confirm.disabled = !agreement.checked || !!active?.creatingPayment
})

const scan = new URLSearchParams(location.search).get('scan')
if (scan) {
  const panel = document.querySelector('#news-demo-scan')
  for (const child of panel.parentElement.children) child.hidden = child !== panel
  const button = panel.querySelector('button')
  const message = panel.querySelector('[role="status"]')
  button.addEventListener('click', async () => {
    button.disabled = true
    try {
      await post('demo/callback', { scan })
      message.textContent = '验收支付已确认，请返回原页面查看文章。'
    } catch (error) {
      message.textContent = error.message
      button.disabled = false
    }
  })
} else {
  document.querySelectorAll('[data-purchase]').forEach(button => {
    button.addEventListener('click', async () => {
      const article = button.closest('.news-article')
      const view = { article, creatingPayment: false }
      active = view
      form.reset()
      form.querySelector('details').open = false
      form.querySelector('#news-payment-article').textContent = article.querySelector('h3').textContent
      form.querySelector('.news-payment-options').hidden = false
      qrPanel.hidden = true
      status.textContent = ''
      confirm.disabled = true
      dialog.showModal()
      try {
        const origin = await paymentOrigin()
        if (active !== view || !dialog.open || view.creatingPayment) return
        const key = storageKey(article, origin)
        const saved = sessionStorage.getItem(key)
        // Retain in-progress purchases created before the endpoint was configurable.
        const previousKey = 'news-payment-live-1:' + article.dataset.article
        const legacy = !saved && sessionStorage.getItem(previousKey)
        if (legacy) {
          sessionStorage.setItem(key, legacy)
          sessionStorage.removeItem(previousKey)
        }
        if (saved || legacy) showQr(view, JSON.parse(saved || legacy))
      } catch (error) {
        if (active === view && dialog.open) status.textContent = error.message
      }
    })
    button.hidden = false
  })
}
