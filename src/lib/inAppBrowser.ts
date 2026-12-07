export type InAppBrowserName = 'line' | 'facebook' | 'instagram';

export interface InAppBrowserDetection {
  isInApp: boolean;
  name?: InAppBrowserName;
}

export const IN_APP_BROWSER_LABELS: Record<InAppBrowserName, string> = {
  line: 'LINE',
  facebook: 'Facebook',
  instagram: 'Instagram',
};

const IN_APP_REGEX = /Line\/|FBAN|FBAV|Instagram/i;

export function detectInAppBrowser(ua?: string): InAppBrowserDetection {
  const sourceUa =
    ua !== undefined
      ? ua
      : typeof navigator !== 'undefined'
      ? navigator.userAgent
      : '';

  if (!sourceUa || !IN_APP_REGEX.test(sourceUa)) {
    return { isInApp: false };
  }

  if (/Line\//i.test(sourceUa)) {
    return { isInApp: true, name: 'line' };
  }
  if (/Instagram/i.test(sourceUa)) {
    return { isInApp: true, name: 'instagram' };
  }
  return { isInApp: true, name: 'facebook' };
}
