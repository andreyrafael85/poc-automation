import { useSyncExternalStore } from 'react';

import { getEntityModelSource, getEntityModelState, subscribeEntityModel, type EntityModelSource, type EntityModelState } from '../queries/entityModel';

/** 3.9.17: the environment's entity model as React state (`queries/entityModel.ts`); re-renders when it is found. */
export function useEntityModelState(): EntityModelState {
  return useSyncExternalStore(subscribeEntityModel, getEntityModelState, getEntityModelState);
}

export function useEntityModelSource(): EntityModelSource {
  return useSyncExternalStore(subscribeEntityModel, getEntityModelSource, getEntityModelSource);
}
