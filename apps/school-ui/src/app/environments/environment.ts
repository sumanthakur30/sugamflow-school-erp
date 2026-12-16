export const environment = {
  production: false,
  /** Same-origin /api is proxied by Angular dev-server to gateway-service :9090. */
  apiBaseUrl: '',
  /** Rollout switch for the new Settings Centre landing at /admin/settings. `?legacy=1` always shows the classic page; `?v2=1` forces the new one. */
  settingsCentreV2: true,
  /** Public school website (school-website-ui) for CMS live preview. */
  websitePreviewUrl: 'http://localhost:4300',
};
