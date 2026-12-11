declare module '@tunnus/discovery' {
  export interface DiscoveryService {
    id: string;
    name: string;
    type: string;
    venue: string;
    endpointUrl: string;
    auth?: { type: 'none' | 'api_key' | 'bearer' | 'oidc'; [key: string]: unknown };
    capabilities?: string[];
    metadata?: Record<string, unknown>;
  }
  export interface DiscoveryOptions {
    tunnusUrl: string;
    clientId: string;
    clientSecret: string;
    service: DiscoveryService;
    heartbeatIntervalSec?: number;
  }
  export interface DiscoveryClient {
    start(): Promise<void>;
    stop?(): Promise<void>;
  }
  export function startServiceDiscovery(options: DiscoveryOptions): Promise<DiscoveryClient>;
}
