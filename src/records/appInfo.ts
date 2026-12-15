// appVersion 由 Vite define (__APP_VERSION__ = package.json version) 注入；Node 測試冇 define → 'dev'
declare const __APP_VERSION__: string | undefined;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
