import { expect, it } from 'vitest';
import { platformMessages } from './usePlatformMessages';

it('shows only enabled, expected public text settings', () => {
  expect(platformMessages([
    { key: 'maintenance_banner', enabled: true, meta: { text: ' صيانة قصيرة الليلة ' } },
    { key: 'support_contact', enabled: true, meta: { text: 'تواصل مع إدارة المدرسة' } },
    { key: 'private_setting', enabled: true, meta: { text: 'not displayed' } },
  ])).toEqual({ maintenance: 'صيانة قصيرة الليلة', support: 'تواصل مع إدارة المدرسة' });
});

it('ignores disabled or malformed values and bounds displayed text', () => {
  expect(platformMessages([
    { key: 'maintenance_banner', enabled: false, meta: { text: 'hidden' } },
    { key: 'support_contact', enabled: true, meta: { text: 123 } },
  ])).toEqual({ maintenance: null, support: null });
  expect(platformMessages([{ key: 'support_contact', enabled: true, meta: { text: 'a'.repeat(1000) } }]).support).toHaveLength(500);
});
