# LOCAL authenticator QR rendering correction

## Cause and correction

The installed `@supabase/auth-js` enrollment implementation prefixes the Auth service's QR SVG with `data:image/svg+xml;utf-8,`. The LOCAL service supplies an XML declaration and generator comments before the SVG root. The previous frontend base64-encoded the **entire data URI**, so the resulting image decoded to URI text instead of SVG XML.

`enrollmentQrSource()` now recognizes SVG data URIs/raw SVG, handles UTF-8/percent/base64 payloads, removes the inert XML declaration/comment preamble, validates the SVG root and encodes the actual markup exactly once. Non-SVG and remote URLs fail closed. The dedicated enrollment image component retains the existing 200×200 size and `unoptimized` rendering, with a generic image-error message. It never uses inline HTML or logs the input/output.

This is not an image-optimizer or CSP authorization problem. The local page has no custom CSP header, and the previous component already used `unoptimized`. No CSP relaxation, `dangerouslyAllowSVG`, remote-image allowance, Auth policy, MFA requirement, database grant or backend enrollment response change was introduced.

## Validation

- Lint, TypeScript and optimized production build passed.
- Four Playwright checks passed across 375px and 1440px: format normalization plus actual LOCAL enrollment/rendering and authentication checks on each viewport.
- Real rendered enrollment images have nonzero natural dimensions and an SVG image source—not URI text wrapped in base64. Normalization includes Unicode, `#` colors and XML/comment preambles.
- Before verification, privileged catalog/order API reads remain denied. Malformed verification codes remain denied. Real TOTP verification with a separate disposable factor grants access to Order Queue. This is **not** a claim of testing a phone scanner or decoding the displayed QR.
- All test accounts/factors are disposable and deleted by exact ID. Format investigation prints only boolean metadata, never QR/XML content, secret values or codes.
- Authenticator screenshots, traces and video are disabled. No user QR was viewed, captured, logged or included in this report.
- The existing developer account and its pending/verified factors were neither reset, recreated nor unenrolled. Product prices, credentials, `.env.local`, hosted resources, website design and Git state were not changed.

## Finish enrollment

The local server was restarted on `http://127.0.0.1:3002` with the tested build.

1. Hard-refresh `/admin/orders` with **Ctrl+F5**. Sign in again if prompted.
2. On **Verify authenticator**, click **Set up authenticator** once to obtain a fresh QR. A page refresh does not recover the old QR from Auth; its previous unverified factor is deliberately left untouched.
3. Scan the new QR privately with your authenticator app.
4. Enter the current six-digit code and click **Verify MFA**.
5. The Order Queue should open. Do not share a QR image, setup key or code in chat. If enrollment reports an error, share only generic error text; do not repeatedly create factors or reset the account.

If a verified factor already exists and the page asks only for a code, use the existing authenticator rather than starting enrollment again.

## Changed files

- `src/lib/admin/enrollment-qr.ts`
- `src/components/admin/enrollment-qr.tsx`
- `src/components/admin/live-admin.tsx`
- `tests-local/admin-enrollment.admin.ts`
- `playwright.local-mfa.config.ts`
- This report.
