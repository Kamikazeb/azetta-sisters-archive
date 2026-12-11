# Browser checks

Server: http://127.0.0.1 · 2026-12-11T15:44:06.045Z · Chromium (desktop 1440×900, iPhone 13 emulation)

| check | result | detail |
|---|---|---|
| desktop: home renders without overflow | pass | Tapis berbères en laine |
| desktop: collection renders without overflow | pass | Tous nos tapis |
| desktop: product renders without overflow | pass | Medina Vibes 10 |
| desktop: article renders without overflow | pass | Discover the art of Zouak |
| desktop: page renders without overflow | pass | Unser Projekt |
| desktop: journal renders without overflow | pass | Le journal des SISTERS |
| desktop: images load (no broken images on home) | pass |  |
| desktop: rugs mega menu opens and links to a line | pass |  |
| desktop: region switcher keeps the page and changes currency | pass | 200 € → $443.63 |
| desktop: collection filters update results and URL | pass | 249 → 201 |
| desktop: sort by price ascending orders the grid | pass |  |
| desktop: pagination (source ?page=2 URL) shows the next 24 | pass | pages: 11 |
| desktop: product gallery navigates | pass | 1 / 2 → 2 / 2 |
| desktop: variant selection updates price and dimensions | pass | €200 → €900 |
| desktop: add to bag fills the cart and links to checkout | **fail** | TimeoutError: locator.waitFor: Timeout 30000ms exceeded. |
| desktop: search finds products and journal | pass | zouak: 2, medina: 28 |
| desktop: contact form is rendered and active | pass |  |
| desktop: no console errors | **fail** | Error: Failed to load resource: net::ERR_TUNNEL_CONNECTION_FAILED |
| mobile: home renders without overflow | pass | Tapis berbères en laine |
| mobile: collection renders without overflow | pass | Tous nos tapis |
| mobile: product renders without overflow | pass | Medina Vibes 10 |
| mobile: article renders without overflow | pass | Discover the art of Zouak |
| mobile: page renders without overflow | pass | Unser Projekt |
| mobile: journal renders without overflow | pass | Le journal des SISTERS |
| mobile: images load (no broken images on home) | pass |  |
| mobile: menu drawer opens, traps focus, closes with Escape | pass |  |
| mobile: menu navigates to a collection | pass |  |
| mobile: filter drawer applies a filter | pass | 249 pieces → 221 pieces |
| mobile: product gallery navigates | pass | 1 / 2 → 2 / 2 |
| mobile: variant selection updates price and dimensions | pass | €200 → €900 |
| mobile: add to bag fills the cart and links to checkout | **fail** | TimeoutError: locator.waitFor: Timeout 30000ms exceeded. |
| mobile: search finds products and journal | pass | zouak: 2, medina: 28 |
| mobile: contact form is rendered and active | pass |  |
| mobile: no console errors | **fail** | Error: Failed to load resource: net::ERR_TUNNEL_CONNECTION_FAILED |
