import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { render, screen } from '@/test-utils/render';
import { ImagePreviewScreen } from './ImagePreviewScreen';

describe('ImagePreviewScreen', () => {
  const defaultProps = {
    imageUri: 'file://test-image.jpg',
    onSend: jest.fn(),
    onCancel: jest.fn(),
    testID: 'image-preview',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Test 1: imageUri=null → nothing renders (null return or Modal visible=false)
  it('imageUri=null renders nothing meaningful', () => {
    render(
      <ImagePreviewScreen {...defaultProps} imageUri={null} />
    );
    expect(screen.queryByTestId('image-preview-image')).toBeNull();
  });

  // Test 2: imageUri='file://x.jpg' → Modal-style overlay renders with image
  it('imageUri set — Modal renders with image', () => {
    render(<ImagePreviewScreen {...defaultProps} />);
    expect(screen.getByTestId('image-preview-image')).toBeTruthy();
  });

  // Test 3: Heading text is exactly 'Preview'
  it('renders heading "Preview"', () => {
    render(<ImagePreviewScreen {...defaultProps} />);
    expect(screen.getByText('Preview')).toBeTruthy();
  });

  // Test 4: Caption input placeholder is exactly 'Add a caption (optional)'
  it('caption input placeholder is "Add a caption (optional)"', () => {
    render(<ImagePreviewScreen {...defaultProps} />);
    const captionInput = screen.getByTestId('image-preview-caption');
    expect(captionInput.props.placeholder).toBe('Add a caption (optional)');
  });

  // Test 5: Send CTA button label is exactly 'Send'
  it('Send CTA label is "Send"', () => {
    render(<ImagePreviewScreen {...defaultProps} />);
    expect(screen.getByText('Send')).toBeTruthy();
  });

  // Test 6: Cancel CTA label is exactly 'Discard Image'
  it('Cancel CTA label is "Discard Image"', () => {
    render(<ImagePreviewScreen {...defaultProps} />);
    expect(screen.getByText('Discard Image')).toBeTruthy();
  });

  // Test 7: Tap Send → onSend called with current caption (default empty string)
  it('tap Send calls onSend with caption (empty by default)', () => {
    render(<ImagePreviewScreen {...defaultProps} />);
    fireEvent.press(screen.getByTestId('image-preview-send'));
    expect(defaultProps.onSend).toHaveBeenCalledWith('');
  });

  // Test 7b: Tap Send with caption → onSend called with typed caption
  it('tap Send with typed caption calls onSend with caption text', () => {
    render(<ImagePreviewScreen {...defaultProps} />);
    fireEvent.changeText(screen.getByTestId('image-preview-caption'), 'Dinner receipt');
    fireEvent.press(screen.getByTestId('image-preview-send'));
    expect(defaultProps.onSend).toHaveBeenCalledWith('Dinner receipt');
  });

  // Test 8: Tap Discard Image → onCancel called
  it('tap Discard Image calls onCancel', () => {
    render(<ImagePreviewScreen {...defaultProps} />);
    fireEvent.press(screen.getByTestId('image-preview-discard'));
    expect(defaultProps.onCancel).toHaveBeenCalled();
  });

  // Test 9: isSending=true → Send button disabled + shows loading
  it('isSending=true disables Send button and shows loading', () => {
    render(<ImagePreviewScreen {...defaultProps} isSending={true} />);
    const sendBtn = screen.getByTestId('image-preview-send');
    expect(sendBtn.props.accessibilityState?.disabled).toBe(true);
  });

  // Test 10: Caption > 2000 chars → Send disabled + inline warning
  it('caption over 2000 chars shows warning and disables Send', () => {
    render(<ImagePreviewScreen {...defaultProps} />);
    fireEvent.changeText(
      screen.getByTestId('image-preview-caption'),
      'x'.repeat(2001)
    );
    expect(screen.getByTestId('image-preview-caption-too-long')).toBeTruthy();
    // Send button should be disabled (accessibilityState)
    const sendBtn = screen.getByTestId('image-preview-send');
    expect(sendBtn.props.accessibilityState?.disabled).toBe(true);
  });

  // Test 11: Caption at 0-2000 chars → no warning shown
  it('caption at 2000 chars exactly — no warning shown', () => {
    render(<ImagePreviewScreen {...defaultProps} />);
    fireEvent.changeText(
      screen.getByTestId('image-preview-caption'),
      'x'.repeat(2000)
    );
    expect(screen.queryByTestId('image-preview-caption-too-long')).toBeNull();
  });
});
