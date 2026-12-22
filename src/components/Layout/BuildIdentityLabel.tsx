import { getBuildCommit, runtimeConfig } from '../../config/runtimeConfig';

/**
 * The text of the build label: "<platform version> - <short commit>", e.g.
 * "v2.0.21 - abc1234". A build without an injected commit says "unknown"; a
 * deployment without a platform version shows the commit alone.
 */
export const formatBuildIdentity = (platformVersion: string | undefined, buildCommit: string | undefined): string =>
    [platformVersion, buildCommit?.slice(0, 7) ?? 'unknown'].filter(Boolean).join(' - ');

export interface BuildIdentityLabelProps {
    className?: string;
}

/**
 * The build label the sign-in footer shows, for every surface that shows it.
 * The sidebar and the mobile menu carry it after login too (ORISO-Admin#1778),
 * so a screenshot in a bug report always names the version it was taken on.
 *
 * The platform version comes from the runtime config the container writes at
 * start (Helm `admin-configmap`); the commit is fixed in the bundle at build.
 */
export const BuildIdentityLabel = ({ className }: BuildIdentityLabelProps) => {
    const { platformVersion } = runtimeConfig;
    const buildCommit = getBuildCommit();
    return (
        <span
            className={className}
            data-testid="build-identity"
            data-platform-version={platformVersion}
            data-build-commit={buildCommit ?? ''}
        >
            {formatBuildIdentity(platformVersion, buildCommit)}
        </span>
    );
};
