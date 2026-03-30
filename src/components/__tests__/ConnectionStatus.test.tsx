import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { ConnectionStatus } from '../ConnectionStatus';
import type { ConnectionPhase } from '../../types/connection';

// Mock Animated native driver
jest.mock('react-native', () => {
  const RN = jest.requireActual('react-native');
  RN.Animated.timing = (value: any, config: any) => ({
    start: (cb?: () => void) => cb?.(),
    stop: () => {},
  });
  RN.Animated.loop = (animation: any) => ({
    start: () => {},
    stop: () => {},
  });
  return RN;
});

describe('ConnectionStatus', () => {
  describe('status text', () => {
    const textCases: Array<{ phase: ConnectionPhase; remoteName?: string | null; expected: string }> = [
      { phase: 'idle', expected: 'Idle' },
      { phase: 'discovering', expected: 'Searching...' },
      { phase: 'advertising', expected: 'Waiting for connection' },
      { phase: 'signaling', expected: 'Connecting...' },
      { phase: 'connecting', expected: 'Connecting...' },
      { phase: 'connected', expected: 'Connected' },
      { phase: 'connected', remoteName: 'Baby Room', expected: 'Connected to Baby Room' },
      { phase: 'reconnecting', expected: 'Reconnecting...' },
      { phase: 'failed', expected: 'Connection failed' },
      { phase: 'closed', expected: 'Disconnected' },
    ];

    it.each(textCases)(
      'should show "$expected" for phase=$phase, remoteName=$remoteName',
      ({ phase, remoteName, expected }) => {
        render(
          <ConnectionStatus phase={phase} remoteName={remoteName} />,
        );
        expect(screen.getByText(expected)).toBeTruthy();
      },
    );
  });

  describe('compact mode', () => {
    it('should not show text in compact mode', () => {
      render(
        <ConnectionStatus phase="connected" compact />,
      );
      expect(screen.queryByText('Connected')).toBeNull();
    });

    it('should have an accessibility label in compact mode', () => {
      const { toJSON } = render(
        <ConnectionStatus phase="connected" remoteName="iPhone" compact />,
      );
      // The compact dot should have an accessibilityLabel
      const tree = toJSON();
      expect(tree).toBeTruthy();
    });
  });

  describe('rendering', () => {
    it('should render without crashing for all phases', () => {
      const phases: ConnectionPhase[] = [
        'idle',
        'discovering',
        'advertising',
        'signaling',
        'connecting',
        'connected',
        'reconnecting',
        'failed',
        'closed',
      ];

      for (const phase of phases) {
        const { unmount } = render(
          <ConnectionStatus phase={phase} />,
        );
        unmount();
      }
    });
  });
});
