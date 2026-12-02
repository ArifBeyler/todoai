// Web: the browser's own WebCrypto (crypto.getRandomValues, crypto.subtle)
// already gives auth-js a secure PKCE verifier and S256 challenge, so nothing
// is replaced here. iOS/Android load cryptoShim.native.ts instead.
export {};
