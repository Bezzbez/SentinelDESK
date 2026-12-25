export function visitorAddress(header: string | undefined, peer: string, trusted: number): string;
export function cleanHeaders(req: import('node:http').IncomingMessage): void;
export function allowedMethods(url?: string): string[];
