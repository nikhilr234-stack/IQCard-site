# Admin tap analytics implementation plan

1. Verify the exact recovery Preview branch; leave production unchanged.
2. Preserve existing profile views. Add an isolated NFC link registry and event table with admin-only issuance and aggregate reporting. Test order ownership/publication checks, stable issuance, device grouping, IST boundaries and separation of views from tracked opens.
3. Add a no-cache redirect and test navigation, non-counting prefetch/HEAD, invalid tokens, and analytics-write failure. A tracked link can also be opened manually; don't claim hardware verification.
4. Add an explicit link-generation control to paid orders and published gift profiles. Existing public profile URLs and written tags stay unchanged.
5. Add daily views and tap charts, top cards, and device counts to Admin Analytics. No raw visitor identifier or guessed name. Verify mobile and desktop Preview, then request separate production approval.
