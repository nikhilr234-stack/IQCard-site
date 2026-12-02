import { describe, expect, it } from 'vitest'
import nextConfig from '../next.config'

describe('Server Action upload configuration', () => {
  it('uses the documented nested server action body limit', () => {
    expect(nextConfig.experimental?.serverActions?.bodySizeLimit).toBe('6mb')
  })

  it('does not place the ignored server action setting at the config top level', () => {
    expect(nextConfig).not.toHaveProperty('serverActions')
  })

  it('allows the required profile and product image paths through the local image optimizer', () => {
    expect(nextConfig.images?.localPatterns).toEqual([
      { pathname: '/api/profile-photo' },
      { pathname: '/api/profile-cover' },
      { pathname: '/homepage/**' },
      { pathname: '/customize/surfaces/v2/**' },
    ])
    expect(new Set(nextConfig.images?.localPatterns?.map(({ pathname }) => pathname)).size).toBe(nextConfig.images?.localPatterns?.length)
    expect(nextConfig.images?.minimumCacheTTL).toBe(300)
  })
})
