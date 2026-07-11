import { create } from 'zustand';

// ===== Types =====

export interface MockEndpointInfo {
  method: string;
  path: string;
  url: string;
  successStatus: number;
  stateful: boolean;
  paginatable: boolean;
}

export interface MockServerStatus {
  isRunning: boolean;
  port: number | null;
  title: string;
  endpointCount: number;
  startedAt: string | null;
}

export type MockGenerationState = 'idle' | 'generating' | 'ready' | 'starting' | 'running' | 'stopping' | 'error';

interface MockServerStore {
  // State
  state: MockGenerationState;
  status: MockServerStatus;
  endpoints: MockEndpointInfo[];
  errorMessage: string | null;
  selectedCollectionId: string;
  port: number;

  // Settings
  errorSimulationEnabled: boolean;
  defaultDelayMs: number;

  // Actions
  setState: (s: MockGenerationState) => void;
  setStatus: (status: MockServerStatus) => void;
  setEndpoints: (endpoints: MockEndpointInfo[]) => void;
  setErrorMessage: (msg: string | null) => void;
  setSelectedCollectionId: (id: string) => void;
  setPort: (port: number) => void;
  setErrorSimulation: (enabled: boolean) => void;
  setDefaultDelay: (ms: number) => void;
  reset: () => void;
}

const initialStatus: MockServerStatus = {
  isRunning: false,
  port: null,
  title: '',
  endpointCount: 0,
  startedAt: null,
};

const areStatusesEqual = (left: MockServerStatus, right: MockServerStatus): boolean =>
  left.isRunning === right.isRunning &&
  left.port === right.port &&
  left.title === right.title &&
  left.endpointCount === right.endpointCount &&
  left.startedAt === right.startedAt;

const areEndpointsEqual = (left: MockEndpointInfo[], right: MockEndpointInfo[]): boolean =>
  left.length === right.length &&
  left.every((endpoint, index) => {
    const nextEndpoint = right[index];
    return (
      nextEndpoint !== undefined &&
      endpoint.method === nextEndpoint.method &&
      endpoint.path === nextEndpoint.path &&
      endpoint.url === nextEndpoint.url &&
      endpoint.successStatus === nextEndpoint.successStatus &&
      endpoint.stateful === nextEndpoint.stateful &&
      endpoint.paginatable === nextEndpoint.paginatable
    );
  });

/**
 * MockServerStore — manages the frontend state for the AI Smart Mock Server.
 * Tracks generation/running state, endpoint list, and configuration settings.
 */
export const useMockServerStore = create<MockServerStore>((set) => ({
  state: 'idle',
  status: initialStatus,
  endpoints: [],
  errorMessage: null,
  selectedCollectionId: '',
  port: 3001,
  errorSimulationEnabled: false,
  defaultDelayMs: 0,

  setState: (state) => set((current) => (current.state === state ? current : { state })),
  setStatus: (status) => set((current) => (areStatusesEqual(current.status, status) ? current : { status })),
  setEndpoints: (endpoints) =>
    set((current) => (areEndpointsEqual(current.endpoints, endpoints) ? current : { endpoints })),
  setErrorMessage: (errorMessage) =>
    set((current) => (current.errorMessage === errorMessage ? current : { errorMessage })),
  setSelectedCollectionId: (selectedCollectionId) =>
    set((current) => (current.selectedCollectionId === selectedCollectionId ? current : { selectedCollectionId })),
  setPort: (port) => set((current) => (current.port === port ? current : { port })),
  setErrorSimulation: (errorSimulationEnabled) =>
    set((current) =>
      current.errorSimulationEnabled === errorSimulationEnabled ? current : { errorSimulationEnabled },
    ),
  setDefaultDelay: (defaultDelayMs) =>
    set((current) => (current.defaultDelayMs === defaultDelayMs ? current : { defaultDelayMs })),
  reset: () => set({ state: 'idle', status: initialStatus, endpoints: [], errorMessage: null }),
}));
