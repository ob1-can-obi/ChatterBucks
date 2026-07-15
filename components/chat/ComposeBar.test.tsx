import React from 'react';
import { fireEvent, act } from '@testing-library/react-native';
import { render, screen } from '@/test-utils/render';
import { ComposeBar } from './ComposeBar';

describe('ComposeBar — compose mode', () => {
  const defaultProps = {
    onSend: jest.fn(),
    onAttach: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Test 1: Renders TextInput with placeholder exactly 'Message'
  it('renders TextInput with placeholder "Message"', () => {
    render(<ComposeBar {...defaultProps} testID="compose-bar" />);
    const input = screen.getByTestId('compose-bar-input');
    expect(input.props.placeholder).toBe('Message');
  });

  // Test 2: Send button has accessibilityLabel exactly 'Send message'
  it('send button has accessibilityLabel "Send message"', () => {
    render(<ComposeBar {...defaultProps} testID="compose-bar" />);
    const sendBtn = screen.getByTestId('compose-bar-send');
    expect(sendBtn.props.accessibilityLabel).toBe('Send message');
  });

  // Test 3: Attach button has accessibilityLabel exactly 'Attach image'
  it('attach button has accessibilityLabel "Attach image"', () => {
    render(<ComposeBar {...defaultProps} testID="compose-bar" />);
    const attachBtn = screen.getByTestId('compose-bar-attach');
    expect(attachBtn.props.accessibilityLabel).toBe('Attach image');
  });

  // Test 4: Empty input → send button disabled (onSend not called)
  it('empty input — send button press does not call onSend', () => {
    render(<ComposeBar {...defaultProps} testID="compose-bar" />);
    fireEvent.press(screen.getByTestId('compose-bar-send'));
    expect(defaultProps.onSend).not.toHaveBeenCalled();
  });

  // Test 5: Non-empty input → send button pressable; onSend fires with exact body
  it('non-empty input — send fires with typed body', () => {
    render(<ComposeBar {...defaultProps} testID="compose-bar" />);
    fireEvent.changeText(screen.getByTestId('compose-bar-input'), 'Hello world');
    fireEvent.press(screen.getByTestId('compose-bar-send'));
    expect(defaultProps.onSend).toHaveBeenCalledWith('Hello world');
  });

  // Test 6: isUploading=true → send button disabled even with non-empty input
  it('isUploading=true disables send even with non-empty input', () => {
    render(<ComposeBar {...defaultProps} isUploading={true} testID="compose-bar" />);
    fireEvent.changeText(screen.getByTestId('compose-bar-input'), 'Hello world');
    fireEvent.press(screen.getByTestId('compose-bar-send'));
    expect(defaultProps.onSend).not.toHaveBeenCalled();
  });

  // Test 7: Body over 4000 chars → send disabled AND inline warning renders
  it('body over 4000 chars shows warning and disables send', () => {
    render(<ComposeBar {...defaultProps} testID="compose-bar" />);
    const longBody = 'a'.repeat(4001);
    fireEvent.changeText(screen.getByTestId('compose-bar-input'), longBody);
    expect(screen.getByTestId('compose-bar-body-too-long')).toBeTruthy();
    fireEvent.press(screen.getByTestId('compose-bar-send'));
    expect(defaultProps.onSend).not.toHaveBeenCalled();
  });

  // Test 8: Body at 3801 chars → character count '3801 / 4000' renders
  it('body at 3801 chars shows character count hint', () => {
    render(<ComposeBar {...defaultProps} testID="compose-bar" />);
    fireEvent.changeText(screen.getByTestId('compose-bar-input'), 'a'.repeat(3801));
    const charCount = screen.getByTestId('compose-bar-char-count');
    expect(charCount.props.children).toBe('3801 / 4000');
  });

  // Test 9: Body at 4000+ chars → character count renders in text-destructive
  it('body at 4000+ chars renders char-count in text-destructive', () => {
    render(<ComposeBar {...defaultProps} testID="compose-bar" />);
    fireEvent.changeText(screen.getByTestId('compose-bar-input'), 'a'.repeat(4001));
    const charCount = screen.getByTestId('compose-bar-char-count');
    expect(charCount.props.className).toContain('text-destructive');
  });

  // Test 10: Body at 0-3800 chars → NO character count shown
  it('body at 0-3800 chars — no char count shown', () => {
    render(<ComposeBar {...defaultProps} testID="compose-bar" />);
    fireEvent.changeText(screen.getByTestId('compose-bar-input'), 'a'.repeat(3800));
    expect(screen.queryByTestId('compose-bar-char-count')).toBeNull();
  });

  // Test 11: TextInput has multiline={true} prop AND maxHeight ~120px
  it('TextInput is multiline with maxHeight 120', () => {
    render(<ComposeBar {...defaultProps} testID="compose-bar" />);
    const input = screen.getByTestId('compose-bar-input');
    expect(input.props.multiline).toBe(true);
    expect(input.props.style).toMatchObject({ maxHeight: 120 });
  });

  // Test 12: Return key type = 'send'; onSubmitEditing fires onSend if canSend
  it('returnKeyType=send; onSubmitEditing fires onSend when canSend', () => {
    render(<ComposeBar {...defaultProps} testID="compose-bar" />);
    const input = screen.getByTestId('compose-bar-input');
    expect(input.props.returnKeyType).toBe('send');
    fireEvent.changeText(input, 'test message');
    fireEvent(input, 'submitEditing');
    expect(defaultProps.onSend).toHaveBeenCalledWith('test message');
  });

  // Test 13: Attach button onPress fires the onAttach prop
  it('attach button fires onAttach', () => {
    render(<ComposeBar {...defaultProps} testID="compose-bar" />);
    fireEvent.press(screen.getByTestId('compose-bar-attach'));
    expect(defaultProps.onAttach).toHaveBeenCalled();
  });

  // Test 14: After onSend fires, input body clears
  it('input clears after send in compose mode', () => {
    render(<ComposeBar {...defaultProps} testID="compose-bar" />);
    const input = screen.getByTestId('compose-bar-input');
    fireEvent.changeText(input, 'Hello world');
    fireEvent.press(screen.getByTestId('compose-bar-send'));
    expect(input.props.value).toBe('');
  });
});

describe('ComposeBar — edit mode', () => {
  const defaultProps = {
    onSend: jest.fn(),
    onAttach: jest.fn(),
    onDiscardEdit: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Test 15: editingMode=true + initialBody='original text' → input pre-filled
  it('editingMode=true pre-fills input with initialBody', () => {
    render(
      <ComposeBar
        {...defaultProps}
        editingMode={true}
        initialBody="original text"
        testID="compose-bar"
      />
    );
    expect(screen.getByTestId('compose-bar-input').props.value).toBe('original text');
  });

  // Test 16: editingMode=true → placeholder is exactly 'Edit message…' (U+2026)
  it('editingMode=true uses "Edit message…" placeholder with U+2026 ellipsis', () => {
    render(
      <ComposeBar {...defaultProps} editingMode={true} initialBody="" testID="compose-bar" />
    );
    expect(screen.getByTestId('compose-bar-input').props.placeholder).toBe('Edit message…');
  });

  // Test 17: editingMode=true → 'Editing' label renders above the compose bar
  it('editingMode=true shows "Editing" label with text-label and text-accent classes', () => {
    render(
      <ComposeBar {...defaultProps} editingMode={true} initialBody="" testID="compose-bar" />
    );
    const editingLabel = screen.getByTestId('compose-bar-editing-label');
    expect(editingLabel).toBeTruthy();
    expect(editingLabel.props.className).toMatch(/text-label/);
    expect(editingLabel.props.className).toMatch(/text-accent/);
  });

  // Test 18: editingMode=true → send button label is exactly 'Save Edit'
  it('editingMode=true shows "Save Edit" button', () => {
    render(
      <ComposeBar
        {...defaultProps}
        editingMode={true}
        initialBody="original text"
        testID="compose-bar"
      />
    );
    expect(screen.getByText('Save Edit')).toBeTruthy();
  });

  // Test 19: editingMode=true → a second button labelled 'Discard Edit' renders
  it('editingMode=true shows "Discard Edit" button', () => {
    render(
      <ComposeBar
        {...defaultProps}
        editingMode={true}
        initialBody="original text"
        testID="compose-bar"
      />
    );
    expect(screen.getByText('Discard Edit')).toBeTruthy();
  });

  // Test 20: editingMode=true → attach button is NOT rendered
  it('editingMode=true hides the attach button', () => {
    render(
      <ComposeBar
        {...defaultProps}
        editingMode={true}
        initialBody="original text"
        testID="compose-bar"
      />
    );
    expect(screen.queryByTestId('compose-bar-attach')).toBeNull();
  });

  // Test 21: editingMode=true + user modifies text + taps Save Edit → onSend fires with edited text
  it('Save Edit fires onSend with edited text', () => {
    render(
      <ComposeBar
        {...defaultProps}
        editingMode={true}
        initialBody="original text"
        testID="compose-bar"
      />
    );
    fireEvent.changeText(screen.getByTestId('compose-bar-input'), 'edited text');
    fireEvent.press(screen.getByTestId('compose-bar-save-edit'));
    expect(defaultProps.onSend).toHaveBeenCalledWith('edited text');
  });

  // Test 22: editingMode=true + taps Discard Edit → onDiscardEdit fires; onSend does NOT
  it('Discard Edit fires onDiscardEdit, not onSend', () => {
    render(
      <ComposeBar
        {...defaultProps}
        editingMode={true}
        initialBody="original text"
        testID="compose-bar"
      />
    );
    fireEvent.press(screen.getByTestId('compose-bar-discard-edit'));
    expect(defaultProps.onDiscardEdit).toHaveBeenCalled();
    expect(defaultProps.onSend).not.toHaveBeenCalled();
  });

  // Test 23: editingMode=true → input body does NOT auto-clear after Save Edit
  it('Save Edit does NOT auto-clear input in edit mode', () => {
    render(
      <ComposeBar
        {...defaultProps}
        editingMode={true}
        initialBody="original text"
        testID="compose-bar"
      />
    );
    fireEvent.changeText(screen.getByTestId('compose-bar-input'), 'edited text');
    fireEvent.press(screen.getByTestId('compose-bar-save-edit'));
    // Input should still hold the edited text, not be cleared
    expect(screen.getByTestId('compose-bar-input').props.value).toBe('edited text');
  });

  // Test 24: editingMode transitions false → true → input picks up initialBody
  it('editingMode transition picks up new initialBody via useEffect', () => {
    const { rerender } = render(
      <ComposeBar
        {...defaultProps}
        editingMode={false}
        initialBody={undefined}
        testID="compose-bar"
      />
    );
    // Initially in compose mode, empty
    expect(screen.getByTestId('compose-bar-input').props.value).toBe('');
    // Transition to edit mode with a body
    rerender(
      <ComposeBar
        {...defaultProps}
        editingMode={true}
        initialBody="different body"
        testID="compose-bar"
      />
    );
    expect(screen.getByTestId('compose-bar-input').props.value).toBe('different body');
  });
});
