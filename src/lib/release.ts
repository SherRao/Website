import pkg from "../../package.json";

/**
 * The release this build ships. release-please bumps package.json's version in the same commit it tags, and that
 * commit is what goes live, so the version here always matches the GitHub release.
 */
export const release = {
    version: pkg.version,
    tag: `v${pkg.version}`,
    url: `https://github.com/SherRao/Website/releases/tag/v${pkg.version}`,
} as const;
