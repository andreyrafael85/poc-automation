import { useSyncExternalStore } from 'react';

import {
  getEntityModelReason,
  getEntityModelSource,
  getEntityModelState,
  subscribeEntityModel,
  type EntityModelReason,
  type EntityModelSource,
  type EntityModelState,
} from '../queries/entityModel';
import { getDpsUsage, getTracesOnGrail, subscribeEnvironmentProfile, type DpsUsage, type TracesOnGrail } from '../queries/environmentProfile';

/** 3.9.17: the environment's entity model as React state (`queries/entityModel.ts`); re-renders when it is found. */
export function useEntityModelState(): EntityModelState {
  return useSyncExternalStore(subscribeEntityModel, getEntityModelState, getEntityModelState);
}

export function useEntityModelSource(): EntityModelSource {
  return useSyncExternalStore(subscribeEntityModel, getEntityModelSource, getEntityModelSource);
}

/** 3.9.20: why the session reads its model (Settings → "This environment"). */
export function useEntityModelReason(): EntityModelReason | null {
  return useSyncExternalStore(subscribeEntityModel, getEntityModelReason, getEntityModelReason);
}

/** 3.9.20: what the DPS usage read answered (`queries/environmentProfile.ts`); null while it runs. */
export function useDpsUsage(): DpsUsage | null {
  return useSyncExternalStore(subscribeEnvironmentProfile, getDpsUsage, getDpsUsage);
}

/** 3.9.20: what the session's first spans read said; null until one ran. */
export function useTracesOnGrail(): TracesOnGrail | null {
  return useSyncExternalStore(subscribeEnvironmentProfile, getTracesOnGrail, getTracesOnGrail);
}
