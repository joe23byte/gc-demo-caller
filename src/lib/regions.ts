export interface GenesysRegion {
  /** Environment host as used by both Genesys SDKs, e.g. `mypurecloud.de`. */
  host: string;
  label: string;
  awsRegion: string;
}

/**
 * Mirrors `PureCloudRegionHosts` of the official Platform SDK (purecloud-platform-client-v2),
 * including the AWS European Sovereign Cloud region `eusc-de-east-1`.
 */
export const REGIONS: GenesysRegion[] = [
  { host: 'mypurecloud.de', label: 'EMEA (Frankfurt)', awsRegion: 'eu-central-1' },
  { host: 'edee1.eusc-pure.cloud', label: 'European Sovereign Cloud (Brandenburg)', awsRegion: 'eusc-de-east-1' },
  { host: 'mypurecloud.ie', label: 'EMEA (Dublin)', awsRegion: 'eu-west-1' },
  { host: 'euw2.pure.cloud', label: 'EMEA (London)', awsRegion: 'eu-west-2' },
  { host: 'euc2.pure.cloud', label: 'EMEA (Zürich)', awsRegion: 'eu-central-2' },
  { host: 'mec1.pure.cloud', label: 'EMEA (UAE)', awsRegion: 'me-central-1' },
  { host: 'mypurecloud.com', label: 'Americas (US East)', awsRegion: 'us-east-1' },
  { host: 'usw2.pure.cloud', label: 'Americas (US West)', awsRegion: 'us-west-2' },
  { host: 'cac1.pure.cloud', label: 'Americas (Kanada)', awsRegion: 'ca-central-1' },
  { host: 'sae1.pure.cloud', label: 'Americas (São Paulo)', awsRegion: 'sa-east-1' },
  { host: 'mxc1.pure.cloud', label: 'Americas (Mexiko)', awsRegion: 'mx-central-1' },
  { host: 'use2.us-gov-pure.cloud', label: 'FedRAMP (US East 2)', awsRegion: 'us-east-2' },
  { host: 'mypurecloud.com.au', label: 'Asia Pacific (Sydney)', awsRegion: 'ap-southeast-2' },
  { host: 'mypurecloud.jp', label: 'Asia Pacific (Tokio)', awsRegion: 'ap-northeast-1' },
  { host: 'apne2.pure.cloud', label: 'Asia Pacific (Seoul)', awsRegion: 'ap-northeast-2' },
  { host: 'apne3.pure.cloud', label: 'Asia Pacific (Osaka)', awsRegion: 'ap-northeast-3' },
  { host: 'aps1.pure.cloud', label: 'Asia Pacific (Mumbai)', awsRegion: 'ap-south-1' },
  { host: 'apse1.pure.cloud', label: 'Asia Pacific (Singapur)', awsRegion: 'ap-southeast-1' }
];

export const DEFAULT_REGION = 'mypurecloud.de';

export function regionLabel(host: string): string {
  return REGIONS.find((r) => r.host === host)?.label ?? host;
}

export const loginHost = (host: string) => `https://login.${host}`;
export const apiHost = (host: string) => `https://api.${host}`;
export const appsHost = (host: string) => `https://apps.${host}`;
export const webMessagingHost = (host: string) => `wss://webmessaging.${host}/v1`;
