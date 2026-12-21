import type { ChipIn, ChipInHandle } from '@partiful-clone/shared'

/** A handle as the app's links take it: without the `@` or `$` the Host may have typed. */
const bareHandle = (handle: string): string => encodeURIComponent(handle.replace(/^[@$]+/, ''))

/** The link that opens the Chip In Handle's app (or its website, when the app isn't installed) on the Host's profile. */
export function chipInHandleUrl({ app, handle }: ChipInHandle, { amount, currency }: Pick<ChipIn, 'amount' | 'currency'>): string {
  switch (app) {
    case 'Venmo': return `https://venmo.com/u/${bareHandle(handle)}`
    case 'Cash App': return `https://cash.app/$${bareHandle(handle)}`
    // PayPal.me fills in the amount and currency.
    case 'PayPal': return `https://paypal.me/${bareHandle(handle)}/${amount}${currency}`
    case 'Revolut': return `https://revolut.me/${bareHandle(handle)}`
  }
}

/** The Chip In's amount with its currency symbol, e.g. `$25.00` or `€12.50`. */
export const formatChipInAmount = ({ amount, currency }: Pick<ChipIn, 'amount' | 'currency'>): string =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Number(amount))
