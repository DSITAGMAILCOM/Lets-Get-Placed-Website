/**
 * Extracts the 10-digit core of an Indian mobile number if valid, otherwise returns ''.
 * Accepts inputs like "9876543210", "98765 43210", "+91 98765 43210", "919876543210", or "09876543210".
 */
export function extractIndianMobileDigits(rawPhone = '') {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return /^[6-9]\d{9}$/.test(digits) ? digits : '';
}

/**
 * Formats a valid Indian mobile number into "+91 XXXXX XXXXX", or throws a validation error.
 */
export function normalizeIndianPhone(rawPhone = '') {
  const digits = extractIndianMobileDigits(rawPhone);
  if (!digits) {
    throw new Error(
      'Please enter a valid 10-digit Indian phone number starting with 6–9 (e.g., +91 98765 43210).'
    );
  }
  return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
}
