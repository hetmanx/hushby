import { renderHook, act } from '@testing-library/react-native';
import { useConnectionState } from '../useConnectionState';

// Mock the logger
jest.mock('../../utils/logger', () => ({
  childLogger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
  parentLogger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
  appLogger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('useConnectionState', () => {
  describe('initial state', () => {
    it('should start with idle phase', () => {
      const { result } = renderHook(() => useConnectionState());
      expect(result.current.connectionInfo.phase).toBe('idle');
    });

    it('should start with no remote name', () => {
      const { result } = renderHook(() => useConnectionState());
      expect(result.current.connectionInfo.remoteName).toBeNull();
    });

    it('should start with signaling disconnected', () => {
      const { result } = renderHook(() => useConnectionState());
      expect(result.current.connectionInfo.signalingConnected).toBe(false);
    });

    it('should start with WebRTC state "new"', () => {
      const { result } = renderHook(() => useConnectionState());
      expect(result.current.connectionInfo.webrtcState.connectionState).toBe('new');
      expect(result.current.connectionInfo.webrtcState.iceConnectionState).toBe('new');
    });

    it('should start with no error', () => {
      const { result } = renderHook(() => useConnectionState());
      expect(result.current.connectionInfo.error).toBeNull();
    });
  });

  describe('phase transitions', () => {
    it('should transition from idle to advertising', () => {
      const { result } = renderHook(() => useConnectionState());

      act(() => {
        result.current.updatePhase('advertising');
      });

      expect(result.current.connectionInfo.phase).toBe('advertising');
    });

    it('should transition from idle to discovering', () => {
      const { result } = renderHook(() => useConnectionState());

      act(() => {
        result.current.updatePhase('discovering');
      });

      expect(result.current.connectionInfo.phase).toBe('discovering');
    });

    it('should transition through the full child flow: idle -> advertising -> signaling -> connecting -> connected', () => {
      const { result } = renderHook(() => useConnectionState());

      const phases = ['advertising', 'signaling', 'connecting', 'connected'] as const;

      for (const phase of phases) {
        act(() => {
          result.current.updatePhase(phase);
        });
        expect(result.current.connectionInfo.phase).toBe(phase);
      }
    });

    it('should transition through the full parent flow: idle -> discovering -> signaling -> connecting -> connected', () => {
      const { result } = renderHook(() => useConnectionState());

      const phases = ['discovering', 'signaling', 'connecting', 'connected'] as const;

      for (const phase of phases) {
        act(() => {
          result.current.updatePhase(phase);
        });
        expect(result.current.connectionInfo.phase).toBe(phase);
      }
    });

    it('should handle connected -> reconnecting -> connected', () => {
      const { result } = renderHook(() => useConnectionState());

      act(() => {
        result.current.updatePhase('connected');
      });
      expect(result.current.connectionInfo.phase).toBe('connected');

      act(() => {
        result.current.updatePhase('reconnecting');
      });
      expect(result.current.connectionInfo.phase).toBe('reconnecting');

      act(() => {
        result.current.updatePhase('connected');
      });
      expect(result.current.connectionInfo.phase).toBe('connected');
    });

    it('should handle transition to failed', () => {
      const { result } = renderHook(() => useConnectionState());

      act(() => {
        result.current.updatePhase('connecting');
      });

      act(() => {
        result.current.updatePhase('failed');
      });

      expect(result.current.connectionInfo.phase).toBe('failed');
    });
  });

  describe('updateSignalingConnected', () => {
    it('should update signaling connected state', () => {
      const { result } = renderHook(() => useConnectionState());

      act(() => {
        result.current.updateSignalingConnected(true);
      });

      expect(result.current.connectionInfo.signalingConnected).toBe(true);

      act(() => {
        result.current.updateSignalingConnected(false);
      });

      expect(result.current.connectionInfo.signalingConnected).toBe(false);
    });
  });

  describe('updateWebRTCState', () => {
    it('should update ICE connection state', () => {
      const { result } = renderHook(() => useConnectionState());

      act(() => {
        result.current.updateWebRTCState({ iceConnectionState: 'checking' });
      });

      expect(result.current.connectionInfo.webrtcState.iceConnectionState).toBe('checking');
      // connectionState should remain unchanged
      expect(result.current.connectionInfo.webrtcState.connectionState).toBe('new');
    });

    it('should update peer connection state', () => {
      const { result } = renderHook(() => useConnectionState());

      act(() => {
        result.current.updateWebRTCState({ connectionState: 'connected' });
      });

      expect(result.current.connectionInfo.webrtcState.connectionState).toBe('connected');
    });

    it('should update both states at once', () => {
      const { result } = renderHook(() => useConnectionState());

      act(() => {
        result.current.updateWebRTCState({
          iceConnectionState: 'connected',
          connectionState: 'connected',
        });
      });

      expect(result.current.connectionInfo.webrtcState.iceConnectionState).toBe('connected');
      expect(result.current.connectionInfo.webrtcState.connectionState).toBe('connected');
    });
  });

  describe('updateRemoteName', () => {
    it('should set the remote device name', () => {
      const { result } = renderHook(() => useConnectionState());

      act(() => {
        result.current.updateRemoteName('Baby Room iPhone');
      });

      expect(result.current.connectionInfo.remoteName).toBe('Baby Room iPhone');
    });

    it('should allow clearing the remote name', () => {
      const { result } = renderHook(() => useConnectionState());

      act(() => {
        result.current.updateRemoteName('iPhone');
      });
      act(() => {
        result.current.updateRemoteName(null);
      });

      expect(result.current.connectionInfo.remoteName).toBeNull();
    });
  });

  describe('updateError', () => {
    it('should set the error message', () => {
      const { result } = renderHook(() => useConnectionState());

      act(() => {
        result.current.updateError('Connection timeout');
      });

      expect(result.current.connectionInfo.error).toBe('Connection timeout');
    });

    it('should allow clearing the error', () => {
      const { result } = renderHook(() => useConnectionState());

      act(() => {
        result.current.updateError('Some error');
      });
      act(() => {
        result.current.updateError(null);
      });

      expect(result.current.connectionInfo.error).toBeNull();
    });
  });

  describe('reset', () => {
    it('should reset all state to defaults', () => {
      const { result } = renderHook(() => useConnectionState());

      // Set a bunch of state
      act(() => {
        result.current.updatePhase('connected');
        result.current.updateSignalingConnected(true);
        result.current.updateWebRTCState({ connectionState: 'connected', iceConnectionState: 'connected' });
        result.current.updateRemoteName('iPhone');
        result.current.updateError(null);
      });

      // Verify non-default state
      expect(result.current.connectionInfo.phase).toBe('connected');

      // Reset
      act(() => {
        result.current.reset();
      });

      expect(result.current.connectionInfo.phase).toBe('idle');
      expect(result.current.connectionInfo.remoteName).toBeNull();
      expect(result.current.connectionInfo.signalingConnected).toBe(false);
      expect(result.current.connectionInfo.webrtcState.connectionState).toBe('new');
      expect(result.current.connectionInfo.webrtcState.iceConnectionState).toBe('new');
      expect(result.current.connectionInfo.error).toBeNull();
    });
  });
});
