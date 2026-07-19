import React from 'react';
import { Platform } from 'react-native';
import { render, screen, fireEvent } from '@/test-utils/render';

// Mock useSignedImageUrl — always returns a signed URL for tests
jest.mock('@/lib/hooks/useSignedImageUrl', () => ({
  useSignedImageUrl: () => ({ data: 'https://signed.example/x.jpg' }),
}));

// eslint-disable-next-line import/first
import { MessageBubble } from './MessageBubble';
// eslint-disable-next-line import/first
import type { Message } from '@/lib/hooks/useMessages';

// ── Helpers ────────────────────────────────────────────────────────────────

function makeMessage(overrides: Partial<Message> = {}): Message {
  return {
    id: 'msg-1',
    group_id: 'group-1',
    member_id: 'member-1',
    body: 'Hello world',
    created_at: new Date().toISOString(),
    edited_at: null,
    deleted_at: null,
    is_ai: false,
    group_members: { id: 'member-1', display_name: 'Alice', user_id: 'user-1' },
    attachments: [],
    _sendState: undefined,
    ...overrides,
  } as Message;
}

// ── Tests ──────────────────────────────────────────────────────────────────

describe('MessageBubble', () => {
  // Test 1: Tombstone delegation
  it('Test 1: message.deleted_at set → renders TombstoneBubble copy, not normal bubble', () => {
    const msg = makeMessage({ deleted_at: '2026-01-01T00:00:00Z', body: 'secret' });
    render(<MessageBubble message={msg} isOwn={true} testID="bubble" />);
    // Should show tombstone text for own message
    expect(screen.getByText('You deleted this message.')).toBeTruthy();
    // Should NOT show the original body
    expect(screen.queryByText('secret')).toBeNull();
  });

  // Test 2: AI branch
  it('Test 2: message.is_ai=true → renders AiMessageDecoration + bg-ai-bubble class', () => {
    const msg = makeMessage({ is_ai: true, body: 'AI says hello' });
    render(<MessageBubble message={msg} isOwn={false} testID="bubble" />);
    // AiMessageDecoration renders "ChatterBucks AI" by default
    expect(screen.getByText('ChatterBucks AI')).toBeTruthy();
    // The bubble container should have bg-ai-bubble class
    const bubble = screen.getByTestId('bubble-inner');
    expect(String(bubble.props.className ?? '')).toContain('bg-ai-bubble');
  });

  // Test 3: Own message alignment
  it('Test 3: isOwn=true, is_ai=false → bg-accent + items-end', () => {
    const msg = makeMessage({ is_ai: false });
    render(<MessageBubble message={msg} isOwn={true} testID="bubble" />);
    const container = screen.getByTestId('bubble');
    expect(String(container.props.className ?? '')).toContain('items-end');
    const inner = screen.getByTestId('bubble-inner');
    expect(String(inner.props.className ?? '')).toContain('bg-accent');
  });

  // Test 4: Other message alignment
  it('Test 4: isOwn=false, is_ai=false → bg-secondary + items-start', () => {
    const msg = makeMessage({ is_ai: false });
    render(<MessageBubble message={msg} isOwn={false} testID="bubble" />);
    const container = screen.getByTestId('bubble');
    expect(String(container.props.className ?? '')).toContain('items-start');
    const inner = screen.getByTestId('bubble-inner');
    expect(String(inner.props.className ?? '')).toContain('bg-secondary');
  });

  // Test 5: Sending state — opacity + clock icon
  it('Test 5: sendState="sending" → opacity-60 + Feather clock icon', () => {
    const msg = makeMessage();
    render(<MessageBubble message={msg} isOwn={true} sendState="sending" testID="bubble" />);
    const inner = screen.getByTestId('bubble-inner');
    expect(String(inner.props.className ?? '')).toContain('opacity-60');
    // Clock icon has testID
    expect(screen.getByTestId('bubble-send-icon-sending')).toBeTruthy();
  });

  // Test 6: Failed state — alert-circle icon in Pressable
  it('Test 6: sendState="failed" → Feather alert-circle icon; icon Pressable fires onFailedPress', () => {
    const onFailedPress = jest.fn();
    const msg = makeMessage();
    render(
      <MessageBubble
        message={msg}
        isOwn={true}
        sendState="failed"
        onFailedPress={onFailedPress}
        testID="bubble"
      />,
    );
    const failedIcon = screen.getByTestId('bubble-send-icon-failed');
    expect(failedIcon).toBeTruthy();
    // Tap the parent pressable (the icon container)
    fireEvent.press(screen.getByTestId('bubble-failed-pressable'));
    expect(onFailedPress).toHaveBeenCalledTimes(1);
  });

  // Test 7: Sent state — no state icon, opacity-100
  it('Test 7: sendState="sent" or undefined → no state icon, opacity-100', () => {
    const msg = makeMessage();
    render(<MessageBubble message={msg} isOwn={true} sendState="sent" testID="bubble" />);
    const inner = screen.getByTestId('bubble-inner');
    expect(String(inner.props.className ?? '')).toContain('opacity-100');
    expect(screen.queryByTestId('bubble-send-icon-sending')).toBeNull();
    expect(screen.queryByTestId('bubble-send-icon-failed')).toBeNull();
  });

  // Test 8: Queued state
  it('Test 8: sendState="queued" → renders "Queued" sub-label + opacity-60', () => {
    const msg = makeMessage();
    render(<MessageBubble message={msg} isOwn={true} sendState="queued" testID="bubble" />);
    const inner = screen.getByTestId('bubble-inner');
    expect(String(inner.props.className ?? '')).toContain('opacity-60');
    expect(screen.getByTestId('bubble-queued-label')).toBeTruthy();
    expect(screen.getByText('Queued')).toBeTruthy();
  });

  // Test 9: URL detection — body with URL shows URL as rendered text
  it('Test 9: message.body containing a URL → URL text is rendered', () => {
    const msg = makeMessage({ body: 'check this https://example.com please' });
    render(<MessageBubble message={msg} isOwn={false} testID="bubble" />);
    // The URL portion should appear
    expect(screen.getByText('https://example.com')).toBeTruthy();
    // The preceding text segment
    expect(screen.getByText('check this ')).toBeTruthy();
  });

  // Test 10: edited_at — shows 'edited' italic label
  it('Test 10: message.edited_at set → renders "edited" italic text', () => {
    const msg = makeMessage({ edited_at: '2026-01-01T12:00:00Z' });
    render(<MessageBubble message={msg} isOwn={true} testID="bubble" />);
    const editedEl = screen.getByText('edited');
    expect(editedEl).toBeTruthy();
    expect(String(editedEl.props.className ?? '')).toContain('italic');
  });

  // Test 11: Image attachment renders expo-image Image
  it('Test 11: image attachment → renders expo-image Image component with signed URL', () => {
    const msg = makeMessage({
      body: '',
      attachments: [{ id: 'att-1', storage_path: 'group-1/msg-1/photo.jpg', kind: 'image' }],
    });
    render(<MessageBubble message={msg} isOwn={false} testID="bubble" />);
    // expo-image is mocked as the string sentinel 'Image'
    const images = screen.UNSAFE_getAllByType('Image' as any);
    expect(images.length).toBeGreaterThan(0);
    expect(images[0]!.props.source.uri).toBe('https://signed.example/x.jpg');
  });

  // Test 12: onLongPress fires
  it('Test 12: onLongPress prop fires when bubble Pressable is long-pressed', () => {
    const onLongPress = jest.fn();
    const msg = makeMessage();
    render(<MessageBubble message={msg} isOwn={true} onLongPress={onLongPress} testID="bubble" />);
    fireEvent(screen.getByTestId('bubble-pressable'), 'longPress');
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  // Test 13: onImagePress fires
  it('Test 13: onImagePress fires when image in an image bubble is tapped', () => {
    const onImagePress = jest.fn();
    const msg = makeMessage({
      body: '',
      attachments: [{ id: 'att-1', storage_path: 'group-1/msg-1/photo.jpg', kind: 'image' }],
    });
    render(
      <MessageBubble
        message={msg}
        isOwn={false}
        onImagePress={onImagePress}
        testID="bubble"
      />,
    );
    fireEvent.press(screen.getByTestId('bubble-image-pressable'));
    expect(onImagePress).toHaveBeenCalledTimes(1);
  });

  // Test 14: accessibilityRole + accessibilityLabel
  it('Test 14: accessibilityRole="text" on bubble; accessibilityLabel matches message.body', () => {
    const msg = makeMessage({ body: 'Hello world' });
    render(<MessageBubble message={msg} isOwn={false} testID="bubble" />);
    const pressable = screen.getByTestId('bubble-pressable');
    expect(pressable.props.accessibilityRole).toBe('text');
    expect(pressable.props.accessibilityLabel).toBe('Hello world');
  });

  // Test 15: Very long message doesn't crash
  it('Test 15: 4000-character body renders without crash', () => {
    const longBody = 'a'.repeat(4000);
    const msg = makeMessage({ body: longBody });
    expect(() => render(<MessageBubble message={msg} isOwn={false} testID="bubble" />)).not.toThrow();
  });

  // Test 16: D-20 web branch — <a rel="noreferrer noopener">
  describe('D-20 web branch (Platform.OS="web")', () => {
    let originalOS: string;

    beforeEach(() => {
      originalOS = Platform.OS;
      Object.defineProperty(Platform, 'OS', {
        get: () => 'web',
        configurable: true,
      });
    });

    afterEach(() => {
      Object.defineProperty(Platform, 'OS', {
        get: () => originalOS,
        configurable: true,
      });
    });

    it('Test 16: URL in body on web → <a> with rel="noreferrer noopener" target="_blank" href=URL', () => {
      const msg = makeMessage({ body: 'check https://example.com end' });
      render(<MessageBubble message={msg} isOwn={false} testID="bubble" />);
      // React.createElement('a', ...) surfaces as string-type 'a' nodes in RTL
      const anchors = screen.UNSAFE_getAllByType('a' as any);
      expect(anchors.length).toBeGreaterThanOrEqual(1);
      const anchor = anchors[0]!;
      expect(anchor.props.rel).toBe('noreferrer noopener');
      expect(anchor.props.target).toBe('_blank');
      expect(anchor.props.href).toBe('https://example.com');
    });
  });

  // Test 17: D-20 native branch — LinkText instead of <a>
  describe('D-20 native branch (Platform.OS="ios")', () => {
    let originalOS: string;

    beforeEach(() => {
      originalOS = Platform.OS;
      Object.defineProperty(Platform, 'OS', {
        get: () => 'ios',
        configurable: true,
      });
    });

    afterEach(() => {
      Object.defineProperty(Platform, 'OS', {
        get: () => originalOS,
        configurable: true,
      });
    });

    it('Test 17: URL in body on native → no <a> element; URL text is rendered via LinkText', () => {
      const msg = makeMessage({ body: 'check https://example.com end' });
      render(<MessageBubble message={msg} isOwn={false} testID="bubble" />);
      // No anchor element on native
      const anchors = screen.UNSAFE_queryAllByType('a' as any);
      expect(anchors.length).toBe(0);
      // The URL text is still rendered (via LinkText → Text)
      expect(screen.getByText('https://example.com')).toBeTruthy();
    });
  });

  // Test 18: Rules of Hooks regression — deleted_at transition must not throw
  it('Test 18: re-render with deleted_at transitioning null → timestamp does not throw (Rules of Hooks)', () => {
    const msg = makeMessage({ deleted_at: null, body: 'Still here' });
    const { rerender } = render(<MessageBubble message={msg} isOwn={false} testID="bubble" />);
    // Confirm normal render first
    expect(screen.getByText('Still here')).toBeTruthy();
    // Transition to deleted — previously would throw "Rendered more hooks than during the previous render"
    expect(() =>
      rerender(
        <MessageBubble
          message={makeMessage({ deleted_at: '2026-01-01T00:00:00Z', body: 'Still here' })}
          isOwn={false}
          testID="bubble"
        />,
      ),
    ).not.toThrow();
    // Should now show tombstone copy
    expect(screen.getByText('This message was deleted.')).toBeTruthy();
  });
});
