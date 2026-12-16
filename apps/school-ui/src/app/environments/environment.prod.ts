export const environment = {
  production: true,
  /** Same-origin /api → Nginx → gateway-service :9090 (do not hardcode EC2 host). */
  apiBaseUrl: '',
  /** Rollout switch for the new Settings Centre landing at /admin/settings. `?legacy=1` always shows the classic page; `?v2=1` forces the new one. */
  settingsCentreV2: true,
  /** Public HCP school website — CMS Builder live preview iframe. */
  websitePreviewUrl: 'https://hcpschool.com',
};
