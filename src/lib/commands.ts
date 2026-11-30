/**
 * UI → Director bridge. Buttons call these; the Director installs the real
 * implementations once the stage is mounted (no-ops before that).
 */
type Commands = {
  step: (dir: 1 | -1) => void;
  goto: (i: number) => void;
  home: () => void;
  work: () => void;
  /** Robot fires a flare from its palm (resolves once it has burst). */
  fireworks: () => Promise<void>;
};

export const commands: Commands = {
  step: () => {},
  goto: () => {},
  home: () => {},
  work: () => {},
  fireworks: async () => {},
};
