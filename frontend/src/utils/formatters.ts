/**
 * Safely format a number with fixed decimal places
 * Returns "0.00" if the value is null, undefined, or NaN
 */
export const safeToFixed = (value: any, decimals: number = 2): string => {
  const num = typeof value === 'number' ? value : parseFloat(value);
  return isNaN(num) ? '0.00' : num.toFixed(decimals);
};

/**
 * Safely format a number as locale string
 * Returns "0" if the value is null, undefined, or NaN
 */
export const safeToLocaleString = (value: any, options?: Intl.NumberFormatOptions): string => {
  const num = typeof value === 'number' ? value : parseFloat(value);
  if (isNaN(num)) return '0';
  return num.toLocaleString('en-IN', options || { maximumFractionDigits: 2 });
};

/**
 * Get safe numeric value with default fallback
 */
export const safeNumber = (value: any, defaultValue: number = 0): number => {
  const num = typeof value === 'number' ? value : parseFloat(value);
  return isNaN(num) ? defaultValue : num;
};

/**
 * Get safe string value with default fallback
 */
export const safeString = (value: any, defaultValue: string = ''): string => {
  return value || defaultValue;
};
