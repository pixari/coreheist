/**
 * @coreheist/rules: the single source of truth for the game's rules.
 *
 * Pure and deterministic. The client, the server and the simulator all import it;
 * none of them re-implements a rule. The engine itself arrives with the `rules-engine` change.
 */
export const RULESET_VERSION = '0.1';
