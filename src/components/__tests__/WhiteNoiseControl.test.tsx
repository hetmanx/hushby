import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { WhiteNoiseControl } from '../WhiteNoiseControl';
import * as useWhiteNoiseModule from '../../hooks/useWhiteNoise';

jest.mock('../../hooks/useWhiteNoise', () => {
  const actual = jest.requireActual('../../hooks/useWhiteNoise');
  return {
    ...actual,
    useWhiteNoise: jest.fn(),
  };
});

const mockedUseWhiteNoise =
  useWhiteNoiseModule.useWhiteNoise as jest.MockedFunction<
    typeof useWhiteNoiseModule.useWhiteNoise
  >;

describe('WhiteNoiseControl', () => {
  let play: jest.Mock;
  let stop: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    play = jest.fn().mockResolvedValue(undefined);
    stop = jest.fn().mockResolvedValue(undefined);
  });

  const setCurrent = (current: 'white' | 'pink' | null) => {
    mockedUseWhiteNoise.mockReturnValue({ current, play, stop });
  };

  describe('rendering', () => {
    it('renders both pills (no row label)', () => {
      setCurrent(null);
      render(<WhiteNoiseControl />);
      expect(screen.getByText('White')).toBeTruthy();
      expect(screen.getByText('Pink')).toBeTruthy();
      // Row label was removed after device smoke-test — pill labels +
      // active-state highlight convey state on their own.
      expect(screen.queryByText('White noise')).toBeNull();
    });

    it('renders the overlay variant', () => {
      setCurrent(null);
      render(<WhiteNoiseControl variant="overlay" />);
      expect(screen.getByText('White')).toBeTruthy();
      expect(screen.getByText('Pink')).toBeTruthy();
      expect(screen.queryByText('White noise')).toBeNull();
    });
  });

  describe('interaction', () => {
    it('tapping White while nothing plays calls play("white")', () => {
      setCurrent(null);
      render(<WhiteNoiseControl />);
      fireEvent.press(screen.getByLabelText('Play white noise'));
      expect(play).toHaveBeenCalledWith('white');
      expect(stop).not.toHaveBeenCalled();
    });

    it('tapping Pink while White is active calls play("pink")', () => {
      setCurrent('white');
      render(<WhiteNoiseControl />);
      fireEvent.press(screen.getByLabelText('Play pink noise'));
      expect(play).toHaveBeenCalledWith('pink');
      expect(stop).not.toHaveBeenCalled();
    });

    it('tapping the active pill calls stop()', () => {
      setCurrent('white');
      render(<WhiteNoiseControl />);
      fireEvent.press(
        screen.getByLabelText('Stop white noise. Currently playing.'),
      );
      expect(stop).toHaveBeenCalledTimes(1);
      expect(play).not.toHaveBeenCalled();
    });
  });

  describe('active state reflects hook.current', () => {
    it('White is checked when current === "white"', () => {
      setCurrent('white');
      render(<WhiteNoiseControl />);
      const whiteSwitch = screen.getByLabelText(
        'Stop white noise. Currently playing.',
      );
      const pinkSwitch = screen.getByLabelText('Play pink noise');
      expect(whiteSwitch.props.accessibilityState).toEqual(
        expect.objectContaining({ checked: true }),
      );
      expect(pinkSwitch.props.accessibilityState).toEqual(
        expect.objectContaining({ checked: false }),
      );
    });

    it('Pink is checked when current === "pink"', () => {
      setCurrent('pink');
      render(<WhiteNoiseControl />);
      const pinkSwitch = screen.getByLabelText(
        'Stop pink noise. Currently playing.',
      );
      const whiteSwitch = screen.getByLabelText('Play white noise');
      expect(pinkSwitch.props.accessibilityState).toEqual(
        expect.objectContaining({ checked: true }),
      );
      expect(whiteSwitch.props.accessibilityState).toEqual(
        expect.objectContaining({ checked: false }),
      );
    });

    it('neither is checked when current === null', () => {
      setCurrent(null);
      render(<WhiteNoiseControl />);
      expect(
        screen.getByLabelText('Play white noise').props.accessibilityState,
      ).toEqual(expect.objectContaining({ checked: false }));
      expect(
        screen.getByLabelText('Play pink noise').props.accessibilityState,
      ).toEqual(expect.objectContaining({ checked: false }));
    });
  });

  describe('accessibility', () => {
    it('both pills expose accessibilityRole="switch" on light variant', () => {
      setCurrent(null);
      render(<WhiteNoiseControl />);
      const switches = screen.getAllByRole('switch');
      expect(switches).toHaveLength(2);
    });

    it('both pills expose accessibilityRole="switch" on overlay variant', () => {
      setCurrent(null);
      render(<WhiteNoiseControl variant="overlay" />);
      const switches = screen.getAllByRole('switch');
      expect(switches).toHaveLength(2);
    });
  });
});
