/**
 * Narrow type declarations for the modules of the official Genesys Cloud Platform SDK
 * (purecloud-platform-client-v2) that this app imports directly. Importing the individual
 * ES modules instead of the package index keeps the bundle small; the method names and
 * signatures below match the SDK sources (v268). Only the response fields used by the app
 * are declared.
 */

declare namespace GC {
  interface AddressableEntity {
    id: string;
    name?: string;
  }

  interface Contact {
    address?: string;
    display?: string;
    mediaType?: string;
    type?: string;
  }

  interface UserStations {
    associatedStation?: { id: string; name?: string; type?: string; webRtcUserId?: string };
    effectiveStation?: { id: string; name?: string; type?: string; webRtcUserId?: string };
    defaultStation?: { id: string; name?: string; type?: string; webRtcUserId?: string };
    lastAssociatedStation?: { id: string; name?: string; type?: string; webRtcUserId?: string };
  }

  interface User {
    id: string;
    name: string;
    email?: string;
    title?: string;
    department?: string;
    primaryContactInfo?: Contact[];
    addresses?: Contact[];
    station?: UserStations;
    organization?: AddressableEntity;
  }

  interface Organization {
    id: string;
    name: string;
    thirdPartyOrgName?: string;
  }

  interface Station {
    id: string;
    name: string;
    status?: 'ASSOCIATED' | 'AVAILABLE';
    userId?: string;
    webRtcUserId?: string;
    type?: string;
    lineAppearanceId?: string;
    webRtcPersistentEnabled?: boolean;
  }

  interface StationListing {
    entities?: Station[];
    total?: number;
  }

  interface CallMediaParticipant {
    id: string;
    name?: string;
    address?: string;
    purpose?: string;
    state?: string;
    direction?: string;
    muted?: boolean;
    held?: boolean;
    user?: AddressableEntity;
    queue?: AddressableEntity;
    connectedTime?: string;
    endTime?: string;
  }

  interface CallConversation {
    id: string;
    participants?: CallMediaParticipant[];
  }

  interface CallConversationListing {
    entities?: CallConversation[];
  }

  interface EmailAddress {
    email?: string;
    name?: string;
  }

  interface CreateEmailRequest {
    queueId?: string;
    flowId?: string;
    provider: string;
    attributes?: Record<string, string>;
    toAddress?: string;
    toName?: string;
    fromAddress?: string;
    fromName?: string;
    subject?: string;
    direction?: 'INBOUND' | 'OUTBOUND';
    htmlBody?: string;
    textBody?: string;
  }

  interface EmailConversation {
    id: string;
  }

  interface EmailMessagePreview {
    id?: string;
    from?: EmailAddress;
    subject?: string;
    textBodyPreview?: string;
    time?: string;
  }

  interface EmailMessagePreviewListing {
    entities?: EmailMessagePreview[];
  }

  interface EmailMessage {
    id?: string;
    from?: EmailAddress;
    to?: EmailAddress[];
    subject?: string;
    textBody?: string;
    htmlBody?: string;
    time?: string;
  }
}

declare module 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/ApiClient.js' {
  export interface PlatformAuthData {
    accessToken?: string;
    tokenExpiryTime?: number;
    tokenExpiryTimeString?: string;
    state?: string;
  }

  export default class ApiClient {
    constructor();
    setEnvironment(environment: string): void;
    setPersistSettings(doPersist: boolean, prefix?: string): void;
    setAccessToken(token: string): void;
    clearAccessToken(): void;
    generatePKCECodeVerifier(nChar: number): string;
    computePKCECodeChallenge(code: string): Promise<string>;
    authorizePKCEGrant(clientId: string, codeVerifier: string, authCode: string, redirectUri: string): Promise<PlatformAuthData>;
    config: { environment: string; basePath: string; authUrl: string };
  }
}

declare module 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/api/UsersApi.js' {
  import type ApiClient from 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/ApiClient.js';
  export default class UsersApi {
    constructor(apiClient?: ApiClient);
    getUsersMe(opts?: { expand?: string[] }): Promise<GC.User>;
    putUserStationAssociatedstationStationId(userId: string, stationId: string): Promise<void>;
  }
}

declare module 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/api/StationsApi.js' {
  import type ApiClient from 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/ApiClient.js';
  export default class StationsApi {
    constructor(apiClient?: ApiClient);
    getStations(opts?: { pageSize?: number; pageNumber?: number; webRtcUserId?: string; name?: string }): Promise<GC.StationListing>;
  }
}

declare module 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/api/ConversationsApi.js' {
  import type ApiClient from 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/ApiClient.js';
  export default class ConversationsApi {
    constructor(apiClient?: ApiClient);
    getConversationsCalls(): Promise<GC.CallConversationListing>;
    patchConversationsCallParticipant(
      conversationId: string,
      participantId: string,
      body: { muted?: boolean; held?: boolean; state?: string }
    ): Promise<void>;
    postConversationParticipantDigits(conversationId: string, participantId: string, opts: { body: { digits: string } }): Promise<void>;
    postConversationsEmails(body: GC.CreateEmailRequest): Promise<GC.EmailConversation>;
    getConversationsEmailMessages(conversationId: string): Promise<GC.EmailMessagePreviewListing>;
    getConversationsEmailMessage(conversationId: string, messageId: string): Promise<GC.EmailMessage>;
  }
}

declare module 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/api/OrganizationApi.js' {
  import type ApiClient from 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/ApiClient.js';
  export default class OrganizationApi {
    constructor(apiClient?: ApiClient);
    getOrganizationsMe(): Promise<GC.Organization>;
  }
}

declare module 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/api/TokensApi.js' {
  import type ApiClient from 'purecloud-platform-client-v2/src/purecloud-platform-client-v2/ApiClient.js';
  export default class TokensApi {
    constructor(apiClient?: ApiClient);
    deleteTokensMe(): Promise<void>;
  }
}

declare const __APP_VERSION__: string;
declare const __PLATFORM_SDK_VERSION__: string;
