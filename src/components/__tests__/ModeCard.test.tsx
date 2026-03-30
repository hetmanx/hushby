import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ModeCard } from '../ModeCard';

describe('ModeCard', () => {
  const defaultProps = {
    icon: '👶',
    title: 'Child Station',
    description: 'Stream video and audio from this device',
    onPress: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('rendering', () => {
    it('should render the title', () => {
      render(<ModeCard {...defaultProps} />);
      expect(screen.getByText('Child Station')).toBeTruthy();
    });

    it('should render the description', () => {
      render(<ModeCard {...defaultProps} />);
      expect(screen.getByText('Stream video and audio from this device')).toBeTruthy();
    });

    it('should render the icon', () => {
      render(<ModeCard {...defaultProps} />);
      expect(screen.getByText('👶')).toBeTruthy();
    });

    it('should render with different props', () => {
      render(
        <ModeCard
          icon="📱"
          title="Parent Station"
          description="Watch and listen"
          onPress={jest.fn()}
        />,
      );
      expect(screen.getByText('Parent Station')).toBeTruthy();
      expect(screen.getByText('Watch and listen')).toBeTruthy();
      expect(screen.getByText('📱')).toBeTruthy();
    });
  });

  describe('interaction', () => {
    it('should call onPress when pressed', () => {
      const onPress = jest.fn();
      render(<ModeCard {...defaultProps} onPress={onPress} />);

      fireEvent.press(screen.getByLabelText('Child Station'));
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('should not call onPress if not pressed', () => {
      const onPress = jest.fn();
      render(<ModeCard {...defaultProps} onPress={onPress} />);
      expect(onPress).not.toHaveBeenCalled();
    });
  });

  describe('accessibility', () => {
    it('should have an accessibility label matching the title', () => {
      render(<ModeCard {...defaultProps} />);
      expect(screen.getByLabelText('Child Station')).toBeTruthy();
    });

    it('should have button accessibility role', () => {
      render(<ModeCard {...defaultProps} />);
      expect(screen.getByRole('button')).toBeTruthy();
    });
  });
});
