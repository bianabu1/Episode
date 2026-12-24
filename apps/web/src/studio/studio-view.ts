// Creative Studio view model (EP-0603, guide section 17). The Studio offers only content types whose production path is verified
// and whose feature flag is on (EP-0608). The view model takes the catalogue as input, so it can be fed fixtures now and the live
// registry later. It never offers an unverified type, and it says plainly when nothing is verified yet.

export interface StudioType {
  id: string;
  label: string;
  pathVerified: boolean;
}

export interface StudioView {
  offered: Array<{ id: string; label: string }>;
  emptyMessage: string | null;
}

export function buildStudioView(types: readonly StudioType[], enabledFlags: ReadonlySet<string>): StudioView {
  const offered = types
    .filter((type) => type.pathVerified && enabledFlags.has(type.id))
    .map((type) => ({ id: type.id, label: type.label }));
  return {
    offered,
    emptyMessage: offered.length === 0 ? 'No content types are verified for production yet. Verification follows the provider benchmark.' : null,
  };
}
