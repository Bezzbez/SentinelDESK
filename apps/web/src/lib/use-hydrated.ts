import { useSyncExternalStore } from 'react';

const never = () => () => undefined;

/** False on the server and for the first moment of a page that came from it, which must look the same. */
export const useHydrated = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
