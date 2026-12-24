// Types for the type check (npm run typecheck); not part of the build.
declare const __VERSION__: string;
declare function GM_getValue<T = any>(key: string, fallback?: T): T;
declare function GM_setValue(key: string, value: any): void;
declare function GM_deleteValue(key: string): void;
declare function GM_listValues(): string[];
declare function GM_addValueChangeListener(key: string, fn: (name: string, oldValue: any, newValue: any, remote: boolean) => void): number;
declare function GM_xmlhttpRequest(details: {
    method?: string; url: string; headers?: Record<string, string>; timeout?: number;
    onload?: (r: { status: number; responseText: string; responseHeaders?: string }) => void;
    onerror?: (e?: any) => void; ontimeout?: () => void;
}): void;

declare function GM_openInTab(url: string, options?: { active?: boolean; insert?: boolean; setParent?: boolean }): any;
