// Web/Android use the server unread counts without registering an Apple token.
export const nudgePush = () => {};
export const releasePush = async (_owner: string | null) => {};
export const resumePush = () => {};
export const onPushNudge = (_fn: () => void): (() => void) => () => {};
export const syncNativePush = async (_owner: string, _enabled: boolean | null, _token?: string, _crushEnabled?: boolean, _socialEnabled?: boolean) => {};
