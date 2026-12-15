export function OrderSupportLink() {
  const address = process.env.IQCARD_SUPPORT_EMAIL?.trim()
  if (!address || !/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(address)) return null
  return <a href={`mailto:${address}`}>Email support</a>
}
