import { describe, expect, it } from 'vitest';
import { channelOf, displayVersion } from '@/lib/version';

describe('version', () => {
  it('reads the release channel from the version', () => {
    expect(channelOf('4.0.0-alpha.1')).toBe('Alpha');
    expect(channelOf('4.0.0-beta.3')).toBe('Beta');
    expect(channelOf('4.0.0-rc.1')).toBe('Beta');
    expect(channelOf('4.0.0-dev.2')).toBe('Developer Preview');
    expect(channelOf('4.0.0')).toBe('Stable');
    expect(channelOf('4.0.0', 'beta')).toBe('Beta');
  });
  it('formats versions for people', () => {
    expect(displayVersion('4.0.0-alpha.1')).toBe('4.0 Alpha 1');
    expect(displayVersion('4.0.0')).toBe('4.0');
    expect(displayVersion('4.0.2')).toBe('4.0.2');
    expect(displayVersion('4.1.0-rc.2')).toBe('4.1 RC 2');
  });
});
