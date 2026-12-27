declare module '@tunnus/discovery' {
  export interface DiscoveryService {
    id: string;
    name: string;
    type: string;
    venue: string;
    endpointUrl: string;
    uiUrl?: string;
    mcpUrl?: string;
    openapiUrl?: string;
    endpoints?: Record<string, string>;
    auth?: { type: 'none' | 'api_key' | 'bearer' | 'oidc'; [key: string]: unknown };
    capabilities?: string[];
    metadata?: Record<string, unknown>;
  }
  export interface DiscoveryOptions {
    tunnusUrl: string;
    clientId: string;
    clientSecret: string;
    service: DiscoveryService;
    environment?: string | undefined;
    heartbeatIntervalSec?: number;
  }
  export interface DiscoveryClient {
    start(): Promise<void>;
    stop?(): Promise<void>;
  }
  export function startServiceDiscovery(options: DiscoveryOptions): Promise<DiscoveryClient>;
}
