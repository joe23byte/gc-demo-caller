import ApiClient from 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/ApiClient.js';
import UsersApi from 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/api/UsersApi.js';
import StationsApi from 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/api/StationsApi.js';
import ConversationsApi from 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/api/ConversationsApi.js';
import OrganizationApi from 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/api/OrganizationApi.js';
import TokensApi from 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/api/TokensApi.js';
import { log, describeError } from './logger';

export { ApiClient };

/** One isolated Platform SDK client per organization (Caller and Agent may live in different regions). */
export function createApiClient(region: string, accessToken?: string): ApiClient {
  const client = new ApiClient();
  client.setEnvironment(region);
  // Never let the SDK persist tokens in localStorage.
  client.setPersistSettings(false);
  if (accessToken) client.setAccessToken(accessToken);
  return client;
}

export interface PlatformApis {
  client: ApiClient;
  users: UsersApi;
  stations: StationsApi;
  conversations: ConversationsApi;
  organization: OrganizationApi;
  tokens: TokensApi;
}

export function createApis(client: ApiClient): PlatformApis {
  return {
    client,
    users: new UsersApi(client),
    stations: new StationsApi(client),
    conversations: new ConversationsApi(client),
    organization: new OrganizationApi(client),
    tokens: new TokensApi(client)
  };
}

/** Wraps a Platform API call with HTTP error logging (redacted). */
export async function apiCall<T>(label: string, source: 'http' | 'agent', fn: () => Promise<T>): Promise<T> {
  try {
    const result = await fn();
    log.debug(source, `${label}: OK`);
    return result;
  } catch (error) {
    const d = describeError(error);
    log.error(source, `${label} fehlgeschlagen${d.status ? ` (HTTP ${d.status})` : ''}: ${d.message}`, { code: d.code });
    throw error;
  }
}
